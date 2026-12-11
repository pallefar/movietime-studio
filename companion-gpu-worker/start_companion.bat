@echo off
setlocal enabledelayedexpansion
title MovieTime GPU Companion v1.6.0 (Windows RTX 3090)
cd /d "%~dp0"

echo ============================================================
echo   MovieTime Studio - Windows RTX 3090 GPU Companion v1.6.0
echo   Auto-detecting Python 3.10+ and opening live Dashboard UI
echo ============================================================
echo.

set "PY_CMD="

REM 1. Prefer official Windows Python Launcher (avoids fake Microsoft Store stub!)
py -3 -c "import sys; assert sys.version_info >= (3,10)" >nul 2>nul
if !errorlevel! EQU 0 (
  set "PY_CMD=py -3"
  goto :found_py
)

REM 2. Check standard python on PATH (verifying it's real Python 3.10+, not MS Store stub)
python -c "import sys; assert sys.version_info >= (3,10)" >nul 2>nul
if !errorlevel! EQU 0 (
  set "PY_CMD=python"
  goto :found_py
)

REM 3. Check common per-user Python install paths directly
for %%P in (
  "%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
  "%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
  "%LOCALAPPDATA%\Programs\Python\Python310\python.exe"
  "C:\Python312\python.exe"
  "C:\Python311\python.exe"
) do (
  if exist %%P (
    %%P -c "import sys; assert sys.version_info >= (3,10)" >nul 2>nul
    if !errorlevel! EQU 0 (
      set "PY_CMD=%%~P"
      goto :found_py
    )
  )
)

echo [INFO] Python 3.10+ not found. Attempting automatic install via winget...
winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements
if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" (
  set "PY_CMD=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
  goto :found_py
)

echo.
echo [ERROR] Please install Python 3.11 or 3.12 from https://www.python.org/downloads/windows/
echo         IMPORTANT: Check "Add python.exe to PATH" during install, then double-click again.
echo.
pause
exit /b 1

:found_py
echo [OK] Using Python: !PY_CMD!
!PY_CMD! --version
echo.
echo Launching Companion UI (auto-opens your browser once ready)...
!PY_CMD! companion_launcher.py
if !errorlevel! NEQ 0 (
  echo.
  echo [ERROR] Companion exited with an error. See companion_startup.log for details.
  pause
)
endlocal
