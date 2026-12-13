@echo off
REM ===========================================================================
REM MovieTime Studio — Windows RTX 3090 Permanent 24/7 Watchdog & Sleep Guard
REM 1. Disables AC Sleep/Hibernate on Windows so overnight queues NEVER stall.
REM 2. Registers a Windows Scheduled Task (MovieTimeGPUCompanion) on logon.
REM 3. Launches Companion inside a self-restarting watchdog loop immediately.
REM ===========================================================================
setlocal
cd /d "%~dp0"

echo === [1/3] Disabling AC Sleep / Hibernate so RTX 3090 never sleeps mid-render ===
powercfg /change standby-timeout-ac 0 >nul 2>&1
powercfg /change hibernate-timeout-ac 0 >nul 2>&1
echo [OK] AC standby and hibernate disabled.

set "PY_BIN=%~dp0.venv\Scripts\python.exe"
if not exist "%PY_BIN%" set "PY_BIN=python"

echo === [2/3] Registering Windows Logon Scheduled Task (MovieTimeGPUCompanion) ===
schtasks /Create /F /SC ONLOGON /RL HIGHEST /TN "MovieTimeGPUCompanion" /TR "\"%~dp0start_companion.bat\"" >nul 2>&1
if %errorlevel%==0 (
  echo [OK] Scheduled Task MovieTimeGPUCompanion registered.
) else (
  echo [INFO] Run as Administrator if you want auto-start on boot; continuing with live watchdog...
)

echo === [3/3] Starting self-healing RTX 3090 Companion Watchdog ===
:WATCHDOG
echo [%date% %time%] Launching MovieTime GPU Companion (%PY_BIN%)...
"%PY_BIN%" "%~dp0worker_rtx3090.py"
echo [%date% %time%] Companion exited (code %errorlevel%). Restarting in 4 seconds...
timeout /t 4 /nobreak >nul
goto WATCHDOG
