"""Upscale a video to 4K with Real-ESRGAN, keeping its audio. Runs on the GPU.

usage: upscale_4k.py IN OUT [--height 2160] [--model general|x4plus] [--limit N]
Needs: spandrel, torch, ffmpeg (Colab ships torch and ffmpeg).
"""
import argparse
import hashlib
import json
import os
import subprocess
import time
import urllib.request
from fractions import Fraction

import numpy as np
import torch
from spandrel import ModelLoader

REL = "https://github.com/xinntao/Real-ESRGAN/releases/download/"
MODELS = {"general": REL + "v0.2.5.0/realesr-general-x4v3.pth",   # fast
          "x4plus": REL + "v0.1.0/RealESRGAN_x4plus.pth"}         # slower, sharper

ap = argparse.ArgumentParser()
ap.add_argument("src")
ap.add_argument("dst")
ap.add_argument("--height", type=int, default=2160)
ap.add_argument("--model", choices=MODELS, default="general")
ap.add_argument("--limit", type=int, default=0, help="only the first N frames")
ap.add_argument("--crf", type=int, default=16)
a = ap.parse_args()
FFMPEG, FFPROBE = os.environ.get("FFMPEG", "ffmpeg"), os.environ.get("FFPROBE", "ffprobe")

info = json.loads(subprocess.check_output(
    [FFPROBE, "-v", "error", "-select_streams", "v:0", "-show_entries",
     "stream=width,height,r_frame_rate,nb_frames,color_space:stream_side_data_list",
     "-of", "json", a.src]))["streams"][0]
if any(d.get("rotation") for d in info.get("side_data_list", [])):
    raise SystemExit("rotated video: re-encode it upright first")
w, h, fps = info["width"], info["height"], info["r_frame_rate"]
# Untagged HD plays as bt709, but ffmpeg would read it as bt601 and shift colors.
space = info.get("color_space", "unknown")
if space in ("unknown", "reserved", "gbr"):
    space = "bt709" if min(w, h) >= 720 else "smpte170m"
# Portrait video counts its short side, so 9:16 comes out as 2160x3840.
scale = a.height / min(w, h)
W, H = round(w * scale / 2) * 2, round(h * scale / 2) * 2

path = os.path.basename(MODELS[a.model])
if not os.path.exists(path):
    urllib.request.urlretrieve(MODELS[a.model], path)
print("weights sha256", hashlib.sha256(open(path, "rb").read()).hexdigest(), flush=True)
dev = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
net = ModelLoader(device=dev).load_from_file(path).eval()
if dev == "cuda":
    net = net.half()
dtype = torch.float16 if dev == "cuda" else torch.float32
print(f"{w}x{h} -> {W}x{H} at {fps} fps on {dev}", flush=True)

lim = ["-frames:v", str(a.limit)] if a.limit else []
dec = subprocess.Popen([FFMPEG, "-v", "error", "-i", a.src, "-map", "0:v:0", *lim,
                        "-fps_mode", "cfr", "-r", fps,
                        "-vf", f"scale=in_color_matrix={space}", "-pix_fmt", "rgb24",
                        "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
enc = subprocess.Popen([FFMPEG, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                        "-s", f"{W}x{H}", "-r", fps, "-i", "-", "-i", a.src,
                        "-map", "0:v:0", "-map", "1:a?", "-c:a", "copy",
                        *(["-t", str(a.limit / float(Fraction(fps)))] if a.limit else []),
                        "-vf", "scale=out_color_matrix=bt709:out_range=tv",
                        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
                        "-c:v", "libx264", "-preset", "medium", "-crf", str(a.crf),
                        "-pix_fmt", "yuv420p", "-movflags", "+faststart", a.dst],
                       stdin=subprocess.PIPE)
n, t0, size = 0, time.time(), w * h * 3
with torch.inference_mode():
    while len(buf := dec.stdout.read(size)) == size:
        x = torch.from_numpy(np.frombuffer(buf, np.uint8).reshape(h, w, 3).copy())
        x = x.to(dev).permute(2, 0, 1)[None].to(dtype) / 255
        y = net(x).float()
        if y.shape[-2:] != (H, W):
            y = torch.nn.functional.interpolate(y, (H, W), mode="bicubic",
                                                antialias=dev == "cuda")
        y = (y[0].clamp(0, 1) * 255).round().byte().permute(1, 2, 0).contiguous()
        enc.stdin.write(y.cpu().numpy().tobytes())
        n += 1
        if n % 24 == 0:  # also keeps the job from looking idle
            print(f"{n}/{info.get('nb_frames', '?')} frames, "
                  f"{n / (time.time() - t0):.2f} fps", flush=True)
enc.stdin.close()
if enc.wait() or dec.wait() or not n:
    raise SystemExit("ffmpeg failed")
print(f"done: {n} frames in {time.time() - t0:.0f}s", flush=True)
