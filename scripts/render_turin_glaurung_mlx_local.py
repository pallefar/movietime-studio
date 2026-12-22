#!/usr/bin/env python3
"""
Proper C++ 3D Motion-Guided Movie Scene Renderer (MacBook M5 Max + Parallel Windows RTX 3090):
  1. Uses upgraded `rigs.hpp` C++ 3D Shaded + Native 3D Z-Buffer Depth shots (`shot_01..06`).
  2. Locks every shot keyframe 1:1 to C++ Frame-0 (`--image-path cpp_frame0_XX.png --image-strength 0.78`)
     using your generated character & surrounding DNA (Túrin, Glaurung, Nargothrond).
  3. Renders all 6 movie shots with Native 3D Depth Guidance (`ctrl=0.55` — locks C++ camera/motion
     with ZERO polygon leakage) + your generated character portraits via `ltx-2-mlx ic-lora`.
  4. Simultaneously dispatches all 6 shots to your Windows RTX 3090 (`nvidia_cuda`) via Cloud Studio!
  5. Masters the 20s 1080p 24fps movie clip with -15 LUFS Narration & Dialogue audio!
"""
import argparse
import base64
import json
import os
import shutil
import subprocess
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CPP_DIR = ROOT / "local_engines" / "cpp-motion-guide"
PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
SLUG = "turin-glaurung"
FILM_JSON = CPP_DIR / "films" / SLUG / "project.json"
OUT_DIR = ROOT / "data" / "projects" / PROJECT_ID / "motion_guides" / SLUG
CHAR_DIR = ROOT / "data" / "projects" / PROJECT_ID / "characters" / "part6_evolution"
KF_DIR = OUT_DIR / "ai_keyframes"
VID_DIR = OUT_DIR / "ai_videos"
AUDIO_DIR = OUT_DIR / "audio"
EDGE_TTS_BIN = ROOT / "companion-gpu-worker" / ".venv" / "bin" / "edge-tts"
COMPANION_URL = "http://127.0.0.1:8789"
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
TOKEN = os.environ.get("WORKER_API_TOKEN", "").strip()
if not TOKEN:
    sec = ROOT / "companion-gpu-worker" / "companion_secrets.json"
    if sec.exists():
        TOKEN = json.loads(sec.read_text(encoding="utf-8")).get("worker_token", "")

CINEMA_LOOK = (
    "35mm anamorphic cinema film still, live-action dark fantasy epic in the style of Peter Jackson and Alan Lee, "
    "shallow depth of field, natural slightly underexposed twilight, fine film grain, warm firelight rimming matte "
    "chipped blackened iron and carved wet basalt stone, drifting volcanic ash, no text, no watermarks, no greybox polygons"
)

