#!/usr/bin/env python3
"""
Multi-Companion Fleet Coordination & Smart Role-Routing Helpers.
Shared by MovieTime GPU Companion (Windows RTX 3090 + Apple Silicon M5 Max)
and tested independently via pytest / unittest.
"""
from typing import Any, Optional

HEAVY_CUDA_MODELS = (
    "black-forest-labs/flux",
    "unsloth/minimax-h3",
    "minimax-h3",
    "lightricks/ltx-video",
    "wan-ai/wan",
    "tencent/hunyuanvideo",
)


def normalize_role(role: Optional[str]) -> str:
    r = str(role or "auto").strip().lower()
    if r in ("auto", "video_specialist", "image_specialist", "all", "sync_only"):
        return r
    return "auto"


def resolve_effective_role(
    configured_role: str,
    is_apple_silicon: bool,
    peers: list[dict[str, Any]],
) -> str:
    """Resolve effective role for this Companion node based on live fleet peers."""
    role = normalize_role(configured_role)
    if role != "auto":
        return role

    cuda_online = any(
        p.get("online") and str(p.get("backend") or "") == "nvidia_cuda"
        for p in (peers or [])
    )
    mac_online = any(
        p.get("online") and str(p.get("backend") or "") == "apple_mlx_mps"
        for p in (peers or [])
    )

    if is_apple_silicon:
        # Apple M5 Max acts as fast Z-Image-Turbo keyframe specialist (never downloads heavy CUDA video weights!)
        return "image_specialist"
    if cuda_online and mac_online:
        # When both RTX 3090 and M5 Max are online, RTX 3090 prioritizes heavy video & FLUX while Mac handles Z-Image-Turbo!
        return "video_specialist"
    return "all"


def should_claim_job_for_node(
    job_type: str,
    model_override: Optional[str],
    effective_role: str,
    is_apple_silicon: bool,
    cached_models: Optional[set[str]] = None,
) -> tuple[bool, str]:
    """Safety & specialization gate preventing model thrashing or unwanted heavy downloads on Mac."""
    jtype = str(job_type or "image").strip().lower()
    model_l = str(model_override or "").strip().lower()

    if effective_role == "sync_only":
        return False, "role_sync_only"

    if is_apple_silicon:
        # Hard guard: NEVER pull heavy CUDA/FLUX/MiniMax-H3/LTX-CUDA weights onto the Mac!
        if any(h in model_l for h in HEAVY_CUDA_MODELS):
            return False, f"mac_heavy_model_blocked:{model_l}"
        if jtype in ("video", "t2v"):
            return False, "mac_video_deferred_to_rtx3090"
        if cached_models is not None and model_l:
            if not any(model_l in c.lower() for c in cached_models):
                return False, f"mac_model_not_cached:{model_l}"

    if effective_role == "image_specialist" and jtype in ("video", "t2v"):
        return False, "role_image_specialist"

    return True, "ok"


def compute_allowed_job_types(effective_role: str, is_apple_silicon: bool) -> list[str]:
    if effective_role == "sync_only":
        return []
    if is_apple_silicon or effective_role == "image_specialist":
        return ["image", "character_portrait"]
    if effective_role == "video_specialist":
        # Prefer video + FLUX image jobs; still allows fallback if queue has only images
        return ["video", "t2v", "image", "character_portrait", "download_model", "explainer"]
    return ["video", "t2v", "image", "character_portrait", "download_model", "explainer"]


def classify_motion_qa(yavg: float, min_luma: float = 12.0, max_luma: float = 245.0) -> dict[str, Any]:
    """Classify FFmpeg tblend difference YAVG energy for temporal anti-morphing QA."""
    issues: list[str] = []
    score = 9.0
    if max_luma < 12.0:
        issues.append("black_or_blank_video")
        score = 1.0
    elif yavg < 0.45:
        issues.append(f"frozen_or_static_clip(yavg={yavg:.2f})")
        score = 4.0
    elif yavg > 13.5:
        issues.append(f"excessive_morph_or_flicker(yavg={yavg:.2f})")
        score = 4.5
    elif yavg < 1.0:
        issues.append(f"low_motion(yavg={yavg:.2f})")
        score = 7.2
    elif yavg > 9.5:
        issues.append(f"high_motion_watch(yavg={yavg:.2f})")
        score = 7.5
    return {
        "pass": score >= 6.5,
        "score": round(score, 1),
        "yavg": round(yavg, 3),
        "issues": issues,
    }
