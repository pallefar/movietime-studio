"""Render a World Engine 0.2 take locally with the native Companion worker."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess as sp
import tempfile

ROOT = Path(__file__).resolve().parent
BASE = json.loads((ROOT/'forge.json').read_text())


def validate(project):
    if {**project, 'shots': []} != {**BASE, 'shots': []} or len(project['shots']) != 5:
        raise ValueError('Expected Forge 0.2, episode 91')
    for shot, base in zip(project['shots'], BASE['shots']):
        a, b = shot['orbit']
        if ({**base, 'orbit': [a,b], 'lens': shot['lens']} != shot or
                not all(type(v) in (float,int) and -30 <= v <= 30 for v in (a,b)) or
                type(shot['lens']) not in (float,int) or not .7 <= shot['lens'] <= 2):
            raise ValueError('Invalid camera or changed performance')
    return project


def render(folder, project, width=1280):
    folder = folder.resolve()
    for filename, digest in json.loads((ROOT/'assets.json').read_text()).items():
        if hashlib.sha256((folder/filename).read_bytes()).hexdigest() != digest:
            raise ValueError('Check asset '+filename)
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        work = Path(temp)
        sp.run(['bash',ROOT/'build.sh',work/'world'],check=True)
        ff = ['ffmpeg','-nostdin','-v','error']
        for shot in validate(project)['shots']:
            args = [shot['id'],width,0,shot['frames'],*shot['orbit'],shot['lens'],1]
            with sp.Popen([work/'world',*map(str,args)], cwd=folder, stdout=sp.PIPE,
                          env={**os.environ,'OMP_NUM_THREADS':os.getenv('OMP_NUM_THREADS','4')}) as proc:
                try:
                    sp.run([*ff,'-f','rawvideo','-framerate','24','-pixel_format','rgb24',
                            '-video_size',f'{width}x{width*9//16}','-i','-','-c:v','libx264',
                            '-preset','veryfast','-threads','2','-crf','15','-pix_fmt','yuv420p',
                            work/f"{shot['id']}.mp4"],stdin=proc.stdout,check=True)
                finally:
                    proc.stdout.close()
                if proc.wait():
                    raise RuntimeError('Native render interrupted')
        (work/'list').write_text(''.join(f'file {n}.mp4\n' for n in range(16,21)))
        sp.run([*ff,'-f','concat','-i',work/'list','-i',folder/'mix.m4a','-map','0:v',
                '-map','1:a','-c','copy','-movflags','+faststart',work/'take.mp4'],check=True)
        (work/'take.mp4').replace(folder/'Forge.mp4')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project',type=Path,nargs='?',default=ROOT/'forge.json')
    parser.add_argument('--assets',type=Path,default=ROOT)
    render_args = parser.parse_args()
    render(render_args.assets,validate(json.loads(render_args.project.read_text())))
