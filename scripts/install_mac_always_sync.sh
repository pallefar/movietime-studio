#!/usr/bin/env bash
# Installs MovieTime GPU Companion v2.10.22+ as a permanent macOS LaunchAgent
# (auto-starts on login, auto-restarts if closed/after sleep) AND immediately
# pushes Part V's local PostgreSQL + locked canon dlg_*.wav audio to Cloud Studio R2.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
COMP_DIR="$ROOT/companion-gpu-worker"
PLIST_DIR="$HOME/Library/LaunchAgents"
PLIST="$PLIST_DIR/com.chroniclesofarda.companion.plist"
LOG_DIR="$ROOT/logs"
mkdir -p "$PLIST_DIR" "$LOG_DIR"

PY_BIN=""
for cand in "$COMP_DIR/.venv/bin/python" /opt/homebrew/bin/python3.12 /opt/homebrew/bin/python3.11 /opt/homebrew/bin/python3 /usr/local/bin/python3 "$(command -v python3 2>/dev/null || true)"; do
  if [ -n "$cand" ] && [ -x "$cand" ] && "$cand" -c "import sys; assert sys.version_info >= (3,10)" >/dev/null 2>&1; then
    PY_BIN="$cand"
    break
  fi
done
if [ -z "$PY_BIN" ]; then
  echo "[ERROR] Python 3.10+ not found. Install via: brew install python@3.12"
  exit 1
fi

echo "=== [1/2] Pushing Part V Postgres + locked canon dlg_*.wav to Cloud Studio R2 ==="
"$PY_BIN" "$ROOT/scripts/transfer_part5_via_cloud.py" --push || echo "[WARN] Immediate push skipped (Companion background loop will retry automatically)."

echo "=== [2/2] Installing permanent macOS LaunchAgent (Always-In-Sync Companion) ==="
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.chroniclesofarda.companion</string>
  <key>ProgramArguments</key>
  <array>
    <string>$PY_BIN</string>
    <string>$COMP_DIR/worker_rtx3090.py</string>
  </array>
  <key>WorkingDirectory</key>
  <string>$COMP_DIR</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>$LOG_DIR/mac_companion.log</string>
  <key>StandardErrorPath</key>
  <string>$LOG_DIR/mac_companion.err.log</string>
</dict>
</plist>
EOF

launchctl unload "$PLIST" >/dev/null 2>&1 || true
launchctl load -w "$PLIST"
echo "DONE! MovieTime Companion is now permanently installed as a macOS background service and synced to Cloud Studio."
