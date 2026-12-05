// ============================================================
// LabCare Agent - Network Monitor implementation
// Adapter info : GetAdaptersAddresses (IP Helper API)
// Internet     : WinHTTP request to a lightweight endpoint
// Latency/Loss : ICMP echo (IcmpSendEcho) - a few lightweight pings only
// ============================================================
#include "network_monitor.h"

#include <cstdio>
#include <cstring>
#include <vector>

#if defined(_WIN32)
// winsock2.h must be included before windows.h, otherwise the old
// winsock.h gets pulled in and causes redefinition errors.
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <iphlpapi.h>
#include <icmpapi.h>
#include <winhttp.h>
#if defined(_MSC_VER)
#pragma comment(lib, "iphlpapi.lib")
#pragma comment(lib, "ws2_32.lib")
#pragma comment(lib, "winhttp.lib")
#endif

static std::string macToString(const BYTE* addr, ULONG len) {
    if (!addr || len == 0) return "";
    char buf[8];
    std::string out;
    for (ULONG i = 0; i < len; ++i) {
        snprintf(buf, sizeof(buf), "%02X", (unsigned int)addr[i]);
        out += buf;
        if (i + 1 < len) out += ":";
    }
    return out;
}

// Adapter names from Windows are UTF-16, so convert them to UTF-8.
static std::string wideToUtf8(const wchar_t* w) {
    if (!w || !*w) return "";
    int len = WideCharToMultiByte(CP_UTF8, 0, w, -1, nullptr, 0, nullptr, nullptr);
    if (len <= 1) return "";
    std::string out(len - 1, '\0');
    WideCharToMultiByte(CP_UTF8, 0, w, -1, &out[0], len, nullptr, nullptr);
    return out;
}

// Returns a reachable IPv4 address from the preferred adapter.
static bool getAdapter(NetworkInfo& info) {
    ULONG bufLen = 16 * 1024;
    std::vector<BYTE> buffer(bufLen);
    PIP_ADAPTER_ADDRESSES addrs = (PIP_ADAPTER_ADDRESSES)buffer.data();
    ULONG flags = GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER;

    ULONG ret = GetAdaptersAddresses(AF_INET, flags, nullptr, addrs, &bufLen);
    if (ret == ERROR_BUFFER_OVERFLOW) {
        buffer.resize(bufLen);
        addrs = (PIP_ADAPTER_ADDRESSES)buffer.data();
        ret = GetAdaptersAddresses(AF_INET, flags, nullptr, addrs, &bufLen);
    }
    if (ret != NO_ERROR) return false;

    bool found = false;
    for (PIP_ADAPTER_ADDRESSES a = addrs; a; a = a->Next) {
        if (a->OperStatus != IfOperStatusUp) continue;
        if (a->IfType == IF_TYPE_SOFTWARE_LOOPBACK) continue;
        char ipbuf[INET_ADDRSTRLEN] = {0};
        if (a->FirstUnicastAddress) {
            sockaddr_in* sa = (sockaddr_in*)a->FirstUnicastAddress->Address.lpSockaddr;
            if (sa) {
                inet_ntop(AF_INET, &sa->sin_addr, ipbuf, sizeof(ipbuf));
                info.ipAddress = ipbuf;
                info.adapterName = wideToUtf8(a->FriendlyName);
                if (info.adapterName.empty()) info.adapterName = wideToUtf8(a->Description);
                info.macAddress = macToString(a->PhysicalAddress, a->PhysicalAddressLength);
                info.connectionStatus = "CONNECTED";
                info.linkState = "UP";
                found = true;
                break;
            }
        }
    }
    if (!found) {
        info.connectionStatus = "DISCONNECTED";
        info.linkState = "DOWN";
    }
    return found;
}

// Lightweight internet reachability test using WinHTTP (HEAD request).
static bool isInternetReachable() {
    HINTERNET hSession = WinHttpOpen(L"LabCare/1.0", WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                                     WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
    if (!hSession) return false;
    bool ok = false;
    HINTERNET hConnect = WinHttpConnect(hSession, L"www.msftconnecttest.com",
                                        INTERNET_DEFAULT_HTTP_PORT, 0);
    if (hConnect) {
        HINTERNET hRequest = WinHttpOpenRequest(hConnect, L"HEAD", L"/connecttest.txt",
                                                nullptr, WINHTTP_NO_REFERER,
                                                WINHTTP_DEFAULT_ACCEPT_TYPES, 0);
        if (hRequest) {
            WinHttpSetTimeouts(hRequest, 3000, 3000, 3000, 3000);
            if (WinHttpSendRequest(hRequest, WINHTTP_NO_ADDITIONAL_HEADERS, 0,
                                   WINHTTP_NO_REQUEST_DATA, 0, 0, 0)) {
                if (WinHttpReceiveResponse(hRequest, nullptr)) ok = true;
            }
            WinHttpCloseHandle(hRequest);
        }
        WinHttpCloseHandle(hConnect);
    }
    WinHttpCloseHandle(hSession);
    return ok;
}

// Ping a public DNS resolver a few times (lightweight) to estimate latency/loss.
static void pingStats(const std::string& ip, double& latency, double& loss) {
    latency = -1; loss = -1;
    HANDLE hIcmp = IcmpCreateFile();
    if (hIcmp == INVALID_HANDLE_VALUE) return;
    const int attempts = 3;
    const DWORD payloadSize = 32;
    char sendData[payloadSize];
    memset(sendData, 'x', sizeof(sendData));

    // Convert the dotted address text into the binary form IcmpSendEcho needs.
    in_addr target;
    if (inet_pton(AF_INET, ip.c_str(), &target) != 1) { IcmpCloseHandle(hIcmp); return; }

    // The reply buffer needs room for the echo reply, the data and 8 extra bytes.
    DWORD replySize = sizeof(ICMP_ECHO_REPLY) + payloadSize + 8;
    std::vector<char> reply(replySize);

    int okCount = 0;
    double total = 0;
    for (int i = 0; i < attempts; ++i) {
        DWORD res = IcmpSendEcho(hIcmp, target.s_addr, sendData, (WORD)payloadSize,
                                 nullptr, reply.data(), replySize, 1000);
        if (res != 0) {
            PICMP_ECHO_REPLY p = (PICMP_ECHO_REPLY)reply.data();
            if (p->Status == IP_SUCCESS) { okCount++; total += p->RoundTripTime; }
        }
    }
    IcmpCloseHandle(hIcmp);
    if (okCount > 0) latency = total / okCount;
    loss = ((attempts - okCount) / (double)attempts) * 100.0;
}

bool NetworkMonitor::collect(NetworkInfo& info) {
    WSADATA wsa;
    WSAStartup(MAKEWORD(2, 2), &wsa);

    bool adapter = getAdapter(info);
    if (!adapter) {
        info.internetStatus = "NO INTERNET";
        WSACleanup();
        return true;
    }

    bool net = isInternetReachable();
    info.internetStatus = net ? "INTERNET ACCESSIBLE" : "NO INTERNET";

    // Latency/packet-loss only when the network is expected to be usable.
    if (net) {
        double lat = -1, loss = -1;
        pingStats("8.8.8.8", lat, loss);
        info.latencyMs = lat;
        info.packetLoss = loss;
    }

    WSACleanup();
    return true;
}

#else
bool NetworkMonitor::collect(NetworkInfo& info) { (void)info; return false; }
#endif
