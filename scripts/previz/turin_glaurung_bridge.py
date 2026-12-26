"""Nargothrond bridge pilot: Turin vs Glaurung, six vertical shots, 480 frames at 24 fps.
usage: python turin_glaurung_bridge.py --out DIR [--shots 1,2] [--frames all|first,mid,last] [--passes clay,depth,mask] [--w 720] [--spp 16]
Units are metres. +Y runs along the bridge toward the gate, Z is up.
"""
import argparse, json, math, os, random, sys, time
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector as V, noise

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--shots", default="1,2,3,4,5,6")
ap.add_argument("--frames", default="all")
ap.add_argument("--passes", default="clay")
ap.add_argument("--w", type=int, default=720)
ap.add_argument("--spp", type=int, default=12)
ap.add_argument("--blend", default="")
# Inside Blender (blender -b --python this_file.py -- --out DIR) our arguments follow the bare --
A = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else None)
FPS, FRAMES = 24, [84, 84, 72, 84, 84, 72]
rnd = random.Random(7)

def sm(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
def mix(a, b, t):
    return a + (b - a) * t
def keys(u, *kv):
    """Piecewise smooth interpolation: (u0, value0), (u1, value1), ..."""
    if u <= kv[0][0]: return kv[0][1]
    for (a, x), (b, y) in zip(kv, kv[1:]):
        if u <= b: return mix(x, y, sm(a, b, u))
    return kv[-1][1]

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
col = S.collection

def mat(name, rgb, rough=.8, metal=0, emit=0, bump=0, scale=4):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = next(x for x in n if x.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*rgb, 1)
        b.inputs["Emission Strength"].default_value = emit
    if bump:
        t = n.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = scale
        t.inputs["Detail"].default_value = 5
        k = n.new("ShaderNodeBump"); k.inputs["Strength"].default_value = bump
        l.new(t.outputs[0], k.inputs["Height"]); l.new(k.outputs[0], b.inputs["Normal"])
        c = n.new("ShaderNodeTexCoord"); l.new(c.outputs["Object"], t.inputs["Vector"])
    return m
STONE = mat("stone", (.20, .22, .25), .9, bump=.5, scale=2)
ROCK = mat("rock", (.10, .115, .14), .95, bump=.7, scale=.8)
WATER = mat("water", (.02, .035, .05), .15)
ARMOR = mat("armor", (.035, .035, .042), .38, .7)
CLOTH = mat("cloak", (.012, .012, .014), .95)
GOLD = mat("helm", (.75, .43, .12), .3, .9)
HELM = mat("helm_steel", (.045, .047, .055), .3, .8)  # the painted helm is black steel; only wings, brow and nose guard are gold
SKIN = mat("skin", (.55, .34, .24), .6)
STEEL = mat("sword", (.62, .68, .76), .35, .2, emit=.55)  # LTX-2.5 copies this: dark came out as plastic, mid grey vanished against the pale stone, so it glows a little
MEYE = mat("man_eye", (.05, .04, .035), .25)
SCALE = mat("scales", (.36, .17, .055), .45, .45, bump=.6, scale=9)
HORN = mat("horn", (.12, .085, .06), .5)
MOUTH = mat("mouth", (.05, .014, .012), .45)     # the video model paints whatever colour the open mouth has here
TONGUE = mat("tongue", (.20, .05, .045), .35)
EYE = mat("eye", (1, .55, .05), .3, emit=9)
FIRE = mat("fire", (1, .27, .05), 1, emit=7)
MASKCOL = {"stone": (.25, .25, .3), "rock": (.1, .1, .15), "water": (0, .1, .4), "turin": (1, 0, 0), "sword": (1, 1, 0), "dragon": (0, 1, 0), "fire": (1, .4, 0)}

def obj(name, me, m, group):
    o = bpy.data.objects.new(name, me); col.objects.link(o)
    me.materials.clear(); me.materials.append(m)
    o.color = (*MASKCOL[group], 1)
    return o
def bmobj(name, fn, m, group, smooth=True):
    bm = bmesh.new(); fn(bm); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if smooth: me.shade_smooth()
    return obj(name, me, m, group)
def box(name, c, size, m=STONE, g="stone", rot=(0, 0, 0), bevel=.04):
    def f(bm):
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
        if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * .3), segments=1, affect="EDGES")
    o = bmobj(name, f, m, g, False); o.location = c; o.rotation_euler = rot; return o
def ball(name, m, g, r=(1, 1, 1), c=(0, 0, 0)):
    def f(bm):
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=1)
        bmesh.ops.scale(bm, vec=r, verts=bm.verts); bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return bmobj(name, f, m, g)
def limb(name, r1, r2, m, g):
    """Unit-length tapered capsule along +Z, stretched between joints per frame."""
    def f(bm):
        prof = [(-.0, 0)] + [(r1 * math.sin(a), -r1 * math.cos(a)) for a in np.linspace(.3, 1.57, 4)]
        prof += [(r2 * math.sin(a), 1 + r2 * math.cos(a)) for a in np.linspace(1.57, .3, 4)]
        rings = [[bm.verts.new((r * math.cos(t), r * math.sin(t), z)) for t in np.linspace(0, 2 * math.pi, 14, endpoint=False)] for r, z in prof[1:]]
        for a, b in zip(rings, rings[1:]):
            for i in range(14): bm.faces.new((a[i], a[(i + 1) % 14], b[(i + 1) % 14], b[i]))
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    o = bmobj(name, f, m, g); return o
def stretch(o, a, b):
    d = b - a; L = max(d.length, 1e-4)
    o.matrix_world = Matrix.Translation(a) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4() @ Matrix.Diagonal((1, 1, L, 1))
def ik(a, b, l1, l2, pole):
    """Middle joint of a two-bone limb bending toward pole."""
    d = b - a; L = min(d.length, (l1 + l2) * .999); n = d.normalized()
    b = a + n * L; x = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
    h = math.sqrt(max(0, l1 * l1 - x * x)); p = pole - n * pole.dot(n)
    return a + n * x + p.normalized() * h, b

# ---------- set ----------
def rocky(name, nx, nz, fn, m=ROCK):
    def f(bm):
        g = [[bm.verts.new(fn(i / nx, j / nz)) for j in range(nz + 1)] for i in range(nx + 1)]
        for i in range(nx):
            for j in range(nz): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    return bmobj(name, f, m, "rock", False)
