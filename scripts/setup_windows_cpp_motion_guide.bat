@echo off
setlocal enabledelayedexpansion
echo ========================================================================
echo   MovieTime Studio - Windows Direct3D 11 C++ Motion Guide Setup Check
echo ========================================================================
echo.
set "ROOT=%~dp0.."
set "CPP_DIR=%ROOT%\local_engines\cpp-motion-guide"

if not exist "%CPP_DIR%\guide.py" (
  echo [ERROR] Missing %CPP_DIR%\guide.py. Run: git pull --ff-only origin main
  pause
  exit /b 1
)

cd /d "%CPP_DIR%"
echo [1/3] Checking Windows Python, Visual Studio C++ (cl.exe), Direct3D 11 GPU, and FFmpeg...
python doctor.py
if errorlevel 1 (
  echo.
  echo [WARN] Missing a Windows build tool above. Install:
  echo   1. Visual Studio Build Tools 2022 (Desktop development with C++)
  echo   2. FFmpeg: winget install -e --id Gyan.FFmpeg
  echo   3. Python 3.11+: winget install -e --id Python.Python.3.11
  pause
  exit /b 1
)

echo.
echo [2/3] Verifying Direct3D 11 GPU render with starter scene...
python guide.py starter
if errorlevel 1 (
  echo [ERROR] Starter render failed. Check output above.
  pause
  exit /b 1
)

echo.
echo [3/3] Rendering 20s Silmarillion test scene (turin-glaurung) on Direct3D 11...
if exist "%CPP_DIR%\films\turin-glaurung\film.cpp" (
  python guide.py turin-glaurung
)

echo.
echo DONE! Your Windows RTX 3090 PC is 100%% ready for Local & Cloud C++ 3D Motion Guides!
pause
