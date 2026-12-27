"""Bake native character motion for Blender without running the image renderer."""
from pathlib import Path
import os
import subprocess
import sys
from render import BASE

root = Path(sys.argv[1]).resolve()
for s in BASE['shots']:
    if not s['cast']:
        continue
    dest = root/str(s['id'])
    dest.mkdir(exist_ok=True)
    subprocess.run([root/'world',str(s['id']),'320','0',str(s['frames']),'0','0','1','1'],
                   cwd=dest,env={**os.environ,'FORGE_RIG':'1'},check=True)
