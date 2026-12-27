"""Sample Studio's own Blender animation and stream it to the native CPU renderer.

The frame stream contains only triangles, material properties and the evaluated
camera. No Python source, scene paths or provider requests enter the renderer.
"""
from pathlib import Path
import math
import json
import struct
import subprocess
import sys
import bpy

PREVIEW_FPS = 12
FPS = 24


def vector(v):
    return v.x, v.z, -v.y


def geometry(out, meshes):
    for mesh in meshes:
        mesh.calc_loop_triangles()
        out.write(struct.pack("<II", len(mesh.vertices), len(mesh.loop_triangles)))
        for v in mesh.vertices:
            out.write(struct.pack("<6f", *v.co, *v.normal))
        for tri in mesh.loop_triangles:
            out.write(struct.pack("<4I", *tri.vertices, int(tri.use_smooth)))


def frames(out, width, height, shots, selection):
    scene = bpy.context.scene
    objs = [obj for obj in scene.objects if obj.type == "MESH"]
    meshes = list(dict.fromkeys(o.data for o in objs))
    out.write(struct.pack("<4s3I", b"MS3D", width, height, len(meshes)))
    geometry(out, meshes)
    materials = {}
    for obj in objs:
        mat = obj.active_material
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        materials[obj] = struct.pack("<I6f", meshes.index(obj.data), *mat.diffuse_color[:3],
                                     mat.metallic, mat.roughness, bsdf.inputs["Emission Strength"].default_value)
    cuts = sorted(m.frame for m in scene.timeline_markers if m.camera)
    sky = {"#37202a": 1, "#14213c": 2, "#ffb47c": 3}
    palettes = [4 if any(o["id"] == "orrery" for o in s["objects"]) else sky.get(s["sky"],0)
                for s in shots]
    for frame in selection or range(scene.frame_end * FPS // PREVIEW_FPS):
        f = 1 + frame * PREVIEW_FPS / FPS
        scene.frame_set(int(f), subframe=f-int(f))
        index = max(i for i, cut in enumerate(cuts) if cut <= f)
        camera = scene.camera
        mat = camera.matrix_world
        dist = (camera.constraints[0].target.location - mat.translation).length
        visible = [obj for obj in objs if not obj.hide_render]
        out.write(struct.pack("<II15f", len(visible), palettes[index],
                              *vector(mat.translation), *vector(-mat.col[2].xyz),
                              *vector(mat.col[0].xyz), *vector(mat.col[1].xyz),
                              camera.data.sensor_height / (2 * camera.data.lens), dist, frame/FPS))
        for obj in visible:
            m = obj.matrix_world
            out.write(materials[obj])
            out.write(struct.pack("<12f", *m[0], *m[2], *(-m[1])))
        if frame % FPS == 0:
            print("Cinema frame", frame, flush=True)


def render(folder, binary, ffmpeg, selection):
    bpy.ops.wm.open_mainfile(filepath=str(folder / "scene.blend"), load_ui=False, use_scripts=False)
    plan = json.loads((folder / "scene.json").read_text())
    width, height = plan["size"]
    args = [ffmpeg, "-y", "-loglevel", "error", "-f", "rawvideo", "-pixel_format", "rgb24",
            "-video_size", f"{width}x{height}", "-framerate", str(FPS), "-i", "-",
            "-threads", "2", "-vcodec", "libx264", "-preset", "veryfast", "-crf", "15",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(folder / "preview.mp4")]
    with subprocess.Popen(args, stdin=subprocess.PIPE) as encoder:
        with subprocess.Popen([binary], stdin=subprocess.PIPE, stdout=encoder.stdin) as renderer:
            encoder.stdin.close()
            frames(renderer.stdin, width, height, plan["shots"], selection)
        if renderer.returncode:
            raise RuntimeError("C++ cinema renderer failed")
    if encoder.returncode:
        raise RuntimeError("Video encoding failed")


if __name__ == "__main__":
    folder, binary, ffmpeg, *indices = sys.argv[sys.argv.index("--") + 1:]
    render(Path(folder), binary, ffmpeg, [int(i) for i in indices])
