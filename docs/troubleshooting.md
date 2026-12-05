# LabCare - Troubleshooting

## Server
| Symptom | Cause | Fix |
|---------|-------|-----|
| `Cannot reach the LabCare server` in the browser | Server not running | `cd backend && npm start` |
| Other PCs cannot connect | Bound to localhost or firewall | Ensure `HOST=0.0.0.0` and add the firewall rule |
| Port 8080 in use | Another app uses it | Change `PORT` in `.env` |
| `Database unavailable` | `better-sqlite3` failed to build | `npm rebuild better-sqlite3`, reinstall Node 18+ |
| Login always fails | Wrong password / disabled user | Reset via `node database/init.js` on an empty DB, or reset password in Users |
| Blank audit/backup list after restore | DB replaced while server running | Restart the server |

## Agent
| Symptom | Cause | Fix |
|---------|-------|-----|
| `cannot open config file` | Wrong path | Pass `-c <path>` or run from the agent folder |
| `Unknown PC - register it first` | `pcId` not registered | Register the PC in the dashboard |
| `Invalid agent token` | Token mismatch | Re-register the PC and update `config.json` |
| `Agent or PC is deactivated` | PC deactivated | Reactivate or re-register |
| Health upload fails, samples buffered | Server unreachable | Check LAN/firewall; buffered samples resend automatically |
| CPU shows 0% | First PDH sample | Normal for one interval; fills on the next |
| Device shows NOT DETECTED | Windows does not recognise it | Check the physical connection in Device Manager |
| Logs show nothing | Log path missing | Create `agent\logs\` or set `logFile` to a writable path |

## Dashboard
| Symptom | Cause | Fix |
|---------|-------|-----|
| TOTAL COMPUTERS = 0 | No agents connected yet | This is correct — start an agent |
| A PC shows REGISTERED | Agent never connected | Start the agent on that PC |
| PC flips OFFLINE repeatedly | Wi-Fi drops / agent crashes | Check `offline_timeout_seconds` and network stability |
| Chart is empty | No stored samples yet | Wait for a few samples |

## Build errors
| Error | Fix |
|-------|-----|
| `pdh.lib` not found (MinGW) | Ensure the MinGW-w64 sysroot includes `libpdh.a`; else build with MSVC |
| `usbiodef.h` not found | Use the Windows SDK 10 SDK; include its `um` folder |
| Linker: unresolved `IcmpSendEcho` | Add `-liphlpapi` (already in Makefile/CMake) |
| CMake cannot find compiler | Install VS Build Tools or MinGW-w64 and reopen the terminal |

## Data integrity reminders
- The system never fabricates values. If a field is empty, the agent has not sent it.
- Faults are de-duplicated; seeing one OPEN row while a condition persists is correct.
- Backups are stored outside the web folders and are not publicly downloadable.
