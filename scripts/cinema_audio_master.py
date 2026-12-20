#!/usr/bin/env python3
"""
Chronicles of Arda — Studio Cinema Audio Mastering & Orchestral/Foley Engine (Zero GPU!)
Generates 100% original copyright-free, lush studio-reverbed atmospheric soundscapes:
  - rain_hearth  : Soft Beleriand rain + warm stone-hearth wood crackles + gentle cello pad
  - battle_wind  : Sweeping stereo highland wind + warm bowed double-bass/brass swell + deep rumble
  - valinor_harp : Karplus-Strong physical-modeled Celtic harp + warm detuned orchestral string ensemble

Plus true FFmpeg dynamic sidechain ducking (`sidechaincompress`) + YouTube/Spotify `-14 LUFS` mastering!
"""
from __future__ import annotations

import argparse
import os
import subprocess
from pathlib import Path

try:
    import numpy as np
    import soundfile as sf
except ImportError:  # pragma: no cover - optional for --list-presets / --match-text / --dry-run
    np = None  # type: ignore[assignment]
    sf = None  # type: ignore[assignment]

ROOT = Path(__file__).resolve().parent.parent
FFMPEG = str(ROOT / "node_modules/ffmpeg-static" / ("ffmpeg.exe" if os.name == "nt" else "ffmpeg"))
if not os.path.exists(FFMPEG):
    FFMPEG = "ffmpeg"

SR = 48000


def _one_pole_lp(x: np.ndarray, cutoff_hz: float) -> np.ndarray:
    """Fast vectorizable smooth low-pass filter using FFT brick-wall with soft rolloff."""
    n = len(x)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    spec = np.fft.rfft(x)
    # Smooth 2nd-order Butterworth-like rolloff
    resp = 1.0 / np.sqrt(1.0 + (freqs / max(20.0, cutoff_hz)) ** 4)
    return np.fft.irfft(spec * resp, n=n).astype(np.float32)


def _bandpass(x: np.ndarray, lo_hz: float, hi_hz: float) -> np.ndarray:
    n = len(x)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    spec = np.fft.rfft(x)
    hp = 1.0 / np.sqrt(1.0 + (max(10.0, lo_hz) / np.maximum(freqs, 1e-3)) ** 4)
    lp = 1.0 / np.sqrt(1.0 + (freqs / max(lo_hz + 10.0, hi_hz)) ** 4)
    return np.fft.irfft(spec * hp * lp, n=n).astype(np.float32)


def _pink_noise(n: int, rng: np.random.Generator) -> np.ndarray:
    w = rng.standard_normal(n).astype(np.float32)
    spec = np.fft.rfft(w)
    freqs = np.fft.rfftfreq(n, d=1.0 / SR)
    spec *= 1.0 / np.maximum(freqs, 20.0) ** 0.55
    spec[0] = 0
    out = np.fft.irfft(spec, n=n).astype(np.float32)
    return out / (np.max(np.abs(out)) + 1e-6)


def _bowed_string_chord(t: np.ndarray, freqs: list[float], rng: np.random.Generator) -> tuple[np.ndarray, np.ndarray]:
    """Warm, detuned orchestral cello/viola ensemble (filtered sawtooth harmonics, zero harsh sine buzz)."""
    n = len(t)
    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)
    for f in freqs:
        for detune_cents, pan in ((-7.0, 0.25), (-2.5, 0.42), (3.0, 0.58), (8.0, 0.75)):
            f_det = f * (2.0 ** (detune_cents / 1200.0))
            vib = 0.0022 * np.sin(2 * np.pi * (4.3 + pan) * t + rng.uniform(0, 6.28))
            phase = 2 * np.pi * f_det * t + np.cumsum(vib) * (2 * np.pi / SR)
            # Soft warm harmonic stack (fundamental + 2nd + 3rd + gentle 4th/5th -> lush cello timber)
            sig = (
                0.55 * np.sin(phase)
                + 0.28 * np.sin(2 * phase + 0.3)
                + 0.14 * np.sin(3 * phase + 0.7)
                + 0.06 * np.sin(4 * phase + 1.1)
                + 0.03 * np.sin(5 * phase + 1.5)
            ).astype(np.float32)
            # Gentle slow bow swell
            swell = (0.72 + 0.28 * np.sin(2 * np.pi * (0.06 + 0.02 * pan) * t + pan * 3.1)).astype(np.float32)
            sig *= swell
            left += sig * (1.0 - pan * 0.45)
            right += sig * (0.55 + pan * 0.45)
    norm = max(1.0, len(freqs) * 2.2)
    left = _one_pole_lp(left / norm, 1350.0)
    right = _one_pole_lp(right / norm, 1350.0)
    return left, right


