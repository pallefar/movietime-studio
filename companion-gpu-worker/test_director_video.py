"""Offline checks for Director I2V. No model downloads or credentials required."""
import base64
import importlib.util
import io
import shutil
import struct
import sys
import tempfile
import unittest
from contextlib import nullcontext
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from PIL import Image


class DirectorVideoTest(unittest.TestCase):
    def setUp(self):
        # Keep the worker away from the real host configuration and output paths.
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        source = Path(__file__).with_name("worker_rtx3090.py")
        local = Path(tmp.name) / source.name
        shutil.copyfile(source, local)
        spec = importlib.util.spec_from_file_location("test_worker", local)
        w = self.worker = importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules, {"companion_ui": SimpleNamespace(PRO_DASHBOARD_HTML=""), "fleet_coordinator": None}):
            spec.loader.exec_module(w)
        w.CONFIG["video_model"] = model = "Wan-AI/Wan2.1-I2V-14B-480P-Diffusers"
        w.IS_APPLE_SILICON = False
        self.models = [{"id": model, "kind": "video", "modality": "i2v", "verifiedReady": True}]
        w.get_models_status = lambda: self.models
        w.active_torch_device = lambda **_: "mps"
        w._write_archive_async = Mock()
        w.log = Mock()
        w._release_pipeline = Mock()
        img = io.BytesIO()
        Image.new("RGB", (4, 4), "red").save(img, "JPEG")
        self.request = dict(prompt="Match the geometry", director=True, model=model, mode="i2v",
                            keyframeBase64=base64.b64encode(img.getvalue()).decode("ascii"))
        w.VIDEO_LORAS.mkdir(parents=True)
        self.lora = w.VIDEO_LORAS / "Cinema.safetensors"
        self.lora.write_bytes(struct.pack("<Q", 8) + b"{}      ")
        self.pipe = MockPipeline()
        w.get_video_pipeline = Mock(return_value=self.pipe)
        self.load = Mock(return_value={"lora": "testing"})
        fake_modules = {
            "torch": SimpleNamespace(inference_mode=nullcontext),
            "diffusers": SimpleNamespace(WanImageToVideoPipeline=MockPipeline, DiffusionPipeline=object),
            "diffusers.utils": SimpleNamespace(export_to_video=lambda frames, path, **_: Path(path).write_bytes(b"mp4")),
            "safetensors.torch": SimpleNamespace(load_file=self.load),
        }
        for override in (patch.dict(sys.modules, fake_modules), patch("importlib.util.find_spec", return_value=True)):
            override.start()
            self.addCleanup(override.stop)

    def render(self, **overrides):
        w = self.worker
        return w.render_video(w.RenderVideoRequest(**{**self.request, **overrides}))

    def test_only_direct_safetensors(self):
        w = self.worker
        (w.VIDEO_LORAS / "other.bin").write_bytes(self.lora.read_bytes())
        (w.VIDEO_LORAS / "broken.safetensors").write_bytes(b"truncated")
        (w.VIDEO_LORAS / "sub").mkdir()
        (w.VIDEO_LORAS / "sub" / "hidden.safetensors").write_bytes(self.lora.read_bytes())
        if sys.platform != "win32":
            (w.VIDEO_LORAS / "link.safetensors").symlink_to(self.lora)
        info = w._director_video_status(self.models, {}, True)
        self.assertTrue(info["ready"])
        self.assertEqual(info["loras"], [self.lora.name])
        self.assertFalse(w._director_video_status(self.models, {}, False)["ready"])
        self.models[0]["modality"] = "t2v"
        info = w._director_video_status(self.models, {}, True)
        self.assertFalse(info["imageToVideo"])
        self.assertFalse(info["ready"])

    def test_reject_unsafe_or_unconditioned_requests_before_lock(self):
        w = self.worker
        for bad in [{"lora": "../Cinema.safetensors"}, {"model": "other"}, {"mode": "t2v"},
                    {"keyframeBase64": "bad"}, {"keyframeBase64": ""}, {"prompt": "  "},
                    {"director": False, "lora": self.lora.name}]:
            with self.subTest(bad=bad), self.assertRaises(w.HTTPException) as ctx:
                self.render(**bad)
            self.assertIn(ctx.exception.status_code, (400, 409))
            self.assertFalse(w.RENDER_LOCK.locked())
        w.get_video_pipeline.assert_not_called()

    def test_reject_pipeline_ignoring_the_frame(self):
        w = self.worker
        w.get_video_pipeline.return_value = lambda prompt: self.fail("unconditional call")
        with self.assertRaises(w.HTTPException) as ctx:
            self.render()
        self.assertIn("cannot condition", ctx.exception.detail)
        self.assertFalse(w.RENDER_LOCK.locked())

    def test_engine_capability_checks(self):
        w = self.worker
        w._video_pipeline_class = Mock(return_value=type("TextOnly", (), {"__call__": lambda self, prompt: None}))
        info = w._director_video_status(self.models, {}, True)
        self.assertFalse(info["ready"])
        self.assertFalse(info["imageToVideo"])
        self.models[0]["id"] = w.CONFIG["video_model"] = "dgrauet/ltx-2.3-mlx-q4"
        mlx = w._director_video_status(self.models, {"ltxMlxBin": "test"}, False)
        self.assertTrue(mlx["ready"])
        self.assertEqual(mlx["loras"], [])
        self.models[0]["id"] = w.CONFIG["video_model"] = "unsloth/MiniMax-H3-GGUF"
        w._installed_sd_cli = lambda: None
        self.assertFalse(w._director_video_status(self.models, {}, True)["ready"])

    def test_one_render_only(self):
        w = self.worker
        self.assertEqual(self.render(lora=self.lora.name).body, b"mp4")
        self.assertTrue(w.get_video_pipeline.call_args.kwargs["local_only"])
        self.load.assert_called_once_with(str(self.lora), device="cpu")
        self.assertEqual(self.render().media_type, "video/mp4")
        self.assertEqual(self.pipe.calls, ["load", "guided", "unload", "guided"])

    def test_failed_adapter_render_clears_cache(self):
        self.pipe.fail = True
        with self.assertRaises(self.worker.HTTPException):
            self.render(lora=self.lora.name)
        self.assertEqual(self.pipe.calls, ["load", "guided", "unload"])
        self.worker._release_pipeline.assert_called_once_with("video")
        self.assertFalse(self.worker.RENDER_LOCK.locked())


class MockPipeline:
    def __init__(self):
        self.calls = []
        self.fail = False

    def load_lora_weights(self, weights, adapter_name):
        self.calls.append("load")

    def __call__(self, prompt, image):
        self.calls.append("guided" if image is not None else "unguided")
        if self.fail:
            raise RuntimeError("Bad adapter weights")
        return SimpleNamespace(frames=[[image]])

    def unload_lora_weights(self):
        self.calls.append("unload")


if __name__ == "__main__":
    unittest.main()
