#!/usr/bin/env python3
"""Turn a silent 20 s vertical cut of the Turin and Glaurung bridge scene into a finished Short.

Synthesises the score and effects (numpy only), places voice lines, burns in captions kept clear of the
Shorts buttons, and masters to -14 LUFS.

usage: finish_short.py CUT.mp4 OUT.mp4 [--voices DIR] [--ffmpeg PATH] [--font FILE] [--width 1080]
DIR holds one file per spoken line, named as in LINES (l1.wav ...). Missing files leave the caption silent.
"""
import argparse
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

SR, DUR = 48000, 20.0
N = int(SR * DUR)
# id, speaker, start, latest end, words
LINES = [
    ("l1", "narrator", 0.35, 3.40, "Nargothrond is burning. One man walks back."),
    ("l2", "glaurung", 4.30, 6.95, "I have been waiting for you, Túrin."),
    ("l3", "turin", 7.35, 9.90, "Then wait no longer, worm."),
    ("l5", "narrator", 13.90, 16.80, "But he looked into the dragon's eyes."),
    ("l6", "narrator", 17.25, 19.60, "And the spell took him."),
]
CUTS = [3.5, 7.0, 10.0, 13.5, 17.0]
rng = np.random.default_rng(11)


def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** 4) / np.sqrt(1 + (f / hi) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))


def noise(sec, lo, hi):
    x = band(rng.standard_normal(int(sec * SR)), lo, hi)
    return x / (np.abs(x).max() + 1e-9)


def add(mix, sig, at, gain, pan=0.0):
    i = int(at * SR)
    sig = sig[: max(0, N - i)]
    mix[i:i + len(sig), 0] += sig * gain * min(1, 1 - pan)
    mix[i:i + len(sig), 1] += sig * gain * min(1, 1 + pan)


def decay(sec, attack, tail):
    t = np.arange(int(sec * SR)) / SR
    return np.minimum(1, t / attack) * np.exp(-t / tail)


def reverb(x, sec=2.2, wet=0.3):
    size = N + int(sec * SR)
    out = np.empty_like(x)
    for c in range(2):
        ir = rng.standard_normal(int(sec * SR)) * decay(sec, 0.005, sec / 5)
        ir = band(ir, 120, 5000)
        ir /= np.sqrt((ir ** 2).sum())
        out[:, c] = np.fft.irfft(np.fft.rfft(x[:, c], size) * np.fft.rfft(ir, size), size)[:N]
    return x + wet * out


