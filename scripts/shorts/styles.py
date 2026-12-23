#!/usr/bin/env python3
"""Cut one set of six vertical shots into five Shorts styles, to test which style people watch.

  beat   quote, then a drop: hard cuts on the beat, loops on a whole bar
  pov    second-person story with a whispered voice
  lore   shocking first line, one highlighted word at a time, last line runs into the first
  three  top-3 ranking with a list that fills in
  wipe   grey 3D layout wiped into the finished shot

Shots are s1.mp4 to s6.mp4 (walk, dragon wakes, close-up, leap, stare, wide). Point --clips and --clay at a
newer round to rebuild all five. All music and effects are made here, so nothing needs a licence.

usage: styles.py --clips DIR --clay DIR --voices DIR --quotes DIR --fonts DIR --out DIR [--only beat,pov]
                 [--stills T,T,...]
--voices comes from make_voices.py; --quotes holds the pilot's l3.wav (the warrior's answer).
--stills writes PNGs at those seconds instead of a video.
"""
import argparse
import subprocess
import tempfile
import wave
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, FPS, SR = 1080, 1920, 24, 48000
VOICES = {  # no names from the books: these go out in public
    "beat": ("am_onyx", 0.9, ["I have been waiting for you."]),
    "lore": ("am_onyx", 1.08, [
        "This man lost a kingdom with one look.", "He was their greatest warrior.",
        "He told a hidden city to build a great stone bridge.", "A dragon used it to walk right in.",
        "So he came back, alone, sword in hand.", "The dragon didn't burn him.", "It just opened its eyes.",
        "He froze where he stood, while the prisoners were marched away behind him.", "And that is how"]),
    "pov": ("af_nicole", 1.0, [
        "Keep walking.", "It already knows your name.", "Sword up. Breathe.", "Now. Jump!",
        "Whatever you do, don't look at its eyes.", "Don't look.", "You looked."]),
    "three": ("bm_george", 1.08, [
        "Three mistakes that cost one warrior a whole kingdom.", "Number three. He had the bridge built.",
        "Number two. He was warned to tear it down, and said no.", "Number one. He looked the dragon in the eyes.",
        "Which one was the worst?"]),
    "wipe": ("af_heart", 1.08, [
        "None of this was ever filmed.", "It started as grey blocks in a free 3D program.", "Same camera. Same moves.",
        "Then AI painted over every frame.", "The dragon.", "The hero.", "Even the jump.", "Which shot fooled you?"]),
}
rng = np.random.default_rng(7)
A = None  # command line options


# ---------- sound ----------
def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** 4) / np.sqrt(1 + (f / hi) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))


def secs(s):
    return np.arange(int(s * SR)) / SR


def noise(s, lo, hi):
    x = band(rng.standard_normal(int(s * SR)), lo, hi)
    return x / np.abs(x).max()


def hit(s, attack, tail):
    t = secs(s)
    return np.minimum(1, t / attack) * np.exp(-t / tail)


