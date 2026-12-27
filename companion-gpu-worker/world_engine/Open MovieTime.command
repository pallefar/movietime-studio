#!/bin/bash
# Locate an existing Studio checkout. Never switch, clean or reset the user's branch.
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
here=$(cd "$(dirname "$0")" && pwd)
branch=world-engine-0.2
url=https://github.com/pallefar/movietime-studio.git
echo "MovieTime World Engine 0.2 · Local setup"
if [[ -f "$here/Forge.html" ]]; then open "$here/Forge.html"; fi
repo=""
for folder in "$here/../.." "$HOME/world" "$HOME/world/movietime-studio" "$HOME/movietime-studio" "$HOME/Developer/movietime-studio" "$HOME/Documents/movietime-studio" "$HOME/Downloads/movietime-studio" "$HOME/Projects/movietime-studio" "$HOME/Desktop/movietime-studio" "$HOME"/world/* "$HOME"/Developer/* "$HOME"/Projects/*; do
  [[ -e "$folder/.git" ]] || continue
  remote=$(git -C "$folder" remote get-url origin 2>/dev/null || true)
  case "${remote%.git}" in
    https://github.com/pallefar/movietime-studio|git@github.com:pallefar/movietime-studio|ssh://git@github.com/pallefar/movietime-studio)
      repo=$(cd "$folder" && pwd)
      break;;
  esac
done
dest="$HOME/world/MovieTime-0.2"
if [[ -n "$repo" ]]; then
  echo "Found Studio at $repo"
  if [[ -f "$repo/companion-gpu-worker/world_engine/forge.json" ]] && grep -q 'forge/0.2' "$repo/companion-gpu-worker/world_engine/forge.json"; then
    dest="$repo"
  elif [[ ! -e "$dest" ]]; then
    git -C "$repo" fetch origin "$branch"
    git -C "$repo" worktree add -b "local-forge-$(date +%Y%m%d%H%M%S)" "$dest" FETCH_HEAD
  fi
elif [[ ! -e "$dest" ]]; then
  echo "No matching Studio checkout found in the usual locations. Cloning to $dest"
  mkdir -p "$HOME/world"
  git clone --branch "$branch" "$url" "$dest"
fi
engine="$dest/companion-gpu-worker/world_engine"
if [[ ! -f "$engine/forge.json" ]] || ! grep -q 'forge/0.2' "$engine/forge.json"; then
  echo "Existing folder $dest protected. The extracted kit still works independently."
  exit 1
fi
echo "Studio project at $dest"
if [[ -f "$here/maps/4.rgb" && "$here" != "$engine" ]]; then
  # Engine .gitignore keeps all private media outside version control.
  mkdir -p "$engine/maps"
  for f in maps/4.rgb maps/5.rgb maps/6.rgb mix.m4a Forge.html Forge.mp4 Forge-cast.blend; do
    if [[ -f "$here/$f" && ! -e "$engine/$f" ]]; then cp -n "$here/$f" "$engine/$f"; fi
  done
fi
open "$engine"
echo "Use Forge-cast.blend for character animation, or Render Forge.command for the C++ movie."
