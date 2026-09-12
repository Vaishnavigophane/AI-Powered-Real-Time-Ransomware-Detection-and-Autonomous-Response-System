@echo off
echo ============================================
echo  RansomShield - First-Time Setup
echo ============================================

echo [1/4] Installing Python dependencies for AI Engine...
cd /d %~dp0ai-engine
pip install -r requirements.txt
if errorlevel 1 (
    echo ERROR: pip install failed. Make sure Python 3.10+ is installed.
    pause
    exit /b 1
)

echo [2/4] Training initial ML model with synthetic data...
python train_model.py

echo [3/4] Installing Backend dependencies...
cd /d %~dp0backend
npm install
if errorlevel 1 (
    echo ERROR: npm install failed for backend.
    pause
    exit /b 1
)

echo [4/4] Installing Frontend dependencies...
cd /d %~dp0frontend
npm install
if errorlevel 1 (
    echo ERROR: npm install failed for frontend.
    pause
    exit /b 1
)

cd /d %~dp0
echo.
echo ============================================
echo  Setup complete!
echo  Optional: Install Ollama for LLM assistant
echo    https://ollama.com
echo    then run: ollama pull llama3.1
echo.
echo  Run start.bat to launch all services.
echo ============================================
pause