class Mix:
    def __init__(self, dur):
        self.n = int(dur * SR)
        self.music, self.fx, self.voice = (np.zeros((self.n, 2)) for _ in range(3))

    def add(self, bus, x, at, gain=1.0, pan=0.0):
        i = max(0, int(at * SR))
        x = x[: max(0, self.n - i)]
        track = getattr(self, bus)
        track[i:i + len(x), 0] += x * gain * min(1, 1 - pan)
        track[i:i + len(x), 1] += x * gain * min(1, 1 + pan)

    def boom(self, at, gain=0.6, f=42):
        t = secs(1.6)
        self.add("fx", np.sin(2 * np.pi * (f * t + 3 * (1 - np.exp(-t * 22)))) * hit(1.6, 0.002, 0.42), at, gain)
        self.add("fx", noise(0.4, 60, 1500) * hit(0.4, 0.001, 0.07), at, gain * 0.5)

    def whoosh(self, at, gain=0.25, s=0.45):
        self.add("fx", noise(s, 400, 5000) * np.sin(np.pi * secs(s) / s) ** 2, at - s * 0.6, gain)

    def riser(self, end, s=1.5, gain=0.25):
        t = secs(s)
        self.add("fx", noise(s, 800, 9000) * (t / s) ** 2.5, end - s, gain)

    def spark(self, at, gain=0.3):
        t = secs(1.4)
        ring = sum(np.sin(2 * np.pi * f * t) * np.exp(-t / (0.4 / (1 + i * 0.4))) for i, f in enumerate((1710, 2630, 3980, 5210))) / 4
        self.add("fx", ring, at, gain)

    def growl(self, at, s=1.8, base=52, gain=0.35):
        t = secs(s)
        wob = band(rng.standard_normal(len(t)), 1, 14)
        ph = 2 * np.pi * np.cumsum(base * (1 + 0.5 * wob / np.abs(wob).max())) / SR
        x = np.tanh(3 * sum(np.sin(h * ph) / h ** 0.7 for h in range(1, 10))) * 0.6
        x = band(x + noise(s, 150, 1600) * (0.55 + 0.45 * np.sign(np.sin(2 * np.pi * 27 * t))), 45, 1900)
        self.add("fx", x / np.abs(x).max() * np.interp(t, [0, 0.2, s * 0.5, s], [0, 1, 0.6, 0]), at, gain)

    def fire(self, gain=0.1):
        dur = self.n / SR
        self.add("music", noise(dur, 60, 500)[: self.n], 0, gain)
        for at in rng.uniform(0, dur, int(dur * 9)):
            self.add("music", noise(0.02, 1500, 9000) * hit(0.02, 0.0005, 0.004), at, rng.uniform(0.2, 1) * gain, rng.uniform(-0.8, 0.8))

    def pad(self, freqs, at, s, gain):
        t = secs(s)
        shape = np.interp(t, [0, min(0.6, s / 3), s - min(0.5, s / 3), s], [0, 1, 1, 0])
        for f in freqs:
            for det, p in ((-0.4, -0.5), (0.4, 0.5)):
                x = sum(np.sin(2 * np.pi * (f + det) * k * t) / k ** 1.7 for k in range(1, 6))
                self.add("music", x * shape, at, gain / len(freqs), p)

    def write(self, path, loop=False):
        env = np.convolve((np.abs(self.voice[:, 0]) > 0.008).astype(float), np.ones(SR // 5) / (SR // 5), "same")
        duck = (1 - 0.6 * np.minimum(1, env * 1.6))[:, None]
        x = self.voice + self.music * duck + self.fx * (0.35 + 0.65 * duck)
        if not loop:
            x *= np.minimum(1, (self.n - np.arange(self.n)) / (0.35 * SR))[:, None]
        x = np.tanh(x * 1.1)
        x *= 0.9 / np.abs(x).max()
        with wave.open(path, "wb") as f:
            f.setnchannels(2)
            f.setsampwidth(2)
            f.setframerate(SR)
            f.writeframes((x * 32767).astype("<i2").tobytes())


@lru_cache(None)
def speech(path, fx="anull"):
    trim = "silenceremove=start_periods=1:start_threshold=-45dB"
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-af", f"aresample={SR},{fx},{trim},areverse,{trim},areverse",
                          "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], check=True, capture_output=True).stdout
    x = np.frombuffer(raw, np.float32).astype(float)
    return x / np.sqrt((x ** 2).mean()) * 0.12


def lines(style, gaps, start=0.1):
    """Lay the spoken lines end to end. gaps[i] is the silence after line i. Returns [(start, end, words, audio)]."""
    out, t = [], start
    for i, words in enumerate(VOICES[style][2]):
        x = speech(f"{A.voices}/{style}_{i}.wav", "highpass=f=70,equalizer=f=160:t=q:w=1:g=2")
        out.append((t, t + len(x) / SR, words, x))
        t += len(x) / SR + gaps[i]
    return out, t


# ---------- picture ----------
@lru_cache(None)
def load(folder, name):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f"{folder}/{name}.mp4", "-vf", f"fps={FPS},scale=576:1024", "-f", "rawvideo",
                          "-pix_fmt", "bgr24", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, 1024, 576, 3)


def shot(name, at, folder=None):
    clip = load(folder or A.clips, name)
    return clip[int(np.clip(round(at * FPS), 0, len(clip) - 1))]


def frame(img, zoom=1.0, cx=0.5, cy=0.5, dx=0.0, dy=0.0, rot=0.0):
    """Scale to full size around a point in the shot (0..1), never showing an edge."""
    s = W / 576 * zoom
    m = cv2.getRotationMatrix2D((576 * cx, 1024 * cy), rot, s)
    x = np.clip(W / 2 - 576 * cx * s, W - 576 * s, 0) + dx
    y = np.clip(H / 2 - 1024 * cy * s, H - 1024 * s, 0) + dy
    m[0, 2] += x + 576 * cx * s - 576 * cx
    m[1, 2] += y + 1024 * cy * s - 1024 * cy
    return cv2.warpAffine(img, m, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)


def lut(contrast=1.0, gamma=1.0, lift=0):
    x = np.arange(256) / 255
    return np.clip(((x ** gamma - 0.5) * contrast + 0.5) * 255 + lift, 0, 255).astype(np.uint8)


@lru_cache(None)
def vignette(strength):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    d = ((x / W - 0.5) ** 2 + (y / H - 0.5) ** 2) * 2
    return cv2.merge([(255 * np.clip(1 - strength * d, 0, 1)).astype(np.uint8)] * 3)


def shade(img, strength):
    return cv2.multiply(img, vignette(strength), scale=1 / 255)


@lru_cache(None)
def font(name, size):
    file = {"anton": "Anton-Regular.ttf", "cinzel": "Cinzel.ttf", "mono": "JetBrainsMono.ttf", "black": "Inter-Black.otf", "bold": "Inter-Bold.otf"}[name]
    path = Path(A.fonts) / file
    f = ImageFont.truetype(str(path if path.exists() else f"/usr/share/fonts/opentype/inter/{file}"), size)
    if name in ("cinzel", "mono"):
        f.set_variation_by_axes([900 if name == "cinzel" else 700])
    return f


@lru_cache(None)
def text(words, face, size, fill=(255, 255, 255), stroke=0, box=None, glow=None, widths=None, active=-1, accent=(255, 214, 10)):
    """Lettering as (premultiplied BGR, inverse alpha). Rows are split by newline; `active` colours one word."""
    f = font(face, size)
    rows = [r.split(" ") for r in words.split("\n")]
    space, step = f.getlength(" "), int(size * 1.18)
    width = max(sum(f.getlength(w) for w in r) + space * (len(r) - 1) for r in rows)
    pad = max(stroke + 8, 36 if box or glow else 0)
    im = Image.new("RGBA", (int(width) + 2 * pad, step * len(rows) + 2 * pad))
    d = ImageDraw.Draw(im)
    if box:
        d.rounded_rectangle((0, 0, im.width - 1, im.height - 1), 28, fill=box)

    def draw(d, colour, extra=0):
        n = 0
        for j, r in enumerate(rows):
            x = (im.width - sum(f.getlength(w) for w in r) - space * (len(r) - 1)) / 2
            for w in r:
                c = accent + (255,) if n == active and colour is None else (colour or fill + (255,))
                d.text((x, pad + step * (j + 0.5)), w, font=f, fill=c, anchor="lm", stroke_width=stroke + extra, stroke_fill=(0, 0, 0, 255) if colour is None else colour)
                x += f.getlength(w) + space
                n += 1
    if glow:
        g = Image.new("RGBA", im.size)
        draw(ImageDraw.Draw(g), glow + (255,), 6)
        im = Image.fromarray(cv2.GaussianBlur(np.array(g), (0, 0), 12))
        d = ImageDraw.Draw(im)
    draw(d, None)
    a = np.array(im)
    alpha = cv2.merge([a[:, :, 3]] * 3)
    return cv2.multiply(a[:, :, 2::-1], alpha, scale=1 / 255), 255 - alpha


def put(img, label, x, y, scale=1.0, alpha=1.0):
    """Place lettering with its centre at x, y."""
    rgb, inv = label
    if scale != 1.0:
        size = (max(1, int(rgb.shape[1] * scale)), max(1, int(rgb.shape[0] * scale)))
        rgb, inv = cv2.resize(rgb, size, interpolation=cv2.INTER_LINEAR), cv2.resize(inv, size, interpolation=cv2.INTER_LINEAR)
    if alpha < 1:
        rgb, inv = cv2.convertScaleAbs(rgb, alpha=alpha), 255 - cv2.convertScaleAbs(255 - inv, alpha=alpha)
    h, w = rgb.shape[:2]
    x, y = int(x - w / 2), int(y - h / 2)
    x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, W), min(y + h, H)
    if x1 <= x0 or y1 <= y0:
        return
    part = (slice(y0 - y, y1 - y), slice(x0 - x, x1 - x))
    area = img[y0:y1, x0:x1]
    area[:] = cv2.add(cv2.multiply(area, inv[part], scale=1 / 255), rgb[part])


