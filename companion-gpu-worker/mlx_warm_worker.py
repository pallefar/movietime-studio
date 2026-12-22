#!/usr/bin/env python3
"""
Persistent Warm Apple Silicon MLX Worker for LTX-2.3 / LTX-2.5 I2V & T2V.
Runs inside local_engines/ltx-2-mlx/.venv/bin/python, keeping pipeline state warm across
segments (no cold Python startup or safetensors mmap reload per beat, no --no-audio waste).
IPC protocol: newline-delimited JSON on stdin -> `MLX_JSON:{...}` lines on stdout.
All library logging is redirected to stderr so stdout stays strictly machine-parseable.
"""
import json
import sys
import time
import traceback
from pathlib import Path

_REAL_STDOUT = sys.stdout
sys.stdout = sys.stderr

_PIPE_CACHE: dict[tuple[str, bool, bool], object] = {}


def _emit(payload: dict) -> None:
    _REAL_STDOUT.write("MLX_JSON:" + json.dumps(payload) + "\n")
    _REAL_STDOUT.flush()


def _get_pipeline(model_repo: str, low_memory: bool, low_ram_streaming: bool):
    key = (model_repo, bool(low_memory), bool(low_ram_streaming))
    if key in _PIPE_CACHE:
        return _PIPE_CACHE[key]
    # Clear any prior variant so only one LTX pipeline occupies unified RAM at a time
    _PIPE_CACHE.clear()
    import mlx.core as mx
    mx.clear_cache()

    from ltx_pipelines_mlx.distilled import DistilledPipeline

    t0 = time.time()
    pipe = DistilledPipeline(
        model_dir=model_repo,
        low_memory=bool(low_memory),
        low_ram_streaming=bool(low_ram_streaming),
    )
    print(
        f"[mlx_warm_worker] Initialized DistilledPipeline(model={model_repo}, "
        f"low_memory={low_memory}, low_ram_streaming={low_ram_streaming}) in {time.time() - t0:.2f}s",
        file=sys.stderr,
        flush=True,
    )
    _PIPE_CACHE[key] = pipe
    return pipe


def _handle_generate(req: dict) -> dict:
    from ltx_pipelines_mlx.utils.types import ImageConditioningInput
    import mlx.core as mx

    t0 = time.time()
    model_repo = str(req.get("model") or "dgrauet/ltx-2.3-mlx-q4")
    low_memory = bool(req.get("low_memory", True))
    low_ram_streaming = bool(req.get("low_ram_streaming", False))
    keep_native_audio = bool(req.get("keep_native_audio", False))

    pipe = _get_pipeline(model_repo, low_memory, low_ram_streaming)
    pipe.verbose = bool(req.get("verbose", False))
    pipe.generate_audio = keep_native_audio

    num_frames = int(req.get("num_frames", 73))
    kf_path = str(req.get("kf_path") or "").strip()
    end_kf_path = str(req.get("end_kf_path") or "").strip()
    end_kf_strength = float(req.get("end_kf_strength", 0.82))

    single_images = [ImageConditioningInput.guide(kf_path, 0, 1.0)] if (kf_path and Path(kf_path).exists()) else []
    dual_images = list(single_images)
    use_end_guide = bool(
        single_images
        and end_kf_path
        and Path(end_kf_path).exists()
        and num_frames >= 25
        and Path(end_kf_path).resolve() != Path(kf_path).resolve()
    )
    if use_end_guide:
        dual_images.append(ImageConditioningInput.guide(end_kf_path, num_frames - 1, end_kf_strength))

    out_path = str(req["output_path"])
    gen_kwargs = {
        "prompt": str(req.get("prompt") or ""),
        "output_path": out_path,
        "height": int(req.get("height", 448)),
        "width": int(req.get("width", 768)),
        "num_frames": num_frames,
        "frame_rate": int(req.get("fps", 24)),
        "seed": int(req.get("seed", 42)),
        "images": dual_images,
    }
    try:
        pipe.generate_and_save(**gen_kwargs)
    except Exception as dual_err:
        if use_end_guide:
            print(
                f"[mlx_warm_worker] Multi-frame guide fallback ({dual_err}); retrying single start guide...",
                file=sys.stderr,
                flush=True,
            )
            gen_kwargs["images"] = single_images
            pipe.generate_and_save(**gen_kwargs)
        else:
            raise
    try:
        mx.clear_cache()
    except Exception:
        pass
    return {
        "ok": True,
        "elapsed": round(time.time() - t0, 2),
        "output_path": out_path,
    }


def main() -> int:
    _emit({"ok": True, "ready": True})
    for raw in sys.stdin:
        line = raw.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception as e:
            _emit({"ok": False, "error": f"Invalid JSON: {e}"})
            continue

        cmd = req.get("cmd")
        if cmd == "ping":
            _emit({"ok": True, "pong": True, "cachedModels": [k[0] for k in _PIPE_CACHE]})
        elif cmd == "shutdown":
            _PIPE_CACHE.clear()
            _emit({"ok": True, "shutdown": True})
            return 0
        elif cmd == "generate":
            try:
                res = _handle_generate(req)
                _emit(res)
            except Exception as e:
                traceback.print_exc(file=sys.stderr)
                _emit({"ok": False, "error": str(e)})
        else:
            _emit({"ok": False, "error": f"Unknown cmd: {cmd}"})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
