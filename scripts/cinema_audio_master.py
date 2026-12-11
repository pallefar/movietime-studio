#!/usr/bin/env python3
"""
Chronicles of Arda — Cinema Audio Mastering & Procedural Foley Engine (Zero GPU!)
Generates 100% original copyright-free atmospheric soundscapes & foley beds:
  - rain_hearth  : Soft Beleriand rain + warm stone-hearth fire crackle (Sleep Marathons & cozy lore)
  - battle_wind  : Atmospheric highland wind + deep mythic sub-drone (Battles & Dark Lore)
  - valinor_harp : Shimmering celestial Valinor harp arpeggios + warm cello pad (Valinor & Elvish)

Plus true FFmpeg dynamic sidechain ducking (`sidechaincompress`) + YouTube/Spotify `-14 LUFS` mastering!
"""
import argparse
import math
import os
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path("/Users/te451223/Downloads/movie time")
FFMPEG = str(ROOT / "node_modules/ffmpeg-static/ffmpeg")
if not os.path.exists(FFMPEG):
    FFMPEG = "ffmpeg"

SR = 48000


def _brown_noise(n: int, rng: np.random.Generator) -> np.ndarray:
    w = rng.standard_normal(n).astype(np.float32)
    b = np.cumsum(w)
    b -= np.linspace(b[0], b[-1], n, dtype=np.float32)
    mx = float(np.max(np.abs(b))) + 1e-6
    return b / mx


