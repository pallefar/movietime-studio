#!/usr/bin/env python3
"""
Persistent Warm Apple Silicon MLX Worker for Z-Image-Turbo / FLUX.1 (mflux).
Keeps quantized MLX weights resident across keyframes so batch shots eliminate cold Python startup
and multi-GB safetensors reload overhead.
IPC protocol: newline-delimited JSON on stdin -> `MFLUX_JSON:{...}` lines on stdout.
All library logging is redirected to stderr so stdout stays strictly machine-parseable.
"""
import importlib
import json
import sys
import time
import traceback
from pathlib import Path

_REAL_STDOUT = sys.stdout
sys.stdout = sys.stderr

_MFLUX_CACHE: dict[tuple[str, int, bool, int], object] = {}


def _emit(payload: dict) -> None:
    _REAL_STDOUT.write("MFLUX_JSON:" + json.dumps(payload) + "\n")
    _REAL_STDOUT.flush()


def _resolve_mflux_classes():
    """Dynamically resolve ZImageTurbo / Flux1 classes across mflux versions."""
    z_cls = None
    flux_cls = None
    cfg_cls = None

    for mod_path, attr in (
        ("mflux.models.z_image.variants.turbo.z_image_turbo", "ZImageTurbo"),
        ("mflux.models.z_image", "ZImageTurbo"),
        ("mflux", "ZImageTurbo"),
    ):
        try:
            mod = importlib.import_module(mod_path)
            cand = getattr(mod, attr, None)
            if cand is not None:
                z_cls = cand
                break
        except Exception:
            pass

    for mod_path, attr in (
        ("mflux.models.flux.variants.txt2img.flux", "Flux1"),
        ("mflux", "Flux1"),
    ):
        try:
            mod = importlib.import_module(mod_path)
            cand = getattr(mod, attr, None)
            if cand is not None:
                flux_cls = cand
                break
        except Exception:
            pass

    for mod_path, attr in (
        ("mflux.config.config", "Config"),
        ("mflux", "Config"),
    ):
        try:
            mod = importlib.import_module(mod_path)
            cand = getattr(mod, attr, None)
            if cand is not None:
                cfg_cls = cand
                break
        except Exception:
            pass

    return z_cls, flux_cls, cfg_cls


def _get_model(model_path: str, quantize: int, low_ram: bool, cache_limit_gb: int):
    key = (str(model_path or "z-image-turbo"), int(quantize or 4), bool(low_ram), int(cache_limit_gb or 12))
    if key in _MFLUX_CACHE:
        return _MFLUX_CACHE[key]

    import mlx.core as mx

    # Apply requested MLX cache limit if supported on this mlx build
    try:
        limit_bytes = int(cache_limit_gb) * (1024 ** 3)
        if hasattr(mx, "set_cache_limit"):
            mx.set_cache_limit(limit_bytes)
        elif hasattr(mx, "metal") and hasattr(mx.metal, "set_cache_limit"):
            mx.metal.set_cache_limit(limit_bytes)
    except Exception:
        pass

    _MFLUX_CACHE.clear()
    try:
        mx.clear_cache()
    except Exception:
        pass

    z_cls, flux_cls, cfg_cls = _resolve_mflux_classes()
    low_m = str(model_path or "").lower()
    use_zimage = (not model_path) or ("z-image" in low_m) or ("z_image" in low_m) or Path(str(model_path)).exists()

    t0 = time.time()
    pipe = None
    if use_zimage and z_cls is not None:
        kwargs: dict = {}
        if model_path and Path(model_path).exists():
            kwargs["model_path"] = model_path
        elif quantize:
            kwargs["quantize"] = int(quantize)
        try:
            pipe = z_cls(**kwargs)
        except TypeError:
            # Retry minimal signature if mflux minor version uses positional or different kwargs
            if model_path and Path(model_path).exists():
                try:
                    pipe = z_cls(local_path=model_path)
                except TypeError:
                    pipe = z_cls(quantize=int(quantize or 4))
            else:
                pipe = z_cls(quantize=int(quantize or 4))
    elif flux_cls is not None:
        kwargs = {"quantize": int(quantize or 4)}
        if model_path and ("dev" in low_m or "schnell" in low_m):
            try:
                from mflux.config.model_config import ModelConfig
                mc = ModelConfig.dev() if "dev" in low_m else ModelConfig.schnell()
                kwargs["model_config"] = mc
            except Exception:
                pass
        pipe = flux_cls(**kwargs)

    if pipe is None:
        raise ImportError("No compatible mflux Python pipeline class (ZImageTurbo / Flux1) found")

    print(
        f"[mflux_warm_worker] Initialized {type(pipe).__name__}(model={model_path or 'default'}, "
        f"quantize={quantize}, low_ram={low_ram}) in {time.time() - t0:.2f}s",
        file=sys.stderr,
        flush=True,
    )
    _MFLUX_CACHE[key] = (pipe, cfg_cls)
    return _MFLUX_CACHE[key]


