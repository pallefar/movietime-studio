#!/usr/bin/env python3
"""
Full 60-Second (15-Shot, ~55.6s @ 24fps) Parallel Movie Scene Producer & Showdown Sync:
  - Scene: "The Fall of Nargothrond — Túrin Turambar vs. Glaurung" (3 Acts, 15 shots)
  - Audio: Frame-accurate Microsoft Neural TTS (Narrator `en-GB-ThomasNeural`,
           deep resonant dragon Glaurung `en-US-ChristopherNeural`, Túrin `en-GB-RyanNeural`,
           distant Finduilas `en-GB-SoniaNeural`) + preserved/normalized native LTX-2.3
           scene soundtracks + continuous Nargothrond fire/wind & sword-clash Foley mix -> -15 LUFS!
  - MacBook M5 Max: Z-Image-Turbo Q4 keyframes + dgrauet/ltx-2.3-mlx-q4 I2V ->
                    `turin-glaurung-60s-mac-master.mp4`
  - Windows RTX 3090 (Parallel via Cloud Studio): FLUX.1-dev + LTX-Video-0.9.7-distilled ->
                    `turin-glaurung-60s-rtx3090-master.mp4`
"""
import argparse
import base64
import json
import os
import subprocess
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
SLUG = "turin-glaurung-60s"
OUT_DIR = ROOT / "data" / "projects" / PROJECT_ID / "motion_guides" / SLUG
KF_DIR = OUT_DIR / "ai_keyframes"
MAC_VID_DIR = OUT_DIR / "mac_videos"
WIN_VID_DIR = OUT_DIR / "rtx3090_videos"
AUDIO_DIR = OUT_DIR / "audio"
JOBS_FILE = OUT_DIR / "rtx3090_60s_jobs.json"
VIDEO_JOBS_FILE = OUT_DIR / "rtx3090_60s_video_jobs.json"
EDGE_TTS_BIN = ROOT / "companion-gpu-worker" / ".venv" / "bin" / "edge-tts"

COMPANION_URL = "http://127.0.0.1:8789"
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
TOKEN = os.environ.get("WORKER_API_TOKEN", "").strip()
if not TOKEN:
    sec = ROOT / "companion-gpu-worker" / "companion_secrets.json"
    if sec.exists():
        TOKEN = json.loads(sec.read_text(encoding="utf-8")).get("worker_token", "")

CINEMA_STYLE = (
    "35mm anamorphic live-action dark fantasy cinema film still, Peter Jackson and Alan Lee chiaroscuro lighting, "
    "shallow depth of field, slightly underexposed smoky twilight, organic film grain, warm firelight rimming matte "
    "chipped blackened armor and carved wet basalt stone, drifting volcanic embers, no text, no watermarks"
)

# Locked canonical character/creature DNA so Túrin & Glaurung stay visually consistent across all 15 shots
TURIN_DNA = (
    "lean intense dark-haired warrior Túrin Turambar in his late 20s with sharp features, scarred matte charcoal-black "
    "Elven plate armor, dark wool cloak, and iconic open-face gilded gold winged Dragon-helm of Dor-lómin, carrying "
    "matte black-iron sword Gurthang (cold dark steel, never flaming)"
)

GLAURUNG_DNA = (
    "colossal ancient blackened bronze-gold dragon Glaurung with curved dark horns, ash-dusted metallic scales, "
    "and glowing molten-gold reptilian slit eyes"
)

