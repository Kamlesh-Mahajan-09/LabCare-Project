// ============================================================
// LabCare Agent - Main entry point (ONE SHOT per boot)
// config.json is read from the folder of LabCareAgent.exe.
// Use --force to scan again in the same boot session.
// ============================================================
#include "config_manager.h"
#include "logger.h"
#include "api_client.h"
#include "software_monitor.h"
#include "hardware_monitor.h"
#include "device_monitor.h"
#include "network_monitor.h"
#include "system_monitor.h"
#include "json_builder.h"

#include <iostream>
#include <fstream>
#include <sstream>
#include <filesystem>
#include <vector>
#include <ctime>
#include <cstdlib>

#if defined(_WIN32)
#include <windows.h>
#endif

namespace fs = std::filesystem;

// ---------- small helpers ----------
static std::string readStateValue(const std::string& stateDir, const std::string& key) {
    std::ifstream in(stateDir + "/state.json");
    std::string line;
    while (std::getline(in, line)) {
        if (line.rfind(key + "=", 0) == 0) return line.substr(key.size() + 1);
    }
    return "";
}

static void writeStateValue(const std::string& stateDir, const std::string& key, const std::string& value) {
    // state.json holds three keys: bootId, bootTime and lastStatus.
    std::string bootId = (key == "bootId") ? value : readStateValue(stateDir, "bootId");
    std::string bootTime = (key == "bootTime") ? value : readStateValue(stateDir, "bootTime");
    std::string status = (key == "lastStatus") ? value : readStateValue(stateDir, "lastStatus");
    std::ofstream out(stateDir + "/state.json", std::ios::trunc);
    out << "bootId=" << bootId << "\n";
    out << "bootTime=" << bootTime << "\n";
    out << "lastStatus=" << status << "\n";
}

// Folder that contains LabCareAgent.exe (no trailing slash).
static std::string getExeDir(const char* argv0) {
#if defined(_WIN32)
    char buf[MAX_PATH] = {0};
    GetModuleFileNameA(nullptr, buf, MAX_PATH);
    return fs::path(buf).parent_path().string();
#else
    return fs::absolute(fs::path(argv0)).parent_path().string();
#endif
}

// Relative paths from config.json are placed next to the exe.
static std::string inExeDir(const std::string& exeDir, const std::string& p) {
    if (fs::path(p).is_absolute()) return p;
    return exeDir + "/" + p;
}

// Format a time value as UTC text. std::gmtime works on MSVC, MinGW and
// Linux (the agent is single threaded, so thread safety is not a concern).
static std::string formatUtc(time_t t, const char* format) {
    const struct tm* gmt = std::gmtime(&t);
    char buf[32] = {0};
    if (gmt) std::strftime(buf, sizeof(buf), format, gmt);
    return std::string(buf);
}

// Real Windows boot time (seconds since 1970).
static time_t getBootTime() {
#if defined(_WIN32)
    return time(nullptr) - (time_t)(GetTickCount64() / 1000ULL);
#else
    return 0;
#endif
}

// Boot-session identifier (UTC "YYYY-MM-DD_HH-MM-SS"). The tick count moves
// by a second or two between runs, so a boot time within 2 minutes of the
// saved one is treated as the same boot and keeps the saved bootId.
static std::string getBootId(time_t bootT, const std::string& stateDir) {
#if defined(_WIN32)
    std::string savedId = readStateValue(stateDir, "bootId");
    long long savedT = std::atoll(readStateValue(stateDir, "bootTime").c_str());
    if (!savedId.empty() && savedT > 0 && std::llabs((long long)bootT - savedT) <= 120) return savedId;
    return formatUtc(bootT, "%Y-%m-%d_%H-%M-%S");
#else
    (void)bootT; (void)stateDir;
    return "non-windows";
#endif
}

