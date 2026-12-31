# SentraSafeSimulator

Safe, lightweight Windows ransomware-behaviour simulator for **Sentra AI** final-year B.Tech demonstration.

## Safety Guarantees
- Confines all synthetic file operations strictly inside `Sentra_Test_Sandbox`.
- Uses harmless synthetic text/SHA-256 byte buffers (no real encryption or destruction).
- Uses RFC 5737 test-net IP indicators (no external network connections or real C2).
- Never terminates or modifies real processes or personal documents.

## Run from Python
```powershell
python safe_ransomware_simulator.py --backend http://127.0.0.1:3000
```

## Headless Auto-Demo Mode
```powershell
python safe_ransomware_simulator.py --backend http://127.0.0.1:3000 --auto-demo --files 6
```

## Build Windows Executable (`SentraSafeSimulator.exe`)
```powershell
.\build.bat
```
Output executable: `simulator\dist\SentraSafeSimulator.exe`
