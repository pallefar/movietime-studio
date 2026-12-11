#!/bin/bash
# Double-click on macOS to update MovieTime GPU Companion directly (preserves config & models!)
cd "$(dirname "$0")" || exit 1

echo "============================================================"
echo "  MovieTime GPU Companion — Self-Updater (macOS)"
echo "============================================================"
echo ""

PY_BIN="$(which python3 2>/dev/null || echo /opt/homebrew/bin/python3)"
"$PY_BIN" update_companion.py --apply --force
STATUS=$?

echo ""
if [ $STATUS -eq 0 ]; then
  echo "[OK] Companion updated! Launching latest version..."
  exec ./start_mac.command
else
  echo "[WARN] Update could not complete automatically. Check Studio connection or git auth."
  read -r -p "Press Enter to close..."
fi
