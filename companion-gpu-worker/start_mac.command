#!/bin/bash
# Double-click on macOS (Apple Silicon M1-M5 Max) to launch MovieTime GPU Companion!
cd "$(dirname "$0")" || exit 1

echo "============================================================"
echo "  MovieTime Studio — macOS Apple Silicon GPU Companion"
echo "  Opening live Setup & Status UI at http://localhost:8787"
echo "============================================================"
echo ""

PY_BIN=""
for cand in /opt/homebrew/bin/python3 /usr/local/bin/python3 "$(which python3 2>/dev/null)"; do
  if [ -x "$cand" ]; then
    PY_BIN="$cand"
    break
  fi
done

if [ -z "$PY_BIN" ]; then
  echo "[ERROR] Python 3.10+ not found. Install via Homebrew: brew install python@3.12"
  read -r -p "Press Enter to exit..."
  exit 1
fi

"$PY_BIN" companion_launcher.py