def generate_foley_bed(preset: str, duration_sec: float, out_wav: str):
    """Synthesize a clean stereo atmospheric foley/ambience bed (100% original IP, pure CPU)."""
    if os.path.exists(out_wav) and os.path.getsize(out_wav) > 10_000:
        return
    # Synthesize a 30s seamless tile and crossfade-loop via FFmpeg for fast generation even on 5-hour marathons!
    tile_sec = min(max(12.0, duration_sec), 30.0)
    n = int(tile_sec * SR)
    t = np.linspace(0.0, tile_sec, n, endpoint=False, dtype=np.float32)
    rng = np.random.default_rng(42)

    if preset == "rain_hearth":
        # Soft pink-ish rain hiss + gentle low-frequency thunder/room warmth + random cozy fire crackles
        rain_l = rng.standard_normal(n).astype(np.float32) * 0.14
        rain_r = rng.standard_normal(n).astype(np.float32) * 0.14
        # Smooth with moving average to remove harsh digital sibilance
        k = np.ones(9, dtype=np.float32) / 9.0
        rain_l = np.convolve(rain_l, k, mode="same")
        rain_r = np.convolve(rain_r, k, mode="same")
        hearth = _brown_noise(n, rng) * 0.16
        # Sparse fireplace wood crackles
        crackles = np.zeros(n, dtype=np.float32)
        num_pops = int(tile_sec * 4.5)
        for pos in rng.integers(500, n - 500, size=num_pops):
            plen = int(rng.integers(40, 140))
            env = np.exp(-np.linspace(0, 6, plen, dtype=np.float32))
            crackles[pos : pos + plen] += rng.standard_normal(plen).astype(np.float32) * env * float(rng.uniform(0.08, 0.22))
        left = (rain_l + hearth + crackles) * 0.55
        right = (rain_r + hearth * 0.95 + np.roll(crackles, 180)) * 0.55

    elif preset == "valinor_harp":
        # Warm D-minor / Dorian cello pad + crystalline harp plucks
        pad = (
            0.22 * np.sin(2 * np.pi * 73.42 * t)  # D2 cello fundamental
            + 0.14 * np.sin(2 * np.pi * 110.0 * t + 0.4)  # A2 fifth
            + 0.10 * np.sin(2 * np.pi * 146.83 * t + 1.1)  # D3 octave
            + 0.06 * np.sin(2 * np.pi * 220.0 * t + 0.7) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.12 * t))
        ).astype(np.float32)
        notes = [293.66, 329.63, 349.23, 440.0, 523.25, 587.33, 659.25, 880.0]
        harp_l = np.zeros(n, dtype=np.float32)
        harp_r = np.zeros(n, dtype=np.float32)
        step = int(SR * 1.15)
        for idx, start in enumerate(range(int(SR * 0.4), n - SR, step)):
            freq = notes[(idx * 3 + (idx // 4)) % len(notes)]
            plen = min(int(SR * 2.4), n - start)
            pt = np.linspace(0.0, plen / SR, plen, endpoint=False, dtype=np.float32)
            pluck = (np.sin(2 * np.pi * freq * pt) + 0.35 * np.sin(4 * np.pi * freq * pt)) * np.exp(-pt * 2.1) * 0.14
            pan = 0.35 if idx % 2 == 0 else 0.65
            harp_l[start : start + plen] += pluck * (1.0 - pan * 0.4)
            harp_r[start : start + plen] += pluck * (0.6 + pan * 0.4)
        left = (pad + harp_l) * 0.45
        right = (pad * 0.96 + harp_r) * 0.45

    else:
        # battle_wind: sweeping mythic wind gusts + deep obsidian sub-drone
        mod = 0.55 + 0.45 * np.sin(2 * np.pi * 0.11 * t)
        wind_l = _brown_noise(n, rng) * 0.32 * mod
        wind_r = _brown_noise(n, rng) * 0.32 * (0.55 + 0.45 * np.sin(2 * np.pi * 0.11 * t + 1.4))
        drone = (0.15 * np.sin(2 * np.pi * 55.0 * t) + 0.08 * np.sin(2 * np.pi * 82.41 * t)).astype(np.float32)
        left = (wind_l + drone) * 0.55
        right = (wind_r + drone) * 0.55

    # Smooth tile edges so looping is 100% click-free
    fade = int(SR * 1.0)
    ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)
    left[:fade] *= ramp
    right[:fade] *= ramp
    left[-fade:] *= ramp[::-1]
    right[-fade:] *= ramp[::-1]

    stereo = np.stack([np.clip(left, -0.95, 0.95), np.clip(right, -0.95, 0.95)], axis=1)
    tile_wav = out_wav.replace(".wav", "_tile.wav")
    sf.write(tile_wav, stereo, SR, subtype="PCM_16")

    if duration_sec <= tile_sec + 0.5:
        os.replace(tile_wav, out_wav)
        return

    # Loop tile cleanly to exact target duration
    subprocess.run(
        [
            FFMPEG, "-y", "-v", "error",
            "-stream_loop", "-1", "-i", tile_wav,
            "-t", f"{duration_sec:.2f}",
            "-af", f"afade=t=in:st=0:d=1.8,afade=t=out:st={max(0.5, duration_sec - 2.2):.2f}:d=2.2",
            "-ar", str(SR), "-ac", "2", out_wav,
        ],
        check=True,
    )
    if os.path.exists(tile_wav):
        os.remove(tile_wav)


def master_cinema_audio(voice_wav: str, score_wav: str | None, foley_wav: str | None, out_wav: str):
    """
    True Cinema Broadcast Audio Mastering (-14 LUFS):
      - Narration dynamically ducks Score & Foley via FFmpeg sidechaincompress during speech
      - Music swells naturally during pauses
      - Final -14 LUFS loudness normalization for YouTube & Spotify Podcasts
    """
    inputs = ["-i", voice_wav]
    beds = []
    idx = 1
    if score_wav and os.path.exists(score_wav):
        inputs.extend(["-i", score_wav])
        beds.append(f"[{idx}:a]volume=0.22,lowpass=f=3800[sc]")
        idx += 1
    if foley_wav and os.path.exists(foley_wav):
        inputs.extend(["-i", foley_wav])
        beds.append(f"[{idx}:a]volume=0.26,highpass=f=70,lowpass=f=5200[fo]")
        idx += 1

    if not beds:
        subprocess.run(
            [FFMPEG, "-y", "-v", "error", *inputs, "-af", "loudnorm=I=-14:TP=-1.0:LRA=9", "-ar", str(SR), "-ac", "2", out_wav],
            check=True,
        )
        return

    if len(beds) == 2:
        bed_mix = f"{';'.join(beds)};[sc][fo]amix=inputs=2:duration=shortest:normalize=0[bed_raw]"
    else:
        tag = "[sc]" if score_wav and os.path.exists(score_wav) else "[fo]"
        bed_mix = f"{beds[0]};{tag}anull[bed_raw]"

    fc = (
        f"[0:a]highpass=f=65,acompressor=threshold=-20dB:ratio=2.5:attack=10:release=120,asplit=2[vo_main][vo_sc];"
        f"{bed_mix};"
        f"[bed_raw][vo_sc]sidechaincompress=threshold=0.025:ratio=5:attack=25:release=380:makeup=1[bed_duck];"
        f"[vo_main][bed_duck]amix=inputs=2:duration=first:dropout_transition=2:normalize=0,"
        f"loudnorm=I=-14:TP=-1.0:LRA=9,alimiter=limit=0.95[aout]"
    )
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", *inputs, "-filter_complex", fc, "-map", "[aout]", "-ar", str(SR), "-ac", "2", out_wav],
        check=True,
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preset", choices=["rain_hearth", "valinor_harp", "battle_wind"], default="valinor_harp")
    ap.add_argument("--duration", type=float, default=30.0)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    generate_foley_bed(args.preset, args.duration, args.out)
    print(f"Generated {args.preset} bed -> {args.out}")


if __name__ == "__main__":
    main()