def fbm(p, s): return noise.fractal(V(p) * s, 1, 2, 6)

def rock(c, size, rot=(0, 0, 0)):
    """Irregular broken stone: a subdivided block pushed about by noise, so painted frames do not read as cubes."""
    seed = rnd.uniform(0, 500)
    def f(bm):
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=7, use_grid_fill=True)
        for v in bm.verts:
            q = v.co.normalized() * .62
            v.co = v.co.lerp(q, .45)
            n = V((seed, seed * .7, 0))
            v.co += v.co.normalized() * (.20 * noise.fractal(v.co * 1.7 + n, 1, 2, 3) + .05 * noise.fractal(v.co * 7 + n, 1, 2, 3))
        bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    o = bmobj("rubble", f, STONE, "stone", False); o.location = c; o.rotation_euler = rot; return o
for i in range(17):                                     # bridge deck, broken slabs
    y = -33 + i * 2
    for k in (-1, 0, 1):
        if i in (9, 12) and k == 1: continue            # bites out of the edge
        box("deck", (k * 2.02 + rnd.uniform(-.02, .02), y, -.25 + rnd.uniform(-.05, .04)), (1.98, 1.96, .5), rot=(rnd.uniform(-.012, .012), rnd.uniform(-.012, .012), 0))
box("deckcore", (0, -17, -.95), (5.4, 34, 1))
for s in (-1, 1):                                       # parapets with gaps
    for i in range(23):
        if (s == 1 and i in (6, 12, 13, 14, 17, 18)) or (s == -1 and (i in (3, 9) or 13 <= i <= 20)):
            for _ in range(3): rock((s * rnd.uniform(1.8, 2.9), -33.2 + i * 1.5 + rnd.uniform(-.6, .6), .10), (rnd.uniform(.25, .9), rnd.uniform(.25, .8), rnd.uniform(.2, .5)), rot=(rnd.random(), rnd.random(), rnd.random() * 3))
            continue
        box("parapet", (s * 2.85, -33.2 + i * 1.5, .42), (.42, 1.44, .9))
        if i % 4 == 0: box("post", (s * 2.85, -33.2 + i * 1.5, .75), (.62, .62, 1.55))
def arch(bm, x0=-2.6, x1=2.6):
    for c in (-28.5, -17, -5.5):                       # three arches: spandrel walls below the deck
        n = 18; vs = []
        for i in range(n + 1):
            t = math.pi * i / n; y = c + 4.7 * math.cos(t); z = -11 + 9.0 * math.sin(t)
            vs.append([bm.verts.new((x, yy, zz)) for x in (x0, x1) for yy, zz in ((y, z), (y, -1.4))])
        for a, b in zip(vs, vs[1:]):
            bm.faces.new((a[0], b[0], b[1], a[1])); bm.faces.new((a[2], a[3], b[3], b[2])); bm.faces.new((a[0], a[2], b[2], b[0]))
bmobj("arches", arch, STONE, "stone", False)
for y in (-34, -22.8, -11.2, .2): box("pier", (0, y, -17), (6.2, 2.2, 31), bevel=.2)
box("terrace", (0, 11, -1.2), (30, 22, 2.4), bevel=.2)
for i in range(34): box("paving", (rnd.uniform(-13, 13), rnd.uniform(1, 13), .03), (rnd.uniform(1, 2.2), rnd.uniform(1, 2.2), .16), rot=(0, 0, rnd.random() * .1))
GY = 21.0                                              # gate wall: three tall doors, the middle one burst
def cliff(u, v):
    x, z = mix(-70, 70, u), mix(-34, 62, v)
    y = GY + 1.5 + 5 * fbm((x, 3, z), .07) + 1.6 * fbm((x, 9, z * 1.8), .3) + .5 * fbm((x, 5, z * 2.5), 1.1) + max(0, z - 26) * .35
    if abs(x) < 15 and -3 < z < 25: y = GY + 3.2
    if abs(x) > 15 and z < 0: y -= (abs(x) - 15) * .15
    return (x, y, z)
rocky("cliff", 330, 220, cliff)
for x in (-5.2, 5.2, -13.6, 13.6): box("pillar", (x, GY, 9.5), (2.0, 2.6, 20), bevel=.25)
for x in (-5.2, 5.2, -13.6, 13.6): box("cap", (x, GY - .1, 18.6), (2.8, 3.2, 1.2), bevel=.25)
box("lintel", (0, GY + .2, 20.6), (31, 3, 3.0), bevel=.3); box("lintel2", (0, GY, 23), (24, 2.4, 1.6), bevel=.3)
for sx, w in ((-9.4, 6.4), (9.4, 6.4)):               # side doors shut
    box("door", (sx, GY + 1.4, 8.5), (w, .6, 17.5), bevel=.1)
    for k in range(5): box("band", (sx, GY + 1.0, 2 + k * 3.4), (w, .25, .4))
for s in (-1, 1):                                      # pointed arch over the open gate
    for i in range(7):
        t = i / 6; box("voussoir", (s * mix(4.2, .5, t), GY, mix(12.6, 19.0, t ** .75)), (1.5, 2.2, 1.7), rot=(0, s * mix(.1, .95, t), 0), bevel=.1)
box("brokendoor", (-3.0, GY - 2.6, 2.2), (4, .5, 7), rot=(-1.25, .1, .25)); box("brokendoor", (4.4, GY - 1.2, 3.0), (3.4, .5, 7.5), rot=(-.35, -.3, -.2))
hall = box("firehall", (0, GY + 5, 8), (8.6, .2, 18), FIRE, "fire", bevel=0)
def bank(side):
    def f(u, v):
        y, z = mix(-70, GY + 4, u), mix(-34, 24 if side else 24, v)
        x = side * (17 + 11 * v + 7 * fbm((side * 40, y, z), .06) + 1.5 * fbm((side * 7, y, z * 1.8), .33) + .5 * fbm((side * 3, y, z * 2.5), 1.1) + max(0, (-y - 34)) * -.1)
        return (x, y, z)
    return f
