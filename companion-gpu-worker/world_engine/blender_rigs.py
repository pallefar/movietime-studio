"""blender -b -t 3 -P blender_rigs.py -- /absolute/asset/folder"""
import bpy
import sys
import struct
import zlib
from collections import defaultdict
from pathlib import Path
from mathutils import Vector, Matrix

root = Path(sys.argv[-1]).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_end = 480
scene.unit_settings.system = 'METRIC'
materials = {}


def portrait(idx):
    raw = (root/'maps'/f'{idx}.rgb').read_bytes()
    w,h = struct.unpack('<ii',raw[:8])
    def chunk(kind,data):
        return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data))
    scan = b''.join(b'\x00'+raw[i:i+3*w] for i in range(8,len(raw),3*w))
    png = b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',w,h,8,2,0,0,0))
    png += chunk(b'IDAT',zlib.compress(scan))+chunk(b'IEND',b'')
    path = root/f'portrait-{idx}.png'
    path.write_bytes(png)
    image = bpy.data.images.load(str(path))
    image.pack()
    image.filepath = '//'+path.name
    return image


images = {i:portrait(i) for i in (4,5,6)}


def material(rgb,tex):
    if (rgb,tex) not in materials:
        mat = bpy.data.materials.new(f'Forge {rgb:06x} / {tex}')
        mat.use_nodes = True
        bs = mat.node_tree.nodes.get('Principled BSDF')
        color = tuple(((rgb>>s & 255)/255)**2.2 for s in (16,8,0))+(1,)
        mat.diffuse_color = color
        bs.inputs['Base Color'].default_value = color
        if tex >= 0:
            node = mat.node_tree.nodes.new('ShaderNodeTexImage')
            node.image = images[tex]
            node.location = (-460,250)
            mat.node_tree.links.new(node.outputs['Color'],bs.inputs['Base Color'])
        materials[rgb,tex] = mat
    return materials[rgb,tex]


def point(v):
    return Vector((v[0],-v[2],v[1]))


def poses(file):
    out = {}
    for line in file.read_text().splitlines():
        key,parent,*values = line.split()
        name = key.split(':')[1]
        xyz = list(map(float,values))
        out[key] = (name,parent.split(':')[-1],point(xyz),point(xyz[3:]),point(xyz[6:]))
    return out


def visibility(obj,start,end):
    for frame,hide in [(start-1,True),(start,False),(end,False),(end+1,True)]:
        obj.hide_viewport = obj.hide_render = hide
        for prop in ['hide_viewport','hide_render']:
            obj.keyframe_insert(prop,frame=frame)


