"""Bake orbit samples for fast, offline camera scouting on either client."""
from pathlib import Path
import base64, json, subprocess as sp, os, sys
from render import BASE
d = Path(sys.argv[1]).resolve()
os.environ['OMP_NUM_THREADS']='3'
for shot, frame in zip(BASE['shots'],[70,46,16,56,70]):
    views=[]
    for angle in range(-30,31,5):
        raw=sp.check_output([d/'world',str(shot['id']),'640',str(frame),str(frame+1),
                             str(angle),str(angle),'.7','1'],cwd=d)
        jpg=sp.check_output(['ffmpeg','-v','error','-f','rawvideo','-pix_fmt','rgb24',
            '-s','640x360','-i','-','-q:v','3','-threads','1','-f','mjpeg','-'],input=raw)
        views.append(base64.b64encode(jpg).decode())
    (d/f"{shot['id']}.json").write_text(json.dumps(views))
