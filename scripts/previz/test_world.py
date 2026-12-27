"""Offline director checks. Run python scripts/previz/test_world.py from the checkout."""
import itertools
import json
import math
from pathlib import Path
import subprocess
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
SETS = ("forge", "workshop", "hall", "forest", "city", "coast", "mountains", "interior", "observatory", "grove", "citadel", "voyage")
PROPS = ("crucible", "ring", "anvil", "table", "sword", "crystal", "none", "jewels")
SHAPES = {"group", "sphere", "cylinder", "cone", "box", "torus", "rock"}


class WorldTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Compile from source so a stale node_modules binary cannot mask regressions.
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.binary = Path(temp.name) / "studio-world"
        subprocess.run(["g++", "-std=c++17", "-O2", HERE / "world.cpp", "-o", cls.binary],
                       check=True, timeout=60)

    def objects(self, scene, actors, prop, seed=7):
        output = subprocess.check_output(
            [self.binary, scene, str(actors), prop, str(seed)], timeout=10)
        return json.loads(output)["objects"]

    def check_world(self, objects, count, prop):
        nodes = {}
        for node in objects:
            key = node["id"]
            self.assertRegex(key, r"^[A-Za-z0-9_-]{1,128}$")
            self.assertNotIn(key, nodes)
            if "parent" in node:
                # The Blender and browser loaders each resolve parents in a single pass.
                self.assertIn(node["parent"], nodes)
                self.assertEqual(nodes[node["parent"]]["shape"], "group")
            self.assertIn(node["shape"], SHAPES)
            self.assertRegex(node["color"], r"^#[0-9a-fA-F]{6}$")
            for attr in ("position", "rotation", "scale"):
                self.assertEqual(len(node[attr]), 3)
                self.assertTrue(all(math.isfinite(v) for v in node[attr]))
            self.assertGreater(min(node["scale"]), 0)
            nodes[key] = node

        self.assertTrue(any("parent" not in o and o["id"] != "prop" and
                            not o["id"].startswith("actor-") for o in objects))
        actors = {f"actor-{n}" for n in range(count)}
        self.assertEqual({key for key in nodes if key.startswith("actor-") and
                          "parent" not in nodes[key]}, actors)
        for actor in actors:
            for joint in ("head", "leftArm", "rightArm", "leftLeg", "rightLeg"):
                part = nodes[f"{actor}-{joint}"]
                self.assertEqual((part["shape"], part["parent"]), ("group", actor))
            for side in ("left", "right"):
                self.assertEqual(nodes[f"{actor}-{side}Forearm"]["parent"], f"{actor}-{side}Arm")
        self.assertEqual("prop" in nodes, prop != "none")
        if prop == "crucible":
            self.assertEqual(nodes["stream"]["parent"], "prop")
        if prop == "anvil" and count:
            self.assertEqual(nodes["hammer"]["parent"], "actor-0-rightForearm")

    def test_scene_matrix(self):
        for scene, count, prop in itertools.product(SETS, range(7), PROPS):
            with self.subTest(scene=scene, count=count, prop=prop):
                self.check_world(self.objects(scene, count, prop), count, prop)

    def test_stable_edits(self):
        for scene in SETS:
            with self.subTest(scene=scene):
                original = self.objects(scene, 2, "table")
                self.assertEqual(original, self.objects(scene, 2, "table"))
                self.assertNotEqual(original, self.objects(scene, 2, "table", seed=8))
                # An actor's mesh identities should survive a different set dressing.
                def actor_ids(nodes):
                    return {n["id"] for n in nodes if n["id"].startswith("actor-")}
                self.assertEqual(actor_ids(original), actor_ids(self.objects(scene, 2, "crystal")))

    def test_invalid_cli(self):
        for args in ([], ["unknown", "1", "ring", "1"], ["forge", "-1", "ring", "0"],
                     ["city", "7", "none", "2"], ["hall", "1", "bad", "0"],
                     ["interior", "2", "none", "NaN"]):
            with self.subTest(args=args):
                result = subprocess.run([self.binary, *args], capture_output=True, timeout=5)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(result.stdout, b"")

    def test_two_shot_movie(self):
        shots = []
        for scene, count, prop, action in [("forge", 1, "anvil", "strike"),
                                           ("workshop", 0, "ring", "idle")]:
            shots.append(dict(name=scene, prop=prop, action=action, duration=.5,
                              sky="#37202a" if count else "#b5dafa",
                              objects=self.objects(scene, count, prop),
                              camera=dict(position=[1, 2, 5], target=[0, 1, 0], fov=36),
                              endCamera=dict(position=[0, 2, 4], target=[0, 1, 0], fov=36)))
        with tempfile.TemporaryDirectory() as name:
            folder = Path(name)
            (folder / "scene.json").write_text(json.dumps(dict(size=[320, 180], shots=shots)))
            result = subprocess.run(["blender", "-b", "--factory-startup", "-t", "2",
                                     "--python-exit-code", "1", "-P", HERE / "director.py",
                                     "--", folder, "--video"], capture_output=True, timeout=120)
            self.assertEqual(result.returncode, 0, (result.stdout + result.stderr)[-2000:])
            self.assertGreater((folder / "scene.blend").stat().st_size, 0)
            movie = folder / "preview.mp4"
            self.check_movie(movie, 12)
            native = HERE.parents[1] / "node_modules" / ".bin" / "studio-cinema"
            if native.exists():
                result = subprocess.run(["blender", "-b", "--factory-startup", "-t", "2",
                                         "--python-exit-code", "1", "-P", HERE / "cinema.py",
                                         "--", folder, native, "ffmpeg"], capture_output=True, timeout=120)
                self.assertEqual(result.returncode, 0, (result.stdout + result.stderr)[-2000:])
                self.check_movie(movie, 24)

    def check_movie(self, movie, fps):
        probe = subprocess.check_output(["ffprobe", "-v", "error", "-of", "json",
                                         "-show_streams", movie], timeout=10)
        stream = json.loads(probe)["streams"][0]
        self.assertEqual((stream["codec_name"], stream["nb_frames"]), ("h264", str(fps)))
        self.assertEqual((stream["width"], stream["height"]), (320, 180))
        self.assertEqual(stream["avg_frame_rate"], f"{fps}/1")
        # Verify the cut produces new imagery, not just encoded blank frames.
        raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", movie,
                                       "-vf", "scale=32:18", "-pix_fmt", "gray",
                                       "-f", "rawvideo", "-"], timeout=20)
        size = 32 * 18
        self.assertEqual(len(raw), size * fps)
        first, second = raw[:size], raw[(fps//2)*size:(fps//2+1)*size]
        for frame in (first, second):
            self.assertGreater(max(frame) - min(frame), 30)
        self.assertGreater(sum(abs(a-b) for a,b in zip(first, second))/size, 10)


if __name__ == "__main__":
    unittest.main()
