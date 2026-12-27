"""Bundle the same review desk for Cloud, Companion and disconnected review."""
import base64
import json
from pathlib import Path
import sys
from render import ROOT, BASE

script = (ROOT.parents[1]/'studio-cloud/src/world_engine.ts').read_text().split('`')[1]
assert json.loads(script.split('const shots=')[1].split(';')[0]) == BASE
companion = ROOT.parent/'companion_ui.py'
before, rest = companion.read_text().split('// BEGIN FORGE DESK\n')
after = rest.split('// END FORGE DESK')[1]
companion.write_text(before+'// BEGIN FORGE DESK\n'+script+
                     "forgeDesk(document.getElementById('forgeWorld'));\n// END FORGE DESK"+after)
if len(sys.argv)>1:
    d = Path(sys.argv[1])
    payload = dict(views=[json.loads((d/f'{n}.json').read_text()) for n in range(16,21)],
                   movie=base64.b64encode((d/'Forge.mp4').read_bytes()).decode())
    (d/'Forge.html').write_text("""<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MovieTime · The Forge</title>
<style>body{background:#090c10;color:#e6bb85;max-width:1220px;margin:6vh auto;padding:0 3vw;font:14px monospace}</style>
MOVIETIME &nbsp; / &nbsp; PRIVATE REVIEW<div id="desk"></div>
<script id="forge-data" type="application/json">"""+json.dumps(payload)+"""</script>
<script>"""+script+"""forgeDesk(document.querySelector('#desk'),JSON.parse(document.querySelector('#forge-data').textContent))</script>""")
