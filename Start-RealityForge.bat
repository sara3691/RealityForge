@echo off
setlocal
cd /d "%~dp0"
if exist ".venv\Scripts\python.exe" (
  ".venv\Scripts\python.exe" server.py --open
) else (
  python server.py --open
)
if errorlevel 1 (
  echo Install Python 3.10 or newer, or open RealityForge.html for the offline editor.
  pause
)
