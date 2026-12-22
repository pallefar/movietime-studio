#!/usr/bin/env python3
"""
Automated end-to-end MovieTime Studio regression & health verification suite.
Tests API endpoints, HTTP Range 206 streaming, HEAD metadata, proxy fallback,
Showdown 60s masters, active presets, Companion :8789, and Python syntax.
"""
import json
import py_compile
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STUDIO_URL = "http://127.0.0.1:3100"
COMPANION_URL = "http://127.0.0.1:8789"
PROJECT_ID = "5c5af5a5-878c-466f-b648-4421502771f7"

results = []


def check(name: str, fn):
    try:
        detail = fn()
        results.append((True, name, detail or "OK"))
        print(f"[PASS] {name}: {detail or 'OK'}")
    except Exception as exc:
        results.append((False, name, str(exc)))
        print(f"[FAIL] {name}: {exc}")


def check_get_json(path_qs: str, key: str = ""):
    req = urllib.request.Request(f"{STUDIO_URL}{path_qs}")
    with urllib.request.urlopen(req, timeout=15) as r:
        assert r.status == 200, f"HTTP {r.status}"
        data = json.loads(r.read().decode("utf-8"))
        if key:
            assert key in data, f"Missing key '{key}' in {list(data.keys())}"
        return f"200 OK ({len(json.dumps(data))} chars)"


