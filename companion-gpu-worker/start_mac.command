#!/bin/bash
# Double-click on macOS (Apple Silicon M1-M5 Max) to launch MovieTime GPU Companion!
cd "$(dirname "$0")" || exit 1

echo "============================================================"
echo "  MovieTime Studio — macOS Apple Silicon GPU Companion v1.6"
echo "  Auto-selecting open port (8789+) & opening Dashboard UI..."
echo "============================================================"
echo ""

PY_BIN=""
for cand in /opt/homebrew/bin/python3.12 /opt/homebrew/bin/python3.11 /opt/homebrew/bin/python3 /usr/local/bin/python3 "$(which python3 2>/dev/null)"; do
  if [ -x "$cand" ] && "$cand" -c "import sys; assert sys.version_info >= (3,10)" >/dev/null 2>&1; then
    PY_BIN="$cand"
    break
  fi
done

if [ -z "$PY_BIN" ]; then
  echo "[ERROR] Python 3.10+ not found. Install via Homebrew: brew install python@3.12"
  read -r -p "Press Enter to exit..."
  exit 1
fi

echo "[OK] Using Python: $PY_BIN ($("$PY_BIN" --version))"
"$PY_BIN" companion_launcher.py "$@"
STATUS=$?
if [ $STATUS -ne 0 ]; then
  echo ""
  echo "[ERROR] Companion exited with code $STATUS. Check companion_startup.log."
  read -r -p "Press Enter to close..."
fi
