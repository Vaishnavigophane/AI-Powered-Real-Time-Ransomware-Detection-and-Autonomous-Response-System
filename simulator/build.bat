@echo off
echo Building SentraSafeSimulator.exe with PyInstaller...
set VENV_PY=%~dp0..\ai-engine\.venv\Scripts\python.exe
if exist "%VENV_PY%" (
  set PY_EXE=%VENV_PY%
) else (
  set PY_EXE=python
)
for /f "delims=" %%i in ('"%PY_EXE%" -c "import sys; print(sys.base_prefix)"') do set PY_BASE=%%i
set TCL_LIBRARY=%PY_BASE%\tcl\tcl8.6
set TK_LIBRARY=%PY_BASE%\tcl\tk8.6
"%PY_EXE%" -m PyInstaller --clean --onefile --noconsole --name SentraSafeSimulator --collect-all tkinter "%~dp0safe_ransomware_simulator.py"
echo Done! Output: dist\SentraSafeSimulator.exe
