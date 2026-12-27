"""Export an editable scene and, optionally, a 12 fps blocking movie in Blender 4.3.

blender -b --factory-startup --python-exit-code 1 -P scripts/previz/director.py -- WORK [--video]
"""
import argparse
import json
from functools import lru_cache
from math import atan2, cos, pi, radians, sin, tan
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

FPS = 12


@lru_cache(maxsize=None)
def linear_color(hex_color):
    def linear(channel):
        c = int(channel, 16) / 255
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4

    return tuple(linear(hex_color[i:i + 2]) for i in (1, 3, 5))


@lru_cache(maxsize=None)
def material(color, metal, rough, emission):
    mat = bpy.data.materials.new(color)
    mat.diffuse_color = (*linear_color(color), 1)
    mat.metallic = metal
    mat.roughness = rough
    # Workbench uses the viewport color. Preserve surface properties for
    # artists switching to Eevee or Cycles in the downloaded project.
    mat.use_nodes = True
    inputs = mat.node_tree.nodes.get("Principled BSDF").inputs
    inputs["Base Color"].default_value = mat.diffuse_color
    inputs["Metallic"].default_value = metal
    inputs["Roughness"].default_value = rough
    inputs["Emission Color"].default_value = mat.diffuse_color
    inputs["Emission Strength"].default_value = emission
    return mat


def dodecahedron(ico):
    """Use the dual of an icosahedron for the faceted rock primitive."""
    centers = [p.center.normalized() * .5 for p in ico.polygons]
    faces = []
    for v in ico.vertices:
        normal = v.co.normalized()
        u = normal.orthogonal().normalized()
        w = normal.cross(u)
        indices = [p.index for p in ico.polygons if v.index in p.vertices]
        faces.append(sorted(indices, key=lambda i: atan2(w.dot(centers[i]), u.dot(centers[i]))))
    rock = bpy.data.meshes.new("Rock")
    rock.from_pydata(centers, [], faces)
    return rock


def primitives():
    builders = {
        "box": lambda: bpy.ops.mesh.primitive_cube_add(size=1),
        "cone": lambda: bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=.5, depth=1),
        "cylinder": lambda: bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=.5, depth=1),
        "sphere": lambda: bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=.5),
        "torus": lambda: bpy.ops.mesh.primitive_torus_add(major_radius=.445, minor_radius=.055),
        "rock": lambda: bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1),
    }
    meshes = {"group": None}
    for shape, build in builders.items():
        build()
        obj = bpy.context.object
        mesh = dodecahedron(obj.data) if shape == "rock" else obj.data
        mesh.name = shape.capitalize()
        if shape in ("cylinder", "cone"):
            # Blender's cylinder axis is Z, while the scene contract uses Y.
            mesh.transform(Matrix.Rotation(-pi / 2, 4, "X"))
        if shape in ("sphere", "torus"):
            for face in mesh.polygons:
                face.use_smooth = True
        mesh.materials.append(None)
        meshes[shape] = mesh
        bpy.data.objects.remove(obj, do_unlink=True)
    return meshes


def add(collection, name, data=None, parent=None):
    obj = bpy.data.objects.new(name, data)
    collection.objects.link(obj)
    obj.parent = parent
    if data is None:
        obj.empty_display_size = .08
    return obj


def interpolation(owner, mode):
    for curve in owner.animation_data.action.fcurves:
        for point in curve.keyframe_points:
            point.interpolation = mode


def visibility(obj, start, end):
    for frame, hidden in ((start - 1, True), (start, False), (end + 1, True)):
        obj.hide_render = obj.hide_viewport = hidden
        obj.keyframe_insert("hide_render", frame=frame)
        obj.keyframe_insert("hide_viewport", frame=frame)
    return obj.animation_data.action


def ramp(t, a, b):
    x = max(0, min(1, (t-a)/(b-a)))
    return x*x*(3-2*x)


