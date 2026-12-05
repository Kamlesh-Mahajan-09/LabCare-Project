// ============================================================
// LabCare Agent - Hardware Monitor implementation
// Keyboard/Mouse : GetRawInputDeviceList (RIM_TYPEKEYBOARD/MOUSE)
// Monitors       : EnumDisplayMonitors + GetMonitorInfo
// USB            : SetupAPI (GUID_DEVINTERFACE_USB_DEVICE)
//
// NOTE: "CONNECTED" confirms Windows recognises the device. It does
// NOT prove that every key/button physically functions.
// ============================================================
#include "hardware_monitor.h"

#if defined(_WIN32)
#include <windows.h>
#include <setupapi.h>
#include <initguid.h>
#include <usbiodef.h>
#if defined(_MSC_VER)
#pragma comment(lib, "setupapi.lib")
#pragma comment(lib, "user32.lib")
#endif

static int countRawInputDevices(DWORD type) {
    UINT numDevices = 0;
    if (GetRawInputDeviceList(nullptr, &numDevices, sizeof(RAWINPUTDEVICELIST)) != 0) return 0;
    if (numDevices == 0) return 0;
    std::vector<RAWINPUTDEVICELIST> list(numDevices);
    UINT copied = GetRawInputDeviceList(list.data(), &numDevices, sizeof(RAWINPUTDEVICELIST));
    if (copied == (UINT)-1) return 0;
    int count = 0;
    for (UINT i = 0; i < copied; ++i) {
        if (list[i].dwType == type) ++count;
    }
    return count;
}

static BOOL CALLBACK monitorEnumProc(HMONITOR hMon, HDC, LPRECT, LPARAM data) {
    auto* info = reinterpret_cast<HardwareInfo*>(data);
    info->monitorCount++;
    MONITORINFOEXA mi;
    mi.cbSize = sizeof(MONITORINFOEXA);
    if (GetMonitorInfoA(hMon, &mi)) {
        info->monitorInfo.push_back(std::string(mi.szDevice));
    } else {
        info->monitorInfo.push_back("Display");
    }
    return TRUE;
}

bool HardwareMonitor::collect(HardwareInfo& info) {
    // ---- Keyboard & Mouse (recognition/presence only) ----
    int keyboards = countRawInputDevices(RIM_TYPEKEYBOARD);
    int mice = countRawInputDevices(RIM_TYPEMOUSE);
    info.keyboardStatus = (keyboards > 0) ? "CONNECTED" : "NOT DETECTED";
    info.mouseStatus = (mice > 0) ? "CONNECTED" : "NOT DETECTED";
    if (GetSystemMetrics(SM_MOUSEPRESENT) == 0 && info.mouseStatus == "CONNECTED") {
        // Windows reports no pointing device present
        info.mouseStatus = "NOT DETECTED";
    }

    info.devices.push_back({"Keyboard", "KEYBOARD", info.keyboardStatus, "", ""});
    info.devices.push_back({"Mouse / Pointing Device", "MOUSE", info.mouseStatus, "", ""});

    // ---- Monitors ----
    info.monitorCount = 0;
    EnumDisplayMonitors(nullptr, nullptr, monitorEnumProc, reinterpret_cast<LPARAM>(&info));
    for (size_t i = 0; i < info.monitorInfo.size(); ++i) {
        info.devices.push_back({info.monitorInfo[i], "MONITOR",
                                "CONNECTED", "", ""});
    }

    // ---- USB devices (enumerate currently present) ----
    HDEVINFO hDev = SetupDiGetClassDevsA(&GUID_DEVINTERFACE_USB_DEVICE, nullptr, nullptr,
                                         DIGCF_PRESENT | DIGCF_DEVICEINTERFACE);
    if (hDev != INVALID_HANDLE_VALUE) {
        SP_DEVINFO_DATA devData;
        devData.cbSize = sizeof(SP_DEVINFO_DATA);
        for (DWORD i = 0; SetupDiEnumDeviceInfo(hDev, i, &devData); ++i) {
            char desc[256] = {0};
            if (SetupDiGetDeviceRegistryPropertyA(hDev, &devData, SPDRP_DEVICEDESC,
                    nullptr, (PBYTE)desc, sizeof(desc), nullptr)) {
                info.usbInfo.push_back(std::string(desc));
                info.devices.push_back({std::string(desc), "USB", "CONNECTED", "", ""});
            }
        }
        SetupDiDestroyDeviceInfoList(hDev);
    }
    info.usbCount = (int)info.usbInfo.size();
    return true;
}

#else
bool HardwareMonitor::collect(HardwareInfo& info) { (void)info; return false; }
#endif