def bake(shot,start,count):
    folder = root/str(shot)
    rest = poses(folder/'pose-0')
    samples = [(i,poses(folder/f'pose-{i}')) for i in range(count)]
    for actor in sorted({k.split(':')[0] for k in rest}):
        label = f'{shot} · {actor}'
        data = bpy.data.armatures.new(label)
        rig = bpy.data.objects.new(label,data)
        scene.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        data.display_type = 'STICK'
        bpy.ops.object.mode_set(mode='EDIT')
        keys = [k for k in rest if k.startswith(actor+':')]
        for k in keys:
            name,parent,a,b,forward = rest[k]
            bone = data.edit_bones.new(name)
            bone.head,bone.tail = a,b
        for k in keys:
            name,parent,_,_,_ = rest[k]
            if parent != '-':
                data.edit_bones[name].parent = data.edit_bones[parent]
        bpy.ops.object.mode_set(mode='OBJECT')
        vertices,faces,uvs,slots = [],[],[],[]
        groups = defaultdict(list)
        weights = defaultdict(list)
        mats = {}
        with (folder/'bind').open() as stream:
            for line in stream:
                if not line.startswith(actor+':'):
                    continue
                key,col,idx,*data = line.split()
                color,tex = int(col),int(idx)
                name = key.split(':')[1]
                values = list(map(float,data))
                ids = tuple(range(len(vertices),len(vertices)+3))
                faces.append(ids)
                slots.append(mats.setdefault((color,tex),len(mats)))
                for i in range(0,len(values),5 if tex>=0 else 3):
                    v = point(values[i:])
                    vertices.append(v)
                    if name=='Chest' and v.z<1.17:
                        name2 = 'Pelvis' if v.z<.96 else 'Spine'
                    elif name=='Chest' and v.z>1.5:
                        name2 = 'Neck'
                    else:
                        name2 = name
                    weight = 0
                    if tex in (4,5):
                        x,y = values[i+3:i+5]
                        x0,y0 = (523,256) if tex==4 else (831,197)
                        scale = (148 if tex==4 else 123)
                        dx = (x-x0)/((94 if tex==4 else 41) if x<x0 else (99 if tex==4 else 105))
                        dy = (y-y0)/scale
                        side = '.R' if dx<0 else '.L'
                        if dy>.44:
                            target = 'Jaw'
                            weight = min(1,(dy-.44)*3)
                        else:
                            target = ('Brow' if dy<-.066 else 'Lid')+side
                            offset = dy+(.128 if dy<-.066 else .016)
                            weight = max(0,1-((abs(dx)-.43)/.33)**2-(offset/.102)**2)
                    if weight>.015:
                        level = round(weight*32)
                        weights[target,level].append(len(vertices)-1)
                        weights[name2,32-level].append(len(vertices)-1)
                    else:
                        groups[name2].append(len(vertices)-1)
                    if tex>=0:
                        w,h = images[tex].size
                        uvs.extend((values[i+3]/w,1-values[i+4]/h))
                    else:
                        uvs.extend((0.,0.))
        mesh = bpy.data.meshes.new(label)
        mesh.from_pydata(vertices,[],faces)
        for key in mats:
            mesh.materials.append(material(*key))
        mesh.polygons.foreach_set('material_index',slots)
        mesh.uv_layers.new().data.foreach_set('uv',uvs)
        obj = bpy.data.objects.new(label+' · skin',mesh)
        scene.collection.objects.link(obj)
        for name,ids in groups.items():
            obj.vertex_groups.new(name=name).add(ids,1.,'REPLACE')
        for (name,level),ids in weights.items():
            group = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
            group.add(ids,level/32,'REPLACE')
        obj.parent = rig
        obj.modifiers.new('Bind','ARMATURE').object = rig
        previous = {}
        for i,sample in samples:
            targets = {}
            for key in keys:
                name,parent,a,b,forward = sample[key]
                rest_axis = rest[key][3]-rest[key][2]
                delta = rest_axis.rotation_difference(b-a)
                if name in ('Head','Jaw') or name.startswith(('Lid','Brow','Hair')):
                    def basis(axis,front):
                        y = axis.normalized()
                        x = y.cross(front).normalized()
                        return Matrix((x,y,x.cross(y))).transposed()
                    delta = (basis(b-a,forward) @ basis(rest_axis,rest[key][4]).transposed()).to_quaternion()
                m = delta.to_matrix().to_4x4() @ rig.data.bones[name].matrix_local
                m.translation = a
                targets[name] = m
            for key in keys:
                name,parent,a,b,forward = sample[key]
                pose = rig.pose.bones[name]
                args = {}
                if parent!='-':
                    args = dict(parent_matrix=targets[parent],parent_matrix_local=pose.parent.bone.matrix_local)
                pose.matrix_basis = pose.bone.convert_local_to_pose(targets[name],pose.bone.matrix_local,invert=True,**args)
                q = pose.rotation_quaternion.copy()
                if name in previous:
                    q.make_compatible(previous[name])
                previous[name] = q
                pose.rotation_quaternion = q
                for prop in ['location','rotation_quaternion']:
                    pose.keyframe_insert(prop,frame=start+i)
        visibility(rig,start,start+count-1)
        visibility(obj,start,start+count-1)
        print(label,len(keys),'bones',len(faces),'triangles',flush=True)


for n,start,count in [(16,1,108),(18,193,96),(20,385,96)]:
    scene.timeline_markers.new('Shot '+str(n),frame=start)
    bake(n,start,count)
for num,frame in [(17,109),(19,289)]:
    scene.timeline_markers.new(f'{num} · C++ insert',frame=frame)
scene.frame_set(1)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space = area.spaces.active
        space.shading.color_type = 'TEXTURE'
        space.region_3d.view_distance = 3.5
        space.region_3d.view_location = (0,0,1.05)
        space.region_3d.view_rotation = (.766044, .642788,0,0)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Forge-cast.blend'),compress=True)