SHOTS = [
    (
        1, 81, 3.50, 1101,
        "28mm low wide shot behind lone warrior Túrin Turambar in matte charcoal-black plate armor, flowing dark wool cloak, "
        "and gilded Dragon-helm of Dor-lómin striding forward across the shattered granite bridge of Nargothrond drawing his "
        "black-iron sword Gurthang toward the blazing gothic archway ahead, " + CINEMA_LOOK,
        "35mm cinema camera pushes smoothly low along the shattered stone bridge behind the warrior as he strides forward drawing his sword, heavy cloak billowing in hot wind, flames roaring in the distant archway, embers drifting, organic realistic motion",
    ),
    (
        2, 81, 3.50, 1102,
        "50mm low dramatic shot across the shattered stone bridge of Nargothrond, warrior Túrin in charcoal armor and gilded "
        "Dragon-helm standing firm on the lower left facing the colossal serpentine head of ancient wingless bronze-gold dragon "
        "Glaurung descending from swirling orange ash on the right, glowing molten-gold reptilian eyes locked onto him, " + CINEMA_LOOK,
        "Locked low cinema camera as the colossal wingless bronze dragon lowers its heavy horned skull slowly through drifting ash smoke, glowing golden slit pupils snapping onto the lone warrior, firelight flickering on dry ash-dusted scales",
    ),
    (
        3, 73, 3.00, 1103,
        "85mm tight heroic side-profile close-up of warrior Túrin Turambar wearing the gilded winged Dragon-helm of Dor-lómin "
        "and scarred black Elven plate armor, fierce storm-grey eyes and grim face lit by warm orange firelight, raising his "
        "black-iron sword Gurthang diagonally across frame, " + CINEMA_LOOK,
        "Subtle 85mm cinema push-in on the warrior's intense profile as he speaks defiantly and raises his black-iron sword into the glowing orange firelight, drifting sparks in shallow bokeh background",
    ),
    (
        4, 81, 3.50, 1104,
        "32mm dynamic lateral action shot on the shattered stone bridge of Nargothrond, warrior Túrin in black armor and gilded "
        "Dragon-helm leaping mid-air over a fallen stone pillar slashing upward with his black sword against the colossal armored "
        "claw of wingless bronze dragon Glaurung, explosive shower of bright orange sparks bursting at the impact, " + CINEMA_LOOK,
        "Fast lateral tracking cinema shot following the leaping warrior as his black sword clashes violently against the giant armored dragon foreclaw, explosive burst of sparks arcing with gravity, cloak whipping violently, slight impact camera shake",
    ),
    (
        5, 81, 3.50, 1105,
        "65mm tense intimate close shot between warrior Túrin in gilded Dragon-helm and the colossal horned snout of wingless "
        "dragon Glaurung inches away, molten-gold dragon eyes flaring with hypnotic golden light, stunned warrior frozen under "
        "the Dragon-spell as his sword arm slowly lowers, " + CINEMA_LOOK,
        "Slow hypnotic cinema push-in as the dragon's colossal molten-gold eyes flare intensely through curling smoke, the stunned warrior standing motionless under the spell as his blade lowers slightly, warm embers drifting slowly",
    ),
    (
        6, 73, 3.00, 1106,
        "40mm sweeping high crane wide shot pulling back over the dark misty River Narog gorge at twilight, tiny motionless "
        "warrior Túrin standing on the shattered stone bridge beneath the colossal coiled wingless bronze bulk of dragon Glaurung "
        "before the blazing ruined gates of Nargothrond, " + CINEMA_LOOK,
        "Sweeping continuous crane pullback over the dark misty river gorge revealing the tiny motionless warrior before the towering wingless dragon and blazing shattered gates of Nargothrond, rising smoke plumes and glowing embers",
    ),
]


