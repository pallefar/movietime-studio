"""End-to-end check using original stand-ins and a temporary output directory."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
CAMERA = ROOT / "node_modules/.bin/studio-camera"


class PreviewTests(unittest.TestCase):
    def test_fractional_timing(self):
        rows = "0.12 Wide Push_In 2\n" * 100
        result = subprocess.run([CAMERA], input=rows, text=True, capture_output=True, check=True)
        poses = [line.split() for line in result.stdout.splitlines()]
        self.assertEqual(len(poses), 100)
        self.assertEqual(int(poses[-1][1]), 144)
        self.assertLess(float(poses[0][3]), float(poses[0][9]))
        for prev, current in zip(poses, poses[1:]):
            self.assertEqual(int(prev[1]) + 1, int(current[0]))

    def test_render(self):
        shots = [
            dict(label="Establish", duration=1, framing="Wide", move="Push In", cast=["A","B"]),
            dict(label="Detail", duration=1, framing="Close-Up", move="Static", cast=["B"]),
        ]
        with tempfile.TemporaryDirectory() as name:
            folder = Path(name)
            (folder / "plan.json").write_text(json.dumps(dict(size=[640,360],set="Forest",shots=shots)))
            subprocess.run(["blender", "-b", "--factory-startup", "-t", "3", "--python-exit-code", "1",
                            "-P", ROOT / "scripts/previz/stage.py", "--", folder], check=True, timeout=120)
            self.assertGreater((folder / "episode.blend").stat().st_size, 0)
            output = subprocess.check_output(["ffprobe", "-v", "error", "-of", "json", "-show_streams",
                                              folder / "blocking.mp4"])
            stream = json.loads(output)["streams"][0]
            self.assertEqual((stream["codec_name"], stream["nb_frames"]), ("h264", "24"))
            self.assertEqual((stream["width"], stream["height"]), (640, 360))


if __name__ == "__main__":
    unittest.main()