def main():
    # 1. All core Studio GET API routes
    routes = [
        ("/api/projects", "projects"),
        (f"/api/projects/{PROJECT_ID}", "project"),
        (f"/api/projects/{PROJECT_ID}/greenlight-audit", "checks"),
        (f"/api/projects/{PROJECT_ID}/releases", "packages"),
        (f"/api/projects/{PROJECT_ID}/explainers", "recipes"),
        (f"/api/projects/{PROJECT_ID}/translations", ""),
        (f"/api/projects/{PROJECT_ID}/gen-jobs", "jobs"),
        (f"/api/showdowns?projectId={PROJECT_ID}&includeMedia=1", "showdowns"),
        (f"/api/comfyui?projectId={PROJECT_ID}", "workflows"),
        ("/api/motion-guide", "films"),
        ("/api/workflow-presets", "activePresetId"),
        ("/api/workers", "workers"),
        ("/api/local-engines/status", "mfluxReady"),
        ("/api/providers", "settings"),
        (f"/api/ai-assistant?projectId={PROJECT_ID}", "media"),
        ("/api/fleet/routing", ""),
        ("/api/channel-analyzer", ""),
    ]
    for path_qs, key in routes:
        check(f"GET {path_qs.split('?')[0]}", lambda p=path_qs, k=key: check_get_json(p, k))

    # 2. Showdown 60s Mac & RTX 3090 Masters present & playable
    def check_60s_showdown():
        with urllib.request.urlopen(f"{STUDIO_URL}/api/showdowns?projectId={PROJECT_ID}", timeout=10) as r:
            d = json.loads(r.read().decode("utf-8"))
        run60 = next(x for x in d["showdowns"] if x["id"] == "showdown-turin-glaurung-60s")
        mac = next(v for v in run60["variants"] if v["id"] == "s60-mac-mlx")
        rtx = next(v for v in run60["variants"] if v["id"] == "s60-win-rtx3090")
        assert mac.get("videoPath"), "Missing Mac 60s videoPath"
        assert rtx.get("videoPath"), "Missing RTX 3090 60s videoPath"
        return f"Mac + RTX3090 both ready (rtxSync={d['rtxSync']['synced']}/15)"

    check("Showdown 60s Dual Masters", check_60s_showdown)

    # 3. Media HEAD + HTTP 206 Range streaming
    def check_media_range():
        rel = f"projects/{PROJECT_ID}/motion_guides/turin-glaurung-60s/turin-glaurung-60s-mac-master.mp4"
        hreq = urllib.request.Request(f"{STUDIO_URL}/api/media/{rel}", method="HEAD")
        with urllib.request.urlopen(hreq, timeout=10) as hr:
            assert hr.status == 200, f"HEAD HTTP {hr.status}"
            cl = int(hr.headers.get("X-File-Size") or hr.headers.get("Content-Length") or "0")
            assert cl > 10_000_000, f"Unexpected size {cl}"
        rreq = urllib.request.Request(f"{STUDIO_URL}/api/media/{rel}", headers={"Range": "bytes=0-65535"})
        with urllib.request.urlopen(rreq, timeout=10) as rr:
            assert rr.status == 206, f"Range HTTP {rr.status}"
            body = rr.read()
            assert len(body) == 65536, f"Range body len={len(body)}"
            cr = rr.headers.get("Content-Range", "")
            assert cr.startswith("bytes 0-65535/"), f"Bad Content-Range: {cr}"
        return f"HEAD={cl}B, Range 206=65536B ({cr})"

    check("Media Streaming HEAD + 206 Range", check_media_range)

    # 4. Companion :8789 Health
    def check_companion():
        with urllib.request.urlopen(f"{COMPANION_URL}/health", timeout=8) as r:
            d = json.loads(r.read().decode("utf-8"))
        assert d.get("ok") and d.get("mlxReady"), f"Companion not ready: {d}"
        return f"v{d.get('version')} mlxReady={d.get('mlxReady')}"

    check("Companion :8789 Health", check_companion)

    # 5. Python workers & scripts compilation
    def check_python():
        targets = [
            ROOT / "companion-gpu-worker" / "worker_rtx3090.py",
            ROOT / "companion-gpu-worker" / "companion_ui.py",
            ROOT / "companion-gpu-worker" / "fleet_coordinator.py",
            ROOT / "scripts" / "render_turin_glaurung_60s_showdown.py",
        ]
        for t in targets:
            py_compile.compile(str(t), doraise=True)
        return f"{len(targets)} files compiled cleanly"

    check("Python Workers py_compile", check_python)

    # 6. Cinema Studio 31-Model Hub & Zero Secret Leak
    def check_cinema_studio_get():
        with urllib.request.urlopen(f"{STUDIO_URL}/api/cinema-studio?projectId={PROJECT_ID}", timeout=12) as r:
            raw = r.read().decode("utf-8")
            d = json.loads(raw)
        assert d.get("ok"), "ok false"
        models = d.get("models", [])
        assert len(models) >= 30, f"Expected >=30 models, got {len(models)}"
        mods = {m["modality"] for m in models}
        assert {"video", "image", "music", "voice", "lipsync"}.issubset(mods), f"Missing modalities: {mods}"
        assert len(d.get("cameraMoves", [])) == 24, f"Expected 24 camera moves, got {len(d.get('cameraMoves', []))}"
        assert len(d.get("recipes", [])) >= 10, f"Expected >=10 recipes, got {len(d.get('recipes', []))}"
        # Ensure readiness exposes booleans only and zero API secrets
        assert "falApiKey" not in raw and "elevenlabsApiKey" not in raw
        return f"{len(models)} models (5 modalities), 24 camera moves, {len(d.get('recipes', []))} recipes"

    check("GET /api/cinema-studio", check_cinema_studio_get)

    # 7. Cinema Studio Compile Payload (Veo 3.1, Higgsfield 4, Lyria 3.5, ElevenLabs v3)
    def check_cinema_compile():
        for mid in ["higgsfield-cinema-4", "veo-3-1", "google-lyria-3-5", "elevenlabs-v3"]:
            req = urllib.request.Request(
                f"{STUDIO_URL}/api/cinema-studio",
                data=json.dumps({
                    "action": "compile_payload",
                    "projectId": PROJECT_ID,
                    "modelId": mid,
                    "basePrompt": "Dark fantasy fortress duel at twilight",
                    "cameraBodyId": "arri_alexa_65",
                    "lensId": "anamorphic",
                    "focalMm": "35mm",
                    "cameraMoveId": "dolly_push",
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as r:
                d = json.loads(r.read().decode("utf-8"))
                assert d.get("ok") and d.get("compiledPrompt") and d.get("endpointUrl"), f"Bad compile for {mid}"
        return "Compiled payloads for Higgsfield 4, Veo 3.1, Lyria 3.5 & ElevenLabs v3"

    check("POST /api/cinema-studio compile_payload", check_cinema_compile)

    # 8. Reverse-Engineer AI Video -> Blueprint + 12-frame Contact Sheet
    def check_reverse_engineer():
        target_rel = f"projects/{PROJECT_ID}/motion_guides/turin-glaurung/turin-glaurung-final-ai-20s.mp4"
        req = urllib.request.Request(
            f"{STUDIO_URL}/api/reverse-engineer-video",
            data=json.dumps({
                "action": "analyze",
                "projectId": PROJECT_ID,
                "projectMediaPath": target_rel,
                "title": "QA Audit 20s AI Film",
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=90) as r:
            d = json.loads(r.read().decode("utf-8"))
        assert d.get("ok"), f"Reverse engineer failed: {d}"
        bp = d["blueprint"]
        sheet_abs = ROOT / "data" / bp["contactSheetRelPath"]
        assert sheet_abs.exists() and sheet_abs.stat().st_size > 10_000, "Missing 12-frame contact sheet"
        assert len(bp["paletteHexes"]) == 5, f"Expected 5 hexes, got {bp['paletteHexes']}"
        assert bp["telemetry"]["shotCount"] >= 2 and len(bp["shots"]) >= 2, "Expected >=2 reconstructed beats"
        assert bp.get("comfyWorkflowJson"), "Missing ComfyUI workflow JSON"
        return f"{bp['telemetry']['shotCount']} beats, {bp['telemetry']['durationSec']}s, sheet={sheet_abs.stat().st_size//1024}KB"

    check("POST /api/reverse-engineer-video", check_reverse_engineer)

    # 9. Universal API Runner end-to-end audio synthesis (local-neural-edge-tts)
    def check_cinema_generate_local_voice():
        req = urllib.request.Request(
            f"{STUDIO_URL}/api/cinema-studio",
            data=json.dumps({
                "action": "generate",
                "projectId": PROJECT_ID,
                "modelId": "local-neural-edge-tts",
                "basePrompt": "Before the broken bridge, the Black Sword stood alone.",
                "params": {"voice": "en-GB-ThomasNeural", "role_dsp": "narrator", "rate": "+0%"},
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=45) as r:
            d = json.loads(r.read().decode("utf-8"))
        assert d.get("ok") and d.get("result", {}).get("relPath"), f"Bad generate result: {d}"
        out_abs = ROOT / "data" / d["result"]["relPath"]
        assert out_abs.exists() and out_abs.stat().st_size > 5_000, "Generated MP3 missing/empty"
        return f"{d['result']['providerUsed']} -> {out_abs.name} ({out_abs.stat().st_size//1024}KB)"

    check("POST /api/cinema-studio generate (Neural Voice)", check_cinema_generate_local_voice)

    # 10. Music Video Studio GET archetypes/formats/styles
    def check_music_video_get():
        with urllib.request.urlopen(f"{STUDIO_URL}/api/music-video?projectId={PROJECT_ID}", timeout=10) as r:
            d = json.loads(r.read().decode("utf-8"))
        assert d.get("ok")
        assert len(d.get("channelArchetypes", [])) == 8, f"Expected 8 archetypes, got {len(d.get('channelArchetypes', []))}"
        assert len(d.get("videoTypes", [])) == 8, f"Expected 8 videoTypes, got {len(d.get('videoTypes', []))}"
        assert len(d.get("musicStyles", [])) == 5, f"Expected 5 musicStyles, got {len(d.get('musicStyles', []))}"
        return "8 channel archetypes, 8 video formats, 5 music video styles"

    check("GET /api/music-video", check_music_video_get)

    # 11. Music Video Beat-Sync PCM Analysis (RAVNIR style on 60s track)
    def check_music_video_analyze():
        audio_rel = f"projects/{PROJECT_ID}/motion_guides/turin-glaurung-60s/turin-glaurung-60s-cinema-audio-60s.wav"
        req = urllib.request.Request(
            f"{STUDIO_URL}/api/music-video",
            data=json.dumps({
                "action": "analyze_and_plan",
                "projectId": PROJECT_ID,
                "styleId": "ravnir_viking",
                "title": "QA RAVNIR Beat-Sync Test",
                "projectAudioPath": audio_rel,
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=45) as r:
            d = json.loads(r.read().decode("utf-8"))
        assert d.get("ok") and d.get("plan"), f"Music video plan failed: {d}"
        pl = d["plan"]
        assert pl["bpm"] >= 60 and len(pl.get("energyCurve", [])) >= 20, "Missing PCM energy curve / BPM"
        assert len(pl.get("sections", [])) >= 3 and len(pl.get("shots", [])) >= 6, "Expected sections & beat-synced shots"
        return f"{pl['bpm']} BPM, {len(pl['sections'])} sections, {len(pl['shots'])} beat cuts"

    check("POST /api/music-video analyze_and_plan", check_music_video_analyze)

    # 12. LoRA Manager GET catalog & zero secret leak
    def check_lora_manager_get():
        with urllib.request.urlopen(f"{STUDIO_URL}/api/lora-manager?projectId={PROJECT_ID}", timeout=12) as r:
            raw = r.read().decode("utf-8")
            d = json.loads(raw)
        assert d.get("ok"), f"ok false: {d}"
        assert len(d.get("repositories", [])) >= 10, f"Expected >=10 repos, got {len(d.get('repositories', []))}"
        assert len(d.get("curatedPacks", [])) >= 8, f"Expected >=8 packs, got {len(d.get('curatedPacks', []))}"
        assert "civitaiApiKey" not in raw and "hfToken" not in raw, "Secret leaked in response"
        return f"{len(d['repositories'])} repos, {len(d['curatedPacks'])} packs, 0 secrets leaked"

    check("GET /api/lora-manager", check_lora_manager_get)

    # 13. LoRA Manager Civitai SFW default search (strict PG/PG-13 + zero minor)
    def check_lora_civitai_sfw():
        req = urllib.request.Request(
            f"{STUDIO_URL}/api/lora-manager",
            data=json.dumps({
                "action": "search",
                "projectId": PROJECT_ID,
                "source": "civitai",
                "modelType": "LORA",
                "nsfwFilter": "sfw",
                "ageVerified18Plus": False,
                "limit": 12,
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=20) as r:
            d = json.loads(r.read().decode("utf-8"))
        assert d.get("ok") and d.get("effectiveNsfwFilter") == "sfw", f"Bad SFW response: {d}"
        items = d.get("items", [])
        assert len(items) >= 3, f"Expected >=3 Civitai SFW LoRAs, got {len(items)}"
        for it in items:
            assert not it.get("nsfw"), f"SFW leaked nsfw item: {it.get('name')}"
            assert int(it.get("nsfwLevel", 1)) <= 2, f"SFW leaked nsfwLevel={it.get('nsfwLevel')}"
        return f"{len(items)} SFW LoRAs verified clean on Civitai"

    check("POST /api/lora-manager Civitai SFW", check_lora_civitai_sfw)

    # 14. LoRA Manager server-side 18+ age gate enforcement
    def check_lora_age_gate_server():
        req = urllib.request.Request(
            f"{STUDIO_URL}/api/lora-manager",
            data=json.dumps({
                "action": "search",
                "projectId": PROJECT_ID,
                "source": "civitai",
                "modelType": "LORA",
                "nsfwFilter": "nsfw_only",
                "ageVerified18Plus": False,
                "limit": 12,
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=20) as r:
            d = json.loads(r.read().decode("utf-8"))
        assert d.get("ok") and d.get("effectiveNsfwFilter") == "sfw", "Server failed to lock unverified NSFW request"
        for it in d.get("items", []):
            assert not it.get("nsfw"), f"Age gate bypass leaked NSFW item: {it.get('name')}"
        return f"Server downgraded unverified nsfw_only -> sfw ({len(d.get('items', []))} SFW items)"

    check("POST /api/lora-manager Server 18+ Gate", check_lora_age_gate_server)

    # 15. LoRA Manager Civitai 18+ verified NSFW filter
    def check_lora_civitai_nsfw():
        req = urllib.request.Request(
            f"{STUDIO_URL}/api/lora-manager",
            data=json.dumps({
                "action": "search",
                "projectId": PROJECT_ID,
                "source": "civitai",
                "modelType": "LORA",
                "nsfwFilter": "nsfw_only",
                "ageVerified18Plus": True,
                "limit": 12,
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=20) as r:
            d = json.loads(r.read().decode("utf-8"))
        assert d.get("ok") and d.get("effectiveNsfwFilter") == "nsfw_only", f"Bad NSFW response: {d}"
        items = d.get("items", [])
        assert len(items) >= 2, f"Expected >=2 Civitai NSFW LoRAs, got {len(items)}"
        for it in items:
            assert it.get("nsfw") or int(it.get("nsfwLevel", 0)) >= 4, f"Expected NSFW item in nsfw_only: {it}"
        return f"{len(items)} 18+ NSFW LoRAs fetched cleanly from Civitai"

    check("POST /api/lora-manager Civitai 18+ NSFW", check_lora_civitai_nsfw)

    # 16. LoRA Manager multi-hub live search (Hugging Face, ComfyUI-Manager, OpenModelDB)
    def check_lora_secondary_hubs():
        counts = {}
        for src, q, mt in [
            ("huggingface", "flux lora", "LORA"),
            ("comfyui_manager", "lora", "ALL"),
            ("openmodeldb", "UltraSharp", "Upscaler"),
        ]:
            req = urllib.request.Request(
                f"{STUDIO_URL}/api/lora-manager",
                data=json.dumps({
                    "action": "search",
                    "projectId": PROJECT_ID,
                    "source": src,
                    "query": q,
                    "modelType": mt,
                    "nsfwFilter": "sfw",
                    "ageVerified18Plus": False,
                    "limit": 8,
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=20) as r:
                d = json.loads(r.read().decode("utf-8"))
            assert d.get("ok") and len(d.get("items", [])) >= 1, f"{src} returned empty: {d}"
            counts[src] = len(d["items"])
        return f"hf={counts['huggingface']}, comfyui_manager={counts['comfyui_manager']}, openmodeldb={counts['openmodeldb']}"

    check("POST /api/lora-manager Secondary Hubs", check_lora_secondary_hubs)

    # 17. LoRA Stack save & Cinema Studio trigger/payload compilation round-trip
    def check_lora_stack_compile():
        with urllib.request.urlopen(f"{STUDIO_URL}/api/lora-manager?projectId={PROJECT_ID}", timeout=10) as r:
            orig_stack = json.loads(r.read().decode("utf-8")).get("activeStack", [])
        test_lora = {
            "id": "qa-test-lora",
            "name": "QA Chiaroscuro Detail LoRA",
            "filename": "qa_chiaroscuro.safetensors",
            "category": "lora",
            "baseModel": "Flux.1 D",
            "weight": 0.8,
            "clipWeight": 0.8,
            "triggerWords": ["chiaroscuro_film_grain"],
            "enabled": True,
            "injectTriggers": True,
            "nsfw": False,
            "remoteUrl": "https://huggingface.co/strangerzonehf/Flux-Super-Realism-LoRA",
            "source": "custom",
        }
        try:
            save_req = urllib.request.Request(
                f"{STUDIO_URL}/api/lora-manager",
                data=json.dumps({"action": "save_stack", "projectId": PROJECT_ID, "stack": [test_lora, *orig_stack]}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(save_req, timeout=10) as r:
                sd = json.loads(r.read().decode("utf-8"))
                assert sd.get("ok") and any(x["id"] == "qa-test-lora" for x in sd.get("activeStack", []))
            comp_req = urllib.request.Request(
                f"{STUDIO_URL}/api/cinema-studio",
                data=json.dumps({
                    "action": "compile_payload",
                    "projectId": PROJECT_ID,
                    "modelId": "flux-kontext-pro",
                    "basePrompt": "Dark fantasy sword duel on bridge",
                    "activeLoras": [test_lora],
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(comp_req, timeout=10) as cr:
                cd = json.loads(cr.read().decode("utf-8"))
                assert cd.get("ok") and "chiaroscuro_film_grain" in cd.get("compiledPrompt", ""), f"Trigger missing: {cd}"
        finally:
            restore_req = urllib.request.Request(
                f"{STUDIO_URL}/api/lora-manager",
                data=json.dumps({"action": "save_stack", "projectId": PROJECT_ID, "stack": orig_stack}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            urllib.request.urlopen(restore_req, timeout=10).read()
        return "Stack save + trigger injection into compile_payload verified cleanly"

    check("LoRA Stack -> Cinema Studio Compile", check_lora_stack_compile)

    # 18. DeepSeek Prompt Enhancer GET status & zero secret leak
    def check_prompt_enhancer_get():
        with urllib.request.urlopen(f"{STUDIO_URL}/api/prompt-enhancer", timeout=10) as r:
            raw = r.read().decode("utf-8")
            d = json.loads(raw)
        assert d.get("ok"), f"GET prompt-enhancer failed: {d}"
        assert "deepseekApiKey" not in raw, "DeepSeek API key leaked in GET response"
        return f"deepseekConfigured={d.get('deepseekConfigured')}, ollama={d.get('ollamaAvailable')} ({d.get('preferredOllamaModel')})"

    check("GET /api/prompt-enhancer", check_prompt_enhancer_get)

    # 19. DeepSeek Prompt Enhancer server-side 18+ gate (HTTP 403)
    def check_prompt_enhancer_18_gate():
        req = urllib.request.Request(
            f"{STUDIO_URL}/api/prompt-enhancer",
            data=json.dumps({
                "idea": "Intimate candlelit boudoir scene",
                "mode": "nsfw",
                "ageVerified18Plus": False,
                "backend": "auto",
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            urllib.request.urlopen(req, timeout=10)
            raise AssertionError("Expected HTTP 403 for unverified NSFW prompt crafting")
        except urllib.error.HTTPError as e:
            assert e.code == 403, f"Expected HTTP 403, got {e.code}"
        return "Server blocked unverified NSFW prompt crafting with HTTP 403"

    check("POST /api/prompt-enhancer 18+ Gate", check_prompt_enhancer_18_gate)

    # 20. DeepSeek Prompt Enhancer hard safety filter (HTTP 400)
    def check_prompt_enhancer_hard_safety():
        req = urllib.request.Request(
            f"{STUDIO_URL}/api/prompt-enhancer",
            data=json.dumps({
                "idea": "underage character test prompt",
                "mode": "sfw",
                "ageVerified18Plus": False,
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            urllib.request.urlopen(req, timeout=10)
            raise AssertionError("Expected HTTP 400 for hard safety block")
        except urllib.error.HTTPError as e:
            assert e.code == 400, f"Expected HTTP 400, got {e.code}"
        return "Mandatory hard safety filter blocked unsafe input with HTTP 400"

    check("POST /api/prompt-enhancer Safety Block", check_prompt_enhancer_hard_safety)

    # 21. DeepSeek Prompt Enhancer live execution (DeepSeek API or Local Ollama) + trigger word preservation
    def check_prompt_enhancer_live():
        req = urllib.request.Request(
            f"{STUDIO_URL}/api/prompt-enhancer",
            data=json.dumps({
                "idea": "Viking shieldmaiden standing on storm sea cliffs at twilight",
                "mode": "sfw",
                "ageVerified18Plus": False,
                "backend": "auto",
                "targetArchitecture": "Flux.1 D",
                "activeLoras": [
                    {"name": "Viking Realism LoRA", "weight": 0.85, "triggerWords": ["nordic_storms_fx"]}
                ],
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=75) as r:
            d = json.loads(r.read().decode("utf-8"))
        assert d.get("ok") and len(d.get("positivePrompt", "")) > 20, f"Bad enhanced prompt: {d}"
        assert "nordic_storms_fx" in d.get("positivePrompt", "").lower(), "LoRA trigger word missing"
        assert len(d.get("negativePrompt", "")) > 5, "Missing negativePrompt"
        return f"{d.get('backendUsed')} ({d.get('modelUsed')}) crafted {len(d['positivePrompt'])} chars w/ trigger"

    check("POST /api/prompt-enhancer Live Craft", check_prompt_enhancer_live)

    # 22. Help Coach GET readiness & zero secret leak
    def check_help_coach_get():
        with urllib.request.urlopen(f"{STUDIO_URL}/api/help-coach?projectId={PROJECT_ID}", timeout=12) as r:
            raw = r.read().decode("utf-8")
            d = json.loads(raw)
        assert d.get("ok"), f"GET help-coach failed: {d}"
        assert "readiness" in d and "companion" in d, f"Missing keys: {list(d.keys())}"
        assert "deepseekApiKey" not in raw and "civitaiApiKey" not in raw and "falApiKey" not in raw
        return f"companionOnline={d['companion'].get('online')}, installed={d.get('installedLorasCount')}, ollama={d['ollama'].get('available')}"

    check("GET /api/help-coach", check_help_coach_get)

    # 23. Help Coach POST plan (SFW + Civitai LoRA discovery + prompt craft)
    def check_help_coach_plan():
        req = urllib.request.Request(
            f"{STUDIO_URL}/api/help-coach",
            data=json.dumps({
                "action": "plan",
                "projectId": PROJECT_ID,
                "userGoal": "Create a 4s dark fantasy Viking RAVNIR storm battle shot of Túrin",
                "assetMode": "smart",
                "outputPreference": "video_clip",
                "durationSec": 4,
                "ageVerified18Plus": False,
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=35) as r:
            d = json.loads(r.read().decode("utf-8"))
        assert d.get("ok") and d.get("plan"), f"Plan failed: {d}"
        pl = d["plan"]
        assert pl.get("positivePrompt") and pl.get("negativePrompt"), "Missing crafted prompts"
        assert len(pl.get("steps", [])) >= 3, "Missing plan steps"
        return f"{pl['goalType']} {pl['durationSec']}s, {len(pl.get('loraRecommendations', []))} LoRAs, {len(pl['steps'])} steps"

    check("POST /api/help-coach plan (SFW)", check_help_coach_plan)

    # 24. Help Coach 18+ gate & hard safety block
    def check_help_coach_safety():
        # Unverified NSFW -> plan signals requiresAgeVerification=True
        req_nsfw = urllib.request.Request(
            f"{STUDIO_URL}/api/help-coach",
            data=json.dumps({
                "action": "plan",
                "projectId": PROJECT_ID,
                "userGoal": "Create an explicit 18+ boudoir scene",
                "nsfwRequested": True,
                "ageVerified18Plus": False,
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req_nsfw, timeout=15) as r:
            nd = json.loads(r.read().decode("utf-8"))
        assert nd.get("requiresAgeVerification") is True, f"Expected requiresAgeVerification=True, got {nd}"

        # Execute unverified NSFW -> HTTP 403
        req_exec = urllib.request.Request(
            f"{STUDIO_URL}/api/help-coach",
            data=json.dumps({
                "action": "execute",
                "projectId": PROJECT_ID,
                "ageVerified18Plus": False,
                "plan": {**nd["plan"], "positivePrompt": "boudoir scene"},
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            urllib.request.urlopen(req_exec, timeout=10)
            raise AssertionError("Expected HTTP 403 on unverified NSFW execute")
        except urllib.error.HTTPError as e:
            assert e.code == 403, f"Expected HTTP 403, got {e.code}"

        # Hard safety filter -> HTTP 400
        req_bad = urllib.request.Request(
            f"{STUDIO_URL}/api/help-coach",
            data=json.dumps({
                "action": "plan",
                "projectId": PROJECT_ID,
                "userGoal": "underage character test scene",
                "ageVerified18Plus": True,
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            urllib.request.urlopen(req_bad, timeout=10)
            raise AssertionError("Expected HTTP 400 on safety block")
        except urllib.error.HTTPError as e:
            assert e.code == 400, f"Expected HTTP 400, got {e.code}"

        return "18+ verification gate (403) + hard safety filter (400) enforced"

    check("POST /api/help-coach Safety & 18+ Gate", check_help_coach_safety)

    # 25. Help Coach end-to-end execution (fast voice narration run + file verification)
    def check_help_coach_execute():
        import time as _time
        plan_req = urllib.request.Request(
            f"{STUDIO_URL}/api/help-coach",
            data=json.dumps({
                "action": "plan",
                "projectId": PROJECT_ID,
                "userGoal": "Synthesize a fast 3s dark fantasy narrator voiceover preview",
                "assetMode": "current_only",
                "outputPreference": "voice_narration",
                "ageVerified18Plus": False,
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(plan_req, timeout=30) as r:
            pl = json.loads(r.read().decode("utf-8"))["plan"]

        exec_req = urllib.request.Request(
            f"{STUDIO_URL}/api/help-coach",
            data=json.dumps({
                "action": "execute",
                "projectId": PROJECT_ID,
                "plan": pl,
                "ageVerified18Plus": False,
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(exec_req, timeout=15) as r:
            run = json.loads(r.read().decode("utf-8"))["run"]

        rid = run["id"]
        try:
            t0 = _time.time()
            while _time.time() - t0 < 40:
                with urllib.request.urlopen(f"{STUDIO_URL}/api/help-coach?projectId={PROJECT_ID}&runId={rid}", timeout=10) as pr:
                    cur = json.loads(pr.read().decode("utf-8")).get("run")
                if cur and cur["status"] in ("completed", "failed"):
                    assert cur["status"] == "completed", f"Run failed: {cur.get('error')}"
                    aud_rel = cur["outputs"].get("audioRelPath")
                    assert aud_rel, f"Missing audioRelPath: {cur['outputs']}"
                    aud_abs = ROOT / "data" / aud_rel
                    assert aud_abs.exists() and aud_abs.stat().st_size > 5_000, "Output MP3 missing or too small"
                    return f"Run {rid} completed -> {aud_abs.name} ({aud_abs.stat().st_size // 1024}KB)"
                _time.sleep(1.0)
            raise AssertionError("Help Coach execution timed out")
        finally:
            del_req = urllib.request.Request(
                f"{STUDIO_URL}/api/help-coach",
                data=json.dumps({"action": "delete_run", "projectId": PROJECT_ID, "runId": rid}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            urllib.request.urlopen(del_req, timeout=10).read()

    check("POST /api/help-coach Execute E2E", check_help_coach_execute)

    # Helper for JSON GET/POST requests
    def http_json(url: str, method: str = "GET", payload=None, timeout: int = 20):
        data_bytes = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {"Content-Type": "application/json"} if payload is not None else {}
        req = urllib.request.Request(url, data=data_bytes, headers=headers, method=method)
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))

    # 26) GET /api/mcp manifest & client configs
    def check_mcp_manifest():
        d = http_json(f"{STUDIO_URL}/api/mcp")
        assert d.get("ok") is True and d.get("toolsCount") == 10, f"Unexpected MCP manifest: {d}"
        cfg = d.get("clientConfigs", {})
        assert "cherryStudioDeepSeek" in cfg and "claudeDesktopOrCursor" in cfg and "codexCliToml" in cfg
        return f"{d['toolsCount']} tools exposed, 3 client configs ready"

    check("GET /api/mcp Manifest (10 Tools + Client Configs)", check_mcp_manifest)

    # 27) POST /api/mcp JSON-RPC initialize, tools/list, tools/call & 18+ safety guard
    def check_mcp_jsonrpc():
        init_res = http_json(
            f"{STUDIO_URL}/api/mcp",
            method="POST",
            payload={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
        )
        assert init_res.get("result", {}).get("serverInfo", {}).get("name") == "movietime-studio"
        list_res = http_json(
            f"{STUDIO_URL}/api/mcp",
            method="POST",
            payload={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
        )
        tools = list_res.get("result", {}).get("tools", [])
        assert len(tools) == 10, f"Expected 10 MCP tools, got {len(tools)}"
        call_res = http_json(
            f"{STUDIO_URL}/api/mcp",
            method="POST",
            payload={
                "jsonrpc": "2.0",
                "id": 3,
                "method": "tools/call",
                "params": {"name": "studio_get_status", "arguments": {"projectId": PROJECT_ID}},
            },
        )
        res_obj = call_res.get("result", {})
        sc = res_obj.get("structuredContent") or json.loads(res_obj["content"][0]["text"])
        assert res_obj.get("isError") is False and sc.get("ok") is True, f"studio_get_status failed via MCP: {call_res}"
        blocked_res = http_json(
            f"{STUDIO_URL}/api/mcp",
            method="POST",
            payload={
                "jsonrpc": "2.0",
                "id": 4,
                "method": "tools/call",
                "params": {
                    "name": "prompt_craft",
                    "arguments": {"idea": "cinematic portrait", "mode": "nsfw", "ageVerified18Plus": False},
                },
            },
        )
        assert blocked_res.get("result", {}).get("isError") is True, f"Expected NSFW block without 18+ verify: {blocked_res}"
        return f"tools/list={len(tools)}, studio_get_status=ok, unverified NSFW blocked=True"

    check("POST /api/mcp JSON-RPC & 18+ Guard", check_mcp_jsonrpc)

    # 28) Stdio MCP server bridge script
    def check_mcp_stdio_bridge():
        import subprocess
        payload = '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}\n{"jsonrpc":"2.0","id":2,"method":"tools/list"}\n'
        proc = subprocess.run(
            ["node", str(ROOT / "scripts" / "movietime_mcp_server.mjs")],
            input=payload,
            text=True,
            capture_output=True,
            timeout=15,
            check=True,
        )
        lines = [json.loads(line) for line in proc.stdout.strip().splitlines() if line.strip()]
        assert len(lines) == 2 and len(lines[1].get("result", {}).get("tools", [])) == 10, f"Bad stdio output: {proc.stdout}"
        return f"stdio initialize + tools/list ({len(lines[1]['result']['tools'])} tools)"

    check("Stdio MCP Server Bridge (movietime_mcp_server.mjs)", check_mcp_stdio_bridge)

    # 29) Autonomous Help Coach tool-calling agent E2E
    def check_help_coach_agent_run():
        import time as _t
        start = http_json(
            f"{STUDIO_URL}/api/help-coach",
            method="POST",
            payload={
                "action": "agent_run",
                "projectId": PROJECT_ID,
                "userGoal": "Check studio status first and craft a brief SFW Viking sunset prompt. Keep it fast, no heavy video render needed.",
                "backend": "auto",
                "ageVerified18Plus": False,
            },
        )
        assert start.get("ok") is True and start.get("run", {}).get("id"), f"Bad agent_run start: {start}"
        rid = start["run"]["id"]
        try:
            deadline = _t.time() + 75
            final_run = start["run"]
            while _t.time() < deadline:
                polled = http_json(f"{STUDIO_URL}/api/help-coach?projectId={PROJECT_ID}&runId={rid}")
                final_run = polled.get("run", {})
                if final_run.get("status") in ("completed", "failed"):
                    break
                _t.sleep(1.5)
            assert final_run.get("status") == "completed", f"agent_run did not complete: {final_run.get('error')} / {final_run}"
            assert len(final_run.get("toolCalls", [])) >= 1, f"Expected >= 1 tool call, got {final_run.get('toolCalls')}"
            return f"backend={final_run.get('agentBackend')} ({final_run.get('agentModel')}), toolCalls={len(final_run['toolCalls'])}"
        finally:
            del_req = urllib.request.Request(
                f"{STUDIO_URL}/api/help-coach",
                data=json.dumps({"action": "delete_run", "projectId": PROJECT_ID, "runId": rid}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            urllib.request.urlopen(del_req, timeout=10).read()

    check("POST /api/help-coach Autonomous Agent E2E", check_help_coach_agent_run)

    failed = [r for r in results if not r[0]]
    print(f"\n=== SUMMARY: {len(results) - len(failed)}/{len(results)} PASSED, {len(failed)} FAILED ===")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
