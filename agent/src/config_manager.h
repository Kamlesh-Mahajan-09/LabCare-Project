// ============================================================
// LabCare Agent - Configuration manager
// Reads a flat config.json (no external JSON library required).
// ============================================================
#pragma once
#include <string>
#include <map>

class ConfigManager {
public:
    static ConfigManager& instance();

    bool load(const std::string& path);
    bool createTemplate(const std::string& path);
    bool loaded() const { return loaded_; }

    std::string getString(const std::string& key, const std::string& defaultValue = "") const;
    int getInt(const std::string& key, int defaultValue = 0) const;
    bool has(const std::string& key) const;

private:
    std::map<std::string, std::string> values_;
    bool loaded_ = false;
};