# Match the stopped wrist pose and two contacts in Viewport.tsx. At impact,
# the hammer's lower face meets the centre of the stock 1.0795 m above ground.
def hammer_lift(t):
    phase = (t - .1125) % .5
    rebound = .24*ramp(phase, .012, .064) - .09*ramp(phase, .064, .103)
    return (rebound + .85*ramp(phase, .103, .34)) * (1-ramp(phase, .395, .49))


def blocking(nodes, action, start, end):
    # Local channels accumulate on top of the artist's saved pose.
    paired = "actor-1" in nodes and "actor-2" not in nodes
    for index in range(6):
        actor = f"actor-{index}"
        if actor not in nodes:
            continue
        first = index == 0
        side = 1 if first else -1
        arm = "left" if first else "right"
        rest = {}
        # Bound the number of Blender keyframes even on very long held shots.
        interval = max(1, (end - start) // 600)
        frames = set(range(start, end + 1, interval)) | {end}
        if action == "strike":
            frames.update(start + (end-start)*hit for hit in (.1125, .6125))
        for frame in sorted(frames):
            t = (frame - start) / max(1, end - start)
            u = ramp(t, 0, 1)
            stride = 2 * pi * u
            seconds = (frame - start) / FPS

            def offset(part, x=0, y=0, z=0, move=None):
                key = "hammer" if part == "hammer" else actor + part
                obj = nodes.get(key)
                if obj is None:
                    return
                if key not in rest:
                    rest[key] = (obj.rotation_euler.copy(), obj.location.copy())
                angles, pos = rest[key]
                obj.rotation_euler = (angles.x+x, angles.y+y, angles.z+z)
                obj.keyframe_insert("rotation_euler", frame=frame)
                if move is not None:
                    obj.location = pos + Vector(move)
                    obj.keyframe_insert("location", frame=frame)

            nod = .03 * sin(2 * seconds + index)
            if action == "turn":
                recoil = ramp(t,.49,.56) - .76*ramp(t,.56,.82)
                offset("", -.089*recoil, 1.25*u, move=(.024*recoil,0,-.076*recoil))
                nod -= .072*recoil
            elif action == "walk":
                offset("", move=(0,.04*abs(sin(stride)),1.2*u))
                for limb, power in (("leftLeg",.33),("rightLeg",-.33),
                                    ("leftArm",-.39),("rightArm",.39)):
                    offset("-"+limb, power*sin(stride))
            elif action == "talk":
                nod += .12*sin(7*seconds + index)
                offset("-leftArm", -.5 - .32*sin(4*seconds))
            elif action == "reach" and paired:
                # The second performer answers the first, meeting above the scroll.
                a = ramp(t, .06+.09*index, .57) - .65*ramp(t, .7, .99)
                nod += .24*(ramp(t,0,.33) - .45*ramp(t,.76,1))
                offset("", (.195 if first else .183)*a, 0, (-.035 if first else .023)*a,
                       move=(.10*side*a,0,.23*a))
                offset("-"+arm+"Arm", (-.754 if first else -.608)*a,
                       (.427 if first else -.435)*a, (.134 if first else -.204)*a)
                offset("-"+arm+"Forearm", (-.466 if first else -.481)*a)
            elif action == "reach":
                offset("-rightArm", -1.3*u)
                nod += .18*u
            elif action == "strike":
                lift = hammer_lift(t)
                nod += .29 - .2*lift
                offset("-rightArm", -.46041 - 1.36*lift, 0, .11419 - .18*lift)
                offset("-rightForearm", -.78571 + .1*lift)
                offset("-leftArm", -.38 + .22*lift)
                if first:
                    offset("hammer", .31929 + .32*lift, 0, -.08)
            offset("-head", nod)


def impact_sparks(collection, parent, start, end):
    # Tiny emissive, triangulated streaks follow ballistic arcs in anvil space.
    mesh = bpy.data.meshes.new("Hot fleck")
    mesh.from_pydata([(0,-.5,0),(0,.5,0),(.5,0,0),(0,0,.5),(-.5,0,0),(0,0,-.5)],
                     [], [(tip, j, k) for j,k in ((2,3),(3,4),(4,5),(5,2))
                          for tip,j,k in ((0,j,k),(1,k,j))])
    mesh.materials.append(None)
    shades = [material(color,0,.3,7) for color in ("#ff8124","#ffd468","#fff8c6")]
    for hit in (.1125, .6125):
        contact = start + (end-start)*hit
        for i in range(44):
            angle = i * 2.39996
            speed = 1.1 + (i*17 % 29)*.083
            vx, vz = cos(angle)*speed, sin(angle)*speed
            vy = .9 + (i*13 % 23)*.102
            life = .19 + (i*7 % 17)*.014
            first = max(start, round(contact))
            last = min(end, int(contact + FPS*life))
            obj = add(collection, "Spark", mesh, parent)
            obj.material_slots[0].link = "OBJECT"
            obj.material_slots[0].material = shades[i % 3]
            obj.color = shades[i % 3].diffuse_color
            obj.rotation_mode = "QUATERNION"
            for frame in range(first, last+1):
                age = max(0,(frame-contact)/FPS)
                obj.location = (.028+vx*age, 1.084+vy*age-4.905*age*age, vz*age)
                obj.rotation_quaternion = Vector((vx,vy-9.81*age,vz)).to_track_quat("Y","Z")
                radius = .013*(1-.82*age/life)
                obj.scale = (radius,radius*5,radius)
                for channel in ("location","rotation_quaternion","scale"):
                    obj.keyframe_insert(channel, frame=frame)
            interpolation(obj, "LINEAR")
            visibility(obj, first, last)


def point(triple):
    x, y, z = triple
    return x, -z, y


def camera_for_shot(scene, collection, shot, start, end):
    camera = add(collection, "Camera", bpy.data.cameras.new("Lens"))
    camera.data.sensor_fit = "VERTICAL"
    camera.data.clip_start = .025
    target = add(collection, "Look at")
    follow = camera.constraints.new("TRACK_TO")
    follow.target, follow.track_axis, follow.up_axis = target, "TRACK_NEGATIVE_Z", "UP_Y"
    for frame, view in [(start, shot["camera"]), (end, shot["endCamera"])]:
        camera.location = point(view["position"])
        target.location = point(view["target"])
        camera.data.lens = camera.data.sensor_height / (2 * tan(radians(view["fov"]) / 2))
        camera.data.keyframe_insert("lens", frame=frame)
        camera.keyframe_insert("location", frame=frame)
        target.keyframe_insert("location", frame=frame)
        if end == start:
            break
    marker = scene.timeline_markers.new(collection.name, frame=start)
    marker.camera = camera
    if start == 1:
        scene.camera = camera


def build_shot(scene, meshes, number, shot, start, end):
    collection = bpy.data.collections.new(f'{number:02} · {shot["name"]}')
    scene.collection.children.link(collection)
    # Rotate the entire hierarchy once from the browser's Y-up frame to Z-up.
    root = add(collection, "Stage")
    root.rotation_euler.x = pi / 2
    # Workbench's studio light is fixed. Tint the display colors to match the
    # shot's light while leaving the exported PBR materials untouched.
    tint = {"#37202a": (1.3, .72, .52), "#14213c": (.45, .68, 1.15),
            "#ffb47c": (1.17, .81, .64)}.get(shot["sky"].lower(), (1, 1, 1))
    nodes = {}
    for node in shot["objects"]:
        parent = nodes[node["parent"]] if node.get("parent") else root
        obj = add(collection, node["name"], meshes[node["shape"]], parent)
        nodes[node["id"]] = obj
        obj["studio_id"] = node["id"]
        # Three.js uses intrinsic XYZ rotations, equivalent to Blender's ZYX.
        obj.rotation_mode = "ZYX"
        obj.location = node["position"]
        obj.rotation_euler = node["rotation"]
        obj.scale = node["scale"]
        if obj.data:
            mat = material(node["color"], node.get("metal", 0), node.get("rough", .65),
                           node.get("emission", 0))
            slot = obj.material_slots[0]
            slot.link = "OBJECT"
            slot.material = mat
            emission = node.get("emission", 0)
            obj.color = (*[min(1, c * (k + emission)) for c, k in zip(mat.diffuse_color, tint)], 1)
    blocking(nodes, shot["action"], start, end)
    if shot["action"] == "strike" and "hammer" in nodes and "prop" in nodes:
        impact_sparks(collection, nodes["prop"], start, end)
    for key in ("orrery", "fleet", "facets-0", "facets-1", "facets-2"):
        if key not in nodes:
            continue
        obj = nodes[key]
        base = obj.location.copy()
        rotation = obj.rotation_euler.copy()
        for frame in sorted(set(range(start, end+1, max(2, (end-start)//120))) | {end}):
            t = (frame-start)/max(1, end-start)
            if key == "fleet":
                obj.location = base + Vector((1.5*t-.75, .035*sin(4*pi*t), 0))
                obj.rotation_euler.x = rotation.x+.016*sin(4*pi*t)
                obj.keyframe_insert("location",frame=frame)
            else:
                obj.rotation_euler.y = rotation.y+t*(1.15 if key=="orrery" else pi*1.3)
            obj.keyframe_insert("rotation_euler",frame=frame)
    if shot.get("prop") == "ring":
        obj = nodes["prop"]
        obj.keyframe_insert("rotation_euler", frame=start)
        obj.rotation_euler.y += pi * 1.6
        obj.keyframe_insert("rotation_euler", frame=end)
    if "stream" in nodes:
        obj = nodes["stream"]
        scale = obj.scale.x
        for frame in range(start, end+1, max(1, (end-start)//120)):
            obj.scale.x = scale * (1 + .21 * sin(55 * (frame-start)/max(1,end-start)))
            obj.keyframe_insert("scale", frame=frame)
    # One shared action per shot keeps large static sets cheap and editable.
    shared = visibility(root, start, end)
    shared.name = f"Visible {collection.name}"
    for obj in nodes.values():
        if obj.animation_data:
            visibility(obj, start, end)
        else:
            obj.animation_data_create().action = shared
    camera_for_shot(scene, collection, shot, start, end)
    scene.world.color = linear_color(shot["sky"])
    scene.world.keyframe_insert("color", frame=start)


def export(folder, video):
    plan = json.loads((folder / "scene.json").read_text())
    # Each export resets Blender and invalidates materials from previous shots.
    material.cache_clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Sky")
    render = scene.render
    render.engine = "BLENDER_WORKBENCH"
    render.resolution_x, render.resolution_y = plan["size"]
    render.resolution_percentage = 100
    render.fps = FPS
    render.image_settings.file_format = "FFMPEG"
    render.ffmpeg.format = "MPEG4"
    render.ffmpeg.codec = "H264"
    render.filepath = "//preview.mp4"
    scene.display.render_aa = "FXAA"
    # Open the editable project with the same framing and colors as the movie.
    views = [area.spaces.active for area in bpy.context.screen.areas if area.type == "VIEW_3D"]
    for view in views:
        view.region_3d.view_perspective = "CAMERA"
        view.overlay.show_extras = False
    for shading in [scene.display.shading, *(view.shading for view in views)]:
        shading.studio_light = "paint.sl"
        shading.color_type = "OBJECT"
        shading.show_shadows = True
        shading.show_cavity = True
        shading.cavity_type = "WORLD"
        shading.background_type = "WORLD"
    scene.view_settings.view_transform = "Standard"
    meshes = primitives()
    elapsed, end = 0, 0
    for number, shot in enumerate(plan["shots"], 1):
        start = end + 1
        elapsed += shot["duration"]
        end = max(start, int(elapsed * FPS + .5))
        build_shot(scene, meshes, number, shot, start, end)
    interpolation(scene.world, "CONSTANT")
    scene.frame_end = end
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / "scene.blend"))
    if video:
        bpy.ops.render.render(animation=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--video", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    export(args.folder.resolve(), args.video)
