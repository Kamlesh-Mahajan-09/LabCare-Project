// ============================================================
// LabCare Agent - Device Monitor implementation
// ============================================================
#include "device_monitor.h"
#include "software_monitor.h"

bool DeviceMonitor::collect(HardwareInfo& info) {
    HardwareMonitor hw;
    if (!hw.collect(info)) return false;

    // Append hardware descriptors derived from real system values.
    SoftwareInfo sw;
    SoftwareMonitor sm;
    if (sm.collect(sw)) {
        DeviceInfo cpu;
        cpu.name = sw.cpuModel.empty() ? "CPU" : sw.cpuModel;
        cpu.type = "CPU";
        cpu.status = "CONNECTED";
        DeviceInfo disk;
        disk.name = "System Disk";
        disk.type = "DISK";
        disk.status = "CONNECTED";
        info.devices.push_back(cpu);
        info.devices.push_back(disk);
    }
    return true;
}