def score_and_effects():
    t = np.arange(N) / SR
    bed, hits = np.zeros((N, 2)), np.zeros((N, 2))
    for c in range(2):  # wind and the burning hall
        bed[:, c] += noise(DUR, 90, 600) * (0.10 + 0.05 * np.sin(2 * np.pi * (0.13 * t + c * 0.3)))
        bed[:, c] += noise(DUR, 30, 160) * 0.12
    for at in rng.uniform(0, DUR, 170):
        s = noise(0.02, 1500, 9000) * decay(0.02, 0.0005, 0.004)
        add(bed, s, at, rng.uniform(0.02, 0.10), rng.uniform(-0.8, 0.8))
    # low strings in D minor, swelling into the fight and thinning out under the spell
    swell = np.interp(t, [0, 3.5, 9.5, 12, 13.4, 14.2, 17, 19.2, 20], [0.25, 0.5, 0.9, 1, 0.8, 0.3, 0.45, 0.7, 0])
    for f, g in ((36.7, 1), (73.4, 0.8), (110, 0.5), (146.8, 0.35), (174.6, 0.28)):
        for det, p in ((-0.35, -0.5), (0.35, 0.5)):
            ph = 2 * np.pi * (f + det) * t + 0.25 * np.sin(2 * np.pi * 4.7 * t + p)
            voice = sum(np.sin(k * ph) / k ** 1.6 for k in range(1, 7))
            add(bed, voice * swell, 0, 0.040 * g, p)
    # drum pulse that tightens towards the leap, then stops when the spell lands
    beats = [*np.arange(0.0, 7.0, 0.875), *np.arange(7.0, 10.0, 0.5), *np.arange(10.0, 13.4, 0.35)]
    for at in beats:
        d = decay(0.5, 0.002, 0.11)
        k = np.arange(len(d)) / SR
        add(hits, np.sin(2 * np.pi * (48 * k + 2.2 * (1 - np.exp(-k * 30)))) * d, at, 0.10 + 0.16 * at / 13.4)
    for at in CUTS:  # soft low hit on each cut
        d = decay(1.2, 0.004, 0.30)
        k = np.arange(len(d)) / SR
        add(hits, np.sin(2 * np.pi * 41 * k) * d, at, 0.30)
    for i in range(7):  # Turin's boots, matching the stride in shot 1
        add(hits, noise(0.12, 120, 1800) * decay(0.12, 0.002, 0.025), 0.32 + i * 0.526, 0.16, 0.1 * (-1) ** i)

    def ring(sec, freqs, tail):
        k = np.arange(int(sec * SR)) / SR
        return sum(np.sin(2 * np.pi * f * k + j) * np.exp(-k / (tail / (1 + j * 0.35))) for j, f in enumerate(freqs)) / len(freqs)

    steel = [2140, 3270, 4410, 5930, 7280]
    draw = noise(0.7, 2500, 9000) * np.interp(np.arange(int(0.7 * SR)) / SR, [0, 0.45, 0.7], [0, 1, 0])
    add(hits, draw, 1.2, 0.10, 0.3)
    add(hits, ring(1.4, steel, 0.35), 1.85, 0.10, 0.3)
    add(hits, ring(1.0, steel, 0.25), 8.6, 0.07, 0.2)

    def growl(sec, base, shape):
        k = np.arange(int(sec * SR)) / SR
        wob = band(rng.standard_normal(len(k)), 1, 14)
        ph = 2 * np.pi * np.cumsum(base * (1 + 0.5 * wob / np.abs(wob).max())) / SR
        tone = np.tanh(3 * sum(np.sin(h * ph) / h ** 0.7 for h in range(1, 12)))
        rasp = noise(sec, 150, 1600) * (0.55 + 0.45 * np.sign(np.sin(2 * np.pi * 27 * k)))
        x = band(tone * 0.6 + rasp, 45, 1900)
        return x / np.abs(x).max() * np.interp(k, *shape)

    add(hits, growl(2.4, 44, ([0, 0.6, 1.5, 2.4], [0, 0.6, 0.35, 0])), 3.6, 0.22)
    add(hits, growl(1.7, 70, ([0, 0.15, 0.9, 1.7], [0, 1, 0.7, 0])), 11.95, 0.42, -0.3)
    slam = noise(1.0, 30, 900) * decay(1.0, 0.002, 0.16)  # claw lands on the bridge
    add(hits, slam, 10.84, 0.75, -0.2)
    for at in 10.9 + rng.uniform(0, 0.9, 14):
        add(hits, noise(0.08, 300, 4000) * decay(0.08, 0.001, 0.015), at, rng.uniform(0.05, 0.2), rng.uniform(-0.7, 0.7))
    add(hits, ring(1.6, [1710, 2630, 3980, 5210, 6890], 0.45), 11.95, 0.42)  # sword meets claw
    add(hits, noise(0.25, 1200, 10000) * decay(0.25, 0.0008, 0.04), 11.95, 0.40)
    k = np.arange(int(3.5 * SR)) / SR  # the dragon-spell: a slow beating shimmer
    spell = sum(np.sin(2 * np.pi * f * k) for f in (293.7, 296.4, 440, 443.1, 587.3)) / 5
    add(hits, spell * np.interp(k, [0, 1.2, 2.8, 3.5], [0, 1, 0.8, 0]), 13.5, 0.13)
    k = np.arange(int(3 * SR)) / SR
    add(hits, np.sin(2 * np.pi * 36.7 * k) * decay(3.0, 0.01, 0.9), 17.0, 0.28)
    return bed, reverb(hits)


