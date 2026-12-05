// ============================================================
// LabCare Agent - Software Monitor implementation (Windows APIs)
// CPU  : PDH performance counter (\Processor(_Total)\% Processor Time)
// RAM  : GlobalMemoryStatusEx
// DISK : GetDiskFreeSpaceEx on the system drive (C:\)
// OS   : SystemMonitor (RtlGetVersion)
// ============================================================
#include "software_monitor.h"
#include "system_monitor.h"

#if defined(_WIN32)
#include <windows.h>
#include <pdh.h>
#include <pdhmsg.h>
#if defined(_MSC_VER)
#pragma comment(lib, "pdh.lib")
#endif

bool SoftwareMonitor::initCpu() {
    PDH_HQUERY query = nullptr;
    if (PdhOpenQuery(nullptr, 0, &query) != ERROR_SUCCESS) return false;
    PDH_HCOUNTER counter = nullptr;
    // \Processor(_Total)\% Processor Time - a real Windows performance counter.
    if (PdhAddEnglishCounterA(query, "\\Processor(_Total)\\% Processor Time", 0, &counter) != ERROR_SUCCESS) {
        // Fallback to localised counter name if English name is unavailable.
        if (PdhAddCounterA(query, "\\Processor(_Total)\\% Processor Time", 0, &counter) != ERROR_SUCCESS) {
            PdhCloseQuery(query);
            return false;
        }
    }
    PdhCollectQueryData(query); // first sample
    cpuQuery_ = query;
    cpuCounter_ = counter;
    return true;
}

double SoftwareMonitor::readCpu() {
    if (!initCpu()) return 0.0;
    PDH_HQUERY query = (PDH_HQUERY)cpuQuery_;
    PDH_HCOUNTER counter = (PDH_HCOUNTER)cpuCounter_;

    // The CPU percentage is calculated from two samples, so wait a moment
    // between them. Two back-to-back samples would give no usable value.
    Sleep(500);

    double cpu = 0.0;
    PDH_FMT_COUNTERVALUE value;
    if (PdhCollectQueryData(query) == ERROR_SUCCESS &&
        PdhGetFormattedCounterValue(counter, PDH_FMT_DOUBLE, nullptr, &value) == ERROR_SUCCESS) {
        cpu = value.doubleValue;
    }
    PdhCloseQuery(query);
    cpuQuery_ = nullptr;
    cpuCounter_ = nullptr;

    if (cpu < 0) cpu = 0;
    if (cpu > 100) cpu = 100;
    return cpu;
}

static std::string cpuModelName() {
    HKEY key;
    char buf[256] = {0};
    DWORD size = sizeof(buf);
    if (RegOpenKeyExA(HKEY_LOCAL_MACHINE,
            "HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0", 0, KEY_READ, &key) == ERROR_SUCCESS) {
        if (RegQueryValueExA(key, "ProcessorNameString", nullptr, nullptr, (LPBYTE)buf, &size) != ERROR_SUCCESS)
            buf[0] = 0;
        RegCloseKey(key);
    }
    return std::string(buf);
}

bool SoftwareMonitor::collect(SoftwareInfo& info) {
    // ---- CPU ----
    info.cpuUsage = readCpu();
    info.cpuModel = cpuModelName();
    SYSTEM_INFO si;
    GetSystemInfo(&si);
    info.cpuCores = (int)si.dwNumberOfProcessors;      // logical processors
    info.cpuThreads = (int)si.dwNumberOfProcessors;

    // ---- RAM ----
    MEMORYSTATUSEX mem;
    mem.dwLength = sizeof(mem);
    if (GlobalMemoryStatusEx(&mem)) {
        double totalMB = (double)mem.ullTotalPhys / (1024.0 * 1024.0);
        double availMB = (double)mem.ullAvailPhys / (1024.0 * 1024.0);
        info.ramTotalMB = totalMB;
        info.ramAvailableMB = availMB;
        info.ramUsedMB = totalMB - availMB;
        info.ramUsage = (totalMB > 0) ? ((totalMB - availMB) / totalMB) * 100.0 : 0.0;
    }

    // ---- DISK (system drive) ----
    char sysDir[MAX_PATH] = {0};
    if (GetSystemDirectoryA(sysDir, MAX_PATH)) {
        std::string drive = std::string(sysDir).substr(0, 3); // e.g. "C:\"
        ULARGE_INTEGER freeAvail, total, totalFree;
        if (GetDiskFreeSpaceExA(drive.c_str(), &freeAvail, &total, &totalFree)) {
            double totalGB = (double)total.QuadPart / (1024.0 * 1024.0 * 1024.0);
            double freeGB = (double)freeAvail.QuadPart / (1024.0 * 1024.0 * 1024.0);
            info.diskTotalGB = totalGB;
            info.diskFreeGB = freeGB;
            info.diskUsedGB = totalGB - freeGB;
            info.diskUsage = (totalGB > 0) ? ((totalGB - freeGB) / totalGB) * 100.0 : 0.0;
        }
    }

    // ---- OS / uptime / processes (shared with SystemMonitor) ----
    SystemInfo sys = SystemMonitor::collect();
    info.osName = sys.osName;
    info.osVersion = sys.osVersion;
    info.architecture = sys.architecture;
    info.uptimeSeconds = sys.uptimeSeconds;
    info.processCount = sys.processCount;
    return true;
}

#else
bool SoftwareMonitor::collect(SoftwareInfo& info) { (void)info; return false; }
#endif
