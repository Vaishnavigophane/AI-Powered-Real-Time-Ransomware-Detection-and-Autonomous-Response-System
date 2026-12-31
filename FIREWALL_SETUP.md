# Sentra AI — Windows Defender Firewall Setup

## Modes
### Mode A: Safe Simulation (Default)
```env
FIREWALL_SIMULATION=true
FIREWALL_ENABLE_REAL=false
```
- Never modifies host Windows Defender Firewall rules.
- Persists rules, blocks, TTL expirations, rollbacks, and events in MongoDB.

### Mode B: Live Windows Defender Firewall (`netsh advfirewall`)
Requires:
1. Windows 10/11 running **as Administrator**.
2. `backend/.env` updated using `enable-live-firewall.ps1`:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\enable-live-firewall.ps1
   ```
3. Explicit confirmation phrase on every mutating rule action:
   ```text
   APPLY WINDOWS FIREWALL RULE
   ```

## Built-in Safety Protections
- **Loopback Guard:** Blocks against `127.0.0.1`, `::1`, or `localhost` are always rejected with HTTP `403`.
- **Readback Verification:** Live `netsh advfirewall firewall add rule` is verified via `netsh advfirewall firewall show rule name=...`.
- **TTL Expiration:** Temporary rules (`ttlSeconds`) are automatically removed by a 30-second background job.
- **Emergency Rollback:** `POST /api/firewall/emergency-rollback` disables all active Sentra-created rules (`SentraBlock_*` / `SentraAllow_*`).
