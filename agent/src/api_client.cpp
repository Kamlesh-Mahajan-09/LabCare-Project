// ============================================================
// LabCare Agent - API client implementation (WinHTTP)
// Supports http:// and https:// (for deployed servers over HTTPS).
// ============================================================
#include "api_client.h"
#include "logger.h"


#if defined(_WIN32)
#include <windows.h>
#include <winhttp.h>
#if defined(_MSC_VER)
#pragma comment(lib, "winhttp.lib")
#endif

// Minimal URL splitter for http(s)://host:port/path
struct ParsedUrl {
    std::wstring host;
    INTERNET_PORT port = 80;
    std::wstring path;
    bool https = false;
    bool valid = false;
};

static std::wstring toWide(const std::string& s) {
    if (s.empty()) return L"";
    int len = MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), nullptr, 0);
    std::wstring out(len, 0);
    MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), &out[0], len);
    return out;
}

static ParsedUrl parseUrl(const std::string& url) {
    ParsedUrl p;
    std::string u = url;
    if (u.rfind("https://", 0) == 0) { p.https = true; u = u.substr(8); }
    else if (u.rfind("http://", 0) == 0) { u = u.substr(7); }
    else return p;

    size_t slash = u.find('/');
    std::string hostPort = (slash == std::string::npos) ? u : u.substr(0, slash);
    std::string pathPart = (slash == std::string::npos) ? "" : u.substr(slash);

    size_t colon = hostPort.find(':');
    std::string host = (colon == std::string::npos) ? hostPort : hostPort.substr(0, colon);
    if (colon != std::string::npos) {
        try { p.port = (INTERNET_PORT)std::stoi(hostPort.substr(colon + 1)); }
        catch (...) { p.port = p.https ? 443 : 80; }
    } else {
        p.port = p.https ? 443 : 80;
    }
    p.host = toWide(host);
    p.path = toWide(pathPart.empty() ? "/" : pathPart);
    p.valid = !p.host.empty();
    return p;
}
#endif

ApiClient::ApiClient(const std::string& primaryUrl, const std::string& backupUrl,
                     const std::string& pcId, const std::string& token, int timeoutMs)
    : primaryUrl_(primaryUrl), backupUrl_(backupUrl), pcId_(pcId),
      token_(token), timeoutMs_(timeoutMs), activeServer_(primaryUrl) {}

std::string ApiClient::normalizeUrl(const std::string& url) const {
    if (url.empty()) return url;
    std::string u = url;
    while (!u.empty() && u.back() == '/') u.pop_back();
    return u;
}

#if defined(_WIN32)
ServerResponse ApiClient::postTo(const std::string& baseUrl, const std::string& path,
                                 const std::string& jsonBody) {
    ServerResponse resp;
    ParsedUrl pu = parseUrl(normalizeUrl(baseUrl));
    if (!pu.valid) { resp.error = "Invalid server URL"; return resp; }

    HINTERNET hSession = WinHttpOpen(L"LabCare-Agent/1.0",
        WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
    if (!hSession) { resp.error = "WinHttpOpen failed"; return resp; }

    HINTERNET hConnect = WinHttpConnect(hSession, pu.host.c_str(), pu.port, 0);
    if (!hConnect) { resp.error = "Cannot connect"; WinHttpCloseHandle(hSession); return resp; }

    DWORD flags = pu.https ? WINHTTP_FLAG_SECURE : 0;
    // The request path (for example /api/agent/report) goes after any path in the base URL.
    std::wstring fullPath = (pu.path == L"/") ? L"" : pu.path;
    fullPath += toWide(path);

    HINTERNET hRequest = WinHttpOpenRequest(hConnect, L"POST", fullPath.c_str(),
        nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, flags);
    if (!hRequest) { resp.error = "OpenRequest failed"; WinHttpCloseHandle(hConnect); WinHttpCloseHandle(hSession); return resp; }

    WinHttpSetTimeouts(hRequest, timeoutMs_, timeoutMs_, timeoutMs_, timeoutMs_);

    std::wstring headers =
        L"Content-Type: application/json\r\n"
        L"X-Agent-PC-Id: " + toWide(pcId_) + L"\r\n"
        L"X-Agent-Token: " + toWide(token_) + L"\r\n";

    BOOL sent = WinHttpSendRequest(hRequest, headers.c_str(), (DWORD)headers.size(),
        (LPVOID)jsonBody.c_str(), (DWORD)jsonBody.size(), (DWORD)jsonBody.size(), 0);
    if (!sent) { resp.error = "Send failed"; WinHttpCloseHandle(hRequest); WinHttpCloseHandle(hConnect); WinHttpCloseHandle(hSession); return resp; }

    if (!WinHttpReceiveResponse(hRequest, nullptr)) {
        resp.error = "No response";
        WinHttpCloseHandle(hRequest); WinHttpCloseHandle(hConnect); WinHttpCloseHandle(hSession);
        return resp;
    }

    DWORD statusCode = 0, sz = sizeof(statusCode);
    WinHttpQueryHeaders(hRequest, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
        WINHTTP_HEADER_NAME_BY_INDEX, &statusCode, &sz, WINHTTP_NO_HEADER_INDEX);
    resp.statusCode = (int)statusCode;

    std::string body;
    DWORD avail = 0;
    do {
        if (!WinHttpQueryDataAvailable(hRequest, &avail)) break;
        if (avail == 0) break;
        std::vector<char> chunk(avail + 1, 0);
        DWORD read = 0;
        if (!WinHttpReadData(hRequest, chunk.data(), avail, &read)) break;
        body.append(chunk.data(), read);
    } while (avail > 0);
    resp.body = body;
    resp.ok = (statusCode >= 200 && statusCode < 300);
    if (!resp.ok && resp.error.empty()) resp.error = "HTTP " + std::to_string(statusCode);

    WinHttpCloseHandle(hRequest);
    WinHttpCloseHandle(hConnect);
    WinHttpCloseHandle(hSession);
    return resp;
}
#else
ServerResponse ApiClient::postTo(const std::string&, const std::string&, const std::string&) {
    ServerResponse r; r.error = "Networking not supported on this platform"; return r;
}
#endif

ServerResponse ApiClient::post(const std::string& path, const std::string& jsonBody) {
    ServerResponse r = postTo(primaryUrl_, path, jsonBody);
    if (r.ok || r.statusCode == 401 || r.statusCode == 403 || r.statusCode == 400) {
        activeServer_ = primaryUrl_;
        return r; // server reached (success or a definitive auth/validation answer)
    }
    // Primary failed -> try backup
    if (!backupUrl_.empty()) {
        Logger::instance().warn("Primary server unreachable, trying backup");
        ServerResponse rb = postTo(backupUrl_, path, jsonBody);
        if (rb.ok || rb.statusCode == 401 || rb.statusCode == 403 || rb.statusCode == 400) {
            activeServer_ = backupUrl_;
            return rb;
        }
        r.error += " | Backup: " + rb.error;
    }
    return r;
}

ServerResponse ApiClient::registerAgent(const std::string& agentVersion) {
    std::string body = "{\"pcId\":\"" + pcId_ + "\",\"agentVersion\":\"" + agentVersion + "\"}";
    return post("/api/agent/register", body);
}