rocky("bankL", 260, 150, bank(-1)); rocky("bankR", 260, 150, bank(1))
rocky("nearbank", 60, 30, lambda u, v: (mix(-40, 40, u), -35.5 - 3 * fbm((u * 60, 2, v * 30), .1) - (1 - v) * -6, mix(-34, -.4, v)))
rocky("nearland", 60, 40, lambda u, v: (mix(-40, 40, u), mix(-35, -75, v), -.45 + (.0 if abs(mix(-40, 40, u)) < 5 else 1.8 * abs(fbm((u * 60, v * 40, 5), .12)))))
w = box("river", (0, -14, -31), (90, 120, .3), WATER, "water", bevel=0)
for i in range(60):
    x = rnd.choice((-1, 1)) * rnd.uniform(5, 14)
    rock((x, rnd.uniform(2, 17), .2), (rnd.uniform(.3, 1.6), rnd.uniform(.3, 1.3), rnd.uniform(.3, 1.0)), rot=(rnd.random(), rnd.random(), rnd.random() * 3))
PILLAR = box("fallenpillar", (.3, -7.6, .42), (4.3, .85, .85), rot=(.2, .06, .12), bevel=.2)

# ---------- Turin ----------
T = {n: limb("T_" + n, a, b, m, "turin") for n, a, b, m in (
    ("thL", .105, .08, ARMOR), ("thR", .105, .08, ARMOR), ("shL", .085, .055, ARMOR), ("shR", .085, .055, ARMOR),
    ("uaL", .075, .062, ARMOR), ("uaR", .075, .062, ARMOR), ("faL", .068, .048, ARMOR), ("faR", .068, .048, ARMOR),
    ("belly", .165, .175, ARMOR), ("chest", .19, .15, ARMOR), ("neck", .105, .07, ARMOR), ("ftL", .06, .045, ARMOR), ("ftR", .06, .045, ARMOR),
    ("skirt", .235, .17, CLOTH))}
for n in ("chest", "belly", "skirt"):
    T[n].data.transform(Matrix.Diagonal((1.25, .85, 1, 1)))
def headgroup():
    parts = [ball("T_face", SKIN, "turin", (.088, .108, .13)),
             ball("T_helm", HELM, "turin", (.122, .146, .145), (0, -.01, .045)),
             box("T_brow", (0, .118, .035), (.2, .05, .035), GOLD, "turin"),
             box("T_nasal", (0, .135, -.015), (.026, .03, .11), GOLD, "turin", bevel=.008)]
    for s in (-1, 1): parts.append(box("T_cheek", (s * .088, .055, -.045), (.022, .11, .14), HELM, "turin", rot=(.15, 0, s * .15), bevel=.008))
    def crest(bm):                                     # small dragon crest along the helm
        pts = [(.135, .10), (.10, .16), (.02, .196), (-.07, .19), (-.135, .14), (-.155, .06), (-.13, .06), (-.09, .15), (.02, .16), (.10, .10)]   # low ridge, as painted
        a = [bm.verts.new((-.014, y, z)) for y, z in pts]; b = [bm.verts.new((.014, y, z)) for y, z in pts]
        bm.faces.new(a); bm.faces.new(b[::-1])
        for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((a[i], b[i], b[j], a[j]))
    parts.append(bmobj("T_crest", crest, HELM, "turin", False))
    for s in (-1, 1):                                  # swept helm wings
        def wing(bm, s=s):
            pts = [(.03, -.02), (.02, .10), (-.05, .22), (-.13, .32), (-.135, .26), (-.17, .25), (-.165, .19), (-.19, .17), (-.175, .12), (-.185, .09), (-.155, .05), (-.15, .02), (-.08, -.03)]   # feathered fan, as painted
            a = [bm.verts.new((s * (.118 + .38 * max(0, z - .02)), y, z)) for y, z in pts]; b = [bm.verts.new((v.co.x + s * .012, v.co.y, v.co.z)) for v in a]
            bm.faces.new(a); bm.faces.new(b[::-1])
            for i in range(len(pts)): j = (i + 1) % len(pts); bm.faces.new((a[i], b[i], b[j], a[j]))
        parts.append(bmobj("T_wing", wing, GOLD, "turin", False))
    for s in (-1, 1): parts.append(ball("T_eye", MEYE, "turin", (.017, .012, .010), (s * .036, .098, .012)))
    parts.append(ball("T_nose", SKIN, "turin", (.016, .024, .034), (0, .106, -.03)))
    root = bpy.data.objects.new("T_head", None); col.objects.link(root)
    for p in parts: p.parent = root
    return root
THEAD = headgroup()
PAULD = [ball("T_pauldron", ARMOR, "turin", (.125, .125, .10)) for _ in (0, 1)]
HANDS = [ball("T_hand", ARMOR, "turin", (.05, .055, .06)) for _ in (0, 1)]
def swordmesh(bm):
    pts = [(0, .16), (.032, .18), (.026, .95), (0, 1.12), (-.026, .95), (-.032, .18)]
    f = [bm.verts.new((x, .007, z)) for x, z in pts]; b = [bm.verts.new((x, -.007, z)) for x, z in pts]
    bm.faces.new(f); bm.faces.new(b[::-1])
    for i in range(6): j = (i + 1) % 6; bm.faces.new((f[i], b[i], b[j], f[j]))
    for c, s in (((0, 0, .15), (.26, .035, .035)), ((0, 0, .03), (.032, .032, .22)), ((0, 0, -.1), (.055, .055, .055))):
        r = bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=s, verts=r["verts"]); bmesh.ops.translate(bm, vec=c, verts=r["verts"])
