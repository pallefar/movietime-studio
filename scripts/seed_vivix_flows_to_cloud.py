#!/usr/bin/env python3
"""
Seeds the 6 Recommended Vivix W1.2 + A1 Cinema Production Flows into live Cloud Studio
(`POST /api/workflows/profiles`) so they appear immediately in the Workflow Library across
`series`, `short`, `explainer`, and `movie` categories.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rtx_final_parts_orchestrator as orch

RECOMMENDED_CLOUD_PROFILES = [
    {
        "id": "wf_vivix_canon_hybrid_1080p",
        "scope": "global",
        "name": "Vivix W1.2 Canon Hybrid (1080p · First+Last KF · $0 Ref Fee)",
        "category": "series",
        "targetBackend": "nvidia_cuda",
        "imageModel": "Tongyi-MAI/Z-Image-Turbo",
        "videoModel": "vivix-w1.2",
        "resolution": "1920x1080",
        "steps": 20,
        "fps": 24,
        "durationSec": 12,
        "voiceProvider": "kokoro_local",
        "avatarProvider": "none",
        "videoProvider": "vivix_direct",
        "imageProvider": "local_gpu",
        "estCostPerMin": 0.60,
        "foleyPreset": "cinematic_canon_replace",
        "promptTemplate": "One continuous shot with no cuts. Transition smoothly from opening frame to closing frame, preserving exact character likeness, wardrobe, and lighting. Natural unretouched skin, 65mm film grain. Sound: subtle ambience only, no voiceover, no text.",
        "negativePrompt": "text, captions, subtitles, watermark, jump cuts, extra limbs, glossy AI skin",
        "isDefault": False,
        "notes": "Recommended Silmarillion Parts VII-IX hybrid flow: $0 local Z-Image keyframes + Vivix W1.2 Normal 1080p ($0.01/s, pe_mode=enhanced, 6-8s auto combat cap, YAVG dimmed-take QA auto-retry, locked canon WAVs untouched). 2.7x fewer cuts than LTX.",
    },
    {
        "id": "wf_vivix_budget_720p_full_ep",
        "scope": "global",
        "name": "Vivix W1.2 Full-Episode Economy (720p -> 1080p Lanczos · $0.30/min)",
        "category": "series",
        "targetBackend": "nvidia_cuda",
        "imageModel": "Tongyi-MAI/Z-Image-Turbo",
        "videoModel": "vivix-w1.2",
        "resolution": "1280x720",
        "steps": 20,
        "fps": 24,
        "durationSec": 14,
        "voiceProvider": "kokoro_local",
        "avatarProvider": "none",
        "videoProvider": "vivix_direct",
        "imageProvider": "local_gpu",
        "estCostPerMin": 0.30,
        "foleyPreset": "cinematic_canon_replace",
        "promptTemplate": "One continuous shot with no cuts. Smooth first-to-last frame transition with observable action sequence (first / then / finally) and composed resting end pose. Natural skin texture, 65mm film grain, no text.",
        "negativePrompt": "text, captions, subtitles, watermark, jump cuts",
        "isDefault": False,
        "notes": "Full 50-65 min unabridged episode fits inside ~5,000-6,600 W-credits ($15-$20)! Upscaled to 1080p24 Lanczos during canon audio muxing.",
    },
    {
        "id": "wf_vivix_shorts_9x16_loop",
        "scope": "global",
        "name": "Vivix W1.2 Native 9:16 Viral Shorts & Seamless Loops (1080p)",
        "category": "short",
        "targetBackend": "nvidia_cuda",
        "imageModel": "Tongyi-MAI/Z-Image-Turbo",
        "videoModel": "vivix-w1.2",
        "resolution": "1080x1920",
        "steps": 20,
        "fps": 24,
        "durationSec": 10,
        "voiceProvider": "kokoro_local",
        "avatarProvider": "none",
        "videoProvider": "vivix_direct",
        "imageProvider": "local_gpu",
        "estCostPerMin": 0.60,
        "foleyPreset": "ducked_native_ambience_31lufs",
        "promptTemplate": "One continuous shot with no cuts forming a seamless loop returning smoothly to the exact opening pose and lighting. True vertical 9:16 framing, subtle cloak/mist/ember motion, no text.",
        "negativePrompt": "text, captions, subtitles, side cropping, jump cuts",
        "isDefault": False,
        "notes": "Native 9:16 vertical generation (zero 16:9 side-crop!) with first===last seamless loop mode ($0 ref fee) and -31 LUFS sidechain-ducked native ambience. ~$0.10 per 10s Short.",
    },
    {
        "id": "wf_vivix_a1_lipsync_drama",
        "scope": "global",
        "name": "Vivix A1 Multi-Speaker Lip-Sync Drama & Chronicler (A-Credits)",
        "category": "explainer",
        "targetBackend": "nvidia_cuda",
        "imageModel": "Tongyi-MAI/Z-Image-Turbo",
        "videoModel": "vivix-a1",
        "resolution": "1280x672",
        "steps": 20,
        "fps": 24,
        "durationSec": 12,
        "voiceProvider": "kokoro_local",
        "avatarProvider": "vivix_a1",
        "videoProvider": "vivix_a1",
        "imageProvider": "local_gpu",
        "estCostPerMin": 0.90,
        "foleyPreset": "keep_a1_lipsync_audio",
        "promptTemplate": "One continuous expressive character speaking performance driven by locked canon WAV audio, natural lip sync, subtle breathing and gaze, steady mythic lighting.",
        "negativePrompt": "mouth artifacts, warped teeth, text overlays, background flicker",
        "isDefault": False,
        "notes": "Spends separate A-credits ledger ($0 W-credits!). Supports multi-segment a2v (up to 20 turns) with per-speaker locked portrait switching and 400ms listening pauses.",
    },
    {
        "id": "wf_vivix_multimodal_direct_cast",
        "scope": "global",
        "name": "Vivix W1.2 Direct Cast-Ref Flow (Skip Local Keyframes · 5 Plates)",
        "category": "explainer",
        "targetBackend": "nvidia_cuda",
        "imageModel": "Tongyi-MAI/Z-Image-Turbo",
        "videoModel": "vivix-w1.2",
        "resolution": "1920x1080",
        "steps": 20,
        "fps": 24,
        "durationSec": 12,
        "voiceProvider": "kokoro_local",
        "avatarProvider": "none",
        "videoProvider": "vivix_direct",
        "imageProvider": "local_gpu",
        "estCostPerMin": 0.69,
        "foleyPreset": "cinematic_canon_replace",
        "promptTemplate": "Image 1 defines primary character face and wardrobe only; Images 2-5 define supporting figures and setting architecture only; ignore reference backgrounds. Observable action (first / then / finally), steady camera, no text.",
        "negativePrompt": "text, subtitles, copied reference studio backgrounds",
        "isDefault": False,
        "notes": "Zero local GPU wait! Uses up to 5 locked series_canon / part*_evolution portraits via ref_images ($0.015/clip flat) with SHA-256 upload cache and pe_mode=enhanced.",
    },
    {
        "id": "wf_vivix_hero_2k_showcase",
        "scope": "global",
        "name": "Vivix W1.2 Native 2K Hero & Trailer Showcase (1440p)",
        "category": "movie",
        "targetBackend": "nvidia_cuda",
        "imageModel": "Tongyi-MAI/Z-Image-Turbo",
        "videoModel": "vivix-w1.2",
        "resolution": "2560x1440",
        "steps": 24,
        "fps": 24,
        "durationSec": 10,
        "voiceProvider": "kokoro_local",
        "avatarProvider": "none",
        "videoProvider": "vivix_direct",
        "imageProvider": "local_gpu",
        "estCostPerMin": 0.90,
        "foleyPreset": "ducked_native_ambience_31lufs",
        "promptTemplate": "One continuous shot with no cuts. Ultra-crisp 2K first-to-last frame transition with fine fabric, natural skin pores, volumetric light, and measured cinema camera move. Sound: subtle natural ambience only, no text.",
        "negativePrompt": "text, captions, subtitles, watermark, plastic skin, jump cuts",
        "isDefault": False,
        "notes": "Native 1440p 2K ($0.015/s, ~$0.15 per 10s hero shot) for trailers, opening titles, Ancalagon / Fall of Numenor / Last Alliance climax reveals, and TV Theater showcase plates.",
    },
]


def main():
    token = orch.load_token()
    ok_count = 0
    for prof in RECOMMENDED_CLOUD_PROFILES:
        res = orch.api_req("/api/workflows/profiles", token, prof)
        if res.get("ok"):
            ok_count += 1
            print(f"  [SYNCED] {prof['id']} ({prof['category']}) -> {prof['name']}")
        else:
            print(f"  [WARN]   {prof['id']} -> {res}")
    print(f"\nSynced {ok_count}/{len(RECOMMENDED_CLOUD_PROFILES)} recommended Vivix flows to live Cloud Studio!")


if __name__ == "__main__":
    main()
