// ============================================================
// LabCare Agent - Device Monitor
// High-level device summary built on top of HardwareMonitor,
// plus CPU/RAM/Disk descriptors. Kept separate so device listing
// logic is reusable.
// ============================================================
#pragma once
#include "hardware_monitor.h"
#include <vector>
#include <string>

class DeviceMonitor {
public:
    // Fills the HardwareInfo with keyboard/mouse/monitor/USB data and
    // appends descriptive CPU / RAM / Disk entries.
    static bool collect(HardwareInfo& info);
};
