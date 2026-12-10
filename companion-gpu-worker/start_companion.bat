@echo off
title MovieTime GPU Companion (RTX 3090)
echo ============================================================
echo   MovieTime Studio - Windows RTX 3090 GPU Companion
echo   Opening live Setup ^& Status UI at http://localhost:8787
echo ============================================================
echo.

where python >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python 3.10+ not found. Please install Python 3.11 from python.org (check "Add Python to PATH").
  pause
  exit /b 1
)

python companion_launcher.py
pause
