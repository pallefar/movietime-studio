#!/usr/bin/env bash
# Installs @openai/codex, registers Codex as an Antigravity MCP server in ~/.gemini/config/mcp_config.json,
# and opens the interactive Codex login flow so Antigravity can invoke Codex via MCP!
set -euo pipefail

echo "=== [1/3] Installing / updating @openai/codex CLI ==="
npm install -g @openai/codex

echo "=== [2/3] Registering Codex MCP in ~/.gemini/config/mcp_config.json ==="
mkdir -p "$HOME/.gemini/config"
python3 - <<'PY'
import json
from pathlib import Path

cfg_path = Path.home() / ".gemini/config/mcp_config.json"
data = {}
if cfg_path.exists():
    try:
        data = json.loads(cfg_path.read_text(encoding="utf-8"))
    except Exception:
        data = {}
servers = data.setdefault("mcpServers", {})
servers["codex"] = {
    "command": "npx",
    "args": ["-y", "@openai/codex", "mcp-server"],
}
cfg_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
print(f"[OK] Saved Codex MCP server config -> {cfg_path}")
PY

echo "=== [3/3] Launching Codex interactive sign-in ==="
codex login

echo ""
echo "DONE! Codex MCP is configured and signed in."
echo "Start a new Antigravity conversation (or check Additional Options (...) -> MCP Servers) to use Codex!"
