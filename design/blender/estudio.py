"""Estúdio de revisão: renderiza um VRM/GLB de vários ângulos (reutilizável para herói, NPCs e inimigos).
blender -b --factory-startup -P design/blender/estudio.py -- entrada.vrm saida.png [--views front,q,side,back] [--part full|face|waist|hands]
"""
import bpy, sys, math, shutil, tempfile, argparse
from pathlib import Path
from mathutils import Vector
import numpy as np

a = argparse.ArgumentParser()
a.add_argument('src'); a.add_argument('out')
a.add_argument('--views', default='front,q,side,back')
a.add_argument('--part', default='full')
a.add_argument('--size', type=int, default=900)
A = a.parse_args(sys.argv[sys.argv.index('--') + 1:])

bpy.ops.wm.read_factory_settings(use_empty=True)
tmp = Path(tempfile.mkdtemp()) / 'm.glb'
shutil.copyfile(A.src, tmp)
bpy.ops.import_scene.gltf(filepath=str(tmp))
sc = bpy.context.scene
meshes = [o for o in sc.objects if o.type == 'MESH' and not o.name.startswith('Icosphere')]
for o in sc.objects:
    if o.type == 'MESH' and o not in meshes: o.hide_render = True

bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
pts = []
for o in meshes:
    e = o.evaluated_get(dg); m = e.to_mesh()
    pts += [o.matrix_world @ v.co for v in m.vertices]
    e.to_mesh_clear()
p = np.array(pts); lo, hi = p.min(0), p.max(0); H = hi[2] - lo[2]
cz, scale, aspect = (lo[2] + hi[2]) / 2, H * 1.06, 0.55
if A.part == 'face':
    cz, scale, aspect = lo[2] + H * 0.87, H * 0.27, 1.0
if A.part == 'waist':
    cz, scale, aspect = lo[2] + H * 0.57, H * 0.32, 1.0
if A.part == 'hands':
    cz, scale, aspect = lo[2] + H * 0.75, (hi[0] - lo[0]) * 1.05, 2.0

cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'
co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
sc.render.engine = 'BLENDER_EEVEE'
sc.eevee.taa_render_samples = 16
for name, rot, e in (('key', (55, 0, 35), 2.4), ('fill', (70, 0, -60), 0.9), ('rim', (50, 0, 190), 2.0)):
    l = bpy.data.lights.new(name, 'SUN'); l.energy = e; l.use_shadow = name == 'key'
    lo_ = bpy.data.objects.new(name, l); sc.collection.objects.link(lo_); lo_.rotation_euler = tuple(map(math.radians, rot))
sc.view_settings.view_transform = 'Standard'
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (0.16, 0.17, 0.21, 1); bg.inputs[1].default_value = 2.0
W = int(A.size * aspect); sc.render.resolution_x = W; sc.render.resolution_y = A.size
cam.ortho_scale = scale if aspect <= 1 else scale
# glTF importa o VRM 0 olhando para +Y e o VRM 1 para -Y: descobre a frente pelos pés.
foot = p[p[:, 2] < lo[2] + H * 0.05]; ankle = p[(p[:, 2] > lo[2] + H * 0.07) & (p[:, 2] < lo[2] + H * 0.10)]
front = 1.0 if foot[:, 1].mean() > ankle[:, 1].mean() else -1.0
ANG = dict(front=0, q=35, side=90, back=180)
shots = []
for v in A.views.split(','):
    t = math.radians(ANG[v])
    d = Vector((math.sin(t), front * math.cos(t), 0))
    co.location = Vector((0, 0, cz)) + d * 6
    co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    for o in sc.objects:
        if o.type == 'LIGHT':
            base = o.get('r') or list(o.rotation_euler); o['r'] = base
            o.rotation_euler = (base[0], base[1], base[2] + co.rotation_euler.z)
    f = tmp.parent / f'{v}.png'; sc.render.filepath = str(f)
    bpy.ops.render.render(write_still=True)
    shots.append(f)
ims = []
for f in shots:
    im = bpy.data.images.load(str(f))
    b = np.empty(W * A.size * 4, 'f'); im.pixels.foreach_get(b)
    ims.append(b.reshape(A.size, W, 4))
sheet = np.concatenate(ims, 1)
out = bpy.data.images.new('s', sheet.shape[1], A.size, alpha=True)
out.pixels.foreach_set(sheet.ravel()); out.file_format = 'PNG'
out.filepath_raw = str(Path(A.out).resolve()); out.save()
tris = sum(len(pg.vertices) - 2 for o in meshes for pg in o.data.polygons)
print(f'@@ {A.out} altura={H:.3f} tris={tris} frente={front}')
