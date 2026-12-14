#!/usr/bin/env python3
"""
Chronicles of Arda — Unified Declarative Cinema Production Engine (Higgsfield × Movie Production × Local Models)
Replaces fragmented per-part scripts with a single config-driven 7-stage pipeline:
  Stage 1: Character & Era Evolution Check (passes unified photography HOUSE_STYLE + 8-step Turbo)
  Stage 2: Multi-Voice Cast TTS (or Multi-Character Canon Audio) + .SRT/.ASS Karaoke Timestamps
  Stage 3: 3-Tier Hybrid Keyframes (25% FLUX Hero / 50% Fast Narrative / 25% Native 1080p 2.5D Parallax)
  Stage 4: Dual-GPU Co-Rendered Motion (RTX 3090 LTX-0.9.7 / H3 + Apple M5 Max LTX-2.3 MLX) + <2s 2.5D Depth
  Stage 5: Broadcast Master Assembly (-14 LUFS Sidechain Score, 1080p24, Chapter Cards & .SRT)
  Stage 6: Launch Deliverables (A/B Thumbnails, Burned-In Karaoke 9:16 Shorts, QA Contact Sheets)
  Stage 7: Cloud Studio R2 & D1 Launchpad Sync
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

WORKSPACE = Path(__file__).resolve().parent.parent
PROJ_ID = "5c5af5a5-878c-466f-b648-4421502771f7"
CLOUD_URL = os.environ.get("STUDIO_CLOUD_URL", "https://studio.chroniclesofarda.com").rstrip("/")
UA = "MovieTime-UnifiedProducer/2.10.34"

FFMPEG = str(
    next(
        (
            p
            for p in (
                WORKSPACE / "node_modules/ffmpeg-static/ffmpeg",
                WORKSPACE / "node_modules/ffmpeg-static/ffmpeg.exe",
                Path(shutil.which("ffmpeg") or "ffmpeg"),
            )
            if str(p) == "ffmpeg" or Path(p).exists()
        ),
        "ffmpeg",
    )
)

ERA_GUARDRAIL = (
    "authentic First Age medieval forged iron, rough-hewn stone, timber, wool and woven linen, "
    "photorealistic natural atmospheric cinema photography, completely wordless with "
    "no glass sash windows, no modern railings, no contemporary clothing, no text, no subtitles, no watermarks"
)

HIGGSFIELD_CAMERA_PRESETS: list[dict[str, Any]] = [
    {"id": "slow_push_in", "name": "Slow Push-In", "category": "Dialogue & Drama", "focalMm": 50, "intensity": 4, "vector": "Steady dolly push-in toward eyes", "prompt": "Slow measured rectilinear dolly push-in, 50mm anamorphic lens, subtle depth separation, natural micro-expressions"},
    {"id": "anamorphic_dolly_zoom", "name": "Anamorphic Dolly Zoom", "category": "Tension & Dread", "focalMm": 35, "intensity": 6, "vector": "Vertigo counter-zoom reveal", "prompt": "Dramatic 35mm anamorphic dolly-zoom tension shift locking subject sharp while background subtly compresses"},
    {"id": "fpv_raven_dive", "name": "FPV Raven Dive", "category": "Epic Vista", "focalMm": 16, "intensity": 8, "vector": "Sweeping aerial descent", "prompt": "Sweeping 16mm wide aerial descent gliding smoothly through mist over ancient mountain fortress arches"},
    {"id": "hero_low_push", "name": "Hero Low-Angle Push", "category": "Heroic Action", "focalMm": 24, "intensity": 6, "vector": "Low heroic upward push", "prompt": "Low-angle heroic 24mm push upward elevating armored silhouette against stormy volumetric light shafts"},
    {"id": "orbit_arc_360", "name": "360° Climax Orbit", "category": "Duel & Confrontation", "focalMm": 35, "intensity": 7, "vector": "Curved steadicam arc", "prompt": "Controlled curved orbital arc moving smoothly around central combatants with billowing cloaks and rising sparks"},
    {"id": "cathedral_crane_up", "name": "Cathedral Crane Ascent", "category": "Scale Reveal", "focalMm": 24, "intensity": 5, "vector": "Vertical crane reveal", "prompt": "Majestic vertical crane rise revealing towering underground Elven stone halls lit by golden hanging lamps"},
    {"id": "intimate_85mm_dof", "name": "85mm Shallow-DOF Portrait", "category": "Character Soul", "focalMm": 85, "intensity": 3, "vector": "Locked shallow-DOF breathe", "prompt": "Locked-off 85mm telephoto cinema portrait with creamy background bokeh, gentle breathing and eye glint"},
    {"id": "handheld_battle", "name": "Handheld Clash", "category": "War & Siege", "focalMm": 35, "intensity": 8, "vector": "Tactile combat energy", "prompt": "Tactile subtle handheld combat energy tracking steel clash amidst drifting battle smoke and ash"},
    {"id": "ember_parallax_25d", "name": "2.5D Ember Tableau", "category": "Landscape / Tier-3", "focalMm": 24, "intensity": 2, "vector": "Ultra-clean 1080p parallax", "prompt": "Monumental wide painted-cinema tableau with slow parallax drift and warm rising embers, zero warping"},
    {"id": "slow_pull_out", "name": "Tragic Pull-Out", "category": "Isolation & Doom", "focalMm": 35, "intensity": 4, "vector": "Slow widening retreat", "prompt": "Slow mournful pull-back revealing lone figure dwarfed inside vast snow-swept northern ruins"},
    {"id": "tracking_left", "name": "Steadicam Lateral Left", "category": "Procession & March", "focalMm": 35, "intensity": 5, "vector": "Smooth sideways track", "prompt": "Level steadicam lateral track left alongside cloaked warriors marching through ancient silver pine forest"},
    {"id": "tracking_right", "name": "Steadicam Lateral Right", "category": "Journey", "focalMm": 35, "intensity": 5, "vector": "Smooth sideways track", "prompt": "Level steadicam lateral track right revealing river bridge, mossy cliffs, and distant watchtower"},
    {"id": "vertigo_corridor", "name": "Obsidian Hall Creep", "category": "Angband Dread", "focalMm": 24, "intensity": 5, "vector": "Ominous forward float", "prompt": "Ominous slow forward glide down colossal iron-ribbed cavern lit by distant furnace glow"},
    {"id": "low_angle_throne", "name": "Iron Throne Monument", "category": "Dark Lord", "focalMm": 24, "intensity": 4, "vector": "Rigid intimidating tilt-up", "prompt": "Stately intimidating low-angle upward tilt holding rock-steady focus on iron-crowned silhouettes"},
    {"id": "sweeping_ridge_pan", "name": "Horizon Panorama Pan", "category": "Worldbuilding", "focalMm": 24, "intensity": 3, "vector": "Balanced tripod horizon pan", "prompt": "Silky tripod pan across mist-drenched Beleriand mountain range catching first pale dawn rays"},
    {"id": "torchlit_over_shoulder", "name": "Torchlit Over-Shoulder", "category": "Counsel & Oath", "focalMm": 50, "intensity": 4, "vector": "Quiet conversational push", "prompt": "Over-the-shoulder 50mm dialogue framing bathed in warm wavering torchlight and crisp eye contact"},
    {"id": "mystic_fog_drift", "name": "Veil of Melian Drift", "category": "Enchantment", "focalMm": 50, "intensity": 3, "vector": "Gliding spectral float", "prompt": "Ethereal slow glide through luminous silver starlight and drifting forest mist between towering beeches"},
    {"id": "forge_spark_macro", "name": "Mithril Forge Macro", "category": "Craft & Relic", "focalMm": 85, "intensity": 4, "vector": "Slow macro push on glowing metal", "prompt": "Crisp 85mm close-up push onto glowing white-hot blade anvil with slow-drifting orange sparks"},
    {"id": "sea_tempest_tilt", "name": "Storm Sea Tilt", "category": "Númenor / Mariners", "focalMm": 24, "intensity": 6, "vector": "Wave-heave ocean reveal", "prompt": "Dramatic maritime swell rise gazing toward swan-prowed Elven ship beneath lightning-lit clouds"},
    {"id": "starlight_crown_reveal", "name": "Silmaril Light Reveal", "category": "Mythic Wonder", "focalMm": 50, "intensity": 4, "vector": "Slow luminous halo push", "prompt": "Poetic slow push into pure starlight halo reflecting on hammered silver armor and serene eyes"},
    {"id": "shadow_veil_glide", "name": "Shadow-Cloak Stealth", "category": "Infiltration", "focalMm": 50, "intensity": 5, "vector": "Whisper-quiet alley glide", "prompt": "Low whisper-quiet glide trailing dark hooded cloak across wet obsidian flagstones"},
    {"id": "ash_plain_steadicam", "name": "Gorgoroth Ash Walk", "category": "Trial & Endurance", "focalMm": 35, "intensity": 5, "vector": "Gritty forward march follow", "prompt": "Measured forward follow through stinging volcanic ash clouds toward jagged black citadel spires"},
    {"id": "golden_hour_profile", "name": "Valinor Golden Profile", "category": "Nostalgia", "focalMm": 85, "intensity": 3, "vector": "Velvet-smooth side profile drift", "prompt": "Warm golden-hour 85mm profile shot with gentle wind rippling golden hair and embroidered silk"},
    {"id": "abyssal_descent", "name": "Chasm Strike Crane", "category": "Monster Climax", "focalMm": 24, "intensity": 7, "vector": "Tense downward chasm drop", "prompt": "Controlled downward cliff reveal framing lone warrior with black blade beneath colossal dragon scale belly"},
]

PRODUCTION_PROFILES: dict[str, dict[str, Any]] = {
    "cinema_hybrid": {
        "name": "Tiered Cinema Hybrid (Recommended · 3.3× Faster)",
        "desc": "25% Hero Close-Ups (FLUX + MiniMax-H3/LTX) · 50% Dual-GPU Narrative (RTX + M5 LTX) · 25% Crisp 1080p 2.5D Landscapes",
        "tierWeights": {"hero_h3": 0.25, "dual_ltx": 0.50, "parallax_25d": 0.25},
        "avgKeyframeSec": 18.0,
        "avgVideoSec": 36.0,
        "vramHint": "24GB RTX 3090 + M5 Max Shared",
    },
    "dual_gpu_fast": {
        "name": "Dual-GPU High-Throughput Co-Render",
        "desc": "100% Z-Image-Turbo Keyframes + Dual-GPU Shared LTX (CUDA 0.9.7 + Apple MLX 2.3)",
        "tierWeights": {"hero_h3": 0.0, "dual_ltx": 0.80, "parallax_25d": 0.20},
        "avgKeyframeSec": 7.5,
        "avgVideoSec": 26.0,
        "vramHint": "RTX 3090 + MacBook M5 Max + Mac #2",
    },
    "mlx_native": {
        "name": "Apple Silicon MLX Solo ($0 MacBook)",
        "desc": "Z-Image-Turbo (8 steps) + dgrauet/ltx-2.3-mlx-q4 + 25% 1080p 2.5D Depth",
        "tierWeights": {"hero_h3": 0.0, "dual_ltx": 0.75, "parallax_25d": 0.25},
        "avgKeyframeSec": 10.0,
        "avgVideoSec": 51.0,
        "vramHint": "Apple M-Series Unified RAM (>=24GB)",
    },
    "flux_h3_master": {
        "name": "Master Flagship Explainer (FLUX.1-dev + MiniMax-H3)",
        "desc": "1280×720 20-step FLUX stills + Hero MiniMax-H3 GGUF (hybrid 40% H3 / 40% LTX / 20% 2.5D)",
        "tierWeights": {"hero_h3": 0.40, "dual_ltx": 0.40, "parallax_25d": 0.20},
        "avgKeyframeSec": 38.1,
        "avgVideoSec": 80.1,
        "vramHint": "24GB RTX 3090 + 64GB RAM Offload",
    },
}

VOICE_CAST_PROFILES: dict[str, dict[str, Any]] = {
    "multi_cast": {
        "name": "Multi-Voice Tolkien Cast + Orchestral Score",
        "narrator": "bm_george",
        "male_hero": "bm_lewis",
        "female_lead": "bf_emma",
        "elder_king": "bm_daniel",
        "dark_lord": "bm_george_deep",
    },
    "chronicler_solo": {
        "name": "Single-Voice UK Chronicler (bm_george) + Score",
        "narrator": "bm_george",
        "male_hero": "bm_george",
        "female_lead": "bm_george",
        "elder_king": "bm_george",
        "dark_lord": "bm_george",
    },
}

EPISODE_META: dict[int, dict[str, Any]] = {
    5: {"title": "Part V: Beren & Lúthien and The Tears Unnumbered", "defaultShots": 181, "score": "valinor_harp"},
    6: {"title": "Part VI: Túrin Turambar — The Children of Húrin", "defaultShots": 144, "score": "battle_wind"},
    7: {"title": "Part VII: The Ruin of Doriath, Fall of Gondolin & War of Wrath", "defaultShots": 160, "score": "battle_wind"},
    8: {"title": "Part VIII: Akallabêth — The Downfall of Númenor", "defaultShots": 150, "score": "battle_wind"},
    9: {"title": "Part IX: Of the Rings of Power & The Third Age", "defaultShots": 160, "score": "valinor_harp"},
}


def load_token() -> str:
    tok = (os.environ.get("WORKER_API_TOKEN") or "").strip()
    if tok:
        return tok
    env_p = WORKSPACE / ".env"
    if env_p.exists():
        for ln in env_p.read_text(encoding="utf-8", errors="ignore").splitlines():
            if ln.strip().startswith("WORKER_API_TOKEN="):
                return ln.split("=", 1)[1].strip().strip('"').strip("'")
    return ""


def get_camera_preset(preset_id: str) -> dict[str, Any]:
    return next((p for p in HIGGSFIELD_CAMERA_PRESETS if p["id"] == preset_id), HIGGSFIELD_CAMERA_PRESETS[0])


def compile_shot_prompt(
    subject_prompt: str,
    camera_preset_id: str = "slow_push_in",
    character_dna: str = "",
    focal_mm_override: int | None = None,
    motion_intensity_override: int | None = None,
) -> str:
    preset = get_camera_preset(camera_preset_id)
    focal = int(focal_mm_override or preset["focalMm"])
    intensity = int(motion_intensity_override or preset["intensity"])
    stability = (
        "rock-steady anatomy, smooth natural micro-motion, zero morphing"
        if intensity <= 6
        else "controlled kinetic action, crisp silhouette preservation, zero limbs distortion"
    )
    parts = [
        f"Epic live-action mythic fantasy cinema shot ({focal}mm lens, motion intensity {intensity}/10).",
        preset["prompt"] + ".",
        str(subject_prompt or "").strip(),
    ]
    if character_dna.strip():
        parts.append(f"Locked Character Continuity: {character_dna.strip()}.")
    parts.append(f"{stability}. {ERA_GUARDRAIL}.")
    return " ".join(p for p in parts if p)


def build_execution_plan(
    episode_num: int | None,
    explainer_slug: str | None,
    profile_id: str,
    voice_mode: str,
    score_preset: str,
    shot_count_override: int = 0,
    workers_online: int = 2,
) -> dict[str, Any]:
    prof = PRODUCTION_PROFILES.get(profile_id, PRODUCTION_PROFILES["cinema_hybrid"])
    w = prof["tierWeights"]
    if shot_count_override > 0:
        total_beats = shot_count_override
    elif episode_num:
        total_beats = EPISODE_META.get(episode_num, {}).get("defaultShots", 160)
    else:
        total_beats = 84

    hero_beats = int(round(total_beats * w["hero_h3"]))
    ltx_beats = int(round(total_beats * w["dual_ltx"]))
    parallax_beats = max(0, total_beats - hero_beats - ltx_beats)

    active_gpus = max(1, workers_online)
    kf_sec = total_beats * (prof["avgKeyframeSec"] / min(active_gpus, 2))
    vid_sec = (hero_beats * 164.1) + (ltx_beats * (36.2 if active_gpus == 1 else 23.6)) + (parallax_beats * 1.8)
    est_hours = round((kf_sec + vid_sec) / 3600.0, 2)
    cloud_api_saved_usd = round((hero_beats * 0.45) + (ltx_beats * 0.35) + (total_beats * 0.04), 2)

    target_title = (
        EPISODE_META.get(episode_num, {}).get("title", f"Part {episode_num}")
        if episode_num
        else f"Explainer: {explainer_slug or 'Custom Documentary'}"
    )
    return {
        "ok": True,
        "target": target_title,
        "episodeNumber": episode_num,
        "explainerSlug": explainer_slug,
        "profileId": profile_id,
        "profileName": prof["name"],
        "voiceMode": voice_mode,
        "voiceCast": VOICE_CAST_PROFILES.get(voice_mode, VOICE_CAST_PROFILES["multi_cast"]),
        "scorePreset": (
            EPISODE_META.get(episode_num, {}).get("score", "valinor_harp")
            if score_preset == "auto" and episode_num
            else (score_preset if score_preset != "auto" else "valinor_harp")
        ),
        "totalBeats": total_beats,
        "tiers": {
            "tier1HeroH3": {"beats": hero_beats, "keyframeModel": "black-forest-labs/FLUX.1-dev", "videoModel": "unsloth/MiniMax-H3-GGUF", "targetBackend": "nvidia_cuda"},
            "tier2NarrativeDualGpu": {"beats": ltx_beats, "keyframeModel": "Tongyi-MAI/Z-Image-Turbo", "videoModel": "LTX-0.9.7 (CUDA) + LTX-2.3 (MLX)", "targetBackend": "any"},
            "tier3Native1080p25D": {"beats": parallax_beats, "keyframeModel": "Tongyi-MAI/Z-Image-Turbo", "videoModel": "FFmpeg 1080p24 2.5D Parallax (<2s Zero-GPU)", "targetBackend": "any"},
        },
        "estimatedHours": est_hours,
        "cloudCostSavedUsd": cloud_api_saved_usd,
        "stages": [
            "1. Cast & Era Bible Evolution Check (8-step Turbo)",
            "2. Multi-Voice Cast TTS + Synchronized .SRT / Karaoke .ASS",
            "3. Tiered Keyframe Render + Enhanced Semantic/Border QA",
            "4. Dual-GPU Motion Co-Render + Zero-GPU 1080p 2.5D Tableaus",
            "5. Broadcast Audio Master (-14 LUFS Sidechain Score)",
            "6. High-CTR Thumbnails + Burned-In Captioned 9:16 Shorts",
            "7. Cloud Studio R2 & D1 Ready-for-Launch Sync",
        ],
    }


def render_25d_parallax_clip(image_path: Path, out_mp4: Path, duration_sec: float = 4.2, pan_dir: str = "in") -> Path:
    """Zero-GPU (<2s) native 1080p24 2.5D Ken Burns & subtle atmospheric vignette clip for wide Tier-3 tableaus."""
    frames = max(48, int(round(duration_sec * 24)))
    if pan_dir == "out":
        zp = f"zoompan=z='1.08-0.08*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=1920x1080:fps=24"
    elif pan_dir == "left":
        zp = f"zoompan=z='1.06':x='(iw-iw/zoom)*(1-on/{frames})':y='ih/2-(ih/zoom/2)':d={frames}:s=1920x1080:fps=24"
    else:
        zp = f"zoompan=z='1.0+0.07*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=1920x1080:fps=24"
    vf = f"scale=2160:1215:flags=lanczos:force_original_aspect_ratio=increase,crop=2160:1215,{zp},vignette=PI/6,format=yuv420p"
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            FFMPEG, "-y", "-v", "error",
            "-loop", "1", "-t", f"{duration_sec:.2f}", "-i", str(image_path),
            "-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-an",
            str(out_mp4),
        ],
        check=True,
    )
    return out_mp4


def generate_karaoke_ass_subtitles(hook_title: str, transcript: str, duration_sec: float, out_ass: Path) -> Path:
    """Create bold ASS burned-in captions + upper hook banner for high-retention 9:16 Shorts."""
    def fmt_ass(t: float) -> str:
        cs = int(round(max(0.0, t) * 100))
        h, r = divmod(cs, 360000)
        m, r = divmod(r, 6000)
        s, c = divmod(r, 100)
        return f"{h}:{m:02d}:{s:02d}.{c:02d}"

    header = (
        "[Script Info]\n"
        "ScriptType: v4.00+\n"
        "PlayResX: 1080\n"
        "PlayResY: 1920\n\n"
        "[V4+ Styles]\n"
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n"
        "Style: Hook,DejaVu Sans,64,&H0078BEE2,&H00FFFFFF,&H000A0C12,&H90080A0F,-1,0,0,0,100,100,1,0,1,5,2,8,70,70,190,1\n"
        "Style: Cap,DejaVu Sans,58,&H00F2F4F8,&H0078BEE2,&H0008090C,&H80000000,-1,0,0,0,100,100,0,0,1,4,2,2,80,80,320,1\n\n"
        "[Events]\n"
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    )
    events = [f"Dialogue: 1,{fmt_ass(0.0)},{fmt_ass(min(duration_sec, 4.2))},Hook,,0,0,0,,{hook_title.replace(chr(10), ' ')}"]
    words = re.sub(r"\s+", " ", transcript).strip().split(" ")
    groups = [" ".join(words[i:i + 4]) for i in range(0, len(words), 4)] or [hook_title]
    usable = max(2.0, duration_sec - 0.8)
    step = usable / max(1, len(groups))
    cur = 0.25
    for grp in groups:
        events.append(f"Dialogue: 0,{fmt_ass(cur)},{fmt_ass(min(duration_sec, cur + step))},Cap,,0,0,0,,{grp}")
        cur += step
    out_ass.parent.mkdir(parents=True, exist_ok=True)
    out_ass.write_text(header + "\n".join(events) + "\n", encoding="utf-8")
    return out_ass


def enqueue_cloud_preview_shot(
    token: str,
    prompt: str,
    camera_preset_id: str,
    profile_id: str,
    shot_mode: str = "image",
    focal_mm: int | None = None,
    motion_intensity: int | None = None,
) -> dict[str, Any]:
    compiled = compile_shot_prompt(prompt, camera_preset_id, focal_mm_override=focal_mm, motion_intensity_override=motion_intensity)
    use_flux = profile_id in ("cinema_hybrid", "flux_h3_master")
    payload = {
        "projectId": PROJ_ID,
        "jobType": "image" if shot_mode == "image" else "t2v",
        "targetBackend": "nvidia_cuda" if use_flux else "any",
        "priority": 45,
        "label": f"Shot Director Preview · {get_camera_preset(camera_preset_id)['name']}",
        "prompt": compiled,
        "params": {
            "width": 1280 if use_flux else 1024,
            "height": 720 if use_flux else 576,
            "steps": 20 if (use_flux and shot_mode == "image") else 8,
            "durationSec": 4.2,
            "fps": 24,
            "modelOverride": "black-forest-labs/FLUX.1-dev" if (use_flux and shot_mode == "image") else (
                "Lightricks/LTX-Video-0.9.7-distilled" if shot_mode != "image" else "Tongyi-MAI/Z-Image-Turbo"
            ),
            "cameraPreset": camera_preset_id,
            "autoQa": True,
        },
    }
    req = urllib.request.Request(
        f"{CLOUD_URL}/api/jobs",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json", "User-Agent": UA},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def main():
    ap = argparse.ArgumentParser(description="Chronicles of Arda — Unified Declarative Studio Producer")
    ap.add_argument("--episode", type=int, default=0, help="Series Part number (5..9)")
    ap.add_argument("--explainer", default="", help="Explainer slug")
    ap.add_argument("--shot-preview", default="", help="Ad-hoc shot prompt to test or compile")
    ap.add_argument("--profile", choices=list(PRODUCTION_PROFILES.keys()), default="cinema_hybrid")
    ap.add_argument("--camera-preset", default="slow_push_in")
    ap.add_argument("--voice-mode", choices=list(VOICE_CAST_PROFILES.keys()), default="multi_cast")
    ap.add_argument("--score-preset", default="auto", choices=["auto", "valinor_harp", "battle_wind", "rain_hearth"])
    ap.add_argument("--shots", type=int, default=0, help="Override beat count for dry-run estimation")
    ap.add_argument("--list-presets", action="store_true", help="Output all camera presets, profiles & voices as JSON")
    ap.add_argument("--dry-run", action="store_true", help="Print tiered production plan, ETA & cost savings without enqueueing")
    ap.add_argument("--enqueue-cloud", action="store_true", help="Dispatch job(s) to Cloud Studio pull-queue")
    args = ap.parse_args()

    if args.list_presets:
        print(json.dumps({
            "cameraPresets": HIGGSFIELD_CAMERA_PRESETS,
            "profiles": PRODUCTION_PROFILES,
            "voiceCasts": VOICE_CAST_PROFILES,
            "eraGuardrail": ERA_GUARDRAIL,
        }, indent=2))
        return

    if args.shot_preview:
        compiled = compile_shot_prompt(args.shot_preview, args.camera_preset)
        out: dict[str, Any] = {"ok": True, "mode": "shot_preview", "compiledPrompt": compiled, "cameraPreset": args.camera_preset}
        if args.enqueue_cloud:
            tok = load_token()
            if not tok:
                raise RuntimeError("WORKER_API_TOKEN missing for --enqueue-cloud")
            out["queuedJob"] = enqueue_cloud_preview_shot(tok, args.shot_preview, args.camera_preset, args.profile)
        print(json.dumps(out, indent=2))
        return

    plan = build_execution_plan(
        episode_num=args.episode or None,
        explainer_slug=args.explainer or None,
        profile_id=args.profile,
        voice_mode=args.voice_mode,
        score_preset=args.score_preset,
        shot_count_override=args.shots,
    )
    if args.enqueue_cloud and args.episode in (7, 8, 9):
        tok = load_token()
        if tok:
            # Ensure evolved character portraits exist before rendering new parts
            subprocess.run(
                [sys.executable, str(WORKSPACE / "scripts/ensure_episode_characters.py"), "--episode", str(args.episode), "--backend", "any"],
                check=False,
            )
            plan["characterCheckDispatched"] = True
    print(json.dumps(plan, indent=2))


if __name__ == "__main__":
    main()
