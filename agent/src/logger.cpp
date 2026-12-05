// ============================================================
// LabCare Agent - Logger implementation
// ============================================================
#include "logger.h"
#include <fstream>
#include <iostream>
#include <ctime>

Logger& Logger::instance() {
    static Logger inst;
    return inst;
}

void Logger::init(const std::string& path) {
    std::lock_guard<std::mutex> lock(mtx_);
    path_ = path;
    inited_ = true;
}

static std::string nowStamp() {
    std::time_t t = std::time(nullptr);
    // The agent is single threaded, so std::localtime is safe here and
    // works the same on MSVC, MinGW and Linux.
    const std::tm* tmPtr = std::localtime(&t);
    char buf[32] = {0};
    if (tmPtr) std::strftime(buf, sizeof(buf), "%Y-%m-%d %H:%M:%S", tmPtr);
    return std::string(buf);
}

void Logger::log(Level level, const std::string& message) {
    const char* tag = "INFO";
    if (level == LVL_WARN) tag = "WARN";
    else if (level == LVL_ERROR) tag = "ERROR";

    std::string line = "[" + nowStamp() + "] [" + std::string(tag) + "] " + message;

    std::lock_guard<std::mutex> lock(mtx_);
    std::cout << line << std::endl;
    if (inited_) {
        std::ofstream out(path_, std::ios::app);
        if (out.is_open()) out << line << "\n";
    }
}

void Logger::info(const std::string& m)  { log(LVL_INFO, m); }
void Logger::warn(const std::string& m)  { log(LVL_WARN, m); }
void Logger::error(const std::string& m) { log(LVL_ERROR, m); }
