// ============================================================
// LabCare Agent - Logger
// Writes timestamped lines to a log file and the console.
// Never logs secret tokens in plain text (caller must redact).
// ============================================================
#pragma once
#include <string>
#include <mutex>

class Logger {
public:
    enum Level { LVL_INFO, LVL_WARN, LVL_ERROR };

    static Logger& instance();
    void init(const std::string& path);
    void log(Level level, const std::string& message);
    void info(const std::string& m);
    void warn(const std::string& m);
    void error(const std::string& m);

private:
    std::string path_;
    bool inited_ = false;
    std::mutex mtx_;
};
