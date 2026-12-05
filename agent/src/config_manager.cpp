// ============================================================
// LabCare Agent - Configuration manager
// Reads a flat config.json (no external JSON library required).
// If config.json is missing, createTemplate() writes an editable one.
// ============================================================
#include "config_manager.h"
#include <fstream>
#include <sstream>

ConfigManager& ConfigManager::instance() {
    static ConfigManager inst;
    return inst;
}

bool ConfigManager::load(const std::string& path) {
    std::ifstream in(path);
    if (!in) return false;
    loaded_ = true;
    std::string line;
    while (std::getline(in, line)) {
        // Notepad can save a UTF-8 BOM at the start of the file
        if (line.compare(0, 3, "\xEF\xBB\xBF") == 0) line = line.substr(3);
        // Strip whitespace
        size_t start = line.find_first_not_of(" \t\r\n");
        if (start == std::string::npos) continue;
        size_t end = line.find_last_not_of(" \t\r\n");
        line = line.substr(start, end - start + 1);
        if (line.empty() || line[0] == '{' || line[0] == '}' || line[0] == '#') continue;
        size_t colon = line.find(':');
        if (colon == std::string::npos) continue;
        std::string key = line.substr(0, colon);
        std::string val = line.substr(colon + 1);
        // Trim key
        size_t ks = key.find_first_not_of(" \t\"");
        size_t ke = key.find_last_not_of(" \t\"");
        if (ks == std::string::npos) continue;
        key = key.substr(ks, ke - ks + 1);
        // Trim value and remove quotes and trailing comma
        size_t vs = val.find_first_not_of(" \t\"");
        size_t ve = val.find_last_not_of(" \t\",");
        // An empty value such as "" leaves nothing between the quotes.
        if (vs == std::string::npos || ve == std::string::npos || ve < vs) val = "";
        else val = val.substr(vs, ve - vs + 1);
        values_[key] = val;
    }
    return true;
}

// Writes a blank config.json so it can be edited in Notepad.
bool ConfigManager::createTemplate(const std::string& path) {
    std::ofstream out(path, std::ios::trunc);
    if (!out) return false;
    out << "{\n";
    out << "  \"pcId\": \"ENTER_CUSTOM_PC_NAME\",\n";
    out << "  \"primaryServerUrl\": \"http://127.0.0.1:8080\",\n";
    out << "  \"agentToken\": \"ENTER_YOUR_DYNAMIC_DASHBOARD_TOKEN\"\n";
    out << "}\n";
    return true;
}

std::string ConfigManager::getString(const std::string& key, const std::string& defaultValue) const {
    auto it = values_.find(key);
    return (it != values_.end()) ? it->second : defaultValue;
}

int ConfigManager::getInt(const std::string& key, int defaultValue) const {
    auto it = values_.find(key);
    if (it == values_.end()) return defaultValue;
    try { return std::stoi(it->second); } catch (...) { return defaultValue; }
}

bool ConfigManager::has(const std::string& key) const {
    return values_.find(key) != values_.end();
}