def load_voice(path, ffmpeg, speaker, room):
    fx = {
        "glaurung": "asetrate=48000*0.80,aresample=48000,atempo=1.18,lowshelf=g=6:f=120,aecho=0.85:0.8:60|110:0.35|0.2",
        "turin": "equalizer=f=2600:t=q:w=1.2:g=2,aecho=0.9:0.85:28:0.14",
        "narrator": "equalizer=f=140:t=q:w=1.2:g=2",
    }[speaker]
    trim = "silenceremove=start_periods=1:start_threshold=-45dB"
    chain = f"aresample=48000,{fx},{trim},areverse,{trim},areverse"

    def run(extra=""):
        raw = subprocess.run([ffmpeg, "-v", "error", "-i", str(path), "-af", chain + extra, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                             check=True, capture_output=True).stdout
        return np.frombuffer(raw, np.float32).astype(float)
    x = run()
    if len(x) / SR > room:
        rate = len(x) / SR / room
        if rate > 1.25:
            print(f"warning: {path.name} is {rate:.2f}x too long for its shot; shorten the line")
        x = run(f",atempo={min(rate, 1.25):.4f}")
    return x / (np.sqrt((x ** 2).mean()) + 1e-9) * 0.11


def caption(words, w, h, font_file):
    im = Image.new("RGBA", (w, h))
    d = ImageDraw.Draw(im)
    font = ImageFont.truetype(font_file, round(w * 0.066))
    rows, row = [], ""
    for word in words.split():
        trial = f"{row} {word}".strip()
        if row and d.textlength(trial, font=font) > w * 0.80:
            rows.append(row)
            row = word
        else:
            row = trial
    rows.append(row)
    step = round(w * 0.088)
    y = round(h * 0.79) - step * len(rows)  # above the Shorts title and left of its buttons
    for r in rows:
        d.text((w * 0.46, y), r, font=font, anchor="ma", fill=(255, 248, 232, 255), stroke_width=max(2, w // 220), stroke_fill=(0, 0, 0, 235))
        y += step
    return im


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cut")
    ap.add_argument("out")
    ap.add_argument("--voices", default="")
    ap.add_argument("--ffmpeg", default="ffmpeg")
    ap.add_argument("--font", default="/System/Library/Fonts/Supplemental/Georgia Bold.ttf")
    ap.add_argument("--width", type=int, default=1080)
    a = ap.parse_args()
    w, h = a.width, a.width * 16 // 9

    bed, hits = score_and_effects()
    voice, spans = np.zeros((N, 2)), []
    for key, speaker, start, end, words in LINES:
        found = [p for p in sorted(Path(a.voices).glob(f"{key}.*")) if a.voices]
        length = 0.0
        if found:
            x = load_voice(found[0], a.ffmpeg, speaker, end - start)
            add(voice, x, start, 1.0)
            length = len(x) / SR
        else:
            print(f"no voice file for {key}; caption only")
        spans.append((start, min(end, start + max(length + 0.25, 1.6)), words))
    # duck the music under speech
    env = np.convolve(np.abs(voice[:, 0]) > 0.01, np.ones(SR // 5) / (SR // 5), "same")
    duck = 1 - 0.55 * np.minimum(1, env * 1.5)
    mix = voice + (bed * 0.55 + hits * 0.8) * duck[:, None]
    fade = np.minimum(1, (DUR - np.arange(N) / SR) / 0.5)
    mix = np.tanh(mix * fade[:, None] * 1.2)
    mix /= np.abs(mix).max() / 0.9

    with tempfile.TemporaryDirectory() as tmp:
        wav = f"{tmp}/mix.wav"
        with wave.open(wav, "wb") as f:
            f.setnchannels(2)
            f.setsampwidth(2)
            f.setframerate(SR)
            f.writeframes((mix * 32767).astype("<i2").tobytes())
        cmd = [a.ffmpeg, "-y", "-v", "error", "-i", a.cut, "-i", wav]
        graph = f"[0:v]scale={w}:{h}:flags=lanczos,setsar=1,fps=24,fade=t=out:st=19.6:d=0.4[v0]"
        for i, (s, e, words) in enumerate(spans):
            png = f"{tmp}/c{i}.png"
            caption(words, w, h, a.font).save(png)
            cmd += ["-i", png]
            graph += f";[v{i}][{i + 2}:v]overlay=enable='between(t,{s:.2f},{e:.2f})'[v{i + 1}]"
        graph += ";[1:a]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo:sample_fmts=fltp[a]"
        cmd += ["-filter_complex", graph, "-map", f"[v{len(spans)}]", "-map", "[a]", "-t", str(DUR), "-c:v", "libx264", "-crf", "16",
                "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", a.out]
        subprocess.run(cmd, check=True)
    print("wrote", a.out)


if __name__ == "__main__":
    main()
