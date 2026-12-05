// ============================================================
// LabCare Agent - Network Monitor
// Adapter presence / connection status, IP, MAC, link state,
// internet reachability and lightweight latency + packet-loss.
// Distinguishes: ADAPTER PRESENT / NETWORK CONNECTED / INTERNET ACCESSIBLE.
// ============================================================
#pragma once
#include <string>

struct NetworkInfo {
    std::string adapterName;
    std::string connectionStatus;   // CONNECTED | DISCONNECTED
    std::string ipAddress;
    std::string macAddress;
    std::string linkState;          // UP | DOWN
    std::string internetStatus;     // INTERNET ACCESSIBLE | NO INTERNET
    double latencyMs = -1;          // -1 => unknown
    double packetLoss = -1;         // -1 => unknown
};

class NetworkMonitor {
public:
    bool collect(NetworkInfo& info);
};