# Each tuple: (shot_num, seed, kf_prompt, vid_prompt, speaker, role, dialogue_text)
SHOTS_60S = [
    (
        1, 2001,
        "Wide aerial establishing shot over the dark misty River Narog gorge at twilight, towering carved gothic fortress gates of Nargothrond blazing with orange fire and rising volcanic smoke plumes, " + CINEMA_STYLE,
        "Sweeping aerial 35mm cinema camera gliding smoothly over the misty gorge toward the burning fortress gates as flames flicker and embers drift across the twilight sky",
        "Narrator", "narrator", "In the twilight of the First Age, the hidden realm of Nargothrond burned.",
    ),
    (
        2, 2202,
        f"Full-body front-three-quarter tracking shot centered on the shattered granite bridge of Nargothrond littered with smoking masonry, {TURIN_DNA} striding firmly forward along the center of the bridge through swirling ash mist, burning fortress archway softly behind him, {CINEMA_STYLE}",
        "Steady level medium-wide tracking shot keeping the full warrior and his gilded winged Dragon-helm centered in frame as he strides forward through curling smoke",
        None, None, None,
    ),
    (
        3, 2203,
        f"Medium rear-quarter over-shoulder shot behind {TURIN_DNA} facing the blazing granite archway in front of him, cleanly drawing the cold black-iron sword Gurthang from its scabbard with pale steel edges catching warm firelight, open-face gilded winged helm clearly visible, {CINEMA_STYLE}",
        "Steady over-shoulder push-in behind the warrior facing forward toward the burning gate as he raises his dark steel blade cleanly, camera stays behind him",
        "Narrator", "narrator", "Before the broken bridge, the Black Sword stood alone.",
    ),
    (
        4, 2204,
        f"Dramatic 50mm shot looking down the shattered bridge behind {TURIN_DNA} (wearing his gilded gold winged Dragon-helm) toward the blazing gothic archway of Nargothrond as thick ash clouds part revealing {GLAURUNG_DNA}'s massive horned silhouette stirring inside the fire, {CINEMA_STYLE}",
        "Locked 50mm cinema camera with subtle ground tremor as boiling ash and sparks part inside the blazing gate revealing the colossal dragon silhouette stirring in the flames",
        None, None, None,
    ),
    (
        5, 2005,
        "Epic wide confrontation shot on the shattered stone bridge, lone warrior Túrin standing small on lower left facing the colossal armored bronze-gold dragon Glaurung coiling out of the burning gates on the right, " + CINEMA_STYLE,
        "Slow dramatic push-in as the immense bronze-gold dragon lowers its massive horned head through swirling smoke over the lone warrior",
        None, None, None,
    ),
    (
        6, 2006,
        "Close-up of the colossal horned reptilian skull of ancient dragon Glaurung, dry ash-dusted bronze-gold scales, glowing molten-gold slit eyes, embers curling from his dark jaws, " + CINEMA_STYLE,
        "Intense 75mm close-up as the giant dragon's jaw opens slightly speaking with resonant menace, molten-gold eyes glowing and subtle heat shimmer rising",
        "Glaurung", "dragon", "Hail, son of Húrin. Well met at the ruin of thy pride!",
    ),
    (
        7, 2007,
        "85mm tight heroic side-profile close-up of warrior Túrin Turambar wearing the gilded winged Dragon-helm of Dor-lómin and black armor, fierce storm-grey eyes lit by orange firelight, raising his black sword Gurthang, " + CINEMA_STYLE,
        "Calm locked 85mm close-up on the warrior's fierce firelit profile as he speaks firmly while holding his dark sword steady, gentle drifting embers, no sudden swings or flashes",
        "Túrin", "hero", "Stand aside, worm of Morgoth—or taste the iron of Gurthang!",
    ),
    (
        8, 2208,
        f"Dynamic low-angle tracking shot of {TURIN_DNA} wearing his gilded gold winged Dragon-helm sprinting at full speed toward the camera across the cracked stone bridge of Nargothrond, dark cloak streaming behind him, cold black sword held diagonally in both hands, {CINEMA_STYLE}",
        "Steady low-angle tracking shot gliding straight back in front of the sprinting armored warrior as he charges across cracked bridge stones, dark cloak billowing, drifting embers",
        None, None, None,
    ),
    (
        9, 2009,
        "Explosive 32mm action shot on the bridge, warrior Túrin leaping mid-air over a fallen granite pillar slashing upward with black sword Gurthang against the colossal armored foreclaw of dragon Glaurung, shower of bright orange sparks bursting on impact, " + CINEMA_STYLE,
        "Steady wide 32mm side action shot keeping the leaping warrior and colossal bronze dragon foreclaw crisp and readable as bright orange sparks shower cleanly from the steel-on-scale impact, no abstract morphing",
        None, None, None,
    ),
    (
        10, 2210,
        f"Tense 50mm side-angle confrontation on the shattered stone bridge: on the left, {TURIN_DNA} raising his cold dark unlit steel sword defensively; on the right, {GLAURUNG_DNA}'s massive horned reptilian snout sweeping inches from his face through drifting orange ash (no flaming sword, no demon horns on warrior), {CINEMA_STYLE}",
        "Slow dramatic push-in keeping both the armored warrior in his winged helm on the left and the colossal horned dragon snout on the right crisp as hot ash drifts slowly between them",
        None, None, None,
    ),
    (
        11, 2011,
        "Extreme tense close-up between warrior Túrin in gilded Dragon-helm on the left and the colossal flaring molten-gold eye of dragon Glaurung on the right, hypnotic golden firelight illuminating both faces, " + CINEMA_STYLE,
        "Slow hypnotic cinema push-in as the dragon's colossal molten-gold eye gleams steadily, smoke curling slowly between warrior and beast",
        "Glaurung", "dragon", "Evil have been all thy ways, Túrin. Look upon thy fate!",
    ),
    (
        12, 2212,
        f"85mm close-up on the same late-20s {TURIN_DNA}'s stunned, pale firelit youthful face beneath his gilded gold winged Dragon-helm as his storm-grey eyes lock in trance and his black sword arm slowly lowers, {CINEMA_STYLE}",
        "Still motionless 85mm close-up on the stunned young warrior beneath his winged gold helm, chest barely rising on a held breath as orange embers drift gently",
        None, None, None,
    ),
    (
        13, 2013,
        "Dramatic wide shot across the burning stone courtyard of Nargothrond as dark shadows and flames rise behind a lone Elven maiden in torn silver-blue cloak looking back desperately through the ash, " + CINEMA_STYLE,
        "Calm slow 35mm push-in on the desperate Elven maiden looking back across the burning stone courtyard as soft orange firelight flickers steadily in the background, drifting embers, no sudden explosions",
        "Finduilas", "elf", "Túrin! Help us! Do not forsake us!",
    ),
    (
        14, 2014,
        "Wide tragic side tableau on the shattered stone bridge, tiny motionless warrior Túrin standing frozen beneath the towering coiled bronze-gold bulk of dragon Glaurung before the blazing gates, " + CINEMA_STYLE,
        "Slow steady pullback revealing the tiny frozen warrior dwarfed beneath the colossal dragon as orange flames lick the shattered stone arch",
        None, None, None,
    ),
    (
        15, 2215,
        f"Sweeping high aerial wide shot pulling far back over the dark misty River Narog gorge at twilight, ancient medieval granite arch bridge far below with tiny motionless warrior silhouetted beneath {GLAURUNG_DNA} and the blazing gothic ruins of Nargothrond, purely ancient Middle-earth fantasy, no modern structures, no machinery, no poles, no towers with booms, {CINEMA_STYLE}",
        "Slow smooth high aerial pullback over the dark misty river gorge revealing the tiny warrior before the colossal dragon and burning stone arches of Nargothrond fading into twilight mist",
        "Narrator", "narrator", "And in that gaze, the doom of Húrin's house was sealed.",
    ),
]


def ffprobe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ]
    ).decode().strip()
    return float(out)


def has_audio_stream(path: Path) -> bool:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "a",
            "-show_entries",
            "stream=codec_type",
            "-of",
            "csv=p=0",
            str(path),
        ]
    ).decode().strip()
    return bool(out)


