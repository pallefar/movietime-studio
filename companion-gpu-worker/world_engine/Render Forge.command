#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
echo "MovieTime World Engine 0.2  /  Forge"
echo "Choose Forge-cameras.json saved from the review desk, or forge.json for the first take."
for tool in brew ffmpeg python3; do
  command -v "$tool" >/dev/null || { echo "Missing $tool. See README.md for requirements."; exit 1; }
done
project=$(osascript -e 'POSIX path of (choose file with prompt "Select the Forge camera JSON")')
python3 render.py "$project"
open Forge.mp4
