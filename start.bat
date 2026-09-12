@echo off
echo ============================================
echo  RansomShield - AI Ransomware Detection
echo  Starting all services...
echo ============================================

:: Start AI Engine
echo [1/3] Starting Python AI Engine on port 8000...
start "AI Engine" cmd /k "cd /d %~dp0ai-engine && python main.py"
timeout /t 3 /nobreak >nul

:: Start Backend
echo [2/3] Starting NestJS Backend on port 3001...
start "Backend" cmd /k "cd /d %~dp0backend && npm run start:dev"
timeout /t 3 /nobreak >nul

:: Start Frontend
echo [3/3] Starting React Frontend on port 3000...
start "Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"
timeout /t 3 /nobreak >nul

echo.
echo ============================================
echo  All services started!
echo  Frontend: http://localhost:3000
echo  Backend:  http://localhost:3001/api
echo  AI Engine: http://localhost:8000
echo ============================================
echo.
echo Press any key to open the dashboard...
pause >nul
start http://localhost:3000
