# ============================================================
# LabCare Agent - Makefile
# Windows (MinGW-w64):  mingw32-make        -> LabCareAgent.exe
# Linux (compile check): make               -> LabCareAgent (stub)
# Clean:                 mingw32-make clean   or   make clean
# ============================================================
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra

SRC := $(wildcard src/*.cpp)
OBJ := $(SRC:.cpp=.o)

ifeq ($(OS),Windows_NT)
  BIN       := LabCareAgent.exe
  CXXFLAGS  += -D_WIN32_WINNT=0x0601 -DNOMINMAX
  LDFLAGS   := -static -static-libgcc -static-libstdc++
  LDLIBS    := -lwinhttp -lpdh -liphlpapi -lws2_32 -lsetupapi -lpsapi -luser32 -ladvapi32
  CLEAN_CMD := del /Q src\*.o LabCareAgent.exe 2>nul
else
  BIN       := LabCareAgent
  LDFLAGS   :=
  LDLIBS    :=
  CLEAN_CMD := rm -f src/*.o LabCareAgent
endif

all: $(BIN)

$(BIN): $(OBJ)
	$(CXX) $(CXXFLAGS) $(LDFLAGS) -o $@ $(OBJ) $(LDLIBS)

%.o: %.cpp
	$(CXX) $(CXXFLAGS) -c $< -o $@

clean:
	$(CLEAN_CMD)

.PHONY: all clean