def pronounce_for_tts(text: str) -> str:
    """Apply subtle English phonetic hints strictly to TTS synthesis text."""
    return (
        text.replace("Túrin", "Toorin")
        .replace("Húrin", "Hoorin")
        .replace("Glaurung", "Glowrung")
    )


def get_actual_shot_timings() -> tuple[list[float], list[float], float]:
    """Probe exact durations of the rendered 15 shots so voice/SFX stay 100% locked to frame boundaries."""
    durs: list[float] = []
    starts: list[float] = []
    cursor = 0.0
    for shot_num in range(1, 16):
        mac_p = MAC_VID_DIR / f"shot_{shot_num:02d}_mac.mp4"
        rtx_p = WIN_VID_DIR / f"shot_{shot_num:02d}_rtx3090.mp4"
        if mac_p.exists() and mac_p.stat().st_size > 20_000:
            d = ffprobe_duration(mac_p)
        elif rtx_p.exists() and rtx_p.stat().st_size > 20_000:
            d = ffprobe_duration(rtx_p)
        else:
            d = 89.0 / 24.0  # 3.708333s exact LTX 89f duration
        starts.append(cursor)
        durs.append(d)
        cursor += d
    return durs, starts, cursor


def synthesize_shot_voice(shot_num: int, speaker: str, role: str, text: str, max_dur: float) -> Path:
    """Synthesize role-specific Neural TTS voice, trim silence, fit inside exact shot window."""
    wav = AUDIO_DIR / f"shot_{shot_num:02d}_{role}.wav"
    tts_text = pronounce_for_tts(text)

    if role == "dragon":
        voice, rate, pitch = "en-US-ChristopherNeural", "+4%", "-14Hz"
        dsp = (
            "aresample=48000,asetrate=48000*0.80,aresample=48000,atempo=1.25,"
            "lowshelf=g=7:f=110,highshelf=g=-2:f=4500,"
            "aecho=0.85:0.88:55|105:0.38|0.22,loudnorm=I=-14:TP=-1.5:LRA=11"
        )
        say_voice, say_rate = "Daniel", "174"
    elif role == "elf":
        voice, rate, pitch = "en-GB-SoniaNeural", "+0%", "+2Hz"
        dsp = "highpass=f=200,lowpass=f=5200,aecho=0.82:0.86:85|170:0.40|0.24,loudnorm=I=-15.5:TP=-1.5:LRA=11"
        say_voice, say_rate = "Moira (English (Ireland))", "180"
    elif role == "hero":
        voice, rate, pitch = "en-GB-RyanNeural", "+4%", "-2Hz"
        dsp = "equalizer=f=2400:t=q:w=1.3:g=2.5,aecho=0.9:0.9:26:0.16,loudnorm=I=-14.5:TP=-1.5:LRA=11"
        say_voice, say_rate = "Daniel", "192"
    else:
        voice, rate, pitch = "en-GB-ThomasNeural", "-4%", "-3Hz"
        dsp = "equalizer=f=130:t=q:w=1.2:g=2.5,loudnorm=I=-14.5:TP=-1.5:LRA=11"
        say_voice, say_rate = "Daniel", "185"

    raw_audio = AUDIO_DIR / f"_raw_{shot_num:02d}.mp3"
    used_neural = False
    if EDGE_TTS_BIN.exists():
        try:
            subprocess.check_call(
                [
                    str(EDGE_TTS_BIN),
                    "--voice",
                    voice,
                    f"--rate={rate}",
                    f"--pitch={pitch}",
                    "--text",
                    tts_text,
                    "--write-media",
                    str(raw_audio),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=30,
            )
            used_neural = True
        except Exception as e:
            print(f"  [WARN] edge-tts failed on shot {shot_num:02d} ({e}); falling back to say", flush=True)

    if not used_neural:
        raw_audio = AUDIO_DIR / f"_raw_{shot_num:02d}.aiff"
        try:
            subprocess.check_call(["say", "-v", say_voice, "-r", say_rate, "-o", str(raw_audio), tts_text])
        except Exception:
            subprocess.check_call(["say", "-r", say_rate, "-o", str(raw_audio), tts_text])

    # Apply role DSP + strip leading/trailing dead silence + resample to 48kHz stereo
    trim_chain = (
        f"{dsp},"
        "silenceremove=start_periods=1:start_threshold=-45dB:detection=peak,"
        "areverse,silenceremove=start_periods=1:start_threshold=-45dB:detection=peak,areverse"
    )
    subprocess.check_call(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(raw_audio),
            "-af",
            trim_chain,
            "-ar",
            "48000",
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(wav),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    raw_audio.unlink(missing_ok=True)

    # Fit cleanly inside shot duration (max_dur = shot_dur - 0.30s) via gentle pitch-preserving atempo
    dur = ffprobe_duration(wav)
    if dur > max_dur and max_dur > 0.8:
        tempo = min(1.38, max(1.01, dur / max_dur))
        tmp_fit = AUDIO_DIR / f"_fit_{shot_num:02d}.wav"
        subprocess.check_call(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(wav),
                "-af",
                f"atempo={tempo:.4f},loudnorm=I=-14.5:TP=-1.5:LRA=11",
                "-ar",
                "48000",
                "-ac",
                "2",
                "-c:a",
                "pcm_s16le",
                str(tmp_fit),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        tmp_fit.replace(wav)

    return wav


def build_synced_60s_audio() -> Path:
    """
    Build frame-accurate 48kHz stereo cinema audio aligned to actual rendered shot boundaries:
      1. Role-specific Microsoft Neural voices (`edge-tts`) with fixed 48kHz dragon pitch DSP & zero cutoff.
      2. Preserved & loudness-normalized native LTX-2.3 scene soundtracks across all 15 shots (140ms crossfades).
      3. Continuous Nargothrond fire/wind/sub-drone + Shot 3 steel draw & Shot 9 sword-clash Foley.
      4. Gentle 3.5:1 sidechain ducking + -15 LUFS broadcast master.
    """
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    master_audio = OUT_DIR / f"{SLUG}-cinema-audio-60s.wav"

    shot_durs, shot_starts, total_dur = get_actual_shot_timings()
    print(f"=== Syncing audio to actual 15-shot timeline ({total_dur:.3f}s total) ===", flush=True)

    # 1. Synthesize all 7 dialogue cues fresh with exact per-shot fitting
    voice_events: list[tuple[int, str, str, Path, float, float]] = []
    for shot_num, _, _, _, speaker, role, text in SHOTS_60S:
        if not text or not role or not speaker:
            continue
        sd = shot_durs[shot_num - 1]
        max_dur = sd - 0.30
        wav = synthesize_shot_voice(shot_num, speaker, role, text, max_dur=max_dur)
        vdur = ffprobe_duration(wav)
        # On the final shot (Shot 15), ensure >= 0.22s tail margin before end of video
        offset = 0.14 if shot_num < 15 else max(0.08, min(0.14, sd - vdur - 0.22))
        start_sec = shot_starts[shot_num - 1] + offset
        end_sec = start_sec + vdur
        voice_events.append((shot_num, speaker, role, wav, start_sec, end_sec))
        print(
            f"  [Voice Shot {shot_num:02d}] {speaker} ({role}): [{start_sec:.2f}s -> {end_sec:.2f}s] "
            f"({vdur:.2f}s inside [{shot_starts[shot_num-1]:.2f}s-{shot_starts[shot_num-1]+sd:.2f}s])",
            flush=True,
        )

    # Mix voices into exact total_dur stem
    voice_stem = AUDIO_DIR / "voices_60s.wav"
    v_inputs = ["-f", "lavfi", "-t", f"{total_dur:.6f}", "-i", "anullsrc=r=48000:cl=stereo"]
    v_filters = []
    v_labels = ["[0:a]"]
    for idx, (_, _, _, wav, start_sec, _) in enumerate(voice_events, start=1):
        ms = int(round(start_sec * 1000))
        v_inputs.extend(["-i", str(wav)])
        v_filters.append(f"[{idx}:a]adelay={ms}|{ms}[v{idx}]")
        v_labels.append(f"[v{idx}]")
    v_fc = (
        ";".join(v_filters)
        + f";{''.join(v_labels)}amix=inputs={len(v_labels)}:duration=first:normalize=0,atrim=0:{total_dur:.6f}[vout]"
    )
    subprocess.check_call(
        [
            "ffmpeg",
            "-y",
            *v_inputs,
            "-filter_complex",
            v_fc,
            "-map",
            "[vout]",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(voice_stem),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    # 2. Extract, normalize (-20 LUFS) & crossfade native LTX-2.3 48kHz stereo scene soundtracks across all 15 shots
    native_segments: list[Path] = []
    for shot_num in range(1, 16):
        sd = shot_durs[shot_num - 1]
        mac_p = MAC_VID_DIR / f"shot_{shot_num:02d}_mac.mp4"
        seg_wav = AUDIO_DIR / f"_native_seg_{shot_num:02d}.wav"
        fade_out_st = max(0.05, sd - 0.14)
        if mac_p.exists() and has_audio_stream(mac_p):
            af = (
                f"aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
                f"highpass=f=30,loudnorm=I=-20:TP=-3:LRA=11,"
                f"apad,atrim=0:{sd:.6f},"
                f"afade=t=in:st=0:d=0.14,afade=t=out:st={fade_out_st:.6f}:d=0.14"
            )
            subprocess.check_call(
                [
                    "ffmpeg",
                    "-y",
                    "-i",
                    str(mac_p),
                    "-vn",
                    "-af",
                    af,
                    "-ar",
                    "48000",
                    "-ac",
                    "2",
                    "-c:a",
                    "pcm_s16le",
                    str(seg_wav),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        else:
            subprocess.check_call(
                [
                    "ffmpeg",
                    "-y",
                    "-f",
                    "lavfi",
                    "-t",
                    f"{sd:.6f}",
                    "-i",
                    "anullsrc=r=48000:cl=stereo",
                    "-ar",
                    "48000",
                    "-ac",
                    "2",
                    "-c:a",
                    "pcm_s16le",
                    str(seg_wav),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        native_segments.append(seg_wav)

    native_concat_txt = AUDIO_DIR / "_native_concat.txt"
    native_concat_txt.write_text(
        "\n".join(f"file '{p.resolve()}'" for p in native_segments) + "\n",
        encoding="utf-8",
    )
    native_bed = AUDIO_DIR / "native_scene_bed.wav"
    subprocess.check_call(
        [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(native_concat_txt),
            "-af",
            f"atrim=0:{total_dur:.6f}",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(native_bed),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    for p in native_segments:
        p.unlink(missing_ok=True)
    native_concat_txt.unlink(missing_ok=True)

    # 3. Continuous ambient Nargothrond roaring fire/wind + D-minor dark sub-drone + exact Shot 3 sword draw & Shot 9 clash SFX
    ambient_bed = AUDIO_DIR / "ambient_foley_bed.wav"
    draw_ms = int(round((shot_starts[2] + 0.85) * 1000))   # Shot 3 Gurthang steel draw
    clash_ms = int(round((shot_starts[8] + 1.35) * 1000))  # Shot 9 sword-on-dragon-claw impact
    boom_ms = max(0, clash_ms - 50)
    fade_end_st = max(1.0, total_dur - 2.0)

    sfx_fc = (
        f"anoisesrc=d={total_dur:.3f}:c=brown:r=48000:a=0.28,lowpass=f=680,highpass=f=40,tremolo=f=0.55:d=0.38[fire];"
        f"anoisesrc=d={total_dur:.3f}:c=pink:r=48000:a=0.06,bandpass=f=1250:w=900,tremolo=f=0.28:d=0.55[wind];"
        f"sine=f=36.7:d={total_dur:.3f}:r=48000,volume=0.14[d1];"
        f"sine=f=55.0:d={total_dur:.3f}:r=48000,volume=0.09[a1];"
        f"sine=f=73.4:d={total_dur:.3f}:r=48000,volume=0.06[d2];"
        "[d1][a1][d2]amix=inputs=3:normalize=0,lowpass=f=220,aecho=0.8:0.88:120:0.45[drone];"
        f"anoisesrc=d=0.9:c=white:r=48000:a=0.22,bandpass=f=3400:w=1600,afade=t=in:st=0:d=0.05,afade=t=out:st=0.2:d=0.7,adelay={draw_ms}|{draw_ms}[draw];"
        f"anoisesrc=d=1.4:c=white:r=48000:a=0.55,bandpass=f=1950:w=1400,afade=t=out:st=0.08:d=1.25,adelay={clash_ms}|{clash_ms}[clash];"
        f"anoisesrc=d=2.0:c=brown:r=48000:a=0.65,lowpass=f=150,afade=t=out:st=0.12:d=1.8,adelay={boom_ms}|{boom_ms}[boom];"
        f"[fire][wind][drone][draw][clash][boom]amix=inputs=6:duration=first:normalize=0,"
        f"afade=t=in:st=0:d=0.8,afade=t=out:st={fade_end_st:.3f}:d=2.0,loudnorm=I=-22:TP=-2:LRA=11[bed]"
    )
    subprocess.check_call(
        [
            "ffmpeg",
            "-y",
            "-filter_complex",
            sfx_fc,
            "-map",
            "[bed]",
            "-t",
            f"{total_dur:.6f}",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(ambient_bed),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    # 4. Blend native LTX-2.3 scene sound (0.82) + continuous ambient/Foley (0.55) -> scene_sfx_master.wav
    scene_sfx_master = AUDIO_DIR / "scene_sfx_master.wav"
    subprocess.check_call(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(native_bed),
            "-i",
            str(ambient_bed),
            "-filter_complex",
            f"[0:a]volume=0.82[nat];[1:a]volume=0.55[amb];[nat][amb]amix=inputs=2:duration=first:normalize=0,atrim=0:{total_dur:.6f}[sfx]",
            "-map",
            "[sfx]",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(scene_sfx_master),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    # 5. Gentle 3.5:1 sidechain ducking beneath voices + -15 LUFS broadcast master
    mix_fc = (
        "[0:a]asplit=2[v_sc][v_mix];"
        "[1:a][v_sc]sidechaincompress=threshold=0.02:ratio=3.5:attack=25:release=320[bed_ducked];"
        f"[v_mix][bed_ducked]amix=inputs=2:duration=first:normalize=0,atrim=0:{total_dur:.6f},loudnorm=I=-15:TP=-1.5:LRA=11[master]"
    )
    subprocess.check_call(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(voice_stem),
            "-i",
            str(scene_sfx_master),
            "-filter_complex",
            mix_fc,
            "-map",
            "[master]",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(master_audio),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    # 6. Write exact audio timing manifest for automated consistency audit
    manifest = {
        "totalDurationSec": round(total_dur, 6),
        "sampleRate": 48000,
        "channels": 2,
        "shotStartsSec": [round(x, 6) for x in shot_starts],
        "shotDurationsSec": [round(x, 6) for x in shot_durs],
        "voices": [
            {
                "shotNumber": sn,
                "speaker": sp,
                "role": rl,
                "startSec": round(st, 4),
                "endSec": round(en, 4),
                "shotWindowStartSec": round(shot_starts[sn - 1], 4),
                "shotWindowEndSec": round(shot_starts[sn - 1] + shot_durs[sn - 1], 4),
                "wavFile": w.name,
            }
            for sn, sp, rl, w, st, en in voice_events
        ],
        "foleyCues": [
            {"label": "Gurthang Steel Draw", "shotNumber": 3, "sec": round(draw_ms / 1000.0, 3)},
            {"label": "Sword on Claw Clash + Boom", "shotNumber": 9, "sec": round(clash_ms / 1000.0, 3)},
        ],
    }
    (AUDIO_DIR / "audio_timing_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"=== 60s SYNCED NEURAL + SCENE SOUND MASTER READY: {master_audio.name} ({master_audio.stat().st_size//1024} KB) ===", flush=True)
    return master_audio


def dispatch_windows_rtx3090_video_60s(shot_nums: list[int] | None = None, force: bool = False):
    """Upload photorealistic keyframes to R2 and enqueue native `video` I2V jobs for Windows RTX 3090."""
    if not TOKEN:
        print("  [WARN] Missing worker token; cannot dispatch to Cloud Studio.", flush=True)
        return
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    existing = json.loads(VIDEO_JOBS_FILE.read_text(encoding="utf-8")) if VIDEO_JOBS_FILE.exists() else {}
    target_set = set(shot_nums) if shot_nums else set(range(1, 16))
    ts = int(time.time())

    for shot_num, seed, _, vid_prompt, _, _, _ in SHOTS_60S:
        if shot_num not in target_set:
            continue
        key = f"shot_{shot_num:02d}"
        if not force and existing.get(key, {}).get("jobId"):
            continue
        kf_png = KF_DIR / f"shot_{shot_num:02d}_kf.png"
        if not kf_png.exists() or kf_png.stat().st_size < 10_000:
            print(f"  [WARN] Missing keyframe {kf_png.name} for RTX 3090 dispatch.", flush=True)
            continue
        suffix = f"_v{ts}" if force else ""
        r2_kf_key = f"projects/{PROJECT_ID}/motion_guides/{SLUG}/kf_{shot_num:02d}{suffix}.png"
        up_url = (
            f"{CLOUD_URL}/api/r2/upload?key={urllib.parse.quote(r2_kf_key, safe='/')}"
            f"&projectId={urllib.parse.quote(PROJECT_ID)}&title={urllib.parse.quote(f'60s KF {shot_num:02d}{suffix}')}"
        )
        ureq = urllib.request.Request(
            up_url,
            data=kf_png.read_bytes(),
            headers={
                "Authorization": f"Bearer {TOKEN}",
                "Content-Type": "image/png",
                "User-Agent": "MovieTime-60sShowdown/2.10.30",
            },
            method="PUT",
        )
        try:
            with urllib.request.urlopen(ureq, timeout=45) as uresp:
                uj = json.loads(uresp.read().decode("utf-8"))
                r2_kf_key = uj.get("r2Key") or r2_kf_key
        except Exception as e:
            print(f"  [WARN] R2 KF upload failed shot {shot_num:02d}: {e}", flush=True)
            continue

        payload = {
            "projectId": PROJECT_ID,
            "episodeId": f"cpp-guide-{SLUG}",
            "jobType": "video",
            "targetBackend": "nvidia_cuda",
            "priority": 48,
            "label": f"60s Movie · Shot {shot_num:02d}/15 · RTX 3090 (v2 Consistent)",
            "prompt": vid_prompt,
            "inputR2Key": r2_kf_key,
            "params": {
                "durationSec": 4.0,
                "width": 896,
                "height": 512,
                "fps": 24,
                "steps": 8,
                "seed": seed,
                "model": "Lightricks/LTX-Video-0.9.7-distilled",
            },
        }
        jreq = urllib.request.Request(
            f"{CLOUD_URL}/api/jobs",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {TOKEN}",
                "Content-Type": "application/json",
                "User-Agent": "MovieTime-60sShowdown/2.10.30",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(jreq, timeout=30) as resp:
                r = json.loads(resp.read().decode("utf-8"))
                prev = existing.get(key, {})
                if force and (WIN_VID_DIR / f"{key}_rtx3090.mp4").exists():
                    # Keep existing clip safe until new pendingJobId completes and downloads!
                    prev["pendingJobId"] = r.get("id")
                    prev["pendingStatus"] = "queued"
                    prev["inputR2Key"] = r2_kf_key
                    existing[key] = prev
                else:
                    existing[key] = {"jobId": r.get("id"), "status": "queued", "inputR2Key": r2_kf_key}
                print(f"  [RTX 3090 Video Queued] Shot {shot_num:02d}/15 -> job={r.get('id')}", flush=True)
        except Exception as e:
            print(f"  [WARN] RTX 3090 Shot {shot_num:02d} enqueue failed: {e}", flush=True)
    VIDEO_JOBS_FILE.write_text(json.dumps(existing, indent=2), encoding="utf-8")


def sync_windows_rtx3090_outputs(master_audio: Path, force_assemble: bool = False):
    """Pull completed Windows RTX 3090 60s shots (including pending v2 replacements) from Cloud R2 & master."""
    master_out = OUT_DIR / f"{SLUG}-rtx3090-master.mp4"
    jobs_path = VIDEO_JOBS_FILE if VIDEO_JOBS_FILE.exists() else JOBS_FILE
    if not TOKEN or not jobs_path.exists():
        # If local clips already exist and force_assemble is set, remaster directly with new audio!
        all_local = all((WIN_VID_DIR / f"shot_{s:02d}_rtx3090.mp4").exists() for s in range(1, 16))
        if force_assemble and all_local:
            assemble_60s_master(WIN_VID_DIR, "_rtx3090.mp4", master_out, master_audio)
        summary = {
            "synced": 15 if all_local else 0,
            "completed": 15 if all_local else 0,
            "claimed": 0,
            "queued": 0,
            "failed": 0,
            "total": 15,
            "masterReady": master_out.exists() and master_out.stat().st_size > 500_000,
        }
        print(f"SYNC_JSON:{json.dumps(summary)}", flush=True)
        return

    WIN_VID_DIR.mkdir(parents=True, exist_ok=True)
    jobs = json.loads(jobs_path.read_text(encoding="utf-8"))
    job_ids = []
    for s in range(1, 16):
        e = jobs.get(f"shot_{s:02d}", {})
        jid = e.get("pendingJobId") or e.get("jobId")
        if jid:
            job_ids.append(jid)

    statuses = {}
    if job_ids:
        try:
            breq = urllib.request.Request(
                f"{CLOUD_URL}/api/jobs/batch-status",
                data=json.dumps({"jobIds": job_ids}).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {TOKEN}",
                    "Content-Type": "application/json",
                    "User-Agent": "MovieTime-60sShowdown/2.10.30",
                },
                method="POST",
            )
            with urllib.request.urlopen(breq, timeout=25) as bresp:
                bd = json.loads(bresp.read().decode("utf-8"))
                statuses = bd.get("statuses", {})
        except Exception as e:
            print(f"  [WARN] batch-status check failed: {e}", flush=True)

    synced = 0
    completed = 0
    claimed = 0
    queued = 0
    failed = 0
    updated_any = False

    for shot_num in range(1, 16):
        key = f"shot_{shot_num:02d}"
        out_mp4 = WIN_VID_DIR / f"{key}_rtx3090.mp4"
        entry = jobs.get(key, {})
        pending_jid = entry.get("pendingJobId")
        active_jid = pending_jid or entry.get("jobId")
        st_obj = statuses.get(active_jid, {}) if active_jid else {}
        st = st_obj.get("status") or ("queued" if pending_jid else entry.get("status") or "queued")
        r2_key = st_obj.get("outputR2Key")

        # Download fresh output if either clip missing OR pendingJobId just completed
        if st == "completed" and r2_key and (pending_jid or not (out_mp4.exists() and out_mp4.stat().st_size > 50_000)):
            try:
                enc = urllib.parse.quote(r2_key, safe="/")
                dreq = urllib.request.Request(
                    f"{CLOUD_URL}/api/r2/object/{enc}",
                    headers={"Authorization": f"Bearer {TOKEN}", "User-Agent": "MovieTime-60sShowdown/2.10.30"},
                )
                with urllib.request.urlopen(dreq, timeout=180) as dresp:
                    raw_bytes = dresp.read()
                if len(raw_bytes) > 50_000:
                    tmp_dl = out_mp4.with_name(f"_tmp_{out_mp4.name}")
                    tmp_dl.write_bytes(raw_bytes)
                    tmp_dl.replace(out_mp4)
                    if pending_jid:
                        jobs[key]["jobId"] = pending_jid
                        jobs[key].pop("pendingJobId", None)
                        jobs[key].pop("pendingStatus", None)
                    jobs[key]["status"] = "synced"
                    jobs[key]["r2Key"] = r2_key
                    updated_any = True
                    synced += 1
                    completed += 1
                    print(f"  [RTX 3090 Synced] {out_mp4.name} ({out_mp4.stat().st_size//1024} KB)", flush=True)
                    continue
            except Exception as dl_err:
                print(f"  [WARN] R2 download failed for {key}: {dl_err}", flush=True)

        if out_mp4.exists() and out_mp4.stat().st_size > 50_000:
            synced += 1
            completed += 1
            if pending_jid:
                if st == "claimed":
                    claimed += 1
                elif st in ("queued", "pending"):
                    queued += 1
            else:
                jobs[key]["status"] = "synced"
            continue

        if st == "completed":
            completed += 1
        elif st == "claimed":
            claimed += 1
        elif st == "failed":
            failed += 1
        else:
            queued += 1

    jobs_path.write_text(json.dumps(jobs, indent=2), encoding="utf-8")
    print(f"=== Windows RTX 3090 Sync Status: {synced}/15 synced ({completed} completed, {claimed} rendering, {queued} queued, {failed} failed) ===", flush=True)
    if synced == 15 and (force_assemble or updated_any or not master_out.exists() or master_out.stat().st_size < 500_000):
        assemble_60s_master(WIN_VID_DIR, "_rtx3090.mp4", master_out, master_audio)

    summary = {
        "synced": synced,
        "completed": completed,
        "claimed": claimed,
        "queued": queued,
        "failed": failed,
        "total": 15,
        "masterReady": master_out.exists() and master_out.stat().st_size > 500_000,
    }
    print(f"SYNC_JSON:{json.dumps(summary)}", flush=True)


def regen_keyframes(shot_nums: list[int], seed_overrides: dict[int, int]):
    KF_DIR.mkdir(parents=True, exist_ok=True)
    target_set = set(shot_nums)
    for shot_num, base_seed, kf_prompt, _, _, _, _ in SHOTS_60S:
        if shot_num not in target_set:
            continue
        seed = seed_overrides.get(shot_num, base_seed)
        out_png = KF_DIR / f"shot_{shot_num:02d}_kf.png"
        payload = json.dumps({
            "prompt": kf_prompt,
            "width": 896,
            "height": 512,
            "steps": 8,
            "seed": seed,
            "jobLabel": f"60s Movie KF v2 {shot_num:02d}/15 (Consistent DNA)",
            "model": "Tongyi-MAI/Z-Image-Turbo",
            "syncTarget": "Local Studio (:3100) · 60s Showdown",
        }).encode("utf-8")
        req = urllib.request.Request(
            f"{COMPANION_URL}/render/image",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        t0 = time.perf_counter()
        with urllib.request.urlopen(req, timeout=300) as resp:
            data = resp.read()
        if len(data) <= 10_000 or data[:8] != b"\x89PNG\r\n\x1a\n":
            raise RuntimeError(f"Invalid keyframe PNG payload ({len(data)} bytes) for shot {shot_num:02d}")
        tmp_png = out_png.with_suffix(".png.tmp")
        tmp_png.write_bytes(data)
        tmp_png.replace(out_png)
        print(f"  [Mac KF {shot_num:02d}/15 OK seed={seed}] ({len(data)//1024} KB in {time.perf_counter()-t0:.1f}s)", flush=True)


def regen_mac_shots(shot_nums: list[int], seed_overrides: dict[int, int]):
    MAC_VID_DIR.mkdir(parents=True, exist_ok=True)
    target_set = set(shot_nums)
    for shot_num, base_seed, _, vid_prompt, _, _, _ in SHOTS_60S:
        if shot_num not in target_set:
            continue
        seed = seed_overrides.get(shot_num, base_seed)
        out_mp4 = MAC_VID_DIR / f"shot_{shot_num:02d}_mac.mp4"
        kf_png = KF_DIR / f"shot_{shot_num:02d}_kf.png"
        payload = json.dumps({
            "prompt": vid_prompt,
            "keyframeBase64": base64.b64encode(kf_png.read_bytes()).decode("ascii"),
            "mode": "i2v",
            "durationSec": 4.0,
            "width": 896,
            "height": 512,
            "fps": 24,
            "steps": 20,
            "seed": seed,
            "jobLabel": f"60s Movie Shot v2 {shot_num:02d}/15 · Mac M5 Max LTX-2.3",
            "model": "dgrauet/ltx-2.3-mlx-q4",
            "syncTarget": "Local Studio (:3100) · 60s Showdown",
            "controlVideoPath": None,
            "controlStrength": 0.0,
            "referenceImagePaths": [],
        }).encode("utf-8")
        req = urllib.request.Request(
            f"{COMPANION_URL}/render/video",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        t0 = time.perf_counter()
        print(f"  [Mac Shot {shot_num:02d}/15] Rendering LTX-2.3 I2V (seed={seed})...", flush=True)
        with urllib.request.urlopen(req, timeout=1800) as resp:
            data = resp.read()
        tmp_mp4 = out_mp4.with_name(f"_tmp_{out_mp4.name}")
        tmp_mp4.write_bytes(data)
        tmp_mp4.replace(out_mp4)
        print(f"  [Mac Shot {shot_num:02d}/15 OK] ({len(data)//1024} KB in {time.perf_counter()-t0:.1f}s)", flush=True)


def render_mac_60s(master_audio: Path, force_assemble: bool = False):
    KF_DIR.mkdir(parents=True, exist_ok=True)
    MAC_VID_DIR.mkdir(parents=True, exist_ok=True)

    missing_kf = [
        sn for sn, _, _, _, _, _, _ in SHOTS_60S
        if not (KF_DIR / f"shot_{sn:02d}_kf.png").exists() or (KF_DIR / f"shot_{sn:02d}_kf.png").stat().st_size <= 10_000
    ]
    if missing_kf:
        regen_keyframes(missing_kf, {})

    missing_vid = [
        sn for sn, _, _, _, _, _, _ in SHOTS_60S
        if not (MAC_VID_DIR / f"shot_{sn:02d}_mac.mp4").exists() or (MAC_VID_DIR / f"shot_{sn:02d}_mac.mp4").stat().st_size <= 50_000
    ]
    if missing_vid:
        regen_mac_shots(missing_vid, {})

    mac_master = OUT_DIR / f"{SLUG}-mac-master.mp4"
    if force_assemble or not mac_master.exists() or mac_master.stat().st_size < 500_000:
        assemble_60s_master(MAC_VID_DIR, "_mac.mp4", mac_master, master_audio)


def assemble_60s_master(vid_dir: Path, suffix: str, out_mp4: Path, master_audio: Path):
    norm_clips = []
    for shot_num in range(1, 16):
        src = vid_dir / f"shot_{shot_num:02d}{suffix}"
        norm = vid_dir / f"shot_{shot_num:02d}_norm.mp4"
        subprocess.check_call([
            "ffmpeg", "-y", "-i", str(src),
            "-vf", "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,format=yuv420p",
            "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "18",
            str(norm),
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        norm_clips.append(norm)

    concat_txt = vid_dir / "concat.txt"
    concat_txt.write_text("\n".join(f"file '{c.resolve()}'" for c in norm_clips) + "\n", encoding="utf-8")
    silent = vid_dir / "_silent_60s.mp4"
    subprocess.check_call([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_txt),
        "-c:v", "copy", str(silent),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    tmp_out = out_mp4.with_name(f"_tmp_{out_mp4.name}")
    subprocess.check_call([
        "ffmpeg", "-y", "-i", str(silent), "-i", str(master_audio),
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", "-shortest",
        str(tmp_out),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    tmp_out.replace(out_mp4)
    print(f"=== 60s MOVIE MASTER READY: {out_mp4.name} ({out_mp4.stat().st_size//1024} KB) ===", flush=True)


def parse_int_csv(val: str) -> list[int]:
    return [int(x.strip()) for x in val.split(",") if x.strip()]


def parse_seed_overrides(val: str) -> dict[int, int]:
    res: dict[int, int] = {}
    for pair in val.split(","):
        if ":" in pair:
            k, v = pair.split(":", 1)
            res[int(k.strip())] = int(v.strip())
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sync-windows-only", action="store_true")
    ap.add_argument("--dispatch-rtx-video", action="store_true")
    ap.add_argument("--remaster-audio-only", action="store_true")
    ap.add_argument("--regen-keyframes", default="", help="Comma-separated shot numbers to regenerate keyframes for")
    ap.add_argument("--regen-mac-shots", default="", help="Comma-separated shot numbers to re-render on Mac LTX-2.3")
    ap.add_argument("--redispatch-rtx-shots", default="", help="Comma-separated shot numbers to force-redispatch to Windows RTX 3090")
    ap.add_argument("--seed-overrides", default="", help="Optional shot:seed overrides e.g. 10:2310,15:2315")
    args = ap.parse_args()

    seed_overrides = parse_seed_overrides(args.seed_overrides) if args.seed_overrides else {}

    # Targeted partial regeneration modes
    did_targeted = False
    if args.regen_keyframes:
        regen_keyframes(parse_int_csv(args.regen_keyframes), seed_overrides)
        did_targeted = True
    if args.regen_mac_shots:
        regen_mac_shots(parse_int_csv(args.regen_mac_shots), seed_overrides)
        did_targeted = True
    if args.redispatch_rtx_shots:
        dispatch_windows_rtx3090_video_60s(parse_int_csv(args.redispatch_rtx_shots), force=True)
        did_targeted = True

    if did_targeted and not args.remaster_audio_only and not args.sync_windows_only:
        return

    master_audio = build_synced_60s_audio()

    if args.remaster_audio_only:
        render_mac_60s(master_audio, force_assemble=True)
        sync_windows_rtx3090_outputs(master_audio, force_assemble=True)
        return
    if args.dispatch_rtx_video:
        dispatch_windows_rtx3090_video_60s()
        sync_windows_rtx3090_outputs(master_audio)
        return
    if args.sync_windows_only:
        sync_windows_rtx3090_outputs(master_audio, force_assemble=did_targeted)
        return

    dispatch_windows_rtx3090_video_60s()
    render_mac_60s(master_audio)
    sync_windows_rtx3090_outputs(master_audio)


if __name__ == "__main__":
    main()
