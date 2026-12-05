# ============================================================
# LabCare Agent - CMake build file
# Builds the C++ agent with MSVC, MinGW-w64, or a plain Linux
# compiler (Linux only builds a stub for a compile check).
# ============================================================
cmake_minimum_required(VERSION 3.15)
project(LabCareAgent CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Release)
endif()

file(GLOB AGENT_SOURCES "${CMAKE_CURRENT_SOURCE_DIR}/src/*.cpp")

add_executable(LabCareAgent ${AGENT_SOURCES})

if(WIN32)
  # Target Windows 7 or newer and keep min/max macros out of the way.
  target_compile_definitions(LabCareAgent PRIVATE _WIN32_WINNT=0x0601 NOMINMAX)

  # Windows system libraries used by the agent:
  #   winhttp  - send reports to the server
  #   pdh      - CPU usage counter
  #   iphlpapi - network adapter info and ICMP ping
  #   ws2_32   - sockets (inet_pton, WSAStartup)
  #   setupapi - USB device list
  #   psapi    - process count
  #   user32   - keyboard, mouse and monitor detection
  #   advapi32 - registry (CPU model name)
  target_link_libraries(LabCareAgent PRIVATE
    winhttp pdh iphlpapi ws2_32 setupapi psapi user32 advapi32)

  if(MSVC)
    target_compile_options(LabCareAgent PRIVATE /W3 /EHsc)
    # Static runtime so lab PCs do not need the Visual C++ redistributable.
    set_property(TARGET LabCareAgent PROPERTY
      MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
  else()
    target_compile_options(LabCareAgent PRIVATE -Wall -Wextra)
    target_link_options(LabCareAgent PRIVATE -static -static-libgcc -static-libstdc++)
  endif()
else()
  target_compile_options(LabCareAgent PRIVATE -Wall -Wextra)
endif()

# Copy the example config next to the binary for local testing.
add_custom_command(TARGET LabCareAgent POST_BUILD
  COMMAND ${CMAKE_COMMAND} -E make_directory ${CMAKE_BINARY_DIR}/config
  COMMAND ${CMAKE_COMMAND} -E copy_if_different
          ${CMAKE_CURRENT_SOURCE_DIR}/config/config.example.json
          ${CMAKE_BINARY_DIR}/config/config.json
)

install(TARGETS LabCareAgent RUNTIME DESTINATION bin)
