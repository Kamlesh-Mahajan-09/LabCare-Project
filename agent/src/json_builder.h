// ============================================================
// LabCare Agent - JSON builder helper
// Small, dependency-free JSON string builder used by the agent.
// ============================================================
#pragma once
#include <string>
#include <sstream>
#include <vector>

class JsonBuilder {
public:
    JsonBuilder() { ss_ << "{"; first_ = true; }

    void addString(const std::string& key, const std::string& value) {
        sep();
        ss_ << "\"" << escape(key) << "\":\"" << escape(value) << "\"";
    }
    void addRaw(const std::string& key, const std::string& rawJson) {
        sep();
        ss_ << "\"" << escape(key) << "\":" << rawJson;
    }
    void addInt(const std::string& key, long long value) {
        sep();
        ss_ << "\"" << escape(key) << "\":" << value;
    }
    void addDouble(const std::string& key, double value) {
        sep();
        std::ostringstream o;
        o.precision(2); o << std::fixed << value;
        ss_ << "\"" << escape(key) << "\":" << o.str();
    }
    // value may be null
    void addDoubleOrNull(const std::string& key, bool present, double value) {
        if (!present) { addRaw(key, "null"); return; }
        addDouble(key, value);
    }
    void addIntOrNull(const std::string& key, bool present, long long value) {
        if (!present) { addRaw(key, "null"); return; }
        addInt(key, value);
    }
    std::string str() const { return ss_.str() + "}"; }

    static std::string escape(const std::string& in) {
        std::string out;
        for (char c : in) {
            switch (c) {
                case '"':  out += "\\\""; break;
                case '\\': out += "\\\\"; break;
                case '\n': out += "\\n";  break;
                case '\r': out += "\\r";  break;
                case '\t': out += "\\t";  break;
                default:
                    if ((unsigned char)c < 0x20) { out += ' '; }
                    else out += c;
            }
        }
        return out;
    }

    // Build a JSON array from a vector of raw object strings.
    static std::string array(const std::vector<std::string>& items) {
        std::string s = "[";
        for (size_t i = 0; i < items.size(); ++i) { if (i) s += ","; s += items[i]; }
        return s + "]";
    }
    static std::string stringArray(const std::vector<std::string>& items) {
        std::string s = "[";
        for (size_t i = 0; i < items.size(); ++i) {
            if (i) s += ",";
            s += "\"" + escape(items[i]) + "\"";
        }
        return s + "]";
    }
private:
    std::ostringstream ss_;
    bool first_;
    void sep() { if (!first_) ss_ << ","; first_ = false; }
};
