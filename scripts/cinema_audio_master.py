#!/usr/bin/env python3
"""
Chronicles of Arda — Studio Cinema Audio Mastering & Orchestral/Foley Engine (Zero GPU!)
Generates 100% original copyright-free, lush studio-reverbed atmospheric soundscapes:
  - rain_hearth  : Soft Beleriand rain + warm stone-hearth wood crackles + gentle cello pad
  - battle_wind  : Sweeping stereo highland wind + warm bowed double-bass/brass swell + deep rumble
  - valinor_harp : Karplus-Strong physical-modeled Celtic harp + warm detuned orchestral string ensemble

Plus true FFmpeg dynamic sidechain ducking (`sidechaincompress`) + YouTube/Spotify `-14 LUFS` mastering!
"""
import argparse
import os
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
FFMPEG = str(ROOT / "node_modules/ffmpeg-static/ffmpeg")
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


def generate_foley_bed(preset: str, duration_sec: float, out_wav: str):
    """Synthesize a lush, studio-reverbed stereo cinema score/foley bed (100% original IP, pure CPU)."""
    tile_sec = min(max(16.0, duration_sec), 32.0)
    n = int(tile_sec * SR)
    t = np.linspace(0.0, tile_sec, n, endpoint=False, dtype=np.float32)
    rng = np.random.default_rng(77)

    if preset == "rain_hearth":
        # Natural stereo Beleriand rain (filtered pink noise) + warm hearth rumble + soft wooden crackles + dark D-minor cello
        rain_l = _bandpass(_pink_noise(n, rng), 350.0, 3200.0) * 0.16
        rain_r = _bandpass(_pink_noise(n, rng), 350.0, 3200.0) * 0.16
        hearth = _bandpass(_pink_noise(n, rng), 45.0, 220.0) * 0.22
        crackles = np.zeros(n, dtype=np.float32)
        for pos in rng.integers(800, n - 800, size=int(tile_sec * 3.0)):
            plen = int(rng.integers(50, 150))
            env = np.exp(-np.linspace(0, 7, plen, dtype=np.float32))
            crackles[pos : pos + plen] += rng.standard_normal(plen).astype(np.float32) * env * float(rng.uniform(0.04, 0.11))
        crackles = _bandpass(crackles, 500.0, 3500.0)
        str_l, str_r = _bowed_string_chord(t, [73.42, 110.0, 174.61, 220.0], rng)  # Warm Dm cello chord
        left = rain_l + hearth + crackles * 0.6 + str_l * 0.34
        right = rain_r + hearth * 0.96 + np.roll(crackles, 240) * 0.6 + str_r * 0.34
        reverb_af = "aecho=0.8:0.78:45|90:0.25|0.18,lowpass=f=3600"

    elif preset == "valinor_harp":
        # Lush 4-bar Tolkien D-minor orchestral string progression + Karplus-Strong wooden Celtic harp arpeggios
        chords = [
            [73.42, 110.0, 146.83, 174.61, 220.0],  # Dm
            [58.27, 116.54, 146.83, 174.61, 220.0], # Bbmaj7
            [98.00, 146.83, 174.61, 233.08],        # Gm7
            [110.0, 146.83, 164.81, 220.0],         # Asus4 -> A
        ]
        bar_n = n // 4
        str_l = np.zeros(n, dtype=np.float32)
        str_r = np.zeros(n, dtype=np.float32)
        xf_n = int(SR * 1.4)
        for idx, ch in enumerate(chords):
            st = idx * bar_n
            en = n if idx == 3 else (idx + 1) * bar_n
            seg_t = np.linspace(0.0, (en - st) / SR, en - st, endpoint=False, dtype=np.float32)
            sl, sr_ = _bowed_string_chord(seg_t, ch, rng)
            env = np.ones(en - st, dtype=np.float32)
            f = min(xf_n, (en - st) // 3)
            env[:f] *= np.linspace(0.0, 1.0, f, dtype=np.float32)
            env[-f:] *= np.linspace(1.0, 0.0, f, dtype=np.float32)
            str_l[st:en] += sl * env
            str_r[st:en] += sr_ * env

        # Gentle acoustic Celtic harp plucks (sparse, unhurried, deeply atmospheric)
        harp_notes = [293.66, 349.23, 440.0, 523.25, 440.0, 329.63, 293.66, 261.63]
        harp_l = np.zeros(n, dtype=np.float32)
        harp_r = np.zeros(n, dtype=np.float32)
        step = int(SR * 1.9)
        for idx, start in enumerate(range(int(SR * 0.8), n - int(SR * 2.5), step)):
            freq = harp_notes[idx % len(harp_notes)]
            pluck = _karplus_strong_pluck(freq, 2.8, rng)
            plen = min(len(pluck), n - start)
            pan = 0.30 if idx % 2 == 0 else 0.70
            harp_l[start : start + plen] += pluck[:plen] * (1.0 - pan * 0.45) * 0.42
            harp_r[start : start + plen] += pluck[:plen] * (0.55 + pan * 0.45) * 0.42

        left = str_l * 0.62 + harp_l
        right = str_r * 0.62 + harp_r
        reverb_af = "aecho=0.8:0.86:65|140|230:0.35|0.24|0.14,lowpass=f=3400"

    else:
        # battle_wind: Sweeping stereo highland wind + dark Tolkien bowed cello/contrabass drone + subtle low rumble
        wind_l = _bandpass(_pink_noise(n, rng), 90.0, 950.0) * (0.18 + 0.14 * np.sin(2 * np.pi * 0.09 * t))
        wind_r = _bandpass(_pink_noise(n, rng), 90.0, 950.0) * (0.18 + 0.14 * np.sin(2 * np.pi * 0.09 * t + 1.5))
        rumble = _bandpass(_pink_noise(n, rng), 35.0, 110.0) * 0.24
        str_l, str_r = _bowed_string_chord(t, [55.0, 82.41, 110.0, 130.81], rng)  # Deep A-minor tragic contrabass/cello
        left = wind_l + rumble + str_l * 0.48
        right = wind_r + rumble * 0.95 + str_r * 0.48
        reverb_af = "aecho=0.8:0.82:70|155:0.30|0.18,lowpass=f=2800"

    # Normalize cleanly & fade tile edges so looping is click-free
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

    # Apply lush cathedral hall reverb & loop to exact duration via FFmpeg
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
    ap.add_argument("--preset", choices=["rain_hearth", "valinor_harp", "battle_wind"], default="valinor_harp")
    ap.add_argument("--duration", type=float, default=30.0)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    generate_foley_bed(args.preset, args.duration, args.out)
    print(f"Generated studio {args.preset} bed -> {args.out}")


if __name__ == "__main__":
    main()
