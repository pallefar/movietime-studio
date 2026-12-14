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

MLX_SAFE_VIDEO_MODELS = (
    "dgrauet/ltx-2.3-mlx",
    "ltx-2.3-mlx",
    "mlx",
)

PUBLISHING_JOB_TYPES = (
    "youtube_publish",
    "social_publish",
    "social_sync_profile",
    "repurpose_social",
    "character_evolution",
)


def normalize_role(role: Optional[str]) -> str:
    r = str(role or "auto").strip().lower()
    if r in ("auto", "video_specialist", "image_specialist", "episode_runner", "all", "sync_only"):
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
        # Apple M5 Max acts as fast Z-Image-Turbo + MLX Part 6 episode runner (never downloads heavy CUDA weights!)
        return "image_specialist"
    if cuda_online and mac_online:
        # When both RTX 3090 and M5 Max are online, RTX 3090 prioritizes heavy video & FLUX while Mac handles Z-Image-Turbo / Part 6 MLX!
        return "video_specialist"
    return "all"


def should_claim_job_for_node(
    job_type: str,
    model_override: Optional[str],
    effective_role: str,
    is_apple_silicon: bool,
    cached_models: Optional[set[str]] = None,
    target_backend: str = "any",
) -> tuple[bool, str]:
    """Safety & specialization gate preventing model thrashing or unwanted heavy downloads on Mac."""
    jtype = str(job_type or "image").strip().lower()
    model_l = str(model_override or "").strip().lower()
    tb_l = str(target_backend or "any").strip().lower()

    if effective_role == "sync_only":
        return False, "role_sync_only"

    # Cross-OS publishing, profile sync, and character evolution checks are lightweight and safe on both Windows & Mac!
    if jtype in PUBLISHING_JOB_TYPES:
        return True, "ok"

    if is_apple_silicon:
        # Hard guard: NEVER pull heavy CUDA/FLUX/MiniMax-H3/Wan/Hunyuan weights onto the Mac!
        if any(h in model_l for h in HEAVY_CUDA_MODELS) and "ltx-video" not in model_l:
            return False, f"mac_heavy_model_blocked:{model_l}"
        if jtype in ("video", "t2v"):
            is_mlx_explicit = (tb_l == "apple_mlx_mps") or any(m in model_l for m in MLX_SAFE_VIDEO_MODELS)
            is_shared_ltx = (tb_l == "any") and ("ltx-video" in model_l or "ltx" in model_l or model_l == "")
            if not (is_mlx_explicit or is_shared_ltx):
                return False, "mac_video_deferred_to_rtx3090"
        elif "ltx-video" in model_l:
            return False, f"mac_heavy_model_blocked:{model_l}"
        if cached_models is not None and model_l and "ltx-video" not in model_l:
            if not any(model_l in c.lower() for c in cached_models):
                return False, f"mac_model_not_cached:{model_l}"

    if effective_role == "image_specialist" and jtype in ("video", "t2v") and not is_apple_silicon:
        return False, "role_image_specialist"

    return True, "ok"


def compute_allowed_job_types(effective_role: str, is_apple_silicon: bool) -> list[str]:
    if effective_role == "sync_only":
        return []
    pub = list(PUBLISHING_JOB_TYPES)
    if is_apple_silicon:
        # Allow Mac M-series to assist with shared LTX->MLX video beats in addition to images & portraits!
        return ["image", "character_portrait", "video", "t2v", "ab_video_combo", *pub]
    if effective_role == "image_specialist":
        return ["image", "character_portrait", *pub]
    # Windows RTX 3090 (video_specialist, episode_runner, all): full render + character + YouTube/profile publishing!
    return ["video", "t2v", "image", "character_portrait", "ab_video_combo", "download_model", "explainer", *pub]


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
