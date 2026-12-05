// ============================================================
// LabCare Agent - System Monitor implementation (Windows APIs)
// ============================================================
#include "system_monitor.h"
#include <cstdio>

#if defined(_WIN32)
#include <windows.h>
#include <psapi.h>
#if defined(_MSC_VER)
#pragma comment(lib, "psapi.lib")
#endif
#endif

static const char* const LABCARE_AGENT_VERSION = "1.0.0";

std::string SystemMonitor::agentVersion() { return LABCARE_AGENT_VERSION; }

#if defined(_WIN32)

static std::string getComputerName() {
    char buf[MAX_COMPUTERNAME_LENGTH + 1] = {0};
    DWORD size = sizeof(buf);
    if (GetComputerNameA(buf, &size)) return std::string(buf, size);
    return "UNKNOWN";
}

static std::string getArchitecture() {
    SYSTEM_INFO si;
    GetNativeSystemInfo(&si);
    switch (si.wProcessorArchitecture) {
        case PROCESSOR_ARCHITECTURE_AMD64: return "x64";
        case PROCESSOR_ARCHITECTURE_INTEL: return "x86";
        case PROCESSOR_ARCHITECTURE_ARM64: return "ARM64";
        case PROCESSOR_ARCHITECTURE_ARM:   return "ARM";
        default: return "UNKNOWN";
    }
}

// Uses RtlGetVersion to obtain accurate Windows 10/11 build information.
static void getOs(std::string& name, std::string& version) {
    typedef LONG(WINAPI* RtlGetVersionPtr)(PRTL_OSVERSIONINFOW);
    HMODULE hNtdll = GetModuleHandleW(L"ntdll.dll");
    name = "Windows";
    version = "Unknown";
    if (hNtdll) {
        auto fn = (RtlGetVersionPtr)GetProcAddress(hNtdll, "RtlGetVersion");
        if (fn) {
            RTL_OSVERSIONINFOW vi = {};
            vi.dwOSVersionInfoSize = sizeof(vi);
            if (fn(&vi) == 0) {
                switch (vi.dwMajorVersion) {
                    case 10: name = (vi.dwBuildNumber >= 22000) ? "Windows 11" : "Windows 10"; break;
                    case 6:  name = (vi.dwMinorVersion == 3) ? "Windows 8.1"
                                   : (vi.dwMinorVersion == 2) ? "Windows 8"
                                   : (vi.dwMinorVersion == 1) ? "Windows 7" : "Windows Vista"; break;
                    default: name = "Windows"; break;
                }
                char vbuf[64];
                snprintf(vbuf, sizeof(vbuf), "%lu.%lu.%lu",
                         (unsigned long)vi.dwMajorVersion, (unsigned long)vi.dwMinorVersion,
                         (unsigned long)vi.dwBuildNumber);
                version = vbuf;
            }
        }
    }
}

static long long getUptimeSeconds() {
    // GetTickCount64 gives milliseconds since boot (no wraparound).
    return (long long)(GetTickCount64() / 1000ULL);
}

static int getProcessCount() {
    DWORD pids[2048];
    DWORD needed = 0;
    if (!EnumProcesses(pids, sizeof(pids), &needed)) return 0;
    return (int)(needed / sizeof(DWORD));
}

SystemInfo SystemMonitor::collect() {
    SystemInfo info;
    info.computerName = getComputerName();
    getOs(info.osName, info.osVersion);
    info.architecture = getArchitecture();
    info.uptimeSeconds = getUptimeSeconds();
    info.processCount = getProcessCount();
    return info;
}

#else
// Non-Windows fallback (used only to allow a compile smoke-test on CI).
SystemInfo SystemMonitor::collect() {
    SystemInfo info;
    info.computerName = "NON-WINDOWS";
    info.osName = "Unsupported";
    info.osVersion = "0";
    info.architecture = "n/a";
    return info;
}
#endif