// Build the full scan report JSON from real collected data.
static std::string buildReportJson(const std::string& reportId, const std::string& bootId,
                                   const std::string& scannedAt, const std::string& agentVersion,
                                   const SoftwareInfo& sw, const HardwareInfo& hw, const NetworkInfo& net) {
    JsonBuilder s;
    s.addDouble("cpu_usage", sw.cpuUsage);
    s.addString("cpu_model", sw.cpuModel);
    s.addInt("cpu_cores", sw.cpuCores);
    s.addInt("cpu_threads", sw.cpuThreads);
    s.addDouble("ram_total", sw.ramTotalMB);
    s.addDouble("ram_used", sw.ramUsedMB);
    s.addDouble("ram_available", sw.ramAvailableMB);
    s.addDouble("ram_usage", sw.ramUsage);
    s.addDouble("disk_total", sw.diskTotalGB);
    s.addDouble("disk_used", sw.diskUsedGB);
    s.addDouble("disk_free", sw.diskFreeGB);
    s.addDouble("disk_usage", sw.diskUsage);
    s.addString("os_name", sw.osName);
    s.addString("os_version", sw.osVersion);
    s.addString("architecture", sw.architecture);
    s.addInt("uptime_seconds", sw.uptimeSeconds);
    s.addInt("process_count", sw.processCount);

    JsonBuilder h;
    h.addString("keyboard_status", hw.keyboardStatus);
    h.addString("mouse_status", hw.mouseStatus);
    h.addInt("monitor_count", hw.monitorCount);
    h.addRaw("monitor_info", JsonBuilder::stringArray(hw.monitorInfo));
    h.addInt("usb_count", hw.usbCount);
    h.addRaw("usb_info", JsonBuilder::stringArray(hw.usbInfo));
    std::vector<std::string> devItems;
    for (const auto& d : hw.devices) {
        JsonBuilder j;
        j.addString("name", d.name);
        j.addString("type", d.type);
        j.addString("status", d.status);
        j.addString("manufacturer", d.manufacturer);
        j.addString("deviceId", d.deviceId);
        devItems.push_back(j.str());
    }
    h.addRaw("devices", JsonBuilder::array(devItems));

    JsonBuilder n;
    n.addString("adapter_name", net.adapterName);
    n.addString("connection_status", net.connectionStatus);
    n.addString("ip_address", net.ipAddress);
    n.addString("mac_address", net.macAddress);
    n.addString("link_state", net.linkState);
    n.addString("internet_status", net.internetStatus);
    n.addDoubleOrNull("latency_ms", net.latencyMs >= 0, net.latencyMs);
    n.addDoubleOrNull("packet_loss", net.packetLoss >= 0, net.packetLoss);

    JsonBuilder root;
    root.addString("reportId", reportId);
    root.addString("bootId", bootId);
    root.addString("scannedAt", scannedAt);
    root.addString("agentVersion", agentVersion);
    root.addRaw("software", s.str());
    root.addRaw("hardware", h.str());
    root.addRaw("network", n.str());
    return root.str();
}

// Current UTC time "YYYY-MM-DD HH:MM:SS" (scan occurrence time)
static std::string utcNow() {
    return formatUtc(time(nullptr), "%Y-%m-%d %H:%M:%S");
}

