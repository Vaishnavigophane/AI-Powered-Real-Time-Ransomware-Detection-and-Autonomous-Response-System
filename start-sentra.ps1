$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$EnvFile = Join-Path $ProjectRoot "backend\.env"

# Resolve executables dynamically (with environment-variable overrides)
$NodeExe = if ($env:NODE_EXE) { $env:NODE_EXE } elseif (Get-Command node -ErrorAction SilentlyContinue) { (Get-Command node).Source } elseif (Test-Path "C:\Program Files\nodejs\node.exe") { "C:\Program Files\nodejs\node.exe" } else { throw "node.exe not found. Install Node.js LTS or set NODE_EXE." }
$NpmCmd = if ($env:NPM_CMD) { $env:NPM_CMD } elseif (Test-Path "C:\Program Files\nodejs\npm.cmd") { "C:\Program Files\nodejs\npm.cmd" } elseif (Get-Command npm.cmd -ErrorAction SilentlyContinue) { (Get-Command npm.cmd).Source } else { throw "npm.cmd not found." }
$VenvPython = Join-Path $ProjectRoot "ai-engine\.venv\Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    if (Get-Command python -ErrorAction SilentlyContinue) {
        $VenvPython = (Get-Command python).Source
    } else {
        throw "Python executable not found. Create ai-engine\.venv or install Python."
    }
}

$MongodExe = if ($env:MONGOD_EXE) { $env:MONGOD_EXE } elseif (Get-Command mongod -ErrorAction SilentlyContinue) { (Get-Command mongod).Source } else {
    $portable = Join-Path (Split-Path -Parent $ProjectRoot) "mongodb7\mongodb-win32-x86_64-windows-7.0.16\bin\mongod.exe"
    if (Test-Path $portable) { $portable } else { $null }
}
$MongoData = if ($env:MONGO_DATA_DIR) { $env:MONGO_DATA_DIR } else { Join-Path (Split-Path -Parent $ProjectRoot) "sentra-mongo7-data" }

if (-not (Test-Path $EnvFile)) {
    throw "Missing backend\.env. Copy backend\.env.example to backend\.env first."
}

$TokLine = Get-Content $EnvFile | Where-Object { $_ -like "AGENT_API_TOKEN=*" } | Select-Object -First 1
if (-not $TokLine) {
    throw "AGENT_API_TOKEN not found in backend\.env"
}
$AgentToken = $TokLine.Substring("AGENT_API_TOKEN=".Length).Trim()

$BackendHost = if ($env:BACKEND_HOST) { $env:BACKEND_HOST } else { "127.0.0.1" }
$BackendPort = if ($env:BACKEND_PORT) { $env:BACKEND_PORT } else { "3000" }
$AiPort = if ($env:AI_ENGINE_PORT) { $env:AI_ENGINE_PORT } else { "8000" }
$FrontendPort = if ($env:FRONTEND_PORT) { $env:FRONTEND_PORT } else { "4173" }

if ($MongodExe) {
    New-Item -ItemType Directory -Force -Path $MongoData | Out-Null
    Write-Host "[1/5] Starting MongoDB ($MongodExe)..." -ForegroundColor Cyan
    Start-Process -FilePath $MongodExe -ArgumentList "--dbpath `"$MongoData`" --port 27017 --bind_ip 127.0.0.1" -WindowStyle Minimized
    Start-Sleep -Seconds 2
} else {
    Write-Host "[1/5] Skipping local mongod launch (not found; assuming external/Atlas MONGODB_URI)." -ForegroundColor Yellow
}

Write-Host "[2/5] Starting Python AI Engine (port $AiPort)..." -ForegroundColor Cyan
if (-not $env:OLLAMA_URL) { $env:OLLAMA_URL = "http://127.0.0.1:11434" }
Start-Process -FilePath $VenvPython -ArgumentList "-m uvicorn app.main:app --host $BackendHost --port $AiPort" -WorkingDirectory (Join-Path $ProjectRoot "ai-engine") -WindowStyle Minimized

Start-Sleep -Seconds 2
Write-Host "[3/5] Starting NestJS Backend (port $BackendPort)..." -ForegroundColor Cyan
Start-Process -FilePath $NodeExe -ArgumentList "dist/main.js" -WorkingDirectory (Join-Path $ProjectRoot "backend") -WindowStyle Minimized

Start-Sleep -Seconds 2
Write-Host "[4/5] Starting React + MUI Frontend (port $FrontendPort)..." -ForegroundColor Cyan
Start-Process -FilePath $NpmCmd -ArgumentList "run preview -- --host $BackendHost --port $FrontendPort" -WorkingDirectory $ProjectRoot -WindowStyle Minimized

Start-Sleep -Seconds 3
Write-Host "[5/5] Starting Live Windows Endpoint Agent..." -ForegroundColor Cyan
$env:SENTRA_AGENT_TOKEN = $AgentToken
Start-Process -FilePath $VenvPython -ArgumentList "`"$ProjectRoot\endpoint-agent\agent.py`" --backend http://${BackendHost}:${BackendPort}" -WorkingDirectory $ProjectRoot -WindowStyle Minimized

Write-Host ""
Write-Host "Sentra Security AI is starting!" -ForegroundColor Green
Write-Host "  Frontend:  http://${BackendHost}:${FrontendPort}/"
Write-Host "  Backend:   http://${BackendHost}:${BackendPort}/api/docs"
Write-Host "  AI Engine: http://${BackendHost}:${AiPort}/docs"
