// ============================================================
// LabCare Agent - Hardware Monitor
// Reports device recognition: CPU, RAM, disk, keyboard, mouse,
// monitor(s) and USB devices. Uses real Windows APIs only.
// ============================================================
#pragma once
#include <string>
#include <vector>

struct DeviceInfo {
    std::string name;
    std::string type;         // KEYBOARD | MOUSE | MONITOR | USB | CPU | DISK ...
    std::string status;       // CONNECTED | NOT DETECTED
    std::string manufacturer;
    std::string deviceId;
};

struct HardwareInfo {
    std::string keyboardStatus;   // CONNECTED | NOT DETECTED
    std::string mouseStatus;
    int monitorCount = 0;
    std::vector<std::string> monitorInfo;
    int usbCount = 0;
    std::vector<std::string> usbInfo;
    std::vector<DeviceInfo> devices;
};

class HardwareMonitor {
public:
    bool collect(HardwareInfo& info);
};
