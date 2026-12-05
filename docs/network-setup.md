# LabCare - Network Setup

## Topology
```
        LAN / Wi-Fi switch / router
   ┌──────────┬──────────┬──────────┐
 PC-01      PC-02      PC-03     SERVER (static IP 192.168.1.100:8080)
 agent      agent      agent
```
All agents initiate **outbound** HTTP connections to the server. No internet access
is required between the PCs and the server.

## 1. Find the server LAN IP
```bat
ipconfig
```
Use the IPv4 address on the lab adapter, e.g. `192.168.1.100`. Prefer a **static IP**
or a DHCP reservation so agents always find it.

## 2. Point agents at the server
In each `config.json`:
```json
"primaryServerUrl": "http://192.168.1.100:8080"
```
This is never hardcoded in source.

## 3. Verify reachability (from an agent PC)
```bat
ping 192.168.1.100
curl http://192.168.1.100:8080/api/ping
```
Expected: `{"ok":true,"service":"LabCare", ...}`.

## 4. Firewall (server only)
```bat
netsh advfirewall firewall add rule name="LabCare Backend" dir=in action=allow protocol=TCP localport=8080
```

## 5. Multiple subnets / VLANs
If agents are on a different subnet, allow TCP 8080 through the router between the
subnets, and use the server's routable IP in `primaryServerUrl`.

## 6. Primary + Backup servers
Run a second server on another PC (same steps, different LAN IP). Point agents at both:
```json
"primaryServerUrl": "http://192.168.1.100:8080",
"backupServerUrl":  "http://192.168.1.101:8080"
```
If the primary times out, agents automatically fail over. The dashboard status strip
reports server/database/agent state. No fake status is ever shown.

## 7. Wi-Fi considerations
- Prefer a stable access point with a strong signal per lab.
- Disable client isolation on the AP so agents can reach the server.
- Reserve the server's IP so it does not change after a reboot.
