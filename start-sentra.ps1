$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$EnvFile = Join-Path $ProjectRoot "backend\.env"
$NodeExe = "C:\Program Files\nodejs\node.exe"
$NpmCmd = "C:\Program Files\nodejs\npm.cmd"
$VenvPython = Join-Path $ProjectRoot "ai-engine\.venv\Scripts\python.exe"
$MongodExe = "C:\Users\admin\.gemini\antigravity\scratch\mongodb7\mongodb-win32-x86_64-windows-7.0.16\bin\mongod.exe"
$MongoData = "C:\Users\admin\.gemini\antigravity\scratch\sentra-mongo7-data"

if (-not (Test-Path $EnvFile)) {
    throw "Missing backend\.env. Copy backend\.env.example to backend\.env first."
}

$TokLine = Get-Content $EnvFile | Where-Object { $_ -like "AGENT_API_TOKEN=*" } | Select-Object -First 1
if (-not $TokLine) {
    throw "AGENT_API_TOKEN not found in backend\.env"
}
$AgentToken = $TokLine.Substring("AGENT_API_TOKEN=".Length).Trim()

Write-Host "[1/5] Starting MongoDB 7..." -ForegroundColor Cyan
Start-Process -FilePath $MongodExe -ArgumentList "--dbpath `"$MongoData`" --port 27017 --bind_ip 127.0.0.1" -WindowStyle Minimized

Start-Sleep -Seconds 2
Write-Host "[2/5] Starting Python AI Engine (port 8000)..." -ForegroundColor Cyan
$env:OLLAMA_URL = "http://127.0.0.1:11434"
Start-Process -FilePath $VenvPython -ArgumentList "-m uvicorn app.main:app --host 127.0.0.1 --port 8000" -WorkingDirectory (Join-Path $ProjectRoot "ai-engine") -WindowStyle Minimized

Start-Sleep -Seconds 2
Write-Host "[3/5] Starting NestJS Backend (port 3000)..." -ForegroundColor Cyan
Start-Process -FilePath $NodeExe -ArgumentList "dist/main.js" -WorkingDirectory (Join-Path $ProjectRoot "backend") -WindowStyle Minimized

Start-Sleep -Seconds 2
Write-Host "[4/5] Starting React + MUI Frontend (port 4173)..." -ForegroundColor Cyan
Start-Process -FilePath $NpmCmd -ArgumentList "run preview -- --host 127.0.0.1 --port 4173" -WorkingDirectory $ProjectRoot -WindowStyle Minimized

Start-Sleep -Seconds 3
Write-Host "[5/5] Starting Live Windows Endpoint Agent..." -ForegroundColor Cyan
$env:SENTRA_AGENT_TOKEN = $AgentToken
Start-Process -FilePath $VenvPython -ArgumentList "`"$ProjectRoot\endpoint-agent\agent.py`" --backend http://127.0.0.1:3000" -WorkingDirectory $ProjectRoot -WindowStyle Minimized

Write-Host ""
Write-Host "Sentra Security AI is starting!" -ForegroundColor Green
Write-Host "  Frontend:  http://127.0.0.1:4173/"
Write-Host "  Backend:   http://127.0.0.1:3000/api/docs"
Write-Host "  AI Engine: http://127.0.0.1:8000/docs"