def pop(age, s=0.14, size=0.35):
    """Scale for lettering that lands with a small overshoot."""
    k = min(1, max(0, age / s))
    return 1 + size * (1 - k) ** 2


def karaoke(img, spoken, t, y, face, size, per=3, **kw):
    """Show the words being spoken, a few at a time, with the current word highlighted."""
    for start, end, words, _ in spoken:
        if start - 0.05 <= t < end + 0.12:
            ws = words.split()
            weight = np.cumsum([0] + [len(w) + 2 + 3 * (w[-1] in ",.") for w in ws]) / sum(len(w) + 2 + 3 * (w[-1] in ",.") for w in ws)
            i = int(np.clip(np.searchsorted(weight, (t - start) / (end - start), "right") - 1, 0, len(ws) - 1))
            groups, g = [], []
            for j, w in enumerate(ws):
                g.append(j)
                if len(g) == per or w[-1] in ",.!?" or len(" ".join(ws[k] for k in g)) > 13:
                    groups.append(g)
                    g = []
            if g:
                groups.append(g)
            g = next(g for g in groups if i in g)
            began = start + weight[g[0]] * (end - start)
            label = text(" ".join(ws[k] for k in g).upper(), face, size, active=i - g[0], **kw)
            fit = min(1, W * 0.86 / label[0].shape[1])  # long words shrink to stay clear of the edges
            put(img, label, W * 0.48, y, fit * pop(t - began, 0.1, 0.18 if fit == 1 else 0.05))
            return


