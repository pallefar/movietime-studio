"""Build an editable episode scene and render the blocking pass with Blender 4."""
import bpy
import hashlib
import json
import math
from mathutils import Vector
from pathlib import Path
import random
import subprocess
import sys

folder = Path(sys.argv[-1])
plan = json.loads((folder / "plan.json").read_text())
shots = plan["shots"]
rows = [
    f"{s['duration']} {s['framing'].replace(' ', '_')} {s['move'].replace(' ', '_')} {len(s['cast'])}"
    for s in shots
]
compiler = Path(__file__).resolve().parents[2] / "node_modules/.bin/studio-camera"
poses = subprocess.run([compiler], input="\n".join(rows), text=True, check=True,
                       capture_output=True).stdout.splitlines()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.world = bpy.data.worlds.new("Sky")
scene.world.color = (.36, .51, .65)
render = scene.render
render.engine = "BLENDER_WORKBENCH"
render.resolution_x, render.resolution_y = plan["size"]
render.resolution_percentage = 100
render.fps = 12
render.image_settings.file_format = "FFMPEG"
render.ffmpeg.format = "MPEG4"
render.ffmpeg.codec = "H264"
render.filepath = "//blocking.mp4"
display = scene.display
display.render_aa = "FXAA"
display.shading.color_type = "OBJECT"
display.shading.show_shadows = True
display.shading.show_cavity = True
display.shading.cavity_type = "WORLD"
display.shading.background_type = "WORLD"
scene.view_settings.view_transform = "Standard"


def shape(kind, pos, scale, color, parent=None):
    if kind == "round":
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2)
    elif kind == "spire":
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=1, depth=2)
    else:
        bpy.ops.mesh.primitive_cube_add()
    obj = bpy.context.object
    obj.parent = parent
    obj.location, obj.scale, obj.color = pos, scale, (*color, 1)
    return obj


def performer(name):
    bpy.ops.object.empty_add()
    root = bpy.context.object
    root.name = name
    hue = hashlib.sha256(name.encode()).digest()[0] / 255
    coat = (.15 + hue * .68, .18, .42 - hue * .36)
    dark = (.045, .06, .09)
    shape("round", (0, 0, 1.65), (.145, .16, .19), (.85, .56, .34), root)
    shape("round", (0, .04, 1.74), (.16, .15, .12), dark, root)
    shape("round", (0, -.15, 1.64), (.033, .04, .045), (.75, .42, .24), root)
    shape("round", (0, 0, 1.17), (.245, .16, .38), coat, root)
    for side in (-1, 1):
        shape("round", (.105*side, 0, .48), (.092, .11, .5), dark, root)
        shape("round", (.25*side, 0, 1.13), (.076, .09, .33), coat, root)
        shape("round", (.25*side, 0, .81), (.063, .07, .09), (.85, .56, .34), root)
        shape("round", (.05*side, -.146, 1.68), (.016, .016, .016), dark, root)
    return root


shape("box", (0, 0, -.1), (60, 60, .1), (.26, .32, .33))
rng = random.Random(7)
for i in range(42):
    x, y, h = rng.uniform(-20, 20), rng.uniform(4, 24), rng.uniform(2, 8)
    if plan["set"] == "Forest":
        shape("spire", (x, y, h/2), (1.3, 1.3, h/2), (.04, rng.uniform(.14, .35), .18))
    elif plan["set"] == "City":
        shape("box", (x, y, h/2), (.92, .92, h/2), (.15, .23, rng.uniform(.26, .5)))
    else:
        shape("round", (x, y, 0), (4, 4, h*.55), (.28, .36, .43))

bpy.ops.object.camera_add()
cam = scene.camera = bpy.context.object
cam.data.lens = 36
cast = {}
previous = set()
for shot, row in zip(shots, poses, strict=True):
    start, end, *points = row.split()
    start, end = int(start), int(end)
    scene.timeline_markers.new(shot["label"], frame=start)
    for frame, offset in [(start, 0), (end, 6)]:
        values = list(map(float, points[offset:offset+6]))
        cam.location = values[:3]
        cam.rotation_euler = (Vector(values[3:]) - cam.location).to_track_quat("-Z", "Y").to_euler()
        for attr in ("location", "rotation_euler"):
            cam.keyframe_insert(attr, frame=frame)
    for name in previous - set(shot["cast"]):
        cast[name].location = (0, 0, -100)
        cast[name].keyframe_insert("location", frame=start)
    for i, name in enumerate(shot["cast"]):
        if name not in cast:
            cast[name] = performer(name)
            cast[name].location = (0, 0, -100)
            cast[name].keyframe_insert("location", frame=1)
        actor = cast[name]
        x = (i - (len(shot["cast"]) - 1)/2) * 1.3
        actor.location = (x, 0, 0)
        actor.keyframe_insert("location", frame=start)
        actor.rotation_euler.z = (-.5 if x > 0 else .5) if x else 0
        actor.keyframe_insert("rotation_euler", frame=start)
    previous = set(shot["cast"])
    scene.frame_end = end

# Constant blocking and linear camera moves prevent splines across cuts.
for obj in [cam, *cast.values()]:
    for curve in obj.animation_data.action.fcurves:
        for key in curve.keyframe_points:
            key.interpolation = "LINEAR" if obj == cam else "CONSTANT"
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(folder / "episode.blend"))
bpy.ops.render.render(animation=True)
