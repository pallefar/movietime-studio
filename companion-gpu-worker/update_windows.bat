@echo off
title MovieTime GPU Companion - Updater (Windows)
cd /d "%~dp0"
echo ============================================================
echo   MovieTime GPU Companion - Self-Updater (Windows)
echo ============================================================
echo.

where python >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python 3.10+ not found on PATH.
  pause
  exit /b 1
)

python update_companion.py --apply --force
if errorlevel 1 (
  echo.
  echo [WARN] Could not complete automatic update.
  echo Make sure MovieTime Studio is reachable, or set "github_token" in companion_config.json.
  pause
  exit /b 1
)

echo.
echo [OK] Update installed! Launching updated MovieTime GPU Companion...
timeout /t 2 /nobreak >nul
python companion_launcher.py
pause