def _karplus_strong_pluck(freq: float, dur_sec: float, rng: np.random.Generator, damping: float = 0.9965) -> np.ndarray:
    """Physical-modeled wooden Celtic harp pluck via Karplus-Strong string resonance."""
    n = int(SR * dur_sec)
    period = max(8, int(round(SR / freq)))
    # Warm filtered noise burst for finger-on-gut-string attack (no harsh click)
    init = rng.standard_normal(period).astype(np.float32)
    init = np.convolve(init, np.array([0.2, 0.6, 0.2], dtype=np.float32), mode="same")
    init -= init.mean()
    out = np.zeros(n, dtype=np.float32)
    out[:period] = init
    # Fast vectorized block Karplus-Strong feedback
    for start in range(period, n, period):
        end = min(n, start + period)
        prev = out[start - period : end - period]
        prev_shift = np.roll(prev, 1)
        prev_shift[0] = out[start - period - 1]
        out[start:end] = 0.5 * damping * (prev + prev_shift)
    # Soft finger attack envelope (12ms) + gentle exponential release
    att = min(int(SR * 0.012), n)
    out[:att] *= np.linspace(0.0, 1.0, att, dtype=np.float32)
    out = _one_pole_lp(out, 2800.0)
    mx = float(np.max(np.abs(out))) + 1e-6
    return (out / mx) * 0.28


ALL_PRESETS: tuple[str, ...] = (
    "rain_hearth",
    "valinor_harp",
    "battle_wind",
    "doriath_starlight",
    "angband_iron_dread",
    "dragon_fire_doom",
    "gondolin_marble_majesty",
    "numenor_sea_tempest",
    "forging_rings_mithril",
    "elven_lament_elegy",
)


def match_scene_audio_preset(text: str, default_preset: str = "valinor_harp") -> str:
    """Classify scene heading/dialogue mood to the best matching cinema audio stem."""
    t = str(text or "").lower()
    if any(k in t for k in ("numenor", "sea", "ship", "tempest", "wave", "harbor", "ocean", "sail", "akallab")):
        return "numenor_sea_tempest"
    if any(k in t for k in ("glaurung", "ancalagon", "dragon", "smaug", "flame", "fire", "breathe", "roar")):
        return "dragon_fire_doom"
    if any(k in t for k in ("ring", "forge", "eregion", "mithril", "celebrimbor", "anvil", "hammer", "craft")):
        return "forging_rings_mithril"
    if any(k in t for k in ("angband", "morgoth", "sauron", "thangorodrim", "throne", "iron", "dungeon", "tol-in-gaurhoth", "orc", "barad")):
        return "angband_iron_dread"
    if any(k in t for k in ("gondolin", "turgon", "echor", "marble", "citadel", "glorfindel", "gates", "brass")):
        return "gondolin_marble_majesty"
    if any(k in t for k in ("doriath", "melian", "thingol", "menegroth", "nightingale", "starlight", "silmaril", "luthien")):
        return "doriath_starlight"
    if any(k in t for k in ("lament", "grief", "tears", "nirnaeth", "death", "fall", "grave", "farewell", "sorrow", "turin", "nienor")):
        return "elven_lament_elegy"
    if any(k in t for k in ("battle", "war", "siege", "sword", "charge", "wrath", "army", "host", "clash")):
        return "battle_wind"
    if any(k in t for k in ("hearth", "rain", "cabin", "hall", "firelight", "council", "tavern", "night", "winter")):
        return "rain_hearth"
    return default_preset if default_preset in ALL_PRESETS else "valinor_harp"