SWORD = bmobj("sword", swordmesh, STEEL, "sword", False)
CN, CM = 16, 20
def cloakmesh(bm):
    g = [[bm.verts.new((i * .1, j * .1, 0)) for j in range(CM + 1)] for i in range(CN + 1)]
    for i in range(CN):
        for j in range(CM): bm.faces.new((g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
CLOAK = bmobj("T_cloak", cloakmesh, CLOTH, "turin")
CLOAK.modifiers.new("s", "SOLIDIFY").thickness = .012

def turin(t, pos, yaw=0, lean=0, crouch=0, feet=None, sword=None, handL=None, head=(0, 0), wind=.5, twist=0, scale=1.0, bob=0, flat=None, blade=(1, 1, 1)):
    """Pose from hand and foot targets given in the figure's own space (x right, y forward)."""
    M = Matrix.Translation(pos) @ Matrix.Rotation(yaw, 4, "Z")
    P = lambda x, y, z: M @ V((x, y, z))
    Q = M.to_3x3()
    hz = .98 - crouch + bob
    hip = V((0, 0, hz)); up = V((0, math.sin(lean), math.cos(lean)))
    sh = hip + up * .52
    side = V((math.cos(twist), math.sin(twist), 0))
    feet = feet or ((-.17, -.12, .06, 0), (.17, .16, .06, 0))
    W = lambda v: M @ v
    for s, n, f in ((-1, "L", feet[0]), (1, "R", feet[1])):
        h = hip + V((s * .1, 0, -.03)); a = V(f[:3])
        k, a = ik(h, a + V((0, 0, .04)), .46, .46, V((s * .12, 1, .1)))
        stretch(T["th" + n], W(h), W(k)); stretch(T["sh" + n], W(k), W(a))
        toe = a + V((s * .03, .19 * math.cos(f[3]), -.05 - .17 * math.sin(f[3])))
        stretch(T["ft" + n], W(a + V((0, -.03, -.04))), W(toe))
    stretch(T["belly"], W(hip), W(hip + up * .24)); stretch(T["chest"], W(hip + up * .24), W(sh - up * .04))
    stretch(T["skirt"], W(hip + V((0, 0, -.36))), W(hip + V((0, 0, .05))))
    stretch(T["neck"], W(sh), W(sh + up * .14))
    gr, tip = sword or (V((.32, .25, 1.0)), V((.5, 1, .9)))
    hl = handL if handL is not None else V((-.34, .1, .85))
    for s, n, tgt, i in ((-1, "L", hl, 0), (1, "R", gr, 1)):
        a = sh + side * (s * .215) + V((0, 0, -.05))
        e, h = ik(a, V(tgt), .31, .29, V((s * .6, -.6, -.7)))
        stretch(T["ua" + n], W(a), W(e)); stretch(T["fa" + n], W(e), W(h))
        PAULD[i].matrix_world = M @ Matrix.Translation(a + V((s * .02, 0, .03))) @ Matrix.Rotation(s * .4, 4, "Y")
        HANDS[i].matrix_world = M @ Matrix.Translation(h)
        if n == "R":
            d = (V(tip) - V(gr)).normalized()
            q = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
            if flat is not None:                       # turn the broad side of the blade to this direction
                ny = (V(flat) - d * d.dot(V(flat))).normalized(); q = Matrix((ny.cross(d), ny, d)).transposed().to_4x4()
            SWORD.matrix_world = M @ Matrix.Translation(h) @ q @ Matrix.Diagonal((*blade, 1))
    hd = sh + up * .215 + V((0, .02, 0))
    THEAD.matrix_world = M @ Matrix.Translation(hd) @ Matrix.Rotation(head[1], 4, "Z") @ Matrix.Rotation(head[0], 4, "X") @ Matrix.Scale(1.05, 4)
    co = np.zeros(((CN + 1) * (CM + 1), 3)); n = 0
    for i in range(CN + 1):
        a = i / CN * 2 - 1
        for j in range(CM + 1):
            b = j / CM; wv = wind * b ** 1.3
            x = a * mix(.235, .50 + .25 * wind, b); back = -.15 - .06 * (1 - a * a) - .1 * b
            z = sh.z + .02 - b * 1.36 * mix(1, .55, min(1, wind))
            y = back + sh.y * (1 - b) - wv * .95 - .07 * b * math.cos(a * 9 + 1) * (1 + wind)
            y += wv * .16 * math.sin(6 * b - 9 * t + a * 2); x += wv * .22 * math.sin(4 * b - 6 * t)
            z += wv * .15 * math.sin(7 * b - 8 * t + a * 3)
            co[n] = M @ V((x, y, max(.03, z) if pos[2] < .2 else z)); n += 1
    CLOAK.data.vertices.foreach_set("co", co.ravel()); CLOAK.data.update()

def walk(ph, k=1):
    """Foot targets for a stride cycle, ph in cycles, k = stride length. Feet stay planted when speed = 1.267 * k * cycles per second."""
    out = []
    for s, o in ((-1, 0), (1, .5)):
        p = (ph + o) % 1
        if p < .6: out.append((s * .13, mix(.36, -.40, p / .6), .06, 0))
        else:
            q = (p - .6) / .4; out.append((s * .13, mix(-.40, .36, sm(0, 1, q)), .06 + .16 * math.sin(math.pi * q), mix(.7, -.35, q)))
    return tuple((x, y * k, z, p) for x, y, z, p in out)

# ---------- Glaurung ----------
NS, NR = 150, 28
def bodymesh(bm):
    g = [[bm.verts.new((i, k, 0)) for k in range(NR)] for i in range(NS)]
    for a, b in zip(g, g[1:]):
        for k in range(NR): bm.faces.new((a[k], a[(k + 1) % NR], b[(k + 1) % NR], b[k]))
BODY = bmobj("G_body", bodymesh, SCALE, "dragon")
def spike(bm):
    b = [bm.verts.new(p) for p in ((-.12, .5, 0), (.12, .5, 0), (.12, -.5, 0), (-.12, -.5, 0))]; t = bm.verts.new((0, -.75, 1))
    for i in range(4): bm.faces.new((b[i], b[(i + 1) % 4], t))
SP = [bmobj("G_spike", spike, HORN, "dragon", False) for _ in range(46)]
def skull():
    """Long crocodilian wedge head, nose toward +Y, origin at the neck joint."""
    parts = []
    def loft(name, prof, m=SCALE):
        def f(bm):
            rings = []
            for y, w, zt, zb, p in prof:
                r = []
                for t in np.linspace(0, 2 * math.pi, 28, endpoint=False):
                    c, s = math.cos(t), math.sin(t)
                    x = w * math.copysign(abs(c) ** p, c); h = (zt if s > 0 else -zb) * abs(s) ** p
                    r.append(bm.verts.new((x, y, h)))
                rings.append(r)
            for a, b in zip(rings, rings[1:]):
                for i in range(28): bm.faces.new((a[i], a[(i + 1) % 28], b[(i + 1) % 28], b[i]))
            bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        o = bmobj(name, f, m, "dragon"); o.modifiers.new("s", "SUBSURF").render_levels = 1; return o
    up = loft("G_skull", [(-.7, .8, .8, .7, .9), (0, .98, 1.0, .5, .8), (.6, 1.12, 1.02, .12, .75), (1.05, .98, .92, .05, .75), (1.5, .72, .62, .05, .7), (2.3, .56, .46, .06, .7), (3.0, .52, .42, .08, .7), (3.45, .46, .42, .1, .75), (3.72, .28, .26, .08, .9)])
    jaw = loft("G_jaw", [(-.3, .7, .05, .5, .85), (.4, .85, .02, .5, .8), (1.2, .62, .02, .36, .75), (2.2, .46, .02, .28, .75), (3.0, .42, .02, .27, .75), (3.45, .25, .02, .18, .9)])
    root = bpy.data.objects.new("G_head", None); col.objects.link(root)
    jr = bpy.data.objects.new("G_jawroot", None); col.objects.link(jr); jr.parent = root; jr.location = (0, .25, -.12); jaw.parent = jr
    parts.append(up)
    parts.append(ball("G_palate", MOUTH, "dragon", (.44, 1.25, .07), (0, 2.25, -.05)))
    for nm, m, sz, at in (("G_mouthfloor", MOUTH, (.40, 1.45, .06), (0, 1.75, .01)), ("G_tongue", TONGUE, (.20, 1.15, .075), (0, 1.75, .07))):
        ball(nm, m, "dragon", sz, at).parent = jr
    for x in (-.21, -.075, .075, .21):               # front teeth close the row across the snout
        t = limb("G_tooth", .04, .008, HORN, "dragon"); stretch(t, V((x, 3.66 - abs(x) * .6, .0)), V((x, 3.70 - abs(x) * .6, -.2))); parts.append(t)
        t = limb("G_tooth", .035, .008, HORN, "dragon"); stretch(t, V((x * .85, 3.36 - abs(x) * .5, 0)), V((x * .85, 3.40 - abs(x) * .5, .17))); t.parent = jr
    HORNROOT.extend(bpy.data.objects.new("G_hornroot", None) for _ in range(2))
    for hr, s in zip(HORNROOT, (-1, 1)): col.objects.link(hr); hr.location = (s * .5, -.1, .85); parts.append(hr)
    for s in (-1, 1):
        parts.append(ball("G_brow", SCALE, "dragon", (.24, .52, .17), (s * .74, 1.12, .80)))
        parts.append(ball("G_eye", EYE, "dragon", (.10, .19, .15), (s * .87, 1.2, .56)))
        parts.append(ball("G_nostril", SCALE, "dragon", (.14, .2, .12), (s * .25, 3.42, .38)))
        parts.append(ball("G_cheek", SCALE, "dragon", (.17, .8, .36), (s * .80, .15, .08)))
        for (a, b, r) in (((.5, -.1, .85), (.95, -1.9, 1.75), .23), ((.9, 0, .4), (1.55, -1.25, .7), .16), ((.85, .1, -.05), (1.35, -.75, -.25), .11)):
            prev = V((s * a[0], a[1], a[2])); end = V((s * b[0], b[1], b[2]))
            for q in range(4):                          # curved horns
                u = (q + 1) / 4; p = prev.lerp(end, 1 / (4 - q)) + V((0, 0, -.10 * math.sin(math.pi * u)))
                h = limb("G_horn", r * (1 - q / 4) , r * (1 - (q + .93) / 4), HORN, "dragon"); big = r > .2; at = HORNROOT[s > 0].location if big else V((0, 0, 0))
                stretch(h, prev - at, p - at); prev = p
                if big: h.parent = HORNROOT[s > 0]
                else: parts.append(h)
                if r < .2: MINOR.append(h)
        for q in range(9):                              # teeth
            y = 1.5 + q * .235; L = .17 + .12 * (q % 3 == 1) + (.14 if q == 7 else 0)
            t = limb("G_tooth", .045, .008, HORN, "dragon"); wx = .60 - .11 * (y - 1.5) / 1.9
            stretch(t, V((s * wx * .93, y, .0)), V((s * wx * .95, y + .03, -L))); parts.append(t)
            t = limb("G_tooth", .04, .008, HORN, "dragon"); stretch(t, V((s * (.5 - .1 * (y - 1.5) / 1.9), y - .1, 0)), V((s * (.52 - .1 * (y - 1.5) / 1.9), y - .1, L * .8))); t.parent = jr
    for q in range(6): parts.append(ball("G_ridge", HORN, "dragon", (.09, .19, .12), (0, .5 + q * .42, 1.02 - q * .115 if q < 3 else .60 - (q - 3) * .06)))
    RIDGE.extend(parts[-6:-3])
    for p in parts: p.parent = root
    return root, jr
MINOR = []
HORNROOT = []
RIDGE = []
GHEAD, GJAW = skull()
LEG = {}
for s in ("L", "R"):
    LEG[s] = dict(up=limb("G_up", .78, .5, SCALE, "dragon"), lo=limb("G_lo", .5, .33, SCALE, "dragon"), palm=ball("G_palm", SCALE, "dragon", (.58, .62, .30)),
                  fin=[(limb("G_fin", .19, .14, SCALE, "dragon"), limb("G_claw", .125, .085, HORN, "dragon"), limb("G_clawtip", .085, .012, HORN, "dragon")) for _ in range(4)])

def catmull(pts, n):
    P = [pts[0] * 2 - pts[1], *pts, pts[-1] * 2 - pts[-2]]; out = []
    for q in np.linspace(0, len(pts) - 1 - 1e-6, n * 6):
        i = int(q); t = q - i; a, b, c, d = P[i:i + 4]
        out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    L = [0]
    for a, b in zip(out, out[1:]): L.append(L[-1] + (b - a).length)
    tgt = np.linspace(0, L[-1], n); res = []; k = 0
    for x in tgt:
        while k < len(L) - 2 and L[k + 1] < x: k += 1
        res.append(out[k].lerp(out[k + 1], (x - L[k]) / max(1e-6, L[k + 1] - L[k])))
    return res, L[-1]
def dragon(t, head, look, jaw=.15, roll=0, claws=None, breath=0, sway=0, slim=1, two_horns=False, horns=1):
    for o in HORNROOT: o.scale = (horns,) * 3
    for o in [*MINOR, *SP[:4]]: o.hide_render = bool(two_horns)
    for o in RIDGE: o.hide_render = two_horns == 2   # 2: smooth crown, nothing between the horns
    head = V(head); look = V(look); fwd = (look - head).normalized()
    GHEAD.matrix_world = Matrix.Translation(head) @ fwd.to_track_quat("Y", "Z").to_matrix().to_4x4() @ Matrix.Rotation(roll, 4, "Y") @ Matrix.Diagonal((slim, 1, slim, 1))
    GJAW.rotation_euler = (-jaw, 0, 0)
    back = head - fwd * .5
    sho = V((.0 + sway, 7.5, 3.3 + .12 * math.sin(t * 1.8)))
    top = V((head.x * .45 + sway * .5, max(head.y + 3.2, 4.2), max(head.z + 1.1, 5.0)))
    pts = [back + fwd * .4, back - fwd * 1.3 + V((0, 0, .15)), top, V((sho.x, 6.6, 4.3)), sho + V((0, 1.6, -.3)), V((3.2, 12.2, 2.9)), V((6.6, 15.6, 2.4)), V((2.0, 18.6, 3.0)),
           V((-4.6, 17.0, 2.5)), V((-8.6, 13.2, 2.0)), V((-8.8, 8.2, 1.4)), V((-6.4, 4.6, .9)), V((-4.4 + .4 * math.sin(t * 1.4), 2.4, .5)), V((-5.2 + .8 * math.sin(t * 1.4 - 1), .9, .35))]
    P, L = catmull(pts, NS)
    co = np.zeros((NS * NR, 3)); upv = V((0, 0, 1)); fr = []
    for i, p in enumerate(P):
        u = i / (NS - 1); q = u * L
        tan = (P[min(i + 1, NS - 1)] - P[max(i - 1, 0)]).normalized()
        sd = tan.cross(upv); sd = sd.normalized() if sd.length > .05 else V((1, 0, 0)); n = sd.cross(tan).normalized()
        r = np.interp(q, [0, 1.5, 4, 8, 12, 18, 26, 36, 46, L], [.72, .70, .82, 1.45, 1.75, 1.95, 1.8, 1.25, .65, .08])
        r *= 1 + .02 * math.sin(t * 1.8) * (6 < q < 26)
        fr.append((p, tan, n, sd, r, q))
        for k in range(NR):
            a = 2 * math.pi * k / NR; c, s = math.cos(a), math.sin(a)
            rr = r * (1 + .035 * math.sin(q * 5.5 + (k % 2) * math.pi)) * (1 - .12 * max(0, -s))
            co[i * NR + k] = p + sd * (c * rr) + n * (s * rr * .95)
    BODY.data.vertices.foreach_set("co", co.ravel()); BODY.data.update()
    for j, o in enumerate(SP):
        i = 3 + int(j * (NS - 8) / len(SP)); p, tan, n, sd, r, q = fr[i]; h = .32 + .36 * r
        R = Matrix((sd, -tan, n)).transposed()           # spikes rake backward
        if R.determinant() < 0: R.col[0] = -R.col[0]
        o.matrix_world = Matrix.Translation(p + n * r * .86) @ R.to_4x4() @ Matrix.Diagonal((1.1, .62, h * 1.15, 1))
    claws = claws or {}
    for s, sx in (("L", -1), ("R", 1)):
        foot, curl = claws.get(s, (V((sx * 3.7, 3.6, .3)), .0))
        foot = V(foot); a = sho + V((sx * 1.35, .1, .2)); k, f = ik(a, foot + V((0, .35, .35)), 3.0, 2.9, V((sx * 1.2, .8, .9)))
        if (foot - a).length > 5.9: f = foot + V((0, .35, .35)); k = a.lerp(f, .5) + V((sx * .5, .2, .8))
        g = LEG[s]; stretch(g["up"], a, k); stretch(g["lo"], k, f)
        g["palm"].matrix_world = Matrix.Translation(foot + V((0, .1, .12)))
        for j, (fi, cl, ct) in enumerate(g["fin"]):
            an = (j - 1.5) * .42; d = V((math.sin(an), -math.cos(an), 0))
            b0 = foot + d * .4 + V((0, 0, .12)); b1 = foot + d * 1.0 + V((0, 0, .26 + curl * .5)); b2 = foot + d * (1.27 - .05 * curl) + V((0, 0, .20 + curl * .28)); b3 = foot + d * (1.40 - .22 * curl) + V((0, 0, -.10 + curl * .02))  # short hook
            stretch(fi, b0, b1); stretch(cl, b1, b2); stretch(ct, b2, b3)

# ---------- light ----------
def light(kind, name, loc, energy, rgb, size=1, aim=None):
    d = bpy.data.lights.new(name, kind); d.energy = energy; d.color = rgb
    if kind == "AREA": d.size = size
    if kind == "SUN": d.angle = .06
    if kind == "POINT": d.shadow_soft_size = size
    o = bpy.data.objects.new(name, d); col.objects.link(o); o.location = loc
    if aim is not None: o.rotation_euler = (V(aim) - V(loc)).to_track_quat("-Z", "Y").to_euler()
    return o
light("SUN", "moon", (-20, -30, 50), 1.5, (.55, .68, 1), aim=(5, 5, 0))
light("AREA", "gatefire", (0, GY - 1, 9), 9000, (1, .42, .14), 9, aim=(0, -10, 1))
RIM = light("AREA", "rim", (7, 4, 8), 1800, (1, .5, .2), 4, aim=(0, -10, 1.5))
FILL = light("AREA", "fill", (-6, -22, 7), 700, (.5, .65, 1), 6, aim=(0, -8, 2))
W = bpy.data.worlds.new("w"); S.world = W; W.use_nodes = True
bg = next(x for x in W.node_tree.nodes if x.type == "BACKGROUND"); bg.inputs[0].default_value = (.085, .10, .14, 1); bg.inputs[1].default_value = 1.6
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); col.objects.link(cam); S.camera = cam
cam.data.sensor_fit = "VERTICAL"; cam.data.sensor_height = 36; cam.data.clip_end = 400; cam.data.clip_start = .05
def camera(pos, look, mm, roll=0):
    pos, look = V(pos), V(look)
    cam.matrix_world = Matrix.Translation(pos) @ (look - pos).to_track_quat("-Z", "Y").to_matrix().to_4x4() @ Matrix.Rotation(roll, 4, "Z")
    cam.data.lens = mm
def lamp(rim, fill, aim):
    for o, l in ((RIM, rim), (FILL, fill)):
        o.location = l; o.rotation_euler = (V(aim) - V(l)).to_track_quat("-Z", "Y").to_euler()

# ---------- shots (u = 0..1 within the shot, t = seconds within the shot) ----------
def shot1(u, t):   # behind Turin, striding toward the burning gate, dragon coiled beyond
    y0 = -19.5; k = 1.18; v = 1.5; y = y0 + v * t; ph = t * v / (1.267 * k)
    gr = V((.50, .14 + .05 * math.sin(ph * 6.28), .98)); tip = gr + V((.70, .22, -.52))     # one sword, always out to his right, clear of the cloak
    turin(t, (0, y, 0), lean=.08, crouch=.04, feet=walk(ph, k), sword=(gr, tip), handL=V((-.36, .12 + .2 * math.sin(ph * 6.28), .88)), wind=.22, bob=.02 * math.sin(ph * 12.56), flat=(0, -1, 0), blade=(1.5, 1.5, 1))
    dragon(t, (1.1, 4.4, mix(6.6, 7.4, sm(0, 1, u))), (0, -14, 1.5), jaw=.12, two_horns=2)
    cy = y0 - 3.7 + 2.3 * u                                  # the camera covers less than half his distance, so he walks away from it
    camera((mix(.75, .6, u), cy, mix(.6, .8, u)), (mix(.35, .3, u), cy + 13.6, 3.1), 26)
    lamp((5, y + 5, 6), (-4, y - 5, 4), (0, y, 1.2))
def shot2(u, t):   # the head descends out of the smoke over a small Turin
    st = sm(.34, .56, u); g = sm(.5, .86, u); brace = .10 * sm(.3, .6, u)
    lift = .16 * math.sin(math.pi * st)
    gr = V((mix(.42, .34, g), mix(.2, .36, g), mix(.95, 1.18, g))); tip = gr + V((mix(.43, -.10, g), mix(.4, .62, g), mix(-.6, .74, g)))
    turin(t, (-.72, mix(-10.75, -11.1, st), 0), yaw=.0, lean=mix(.03, -.10, st), crouch=.04 + brace, feet=((-.27, mix(.02, -.42, st), .06 + lift, 0), (.24, mix(-.10, .25, st), .06, 0)),
          sword=(gr, tip), handL=V((-.36 + .1 * g, .1 + .25 * g, .9 + .2 * g)), head=(mix(.62, .36, sm(.1, .7, u)), 0), wind=.6, bob=.012 * math.sin(t * 4))
    z = keys(u, (0, 9.0), (.62, 5.0), (1, 4.7)); yy = keys(u, (0, 1.2), (.62, -3.6), (1, -4.2))
    dragon(t, (mix(1.8, .7, sm(0, .7, u)), yy, z), (-.6, -13, mix(3.5, 1.4, sm(0, .7, u))), jaw=keys(u, (0, .08), (.6, .12), (1, .24)), roll=.04 * math.sin(u * 3), two_horns=2)
    camera((.35, -16.8, .72), (.35, -8, 3.35), 34)
    lamp((5, -5, 7), (-5, -16, 5), (0, -7, 3))
def shot3(u, t):   # tight on Turin raising Gurthang across the frame
    r = sm(.08, .92, u)                                      # slow lift beside his face; hand and blade never cross the breastplate
    gr = V((mix(.45, .43, r), .22, mix(1.00, 1.32, r))); tip = gr + V((mix(.10, .04, r), .06, .97))
    turin(t, (0, -11, 0), lean=.03, sword=(gr, tip), head=(.13, 0), wind=.3, feet=((-.24, -.2, .06, 0), (.22, .2, .06, 0)), twist=-.06, flat=(.4, .9, 0))
    dragon(t, (0, 6, 9), (0, -10, 2))
    a = mix(.42, .30, u); d = mix(2.20, 2.00, sm(0, 1, u))
    camera((d * math.sin(a), -11 + d * math.cos(a), 1.60), (.19, -11, 1.685), 50)
    lamp((1.8, -8.8, 2.4), (-2.6, -10, 2.2), (0, -11, 1.6))
def shot4(u, t):   # the claw slams down, he vaults the fallen pillar and strikes it
    j = sm(.18, .62, u); h = 1.25 * math.sin(math.pi * min(1, max(0, (u - .16) / .52)))
    y = keys(u, (0, -10.4), (.16, -9.7), (.66, -6.55), (1, -6.35)); air = h > .05
    an = math.radians(keys(u, (0, 62), (.30, 98), (.66, -24)))   # one slow swing: ahead of him, overhead, down on the claw
    gr = V((.28, keys(u, (0, .30), (.30, .12), (.66, .50)), keys(u, (0, 1.25), (.30, 1.72), (.66, 1.05)))); tip = gr + V((0, math.cos(an), math.sin(an)))
    feet = ((-.14, -.5, .32, .7), (.16, .34, .36, -.2)) if air else ((-.2, -.36, .06, .1), (.2, .32, .06, 0))
    turin(t, (-.35, y, h), lean=mix(.05, .35, sm(.30, .66, u)), crouch=0 if air else .16, feet=feet, sword=(gr, tip), handL=gr + V((-.10, -.03, -.08)), wind=.95, head=(.15, 0), flat=(-1, 0, 0), blade=(1.8, 1.8, 1.15))
    cz = keys(u, (0, 1.9), (.24, .42), (.70, .42), (.84, .8), (1, 1.1)); cy = keys(u, (0, -3.9), (.24, -3.75), (.72, -3.75), (1, -3.2))
    if os.environ.get("S4_HEAD", "1") == "1":      # head high at the upper left, travelling with the camera
        hd = V((3.5, mix(-4.4, -1.9, sm(0, .8, u)), 8.9)); lk = hd + V((-2.0, -9, -2.2)); jw = keys(u, (0, .12), (.55, .15), (.75, .42), (1, .34))
    else: hd, lk, jw = V((1.0, 4.8, 7.0)), V((-.4, -9, 1.5)), .1
    dragon(t, hd, lk, jaw=jw, two_horns=True, horns=1.35, claws={"L": (V((-.35, cy, cz)), keys(u, (0, .5), (.24, 0), (.6, .3), (1, .8)))})
    sh = .05 * math.exp(-max(0, u - .24) * 14) * (u > .24) * math.sin(t * 70)
    camera((mix(-8.0, -6.9, u), mix(-9.2, -6.9, sm(0, .8, u)), 1.35 + sh), (-.2, mix(-7.9, -5.9, sm(0, .8, u)), 2.9 + sh), 22)
    lamp((-3, -1, 6), (-6, -13, 4), (0, -6, 2))
def shot5(u, t):   # eye to eye, the spell takes hold and the sword arm sinks
    lo = sm(.35, .95, u)
    gr = V((mix(.30, .34, lo), mix(.40, .16, lo), mix(1.15, .86, lo))); tip = gr + V((mix(.60, .62, lo), mix(.60, .34, lo), mix(.10, -.48, lo)))  # blade passes under the jaw, never across the mouth
    turin(t, (-.15, -10.4, 0), lean=mix(.06, -.03, lo), sword=(gr, tip), flat=(.35, -1, .1), blade=(1.25, 1.6, 1.12), head=(mix(.10, .30, lo), .05 * math.sin(t * 1.6)), handL=V((mix(-.30, -.38, lo), mix(.30, .02, lo), mix(1.10, .82, lo))), bob=.015 * math.sin(t * 2.4), crouch=.05 * lo, wind=.22, feet=((-.2, -.26, .06, 0), (.2, .2, .06, 0)))
    hy = mix(-4.6, -5.1, sm(0, 1, u))
    dragon(t, (.05, hy, mix(2.55, 2.35, u)), (-.12, -10.4, 1.62), jaw=.06 + .05 * math.sin(t * 2), slim=.85, claws={"L": (V((-2.2, -3.4, .3)), 0), "R": (V((2.3, -3.0, .3)), 0)})
    k = sm(0, 1, u)
    camera((mix(1.05, .9, k), mix(-13.3, -12.8, k), mix(1.75, 1.8, k)), (mix(-.05, -.02, k), -6.5, mix(2.0, 1.98, k)), 32)  # over his shoulder: both eyes in frame
    lamp((-2.5, -6.6, 4.8), (-5, -12, 3), (0, -9, 1.8))
def shot6(u, t):   # crane up and back over the gorge; head held high so it never covers a front leg
    turin(t, (0, -10.4, 0), sword=(V((.34, .14, .86)), V((.4, .5, .02))), head=(.35, 0), wind=.35)
    dragon(t, (.35, -3.8, mix(6.0, 8.2, sm(0, .7, u))), (0, -11, 1.6), jaw=.08, claws={"L": (V((-3.0, -1.6, .3)), 0), "R": (V((2.3, -2.2, .3)), 0)})
    k = .5 * u + .5 * sm(0, 1, u)   # still moving at the cut
    camera((mix(14.0, 17.0, k), mix(-21.5, -30, k), mix(3.6, 8.5, k)), (0, mix(-7.6, -8.6, k), mix(1.0, .2, k)), 27)
    lamp((6, -2, 12), (16, -28, 4), (0, -9, -1))
SHOTS = [shot1, shot2, shot3, shot4, shot5, shot6]

# ---------- render ----------
S.render.engine = "CYCLES"; C = S.cycles
C.device = "CPU"
try:
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "METAL"; p.get_devices()
    for d in p.devices: d.use = True
    C.device = "GPU"
except Exception: pass
C.samples = A.spp; C.use_adaptive_sampling = True; C.max_bounces = 3; C.use_denoising = True; C.denoiser = "OPENIMAGEDENOISE"
S.render.resolution_x = A.w; S.render.resolution_y = A.w * 16 // 9; S.render.resolution_percentage = 100
S.render.use_persistent_data = True; S.render.film_transparent = False
S.view_settings.view_transform = "AgX"; S.view_settings.exposure = .9
def flat(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    o = n.new("ShaderNodeOutputMaterial"); e = n.new("ShaderNodeEmission"); l.new(e.outputs[0], o.inputs[0]); build(n, l, e); return m
def dep(n, l, e):      # near white, far black, logarithmic from 1 m to 70 m
    c = n.new("ShaderNodeCameraData"); g = n.new("ShaderNodeMath"); g.operation = "LOGARITHM"; g.inputs[1].default_value = 70
    r = n.new("ShaderNodeMath"); r.operation = "SUBTRACT"; r.use_clamp = True; r.inputs[0].default_value = 1
    l.new(c.outputs["View Z Depth"], g.inputs[0]); l.new(g.outputs[0], r.inputs[1]); l.new(r.outputs[0], e.inputs[0])
DEPTH = flat("depth", dep)
MASK = flat("mask", lambda n, l, e: l.new(n.new("ShaderNodeObjectInfo").outputs["Color"], e.inputs[0]))
os.makedirs(A.out, exist_ok=True); meta = []
VL = S.view_layers[0]
for si in [int(x) for x in A.shots.split(",")]:
    N = FRAMES[si - 1]
    fr = range(N) if A.frames == "all" else [{"first": 0, "mid": N // 2, "last": N - 1}.get(x) if not x.isdigit() else int(x) for x in A.frames.split(",")]
    for f in fr:
        SHOTS[si - 1](f / (N - 1), f / FPS); bpy.context.view_layer.update()
        if f in (0, N - 1): meta.append(dict(shot=si, frame=f, lens=cam.data.lens, matrix=[list(r) for r in cam.matrix_world]))
        t0 = time.time()
        for ps in A.passes.split(","):
            clay = ps == "clay"
            VL.material_override = None if clay else {"depth": DEPTH, "mask": MASK}[ps]
            S.view_settings.view_transform = "AgX" if clay else "Raw"; S.view_settings.exposure = .9 if clay else 0
            C.samples = A.spp if clay else 4; C.use_denoising = clay; bg.inputs[1].default_value = 1.6 if clay else 0
            S.render.filepath = os.path.join(A.out, ps, f"s{si}", f"{f:04d}.png")
            if os.path.exists(S.render.filepath) and A.frames == "all": continue
            bpy.ops.render.render(write_still=True)
        print(f"shot {si} frame {f + 1}/{N} {time.time() - t0:.1f}s", flush=True)
json.dump(dict(fps=FPS, frames=FRAMES, cameras=meta), open(os.path.join(A.out, "cameras.json"), "w"))
if A.blend: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A.blend))
