// ============================================================
// LabCare Agent - System Monitor
// Collects real OS / uptime / process-count information from Windows.
// ============================================================
#pragma once
#include <string>

struct SystemInfo {
    std::string computerName;
    std::string osName;
    std::string osVersion;
    std::string architecture;
    long long uptimeSeconds = 0;
    int processCount = 0;
};

class SystemMonitor {
public:
    // Collects the current system information. All values are real.
    static SystemInfo collect();
    static std::string agentVersion();
};