def generate_foley_bed(preset: str, duration_sec: float, out_wav: str):
    """Synthesize a lush, studio-reverbed stereo cinema score/foley bed (100% original IP, pure CPU)."""
    if np is None or sf is None:
        raise RuntimeError("numpy and soundfile are required to synthesize cinema foley/score WAV beds")
    tile_sec = min(max(16.0, duration_sec), 72.0)
    n = int(tile_sec * SR)
    t = np.linspace(0.0, tile_sec, n, endpoint=False, dtype=np.float32)
    rng = np.random.default_rng(sum(ord(c) for c in preset) + 77)

    def _string_bars(chords: list[list[float]], amp: float = 0.56) -> tuple[np.ndarray, np.ndarray]:
        bar_n = max(SR, n // len(chords))
        sl_tot = np.zeros(n, dtype=np.float32)
        sr_tot = np.zeros(n, dtype=np.float32)
        xf_n = int(SR * 1.4)
        for idx, ch in enumerate(chords):
            st = idx * bar_n
            if st >= n:
                break
            en = n if idx == len(chords) - 1 else min(n, (idx + 1) * bar_n)
            seg_t = np.linspace(0.0, (en - st) / SR, en - st, endpoint=False, dtype=np.float32)
            sl, sr_ = _bowed_string_chord(seg_t, ch, rng)
            env = np.ones(en - st, dtype=np.float32)
            f = min(xf_n, (en - st) // 3)
            if f > 0:
                env[:f] *= np.linspace(0.0, 1.0, f, dtype=np.float32)
                env[-f:] *= np.linspace(1.0, 0.0, f, dtype=np.float32)
            sl_tot[st:en] += sl * env * amp
            sr_tot[st:en] += sr_ * env * amp
        return sl_tot, sr_tot

    def _harp_layer(notes: list[float], interval_sec: float = 1.9, gain: float = 0.40) -> tuple[np.ndarray, np.ndarray]:
        hl = np.zeros(n, dtype=np.float32)
        hr = np.zeros(n, dtype=np.float32)
        step = max(SR // 2, int(SR * interval_sec))
        for idx, start in enumerate(range(int(SR * 0.7), n - int(SR * 2.2), step)):
            freq = notes[idx % len(notes)]
            pluck = _karplus_strong_pluck(freq, 2.8, rng)
            plen = min(len(pluck), n - start)
            pan = 0.28 if idx % 2 == 0 else 0.72
            hl[start : start + plen] += pluck[:plen] * (1.0 - pan * 0.45) * gain
            hr[start : start + plen] += pluck[:plen] * (0.55 + pan * 0.45) * gain
        return hl, hr

    if preset == "rain_hearth":
        rain_l = _bandpass(_pink_noise(n, rng), 350.0, 3200.0) * 0.16
        rain_r = _bandpass(_pink_noise(n, rng), 350.0, 3200.0) * 0.16
        hearth = _bandpass(_pink_noise(n, rng), 45.0, 220.0) * 0.22
        crackles = np.zeros(n, dtype=np.float32)
        for pos in rng.integers(800, max(900, n - 800), size=int(tile_sec * 3.0)):
            plen = int(rng.integers(50, 150))
            env = np.exp(-np.linspace(0, 7, plen, dtype=np.float32))
            crackles[pos : pos + plen] += rng.standard_normal(plen).astype(np.float32) * env * float(rng.uniform(0.04, 0.11))
        crackles = _bandpass(crackles, 500.0, 3500.0)
        str_l, str_r = _bowed_string_chord(t, [73.42, 110.0, 174.61, 220.0], rng)
        left = rain_l + hearth + crackles * 0.6 + str_l * 0.34
        right = rain_r + hearth * 0.96 + np.roll(crackles, 240) * 0.6 + str_r * 0.34
        reverb_af = "aecho=0.8:0.78:45|90:0.25|0.18,lowpass=f=3600"

    elif preset == "valinor_harp":
        chords = [
            [73.42, 110.0, 146.83, 174.61, 220.0],
            [58.27, 116.54, 146.83, 174.61, 220.0],
            [98.00, 146.83, 174.61, 233.08],
            [110.0, 146.83, 164.81, 220.0],
        ]
        str_l, str_r = _string_bars(chords, amp=0.62)
        harp_l, harp_r = _harp_layer([293.66, 349.23, 440.0, 523.25, 440.0, 329.63, 293.66, 261.63], 1.9, 0.42)
        left, right = str_l + harp_l, str_r + harp_r
        reverb_af = "aecho=0.8:0.86:65|140|230:0.35|0.24|0.14,lowpass=f=3400"

    elif preset == "doriath_starlight":
        chords = [
            [82.41, 123.47, 164.81, 246.94],
            [65.41, 130.81, 164.81, 246.94],
            [73.42, 146.83, 185.00, 220.0],
            [61.74, 123.47, 164.81, 196.0],
        ]
        str_l, str_r = _string_bars(chords, amp=0.52)
        harp_l, harp_r = _harp_layer([329.63, 493.88, 659.25, 587.33, 493.88, 392.00], 1.6, 0.45)
        mist = _bandpass(_pink_noise(n, rng), 260.0, 1800.0) * 0.08
        left, right = str_l + harp_l + mist, str_r + harp_r + np.roll(mist, 180)
        reverb_af = "aecho=0.82:0.88:80|175|290:0.38|0.25|0.15,lowpass=f=3600"

    elif preset == "angband_iron_dread":
        rumble = _bandpass(_pink_noise(n, rng), 28.0, 95.0) * 0.34
        breath = _bandpass(_pink_noise(n, rng), 110.0, 620.0) * (0.14 + 0.12 * np.sin(2 * np.pi * 0.07 * t))
        chords = [
            [49.00, 73.42, 98.00, 103.83],
            [46.25, 69.30, 92.50, 110.00],
            [43.65, 65.41, 87.31, 98.00],
            [49.00, 73.42, 92.50, 116.54],
        ]
        str_l, str_r = _string_bars(chords, amp=0.60)
        left, right = rumble + breath + str_l, rumble * 0.95 + breath + str_r
        reverb_af = "aecho=0.85:0.88:95|210:0.36|0.22,lowpass=f=2200"

    elif preset == "dragon_fire_doom":
        fire_l = _bandpass(_pink_noise(n, rng), 70.0, 780.0) * (0.20 + 0.16 * np.sin(2 * np.pi * 0.13 * t))
        fire_r = _bandpass(_pink_noise(n, rng), 70.0, 780.0) * (0.20 + 0.16 * np.sin(2 * np.pi * 0.13 * t + 1.2))
        rumble = _bandpass(_pink_noise(n, rng), 30.0, 120.0) * 0.30
        str_l, str_r = _string_bars([[55.0, 82.41, 116.54, 164.81], [51.91, 77.78, 103.83, 155.56]], amp=0.58)
        left, right = fire_l + rumble + str_l, fire_r + rumble + str_r
        reverb_af = "aecho=0.82:0.84:65|145:0.32|0.20,lowpass=f=2600"

    elif preset == "gondolin_marble_majesty":
        chords = [
            [65.41, 98.00, 130.81, 196.00, 261.63],
            [73.42, 110.00, 146.83, 220.00, 293.66],
            [58.27, 87.31, 116.54, 174.61, 233.08],
            [65.41, 98.00, 146.83, 196.00, 246.94],
        ]
        str_l, str_r = _string_bars(chords, amp=0.64)
        harp_l, harp_r = _harp_layer([392.0, 523.25, 659.25, 587.33, 440.0, 392.0], 1.7, 0.36)
        left, right = str_l + harp_l, str_r + harp_r
        reverb_af = "aecho=0.8:0.86:70|160|260:0.36|0.24|0.14,lowpass=f=3800"

    elif preset == "numenor_sea_tempest":
        swell_l = _bandpass(_pink_noise(n, rng), 110.0, 1600.0) * (0.20 + 0.18 * np.sin(2 * np.pi * 0.11 * t))
        swell_r = _bandpass(_pink_noise(n, rng), 110.0, 1600.0) * (0.20 + 0.18 * np.sin(2 * np.pi * 0.11 * t + 0.9))
        deep_surf = _bandpass(_pink_noise(n, rng), 35.0, 130.0) * 0.25
        str_l, str_r = _string_bars([[61.74, 92.50, 123.47, 185.00], [55.00, 82.41, 110.00, 164.81]], amp=0.50)
        left, right = swell_l + deep_surf + str_l, swell_r + deep_surf + str_r
        reverb_af = "aecho=0.82:0.84:75|165:0.30|0.18,lowpass=f=3200"

    elif preset == "forging_rings_mithril":
        chords = [
            [73.42, 110.00, 146.83, 220.00],
            [69.30, 103.83, 138.59, 207.65],
            [65.41, 98.00, 130.81, 196.00],
            [73.42, 110.00, 164.81, 220.00],
        ]
        str_l, str_r = _string_bars(chords, amp=0.52)
        bell_l, bell_r = _harp_layer([440.0, 587.33, 659.25, 880.0, 523.25], 2.2, 0.34)
        ember = _bandpass(_pink_noise(n, rng), 80.0, 420.0) * 0.14
        left, right = str_l + bell_l + ember, str_r + bell_r + np.roll(ember, 140)
        reverb_af = "aecho=0.84:0.88:85|190|310:0.38|0.26|0.15,lowpass=f=3500"

    elif preset == "elven_lament_elegy":
        chords = [
            [65.41, 98.00, 130.81, 155.56],
            [58.27, 87.31, 116.54, 146.83],
            [51.91, 77.78, 103.83, 130.81],
            [49.00, 73.42, 98.00, 123.47],
        ]
        str_l, str_r = _string_bars(chords, amp=0.64)
        harp_l, harp_r = _harp_layer([261.63, 311.13, 392.00, 349.23, 293.66], 2.4, 0.30)
        left, right = str_l + harp_l, str_r + harp_r
        reverb_af = "aecho=0.82:0.86:75|165|260:0.35|0.24|0.14,lowpass=f=3100"

    else:
        # battle_wind
        wind_l = _bandpass(_pink_noise(n, rng), 90.0, 950.0) * (0.18 + 0.14 * np.sin(2 * np.pi * 0.09 * t))
        wind_r = _bandpass(_pink_noise(n, rng), 90.0, 950.0) * (0.18 + 0.14 * np.sin(2 * np.pi * 0.09 * t + 1.5))
        rumble = _bandpass(_pink_noise(n, rng), 35.0, 110.0) * 0.24
        str_l, str_r = _bowed_string_chord(t, [55.0, 82.41, 110.0, 130.81], rng)
        left = wind_l + rumble + str_l * 0.48
        right = wind_r + rumble * 0.95 + str_r * 0.48
        reverb_af = "aecho=0.8:0.82:70|155:0.30|0.18,lowpass=f=2800"

    mx = max(float(np.max(np.abs(left))), float(np.max(np.abs(right))), 1e-6)
    left = (left / mx) * 0.78
    right = (right / mx) * 0.78
    fade = int(SR * 1.4)
    ramp = np.linspace(0.0, 1.0, fade, dtype=np.float32)
    left[:fade] *= ramp
    right[:fade] *= ramp
    left[-fade:] *= ramp[::-1]
    right[-fade:] *= ramp[::-1]

    stereo = np.stack([np.clip(left, -0.95, 0.95), np.clip(right, -0.95, 0.95)], axis=1)
    raw_wav = out_wav.replace(".wav", "_raw_tile.wav")
    sf.write(raw_wav, stereo, SR, subtype="PCM_16")

    subprocess.run(
        [
            FFMPEG, "-y", "-v", "error",
            "-stream_loop", "-1", "-i", raw_wav,
            "-t", f"{duration_sec:.2f}",
            "-af", f"{reverb_af},afade=t=in:st=0:d=1.8,afade=t=out:st={max(0.5, duration_sec - 2.2):.2f}:d=2.2",
            "-c:a", "pcm_s16le", "-ar", str(SR), "-ac", "2", out_wav,
        ],
        check=True,
    )
    if os.path.exists(raw_wav):
        os.remove(raw_wav)


def master_cinema_audio(voice_wav: str, score_wav: str | None, foley_wav: str | None, out_wav: str):
    """True Cinema Broadcast Audio Mastering (-14 LUFS) with studio vocal warmth & sidechain ducking."""
    inputs = ["-i", voice_wav]
    beds = []
    idx = 1
    if score_wav and os.path.exists(score_wav):
        inputs.extend(["-i", score_wav])
        beds.append(f"[{idx}:a]volume=0.22,lowpass=f=3600[sc]")
        idx += 1
    if foley_wav and os.path.exists(foley_wav):
        inputs.extend(["-i", foley_wav])
        beds.append(f"[{idx}:a]volume=0.24,highpass=f=60,lowpass=f=4200[fo]")
        idx += 1

    if not beds:
        subprocess.run(
            [FFMPEG, "-y", "-v", "error", *inputs, "-af", "highpass=f=70,equalizer=f=130:t=q:w=1.2:g=2.0,equalizer=f=5500:t=q:w=1.5:g=-1.8,loudnorm=I=-14:TP=-1.0:LRA=9", "-ar", str(SR), "-ac", "2", out_wav],
            check=True,
        )
        return

    if len(beds) == 2:
        bed_mix = f"{';'.join(beds)};[sc][fo]amix=inputs=2:duration=shortest:normalize=0[bed_raw]"
    else:
        tag = "[sc]" if score_wav and os.path.exists(score_wav) else "[fo]"
        bed_mix = f"{beds[0]};{tag}anull[bed_raw]"

    fc = (
        f"[0:a]highpass=f=70,equalizer=f=130:t=q:w=1.2:g=2.0,equalizer=f=5500:t=q:w=1.5:g=-1.8,"
        f"acompressor=threshold=-20dB:ratio=2.4:attack=10:release=120,asplit=2[vo_main][vo_sc];"
        f"{bed_mix};"
        f"[bed_raw][vo_sc]sidechaincompress=threshold=0.020:ratio=5.5:attack=25:release=380:makeup=1[bed_duck];"
        f"[vo_main][bed_duck]amix=inputs=2:duration=first:dropout_transition=2:normalize=0,"
        f"loudnorm=I=-14:TP=-1.0:LRA=9,alimiter=limit=0.94[aout]"
    )
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", *inputs, "-filter_complex", fc, "-map", "[aout]", "-ar", str(SR), "-ac", "2", out_wav],
        check=True,
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preset", choices=list(ALL_PRESETS), default="valinor_harp")
    ap.add_argument("--duration", type=float, default=30.0)
    ap.add_argument("--out", default="")
    ap.add_argument("--list-presets", action="store_true")
    ap.add_argument("--match-text", default="")
    args = ap.parse_args()
    if args.list_presets:
        for p in ALL_PRESETS:
            print(p)
        return
    if args.match_text:
        print(match_scene_audio_preset(args.match_text, args.preset))
        return
    if not args.out:
        ap.error("--out is required when generating an audio bed")
    generate_foley_bed(args.preset, args.duration, args.out)
    print(f"Generated studio {args.preset} bed -> {args.out}")


if __name__ == "__main__":
    main()

