#!/usr/bin/env python3
"""Speak the lines of the five Shorts styles with Kokoro (free, runs on the processor).

usage: make_voices.py --models DIR --out DIR
DIR must hold kokoro-v1.0.onnx and voices-v1.0.bin.
"""
import argparse
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

from styles import VOICES

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("--models", required=True)
ap.add_argument("--out", required=True)
a = ap.parse_args()
kokoro = Kokoro(f"{a.models}/kokoro-v1.0.onnx", f"{a.models}/voices-v1.0.bin")
Path(a.out).mkdir(parents=True, exist_ok=True)
for style, (voice, speed, lines) in VOICES.items():
    for i, line in enumerate(lines):
        spoken = line.replace("Túrin", "Toorin").replace("3D", "three D").replace("AI", "A I")
        audio, rate = kokoro.create(spoken, voice=voice, speed=speed, lang="en-gb" if voice[0] == "b" else "en-us")
        sf.write(f"{a.out}/{style}_{i}.wav", audio, rate)