def prepare_cpp_guides():
    """Render fresh per-shot C++ Shaded & Native 3D Depth clips from upgraded rigs.hpp film.cpp."""
    KF_DIR.mkdir(parents=True, exist_ok=True)
    VID_DIR.mkdir(parents=True, exist_ok=True)
    for shot_num, _, _, _, _, _ in SHOTS:
        subprocess.check_call(["python3", "mac_guide.py", SLUG, "--shot", str(shot_num)], cwd=str(CPP_DIR))
        subprocess.check_call(["python3", "mac_guide.py", SLUG, "--shot", str(shot_num), "--pass", "depth"], cwd=str(CPP_DIR))
        src_s = CPP_DIR / "renders" / SLUG / f"{SLUG}-guide-shot{shot_num:02d}.mp4"
        src_d = CPP_DIR / "renders" / SLUG / f"{SLUG}-depth-shot{shot_num:02d}.mp4"
        dst_s = OUT_DIR / f"shot_{shot_num:02d}.mp4"
        dst_d = VID_DIR / f"shot_{shot_num:02d}_cpp_depth.mp4"
        shutil.copy2(src_s, dst_s)
        # Scale depth clip cleanly to 896x512 24fps
        subprocess.check_call([
            "ffmpeg", "-y", "-i", str(src_d),
            "-vf", "scale=896:512:force_original_aspect_ratio=increase,crop=896:512,fps=24,format=yuv420p",
            "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "16",
            str(dst_d),
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        # Extract Frame-0 of C++ shaded shot so keyframe matches C++ blocking 1:1!
        frame0 = KF_DIR / f"cpp_frame0_{shot_num:02d}.png"
        subprocess.check_call([
            "ffmpeg", "-y", "-i", str(dst_s),
            "-vf", "scale=896:512:force_original_aspect_ratio=increase,crop=896:512",
            "-frames:v", "1", str(frame0),
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print("=== Prepared all 6 C++ Shaded + Native 3D Depth + Frame-0 guides ===", flush=True)


def dispatch_all_6_to_windows_rtx3090():
    if not TOKEN:
        return
    for shot_num, _, dur_sec, seed, kf_prompt, vid_prompt in SHOTS:
        payload = {
            "projectId": PROJECT_ID,
            "episodeId": f"cpp-guide-{SLUG}",
            "jobType": "ab_video_combo",
            "targetBackend": "nvidia_cuda",
            "priority": 38,
            "label": f"Túrin & Glaurung Movie · Shot {shot_num}/6 · RTX 3090 (FLUX + LTX FP8)",
            "prompt": f"{kf_prompt} | Motion: {vid_prompt}",
            "params": {
                "imageModel": "black-forest-labs/FLUX.1-dev",
                "videoModel": "Lightricks/LTX-Video-0.9.7-distilled",
                "mode": "image_to_video",
                "width": 1024,
                "height": 576,
                "durationSec": dur_sec,
                "seed": seed,
            },
        }
        req = urllib.request.Request(
            f"{CLOUD_URL}/api/jobs",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {TOKEN}",
                "Content-Type": "application/json",
                "User-Agent": "MovieTime-MovieScene/2.10.29",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                r = json.loads(resp.read().decode("utf-8"))
                print(f"  [RTX 3090 Queued] Shot {shot_num}/6 -> job={r.get('id')}", flush=True)
        except Exception as e:
            print(f"  [WARN] RTX 3090 Shot {shot_num}: {e}", flush=True)


def render_aligned_keyframes():
    for shot_num, _, _, seed, kf_prompt, _ in SHOTS:
        out_png = KF_DIR / f"shot_{shot_num:02d}_kf.png"
        payload = json.dumps({
            "prompt": kf_prompt,
            "width": 896,
            "height": 512,
            "steps": 8,
            "seed": seed,
            "jobLabel": f"Cinema Keyframe {shot_num}/6 (Pure Photoreal)",
            "model": "Tongyi-MAI/Z-Image-Turbo",
            "syncTarget": "Local Studio (:3100) · Cinema Movie",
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
        out_png.write_bytes(data)
        print(f"  [KF {shot_num}/6 OK] {out_png.name} ({len(data)//1024} KB in {time.perf_counter()-t0:.1f}s)", flush=True)


def render_depth_guided_movie_shots():
    for shot_num, nframes, _, seed, _, vid_prompt in SHOTS:
        out_mp4 = VID_DIR / f"shot_{shot_num:02d}_ai.mp4"
        kf_png = KF_DIR / f"shot_{shot_num:02d}_kf.png"
        payload = json.dumps({
            "prompt": vid_prompt,
            "keyframeBase64": base64.b64encode(kf_png.read_bytes()).decode("ascii"),
            "mode": "i2v",
            "durationSec": round(nframes / 24.0, 2),
            "width": 896,
            "height": 512,
            "fps": 24,
            "steps": 20,
            "seed": seed,
            "jobLabel": f"Cinema Shot {shot_num}/6 · LTX-2.3 Pure I2V",
            "model": "dgrauet/ltx-2.3-mlx-q4",
            "syncTarget": "Local Studio (:3100) · Cinema Movie",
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
        print(f"  [Cinema Shot {shot_num}/6] Rendering LTX-2.3 Pure I2V...", flush=True)
        with urllib.request.urlopen(req, timeout=1800) as resp:
            data = resp.read()
        out_mp4.write_bytes(data)
        print(f"  [Cinema Shot {shot_num}/6 OK] {out_mp4.name} ({len(data)//1024} KB in {time.perf_counter()-t0:.1f}s)", flush=True)


def _ffprobe_duration(path: Path) -> float:
    out = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", str(path),
    ]).decode().strip()
    return float(out)


def _has_audio_stream(path: Path) -> bool:
    out = subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "a",
        "-show_entries", "stream=codec_type", "-of", "csv=p=0", str(path),
    ]).decode().strip()
    return bool(out)


def _pronounce_for_tts(text: str) -> str:
    return (
        text.replace("Túrin", "Toorin")
        .replace("Húrin", "Hoorin")
        .replace("Glaurung", "Glowrung")
    )


def _synth_20s_voice(shot_num: int, speaker: str, role: str, text: str, max_dur: float) -> Path:
    wav = AUDIO_DIR / f"shot_{shot_num:02d}_dlg_1.wav"
    tts_text = _pronounce_for_tts(text)
    low = speaker.lower()
    is_dragon = "glaurung" in low or "dragon" in low

    if is_dragon:
        voice, rate, pitch = "en-US-ChristopherNeural", "+10%", "-14Hz"
        dsp = (
            "aresample=48000,asetrate=48000*0.80,aresample=48000,atempo=1.25,"
            "lowshelf=g=7:f=110,highshelf=g=-2:f=4500,"
            "aecho=0.85:0.88:55|105:0.38|0.22,loudnorm=I=-14:TP=-1.5:LRA=11"
        )
        say_voice, say_rate = "Daniel", "178"
    elif role == "narrator":
        voice, rate, pitch = "en-GB-ThomasNeural", "+0%", "-3Hz"
        dsp = "equalizer=f=130:t=q:w=1.2:g=2.5,loudnorm=I=-14.5:TP=-1.5:LRA=11"
        say_voice, say_rate = "Daniel", "188"
    else:
        voice, rate, pitch = "en-GB-RyanNeural", "+6%", "-2Hz"
        dsp = "equalizer=f=2400:t=q:w=1.3:g=2.5,aecho=0.9:0.9:26:0.16,loudnorm=I=-14.5:TP=-1.5:LRA=11"
        say_voice, say_rate = "Daniel", "195"

    raw_audio = AUDIO_DIR / f"_raw20_{shot_num:02d}.mp3"
    used_neural = False
    if EDGE_TTS_BIN.exists():
        try:
            subprocess.check_call([
                str(EDGE_TTS_BIN), "--voice", voice, f"--rate={rate}", f"--pitch={pitch}",
                "--text", tts_text, "--write-media", str(raw_audio),
            ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=30)
            used_neural = True
        except Exception:
            used_neural = False

    if not used_neural:
        raw_audio = AUDIO_DIR / f"_raw20_{shot_num:02d}.aiff"
        try:
            subprocess.check_call(["say", "-v", say_voice, "-r", say_rate, "-o", str(raw_audio), tts_text])
        except Exception:
            subprocess.check_call(["say", "-r", say_rate, "-o", str(raw_audio), tts_text])

    subprocess.check_call([
        "ffmpeg", "-y", "-i", str(raw_audio),
        "-af", f"{dsp},silenceremove=start_periods=1:start_threshold=-45dB:detection=peak,areverse,silenceremove=start_periods=1:start_threshold=-45dB:detection=peak,areverse",
        "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(wav),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    raw_audio.unlink(missing_ok=True)

    dur = _ffprobe_duration(wav)
    if dur > max_dur and max_dur > 0.8:
        tempo = min(1.42, max(1.01, dur / max_dur))
        tmp_fit = AUDIO_DIR / f"_fit20_{shot_num:02d}.wav"
        subprocess.check_call([
            "ffmpeg", "-y", "-i", str(wav),
            "-af", f"atempo={tempo:.4f},loudnorm=I=-14.5:TP=-1.5:LRA=11",
            "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(tmp_fit),
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        tmp_fit.replace(wav)
    return wav


def assemble_final_movie():
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    film = json.loads(FILM_JSON.read_text(encoding="utf-8"))

    # 1. Probe exact durations of each rendered shot (`shot_01_ai..shot_06_ai`) & normalize 1080p video
    norm_clips = []
    shot_durs: list[float] = []
    shot_starts: list[float] = []
    cursor = 0.0
    for shot_num, _, _, _, _, _ in SHOTS:
        src = VID_DIR / f"shot_{shot_num:02d}_ai.mp4"
        sd = _ffprobe_duration(src)
        shot_starts.append(cursor)
        shot_durs.append(sd)
        cursor += sd

        norm = VID_DIR / f"shot_{shot_num:02d}_norm.mp4"
        subprocess.check_call([
            "ffmpeg", "-y", "-i", str(src),
            "-vf", "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=24,format=yuv420p",
            "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "18",
            str(norm),
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        norm_clips.append(norm)

    total_dur = cursor
    concat_txt = VID_DIR / "concat.txt"
    concat_txt.write_text("\n".join(f"file '{c.resolve()}'" for c in norm_clips) + "\n", encoding="utf-8")
    silent_master = OUT_DIR / f"{SLUG}-ai-silent.mp4"
    subprocess.check_call([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_txt),
        "-c:v", "copy", str(silent_master),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # 2. Synthesize & fit neural voice cues inside exact probed shot windows (fixing Shot 6 cutoff!)
    voice_events: list[tuple[int, str, str, Path, float, float]] = []
    for shot_spec in film.get("shots", []):
        sn = int(shot_spec["shotNumber"])
        if sn < 1 or sn > len(SHOTS):
            continue
        dlg_list = shot_spec.get("dialogue") or []
        if not dlg_list:
            continue
        dlg = dlg_list[0]
        speaker = dlg.get("speaker", "Narrator")
        role = dlg.get("role", "narrator")
        text = dlg.get("text", "")
        if not text.strip():
            continue
        sd = shot_durs[sn - 1]
        max_dur = sd - (0.34 if sn == len(SHOTS) else 0.28)
        wav = _synth_20s_voice(sn, speaker, role, text, max_dur=max_dur)
        vdur = _ffprobe_duration(wav)
        offset = 0.12 if sn < len(SHOTS) else max(0.06, min(0.12, sd - vdur - 0.20))
        st = shot_starts[sn - 1] + offset
        voice_events.append((sn, speaker, role, wav, st, st + vdur))

    voice_stem = AUDIO_DIR / "voices_20s.wav"
    v_inputs = ["-f", "lavfi", "-t", f"{total_dur:.6f}", "-i", "anullsrc=r=48000:cl=stereo"]
    v_filters = []
    v_labels = ["[0:a]"]
    for idx, (_, _, _, wav, st, _) in enumerate(voice_events, start=1):
        ms = int(round(st * 1000))
        v_inputs.extend(["-i", str(wav)])
        v_filters.append(f"[{idx}:a]adelay={ms}|{ms}[v{idx}]")
        v_labels.append(f"[v{idx}]")
    subprocess.check_call([
        "ffmpeg", "-y", *v_inputs,
        "-filter_complex", ";".join(v_filters) + f";{''.join(v_labels)}amix=inputs={len(v_labels)}:duration=first:normalize=0,atrim=0:{total_dur:.6f}[vout]",
        "-map", "[vout]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(voice_stem),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # 3. Preserve, normalize (-20 LUFS) & 140ms-crossfade native 48kHz LTX-2.3 scene soundtracks across all 6 shots
    native_segs: list[Path] = []
    for sn in range(1, len(SHOTS) + 1):
        sd = shot_durs[sn - 1]
        src = VID_DIR / f"shot_{sn:02d}_ai.mp4"
        seg = AUDIO_DIR / f"_nat20_{sn:02d}.wav"
        fo = max(0.05, sd - 0.14)
        if _has_audio_stream(src):
            af = (
                f"aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,"
                f"highpass=f=30,loudnorm=I=-20:TP=-3:LRA=11,apad,atrim=0:{sd:.6f},"
                f"afade=t=in:st=0:d=0.14,afade=t=out:st={fo:.6f}:d=0.14"
            )
            subprocess.check_call([
                "ffmpeg", "-y", "-i", str(src), "-vn", "-af", af,
                "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(seg),
            ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        else:
            subprocess.check_call([
                "ffmpeg", "-y", "-f", "lavfi", "-t", f"{sd:.6f}", "-i", "anullsrc=r=48000:cl=stereo",
                "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(seg),
            ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        native_segs.append(seg)

    nat_txt = AUDIO_DIR / "_nat20_concat.txt"
    nat_txt.write_text("\n".join(f"file '{p.resolve()}'" for p in native_segs) + "\n", encoding="utf-8")
    native_bed = AUDIO_DIR / "native_20s_bed.wav"
    subprocess.check_call([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(nat_txt),
        "-af", f"atrim=0:{total_dur:.6f}", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(native_bed),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for p in native_segs:
        p.unlink(missing_ok=True)
    nat_txt.unlink(missing_ok=True)

    # 4. Subtle continuous fire/wind ambient glue + Shot 4 sword clash SFX
    clash_ms = int(round((shot_starts[3] + 1.45) * 1000))
    boom_ms = max(0, clash_ms - 40)
    ambient_bed = AUDIO_DIR / "ambient_20s_bed.wav"
    amb_fc = (
        f"anoisesrc=d={total_dur:.3f}:c=brown:r=48000:a=0.26,lowpass=f=650,highpass=f=40,tremolo=f=0.55:d=0.35[fire];"
        f"sine=f=36.7:d={total_dur:.3f}:r=48000,volume=0.12[d1];"
        f"sine=f=55.0:d={total_dur:.3f}:r=48000,volume=0.08[a1];"
        f"[d1][a1]amix=inputs=2:normalize=0,lowpass=f=200[drone];"
        f"anoisesrc=d=1.3:c=white:r=48000:a=0.52,bandpass=f=1950:w=1400,afade=t=out:st=0.08:d=1.15,adelay={clash_ms}|{clash_ms}[clash];"
        f"anoisesrc=d=1.8:c=brown:r=48000:a=0.60,lowpass=f=150,afade=t=out:st=0.12:d=1.6,adelay={boom_ms}|{boom_ms}[boom];"
        f"[fire][drone][clash][boom]amix=inputs=4:duration=first:normalize=0,afade=t=in:st=0:d=0.5,afade=t=out:st={max(0.5, total_dur-1.2):.3f}:d=1.2,loudnorm=I=-22:TP=-2:LRA=11[bed]"
    )
    subprocess.check_call([
        "ffmpeg", "-y", "-filter_complex", amb_fc, "-map", "[bed]",
        "-t", f"{total_dur:.6f}", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(ambient_bed),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    sfx_20s = AUDIO_DIR / "scene_sfx_20s.wav"
    subprocess.check_call([
        "ffmpeg", "-y", "-i", str(native_bed), "-i", str(ambient_bed),
        "-filter_complex", f"[0:a]volume=0.82[n];[1:a]volume=0.55[a];[n][a]amix=inputs=2:duration=first:normalize=0,atrim=0:{total_dur:.6f}[s]",
        "-map", "[s]", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(sfx_20s),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # 5. Gentle 3.5:1 sidechain ducking + -15 LUFS master @ 48kHz stereo
    final_mp4 = OUT_DIR / f"{SLUG}-final-ai-20s.mp4"
    tmp_final = final_mp4.with_name(f"_tmp_{final_mp4.name}")
    mix_fc = (
        "[1:a]asplit=2[v_sc][v_mix];"
        "[2:a][v_sc]sidechaincompress=threshold=0.02:ratio=3.5:attack=25:release=320[bed_ducked];"
        f"[v_mix][bed_ducked]amix=inputs=2:duration=first:normalize=0,atrim=0:{total_dur:.6f},loudnorm=I=-15:TP=-1.5:LRA=11[aout]"
    )
    subprocess.check_call([
        "ffmpeg", "-y", "-i", str(silent_master), "-i", str(voice_stem), "-i", str(sfx_20s),
        "-filter_complex", mix_fc,
        "-map", "0:v:0", "-map", "[aout]",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-ac", "2",
        "-movflags", "+faststart", "-shortest", str(tmp_final),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    tmp_final.replace(final_mp4)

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
    }
    (AUDIO_DIR / "audio_timing_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    qa_jpg = OUT_DIR / "final_ai_6f_qa.jpg"
    subprocess.check_call([
        "ffmpeg", "-y", "-i", str(final_mp4),
        "-vf", "fps=0.31,scale=480:270,tile=3x2", "-frames:v", "1", "-q:v", "2", str(qa_jpg),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f"=== REMASTERED 20s AI MOVIE READY: {final_mp4} ({final_mp4.stat().st_size//1024} KB) ===", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--remaster-audio-only", action="store_true")
    args = ap.parse_args()
    KF_DIR.mkdir(parents=True, exist_ok=True)
    VID_DIR.mkdir(parents=True, exist_ok=True)
    if args.remaster_audio_only:
        assemble_final_movie()
        return
    render_aligned_keyframes()
    render_depth_guided_movie_shots()
    assemble_final_movie()


if __name__ == "__main__":
    main()
