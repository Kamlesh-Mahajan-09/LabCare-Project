// ============================================================
// LabCare Agent - Software Monitor
// Collects REAL CPU / RAM / Disk utilisation from Windows.
// Values are never random or hardcoded.
// ============================================================
#pragma once
#include <string>

struct SoftwareInfo {
    double cpuUsage = 0.0;      // percent 0-100
    std::string cpuModel;
    int cpuCores = 0;
    int cpuThreads = 0;
    double ramTotalMB = 0;
    double ramUsedMB = 0;
    double ramAvailableMB = 0;
    double ramUsage = 0;        // percent
    double diskTotalGB = 0;
    double diskUsedGB = 0;
    double diskFreeGB = 0;
    double diskUsage = 0;       // percent
    std::string osName;
    std::string osVersion;
    std::string architecture;
    long long uptimeSeconds = 0;
    int processCount = 0;
};

class SoftwareMonitor {
public:
    // Returns true and fills info on success.
    bool collect(SoftwareInfo& info);

private:
#if defined(_WIN32)
    // PDH CPU query handles (opened and closed inside readCpu).
    void* cpuQuery_ = nullptr;
    void* cpuCounter_ = nullptr;
    bool initCpu();
    double readCpu();
#endif
};