def pick(cuts, t):
    """cuts: [(start, ...)]. Returns the one playing at t, with its age and length as a share."""
    i = max(k for k, c in enumerate(cuts) if c[0] <= t + 1e-6)
    end = cuts[i + 1][0] if i + 1 < len(cuts) else cuts[-1][0] + 3
    return cuts[i], t - cuts[i][0], (t - cuts[i][0]) / (end - cuts[i][0])


# ---------- the five styles: each returns (seconds, draw(t), mix, loops) ----------
def beat():
    bar = 4 * 60 / 132
    dragon = speech(f"{A.voices}/beat_0.wav", "asetrate=48000*0.80,aresample=48000,atempo=1.18,lowshelf=g=6:f=120,aecho=0.85:0.8:60|110:0.35|0.2")
    man = speech(f"{A.quotes}/l3.wav", "aecho=0.9:0.85:28:0.14")
    drop = 3 * bar  # three quiet bars of talk, then four bars of cuts
    dur, b = 7 * bar, bar / 4
    m = Mix(dur)
    m.fire(0.12)
    m.add("voice", dragon, 0.15, 1.1)
    m.add("voice", man, 0.15 + len(dragon) / SR + 0.25, 1.1)
    m.pad((36.7, 73.4, 110), 0, drop, 0.10)
    m.riser(drop, 1.6, 0.4)
    kick = lambda: np.sin(2 * np.pi * (50 * secs(0.35) + 4 * (1 - np.exp(-secs(0.35) * 35)))) * hit(0.35, 0.001, 0.11)
    tune = [587.3, 587.3, 698.5, 587.3, 523.3, 587.3, 440.0, 466.2, 587.3, 587.3, 698.5, 880.0, 784.0, 698.5, 587.3, 523.3]
    for n in range(4):
        t0 = drop + n * bar
        for k in (0, 0.75, 1.5, 2, 2.75, 3.25):
            m.add("music", kick(), t0 + k * b, 0.55)
        for k, f in ((0, 36.7), (1.5, 36.7), (2.0, 43.7), (3.25, 32.7)):  # sliding distorted bass
            t = secs(0.62)
            m.add("music", np.tanh(5 * np.sin(2 * np.pi * (f * t + 0.6 * (1 - np.exp(-t * 14))))) * np.interp(t, [0, 0.01, 0.45, 0.62], [0, 1, 0.7, 0]), t0 + k * b, 0.26)
        for k in (1, 3):
            m.add("music", noise(0.2, 900, 7000) * hit(0.2, 0.001, 0.05), t0 + k * b, 0.4)
        for k in range(16):
            m.add("music", noise(0.05, 7000, 16000) * hit(0.05, 0.001, 0.012), t0 + k * b / 4, 0.10 + 0.05 * (k % 2), 0.3 * (-1) ** k)
        for k in range(8):  # cowbell line
            t, f = secs(0.3), tune[(n % 2) * 8 + k]
            bell = np.tanh(2 * (np.sign(np.sin(2 * np.pi * f * t)) + np.sign(np.sin(2 * np.pi * f * 1.48 * t))) / 2) * np.exp(-t / 0.09)
            m.add("music", band(bell, 400, 5000), t0 + k * b / 2, 0.20, 0.15 * (-1) ** k)
    m.boom(drop, 0.9)
    m.growl(drop, 1.2, 60, 0.3)
    talk2 = 0.15 + len(dragon) / SR + 0.15
    cuts = [(0, "s2", 0.3, 0.8, 1.0, 1.35, 0.60, 0.42), (talk2, "s3", 0.0, 1.0, 1.05, 1.3, 0.5, 0.40)]
    seq = [("s4", 0.9, 1.25, .62, .60), ("s4", 1.5, 1.7, .72, .57), ("s4", 1.9, 1.4, .55, .60), ("s4", 2.2, 1.9, .45, .62),
           ("s5", 0.2, 1.3, .25, .42), ("s3", 1.5, 1.6, .5, .38), ("s5", 1.2, 1.9, .18, .40), ("s2", 2.2, 1.7, .50, .43),
           ("s1", 1.0, 1.15, .45, .55), ("s2", 3.0, 1.35, .50, .45), ("s3", 2.2, 1.9, .5, .36), ("s4", 1.6, 1.5, .65, .58),
           ("s6", 0.3, 1.5, .55, .55), ("s5", 2.6, 1.5, .25, .42), ("s6", 1.2, 1.2, .5, .6), ("s6", 1.7, 1.0, .5, .5)]
    cuts += [(drop + k * b, n, at, 1.0, z, z * 1.10, x, y) for k, (n, at, z, x, y) in enumerate(seq)]
    words = {0: "ONE MAN", 4: "ONE DRAGON", 8: "NO ARMY", 12: "NO FEAR?"}
    quotes = [(0.1, talk2, "“I HAVE BEEN\nWAITING FOR YOU.”"), (talk2, drop - 0.12, "“THEN WAIT NO\nLONGER, WORM.”")]
    grade = lut(1.35, 1.05)

    def draw(t):
        (_, n, at, speed, z0, z1, x, y), age, k = pick(cuts, t)
        punch = 0.13 * np.exp(-age / 0.07) if t >= drop else 0
        shake = 16 * np.exp(-age / 0.09) if t >= drop else 0
        img = frame(shot(n, at + age * speed), z0 + (z1 - z0) * k + punch, x, y, shake * np.sin(t * 90), shake * np.cos(t * 77))
        img = cv2.LUT(img, grade)
        if t < drop:  # black and white until the drop
            grey = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
            img = shade(cv2.merge([grey] * 3), 1.1)
            for s, e, q in quotes:
                if s <= t < e:
                    put(img, text(q, "anton", 92, stroke=5), W * 0.48, H * 0.70, 1, min(1, (t - s) / 0.15))
            if t > drop - 0.12:
                img[:] = 0
        else:
            if age < 0.09:
                img = cv2.add(img, np.full_like(img, int(150 * (1 - age / 0.09))))
            i = int((t - drop) / b + 1e-6)
            word = words[i // 4 * 4]
            put(img, text(word, "anton", 190, glow=(255, 40, 20)), W * 0.48, H * 0.27, pop((t - drop) % bar, 0.12, 0.6))
            img = shade(img, 0.8)
        return img
    return dur, draw, m, True


def pov():
    ln, _ = lines("pov", [1.0, 0.5, 0.35, 1.35, 0.7, 0.8, 0], start=1.0)
    look = ln[6][0]
    dur = look + 2.6
    m = Mix(dur)
    m.fire(0.16)
    m.pad((36.7, 55, 58.3), 0, look, 0.12)
    t0, gap = 0.0, 0.95
    while t0 < look - 0.4:  # heartbeat that speeds up
        for d, g in ((0, 0.6), (0.17, 0.4)):
            m.add("fx", np.sin(2 * np.pi * 52 * secs(0.2)) * hit(0.2, 0.004, 0.05), t0 + d, g)
        t0 += gap
        gap = max(0.42, gap * 0.94)
    for k in range(int(ln[1][0] / 0.52)):
        m.add("fx", noise(0.12, 120, 1800) * hit(0.12, 0.002, 0.025), 0.2 + k * 0.52, 0.22)
    for s, _, _, x in ln:
        m.add("voice", x, s, 1.0)
    jump = ln[3][0]
    m.growl(ln[1][0] - 0.3, 2.2, 46, 0.25)
    m.whoosh(jump + 0.75, 0.5, 0.6)
    m.spark(jump + 1.75, 0.45)
    m.boom(jump + 1.75, 0.6)
    m.riser(look, 2.2, 0.35)
    m.boom(look + 0.05, 1.0, 34)
    m.growl(look + 0.1, 2.3, 40, 0.5)
    cuts = [(0, "s1", 0.0, 0.95, 1.05, 1.5, .45, .55), (ln[1][0] - 0.3, "s2", 0.9, 0.9, 1.25, 1.6, .50, .45), (ln[2][0] - 0.1, "s3", 0.9, 1.0, 1.15, 1.35, .5, .42),
            (jump - 0.1, "s4", 0.3, 1.1, 1.3, 1.5, .62, .60), (ln[4][0] - 0.1, "s5", 0.0, 0.7, 1.05, 1.5, .28, .43), (ln[5][0] - 0.2, "s5", 1.8, 0.6, 1.8, 2.3, .20, .41),
            (look, "s2", 3.2, 0.2, 2.2, 3.4, .50, .43)]
    grade = lut(1.12, 1.0)

    def draw(t):
        (_, n, at, speed, z0, z1, x, y), age, k = pick(cuts, t)
        img = frame(shot(n, at + age * speed), (z0 + (z1 - z0) * k) * 1.02, x, y, 11 * np.sin(t * 2.3) + 5 * np.sin(t * 7.1), 9 * np.sin(t * 3.1 + 1) + 7 * abs(np.sin(t * 6)) * (n == "s1"), 0.8 * np.sin(t * 1.7))
        img = shade(cv2.LUT(img, grade), 1.0 + 0.6 * max(0, np.sin(t * 6.5)) * (t > ln[4][0]))
        if t >= look:
            if age < 0.12:
                img = cv2.add(img, np.full_like(img, int(230 * (1 - age / 0.12))))
            if age > 1.9:
                img = cv2.convertScaleAbs(img, alpha=max(0, 1 - (age - 1.9) / 0.5))
        else:
            put(img, text("POV: you came back\nto fight the dragon alone", "bold", 58, fill=(20, 20, 20), box=(255, 255, 255, 240)), W * 0.47, H * 0.185)
        for s, e, words, _ in ln:
            if s - 0.05 <= t < e + 0.35:
                put(img, text(words.replace("do, don't", "do,\ndon't"), "bold", 70, stroke=6), W * 0.47, H * 0.69, 1, min(1, (t - s + 0.05) / 0.1))
        return img
    return dur, draw, m, False


def lore():
    ln, end = lines("lore", [0.18, 0.12, 0.12, 0.3, 0.2, 0.18, 0.55, 0.15, 0.06], start=0.05)
    dur = end
    m = Mix(dur)
    m.fire(0.05)
    step = 0.5
    for k in range(int(dur / step)):  # tense pulse
        t = secs(0.3)
        m.add("music", np.tanh(2 * np.sin(2 * np.pi * (73.4 if k % 8 < 6 else 69.3) * t)) * np.exp(-t / 0.09), k * step, 0.13)
        m.add("music", noise(0.03, 5000, 12000) * hit(0.03, 0.001, 0.008), k * step + step / 2, 0.10, 0.3 * (-1) ** k)
    m.pad((73.4, 110, 146.8, 174.6), 0, dur, 0.09)
    for s, _, _, x in ln:
        m.add("voice", x, s)
    cuts = [(0, "s5", 0.6, 0.8, 1.7, 1.9, .22, .42), (ln[1][0] - 1.15, "s3", 0.1, 1.0, 1.0, 1.15, .5, .4), (ln[1][0], "s3", 1.4, 0.8, 1.5, 1.7, .5, .36),
            (ln[2][0], "s6", 0.9, 0.7, 1.0, 1.0, .5, .6), (ln[2][0] + 1.7, "s6", 0.0, 0.7, 1.7, 1.4, .4, .75), (ln[3][0], "s1", 0.0, 0.8, 2.6, 2.1, .62, .47),
            (ln[3][0] + 1.25, "s2", 0.8, 1.0, 1.3, 1.5, .50, .45), (ln[4][0], "s1", 0.6, 1.0, 1.15, 1.35, .45, .58), (ln[4][0] + 1.5, "s4", 0.7, 1.0, 1.35, 1.5, .62, .6),
            (ln[5][0], "s2", 2.4, 0.9, 1.1, 1.3, .50, .45), (ln[6][0], "s5", 1.0, 0.6, 1.9, 2.7, .21, .405), (ln[7][0], "s5", 2.0, 0.6, 1.6, 1.8, .85, .55),
            (ln[7][0] + 1.6, "s6", 0.4, 0.8, 1.4, 1.1, .4, .75), (ln[8][0] - 0.05, "s5", 0.2, 0.8, 1.6, 1.7, .22, .42)]
    for c in cuts[1:]:
        m.whoosh(c[0], 0.16)
    m.boom(0, 0.7)
    m.riser(ln[6][0] + 0.9, 1.4, 0.22)
    m.boom(ln[6][0] + 0.9, 0.8)
    m.growl(ln[3][0] + 1.2, 1.6, 50, 0.22)
    m.spark(ln[4][0] + 2.7, 0.2)
    grade = lut(1.15, 0.95)

    def draw(t):
        (_, n, at, speed, z0, z1, x, y), age, k = pick(cuts, t)
        img = shade(cv2.LUT(frame(shot(n, at + age * speed), z0 + (z1 - z0) * k + 0.08 * np.exp(-age / 0.06), x, y), grade), 0.7)
        karaoke(img, ln, t, H * 0.66, "black", 104, stroke=10)
        return img
    return dur, draw, m, True


def three():
    ln, end = lines("three", [0.35, 0.75, 0.6, 0.9, 1.0], start=0.1)
    dur = end
    m = Mix(dur)
    m.fire(0.06)
    for k in range(int(dur / 0.36)):  # low string figure
        t, f = secs(0.4), [73.4, 87.3, 110, 87.3, 69.3, 82.4, 110, 82.4][k % 8]
        m.add("music", sum(np.sin(2 * np.pi * f * h * t) / h ** 1.3 for h in range(1, 7)) * hit(0.4, 0.02, 0.14), k * 0.36, 0.11, 0.2 * (-1) ** k)
    m.pad((36.7, 73.4), 0, dur, 0.10)
    for s, _, _, x in ln:
        m.add("voice", x, s)
    marks = [ln[1][0], ln[2][0], ln[3][0]]
    for s in marks:
        m.boom(s, 0.9)
    for s in marks[:2]:
        m.whoosh(s, 0.3)
    m.riser(marks[2], 1.0, 0.3)
    m.growl(marks[2] + 1.6, 2.0, 44, 0.35)
    cuts = [(0, "s2", 0.8, 0.9, 1.3, 1.5, .50, .45), (1.6, "s3", 0.2, 1.0, 1.05, 1.2, .5, .42), (marks[0], "s6", 0.2, 0.9, 1.5, 1.1, .45, .7),
            (marks[1], "s3", 1.2, 0.7, 1.5, 1.6, .5, .37), (marks[1] + 1.5, "s1", 0.3, 0.9, 1.6, 1.9, .55, .5), (marks[1] + 2.9, "s4", 1.7, 1.0, 1.5, 1.7, .5, .6),
            (marks[2], "s5", 0.4, 0.7, 1.05, 1.3, .5, .45), (marks[2] + 1.7, "s5", 1.8, 0.5, 2.0, 2.6, .21, .405), (ln[4][0] - 0.1, "s6", 1.0, 0.7, 1.0, 1.0, .5, .5)]
    items = ["LOOKED IT IN THE EYES", "IGNORED THE WARNING", "BUILT THE BRIDGE"]
    shown = [marks[2] + 0.95, marks[1] + 0.85, marks[0] + 0.85]
    gold, grade = (255, 205, 96), lut(1.18, 0.98)

    def draw(t):
        (_, n, at, speed, z0, z1, x, y), age, k = pick(cuts, t)
        img = shade(cv2.LUT(frame(shot(n, at + age * speed), z0 + (z1 - z0) * k, x, y), grade), 0.9)
        put(img, text("3 MISTAKES THAT\nCOST A KINGDOM", "cinzel", 74, fill=gold, stroke=6), W * 0.48, H * 0.16)
        for i, (item, s) in enumerate(zip(items, shown)):  # the list fills in from 3 to 1
            on = t >= s
            tint = [(255, 205, 96), (225, 225, 235), (214, 140, 80)][i]
            put(img, text(f"{i + 1}.", "black", 64, fill=tint, stroke=6), W * 0.10, H * (0.285 + 0.045 * i))
            if on:
                lab = text(item, "black", 48, stroke=6)
                put(img, lab, W * 0.145 + lab[0].shape[1] / 2, H * (0.285 + 0.045 * i), pop(t - s, 0.15, 0.4))
        for s, num in zip(marks, "321"):
            if s <= t < s + 0.75:
                img = cv2.convertScaleAbs(img, alpha=0.55)
                put(img, text(num, "cinzel", 640, fill=gold, stroke=8), W * 0.48, H * 0.56, pop(t - s, 0.18, 0.9), min(1, (s + 0.75 - t) / 0.15))
        if t >= ln[4][0] - 0.05:
            put(img, text("WHICH ONE WAS\nTHE WORST?", "cinzel", 88, stroke=8), W * 0.48, H * 0.60, pop(t - ln[4][0], 0.15, 0.3))
        elif not any(s <= t < s + 0.75 for s in marks):
            karaoke(img, ln, t, H * 0.68, "black", 66, stroke=7, per=4, accent=gold)
        return img
    return dur, draw, m, False


def wipe():
    ln, end = lines("wipe", [0.35, 0.3, 0.25, 0.7, 0.75, 0.75, 1.15, 1.1], start=0.1)
    dur = end
    m = Mix(dur)
    notes = [293.7, 440, 587.3, 440, 349.2, 440, 698.5, 440]
    for k in range(int(dur / 0.22)):  # light pulsing arpeggio
        t = secs(0.35)
        m.add("music", np.sin(2 * np.pi * notes[k % 8] * t + 1.2 * np.sin(2 * np.pi * notes[k % 8] * 2 * t) * np.exp(-t / 0.05)) * hit(0.35, 0.003, 0.09), k * 0.22, 0.13, 0.4 * (-1) ** k)
        if k % 4 == 0:
            m.add("music", np.sin(2 * np.pi * 55 * secs(0.3)) * hit(0.3, 0.002, 0.08), k * 0.22, 0.4)
    m.pad((73.4, 146.8, 220), 0, dur, 0.10)
    for s, _, _, x in ln:
        m.add("voice", x, s)
    # (start, shot, source second, speed, wipe start, wipe end, direction)  before the wipe the grey layout shows
    c = [(0, "s4", 0.6, 0.9, 99, 99, 0), (ln[1][0] - 0.1, "s4", 0.6, 0.9, 0, 0, 0), (ln[2][0] - 0.1, "s1", 0.0, 0.9, 1.0, 1.9, 0),
         (ln[3][0], "s6", 0.0, 0.9, 0.6, 1.8, 1), (ln[4][0] - 0.15, "s2", 1.2, 0.9, 0.35, 1.0, 0), (ln[5][0] - 0.15, "s3", 0.4, 0.9, 0.35, 1.0, 1),
         (ln[6][0] - 0.15, "s4", 0.8, 0.9, 0.35, 1.3, 0), (ln[7][0] - 0.15, "s5", 0.4, 0.8, 0.3, 1.2, 1)]
    # first shot is finished film, second is pure grey
    for x in c[2:]:
        m.whoosh(x[0] + (x[4] + x[5]) / 2, 0.35, max(0.4, x[5] - x[4]))
        m.add("fx", noise(0.04, 1500, 6000) * hit(0.04, 0.001, 0.008), x[0], 0.4)
    m.boom(c[1][0], 0.7)

    def draw(t):
        (_, n, at, speed, w0, w1, side), age, k = pick(c, t)
        z = 1.0 + 0.05 * k
        s = at + age * speed
        if w0 == 99:
            share = 1.0
        elif w1 == 0:
            share = 0.0
        else:
            share = float(np.clip((age - w0) / (w1 - w0), 0, 1))
            share = share * share * (3 - 2 * share)
        done = frame(shot(n, s), z) if share > 0 else None
        grey = frame(shot(f"clay_{n}", s, A.clay), z) if share < 1 else None
        x = int(W * share)
        if grey is None:
            img = done
        elif done is None:
            img = grey
        else:
            img = grey
            if side:
                img[:, W - x:] = done[:, W - x:]
                x = W - x
            else:
                img[:, :x] = done[:, :x]
            cv2.line(img, (x, 0), (x, H), (255, 255, 255), 8)
            cv2.circle(img, (x, H // 2), 34, (255, 255, 255), -1)
        name = "FINISHED SHOT" if share > 0.5 else "3D LAYOUT"
        put(img, text(name, "mono", 50, fill=(255, 255, 255) if share > 0.5 else (20, 20, 20), box=(200, 60, 20, 235) if share > 0.5 else (255, 255, 255, 235)), W * 0.48, H * 0.15)
        karaoke(img, ln, t, H * 0.70, "black", 82, stroke=9, per=4, accent=(90, 230, 255))
        return img
    return dur, draw, m, False


STYLES = {"beat": beat, "pov": pov, "lore": lore, "three": three, "wipe": wipe}


def main():
    global A
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ("clips", "clay", "voices", "quotes", "fonts", "out"):
        ap.add_argument(f"--{name}", required=True)
    ap.add_argument("--only", default=",".join(STYLES))
    ap.add_argument("--stills", default="")
    A = ap.parse_args()
    Path(A.out).mkdir(parents=True, exist_ok=True)
    for name in A.only.split(","):
        dur, draw, mix, loop = STYLES[name]()
        count = round(dur * FPS)
        print(f"{name}: {dur:.2f} s")
        if A.stills:
            for t in map(float, A.stills.split(",")):
                if t < dur:
                    cv2.imwrite(f"{A.out}/{name}_{t:05.2f}.jpg", draw(t))
            continue
        with tempfile.TemporaryDirectory() as tmp:
            mix.write(f"{tmp}/mix.wav", loop)
            enc = subprocess.Popen(
                ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", f"{tmp}/mix.wav",
                 "-af", "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000", "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p",
                 "-c:a", "aac", "-b:a", "256k", "-t", f"{count / FPS:.4f}", "-movflags", "+faststart", f"{A.out}/{name}.mp4"], stdin=subprocess.PIPE)
            for i in range(count):
                enc.stdin.write(draw(i / FPS).tobytes())
            enc.stdin.close()
            if enc.wait():
                raise SystemExit(f"{name}: encoding failed")


if __name__ == "__main__":
    main()
