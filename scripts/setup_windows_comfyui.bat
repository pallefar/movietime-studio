@echo off
echo ========================================================================
echo   MovieTime Studio - Windows RTX 3090 ComfyUI Pro Engine Setup
echo ========================================================================
set "ROOT=%~dp0.."
set "COMFY=%ROOT%\local_engines\comfyui"

if not exist "%COMFY%\main.py" (
  echo [1/4] Cloning ComfyUI into %COMFY%...
  git clone --depth 1 https://github.com/comfyanonymous/ComfyUI.git "%COMFY%"
)
cd /d "%COMFY%"
if not exist ".venv\Scripts\python.exe" (
  echo [2/4] Creating Python venv + CUDA PyTorch...
  python -m venv .venv
  .venv\Scripts\pip install --upgrade pip
  .venv\Scripts\pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu124
  .venv\Scripts\pip install -r requirements.txt
)
echo [3/4] Installing Pro Video & Continuity Nodes (LTXVideo, VideoHelperSuite, ControlNet Aux)...
if not exist "custom_nodes\ComfyUI-LTXVideo" git clone --depth 1 https://github.com/Lightricks/ComfyUI-LTXVideo.git custom_nodes\ComfyUI-LTXVideo
if not exist "custom_nodes\ComfyUI-VideoHelperSuite" git clone --depth 1 https://github.com/Kosinkadink/ComfyUI-VideoHelperSuite.git custom_nodes\ComfyUI-VideoHelperSuite
if not exist "custom_nodes\comfyui_controlnet_aux" git clone --depth 1 https://github.com/Fannovel16/comfyui_controlnet_aux.git custom_nodes\comfyui_controlnet_aux

echo [4/4] Starting ComfyUI Pro Engine on http://127.0.0.1:8188 ...
.venv\Scripts\python main.py --listen 127.0.0.1 --port 8188 --enable-cors-header *