int main(int argc, char** argv) {
#if defined(_WIN32)
    SetConsoleOutputCP(CP_UTF8);
#endif
    std::string exeDir = getExeDir(argv[0]);
    std::string configPath = exeDir + "/config.json";
    bool force = false;
    for (int i = 1; i < argc; ++i) {
        std::string a = argv[i];
        if ((a == "-c" || a == "--config") && i + 1 < argc) configPath = argv[++i];
        else if (a == "-f" || a == "--force") force = true;
    }

    ConfigManager& cfg = ConfigManager::instance();
    if (!cfg.load(configPath)) {
        if (cfg.createTemplate(configPath)) {
            std::cout << "config.json was not found. A new one was created: " << configPath << std::endl;
            std::cout << "Open it in Notepad, set pcId and agentToken, then run the agent again." << std::endl;
        } else {
            std::cerr << "ERROR: cannot create config file: " << configPath << std::endl;
        }
        return 1;
    }

    std::string pcId = cfg.getString("pcId", "");
    std::string primary = cfg.getString("primaryServerUrl", cfg.getString("serverUrl", "http://127.0.0.1:8080"));
    std::string backup = cfg.getString("backupServerUrl", "");
    std::string token = cfg.getString("agentToken", "");
    int timeoutMs = cfg.getInt("requestTimeoutMs", 8000);
    std::string logPath = inExeDir(exeDir, cfg.getString("logFile", "logs/agent.log"));
    std::string stateDir = inExeDir(exeDir, cfg.getString("stateDir", "state"));

    Logger& log = Logger::instance();
    log.init(logPath);

    if (pcId.empty() || primary.empty() || token.empty()) {
        log.error("config.json must define pcId, primaryServerUrl (or serverUrl) and agentToken");
        return 1;
    }
    if (pcId == "ENTER_CUSTOM_PC_NAME" || token == "ENTER_YOUR_DYNAMIC_DASHBOARD_TOKEN") {
        log.error("config.json still has the template values. Set pcId and agentToken in " + configPath);
        return 1;
    }

    // Protected local state + queue folders.
    fs::create_directories(stateDir);
    fs::create_directories(stateDir + "/queue");

    log.info("LabCare Agent started (one-shot mode, version " + SystemMonitor::agentVersion() + ")");
    log.info("PC ID: " + pcId);
    log.info("Primary server: " + primary);

    ApiClient api(primary, backup, pcId, token, timeoutMs);

    time_t bootT = getBootTime();
    std::string bootId = getBootId(bootT, stateDir);
    std::string stateBootId = readStateValue(stateDir, "bootId");
    std::string stateStatus = readStateValue(stateDir, "lastStatus");
    // New boot session: remember its boot time and start with a clean status.
    if (bootId != stateBootId) {
        writeStateValue(stateDir, "bootId", bootId);
        writeStateValue(stateDir, "bootTime", std::to_string((long long)bootT));
        writeStateValue(stateDir, "lastStatus", "NONE");
        stateBootId = bootId;
        stateStatus = "NONE";
    }
    std::string reportId = pcId + "_" + bootId;
    std::string queueFile = stateDir + "/queue/" + reportId + ".json";

    // ---- STEP 1: retry any PENDING reports from previous sessions ----
    // The SAME completed report is re-sent; no new scan happens here.
    // The file list is collected first so files can be removed safely.
    std::vector<fs::path> pendingFiles;
    for (const auto& entry : fs::directory_iterator(stateDir + "/queue")) {
        if (entry.is_regular_file()) pendingFiles.push_back(entry.path());
    }
    for (const auto& pendingPath : pendingFiles) {
        std::ifstream f(pendingPath);
        std::stringstream ss; ss << f.rdbuf();
        std::string pendingBody = ss.str();
        std::string pendingId = pendingPath.stem().string();
        log.info("Retrying pending report: " + pendingId);
        ServerResponse r = api.post("/api/agent/report", pendingBody);
        if (r.ok) {
            fs::remove(pendingPath);
            if (pendingId == reportId) {
                writeStateValue(stateDir, "lastStatus", "SENT");
                stateStatus = "SENT";
            }
            log.info("Pending report delivered and removed: " + pendingId);
        } else {
            log.warn("Pending report still undelivered (" + r.error + "): " + pendingId);
        }
    }

    // ---- STEP 2: duplicate-scan guard for THIS boot session ----
    // Skip the scan only when this boot already has a SENT report, or a
    // finished report is still waiting in the queue. If the queue file is
    // gone and nothing was sent, the state is stale, so scan again.
    // --force always scans again.
    if (!force && bootId == stateBootId && (stateStatus == "SENT" || fs::exists(queueFile))) {
        log.info("A report for this boot session was already completed. No new scan (use --force to scan again).");
        return 0;
    }
    if (force && stateStatus == "SENT") {
        // The server already has the first report, so the manual one needs its own id.
        reportId += "_" + formatUtc(time(nullptr), "%H%M%S");
        queueFile = stateDir + "/queue/" + reportId + ".json";
    }

    // ---- STEP 3: ONE real scan ----
    SoftwareInfo sw;
    HardwareInfo hwi;
    NetworkInfo net;
    SoftwareMonitor sm;
    NetworkMonitor nm;
    DeviceMonitor::collect(hwi);   // keyboard/mouse/monitor/USB + CPU/Disk descriptors
    nm.collect(net);
    sm.collect(sw);

    std::string scannedAt = utcNow();
    std::string body = buildReportJson(reportId, bootId, scannedAt,
                                       SystemMonitor::agentVersion(), sw, hwi, net);

    // Save the COMPLETED report to the queue BEFORE sending, so a
    // failure or power loss can never lose it.
    {
        std::ofstream f(queueFile, std::ios::trunc);
        f << body;
    }
    log.info("Scan complete, report saved locally: " + reportId);

    // ---- STEP 4: submit ----
    ServerResponse r = api.post("/api/agent/report", body);
    if (r.ok) {
        fs::remove(queueFile);
        writeStateValue(stateDir, "lastStatus", "SENT");
        log.info("Report delivered to server: " + api.activeServer());
        return 0;
    }
    if (r.statusCode == 401 || r.statusCode == 403) {
        log.error("Authentication failed - check agentToken / PC registration. Report kept in queue.");
    } else {
        log.warn("Server unreachable. Report kept in queue and will be retried on next run: " + r.error);
    }
    writeStateValue(stateDir, "lastStatus", "PENDING");
    return 0;
}
