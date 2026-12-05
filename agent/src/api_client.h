// ============================================================
// LabCare Agent - API client
// Sends agent data to the central server using WinHTTP.
// Supports Primary + Backup server failover, per-PC token
// authentication and HTTPS (for deployed servers).
// ============================================================
#pragma once
#include <string>
#include <vector>

struct ServerResponse {
    bool ok = false;
    int statusCode = 0;
    std::string body;
    std::string error;
};

class ApiClient {
public:
    ApiClient(const std::string& primaryUrl, const std::string& backupUrl,
              const std::string& pcId, const std::string& token,
              int timeoutMs);

    // POST JSON to the given path. Tries primary, then backup on failure.
    ServerResponse post(const std::string& path, const std::string& jsonBody);

    // Registration convenience wrapper.
    ServerResponse registerAgent(const std::string& agentVersion);

    const std::string& activeServer() const { return activeServer_; }

private:
    ServerResponse postTo(const std::string& baseUrl, const std::string& path, const std::string& jsonBody);
    std::string normalizeUrl(const std::string& url) const;

    std::string primaryUrl_;
    std::string backupUrl_;
    std::string pcId_;
    std::string token_;
    int timeoutMs_;
    std::string activeServer_;
};