def _render_one(req: dict) -> dict:
    import mlx.core as mx

    t0 = time.time()
    model_path = str(req.get("model_path") or "").strip()
    quantize = int(req.get("quantize", 4))
    low_ram = bool(req.get("low_ram", False))
    cache_limit_gb = int(req.get("cache_limit_gb", 12 if low_ram else 20))

    try:
        pipe, cfg_cls = _get_model(model_path, quantize, low_ram, cache_limit_gb)
    except (ImportError, AttributeError) as e:
        return {"ok": False, "fallback_cli": True, "error": f"mflux API unavailable: {e}"}

    prompt = str(req.get("prompt") or "")
    out_path = str(req["output_path"])
    width = int(req.get("width", 1024))
    height = int(req.get("height", 576))
    steps = int(req.get("steps", 8))
    seed = int(req.get("seed", 42)) if req.get("seed") is not None else 42

    Path(out_path).parent.mkdir(parents=True, exist_ok=True)

    # Support both mflux v0.16+ ZImageTurbo.generate_image(...) and Config-based signatures
    gen_kwargs: dict = {
        "seed": seed,
        "prompt": prompt,
        "num_inference_steps": steps,
        "height": height,
        "width": width,
    }
    try:
        if hasattr(pipe, "generate_image"):
            try:
                image = pipe.generate_image(**gen_kwargs)
            except TypeError:
                if cfg_cls is not None:
                    cfg = cfg_cls(num_inference_steps=steps, height=height, width=width)
                    image = pipe.generate_image(seed=seed, prompt=prompt, config=cfg)
                else:
                    raise
        else:
            return {"ok": False, "fallback_cli": True, "error": f"{type(pipe).__name__} lacks generate_image"}
    except (ImportError, AttributeError, TypeError) as e:
        return {"ok": False, "fallback_cli": True, "error": f"mflux generate signature mismatch: {e}"}

    if hasattr(image, "save"):
        image.save(path=out_path) if "path" in getattr(image.save, "__code__", object()).co_varnames else image.save(out_path)
    else:
        return {"ok": False, "fallback_cli": True, "error": "Unexpected image return object from mflux"}

    try:
        mx.clear_cache()
    except Exception:
        pass

    return {
        "ok": True,
        "elapsed": round(time.time() - t0, 2),
        "output_path": out_path,
    }


def _handle_batch(req: dict) -> dict:
    items = req.get("items") or []
    results = []
    for item in items:
        res = _render_one(item)
        if not res.get("ok"):
            return res
        results.append(res)
    return {"ok": True, "count": len(results), "results": results}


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
            _emit({"ok": True, "pong": True, "cachedModels": [k[0] for k in _MFLUX_CACHE]})
        elif cmd == "shutdown":
            _MFLUX_CACHE.clear()
            _emit({"ok": True, "shutdown": True})
            return 0
        elif cmd == "generate":
            try:
                _emit(_render_one(req))
            except Exception as e:
                traceback.print_exc(file=sys.stderr)
                _emit({"ok": False, "fallback_cli": True, "error": str(e)})
        elif cmd == "generate_batch":
            try:
                _emit(_handle_batch(req))
            except Exception as e:
                traceback.print_exc(file=sys.stderr)
                _emit({"ok": False, "fallback_cli": True, "error": str(e)})
        else:
            _emit({"ok": False, "error": f"Unknown cmd: {cmd}"})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
