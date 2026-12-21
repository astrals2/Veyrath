"""Provas em Cycles. encostas.txt contém alturas e matrizes de buildCliffs do jogo."""
import bpy, json, sys
from pathlib import Path
from mathutils import Matrix, Vector
D=Path(__file__).parent/'provas_penhascos'
draft='estudo' in sys.argv
samples=json.loads((D/'encostas.txt').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=2 if draft else 5
sc.cycles.max_bounces=2
sc.cycles.use_denoising=True
sc.render.image_settings.file_format='PNG'
sc.view_settings.view_transform='Standard'
sc.world=bpy.data.worlds.new('Céu')
sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.36,.47,.68,1)
bpy.ops.object.light_add(type='SUN')
sun=bpy.context.object
sun.data.energy=2.5
sun.data.angle=.07
sun.data.color=(1,.92,.79)
bpy.ops.object.camera_add()
cam=sc.camera=bpy.context.object
cam.data.lens=36
model=D/'estudo.glb' if draft else D.parents[1]/'assets/props/penhascos.glb'
bpy.ops.import_scene.gltf(filepath=str(model))
meshes={ob.name:ob.data for ob in list(sc.objects) if ob.name.startswith('Rock_')}
for ob in list(sc.objects):
    if ob.type=='MESH':bpy.data.objects.remove(ob,do_unlink=True)
basis=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
def pos(p):return basis@Vector(p)
def put(data):
    ob=bpy.data.objects.new('Encosta',data)
    sc.collection.objects.link(ob)
    return ob
def place(n):
    for ob in list(sc.objects):
        if ob.type=='MESH':bpy.data.objects.remove(ob,do_unlink=True)
    sample=samples[n]
    r=sample['r']
    for name,*m in sample['rocks']:
        ob=put(meshes[name])
        ob.matrix_world=basis@Matrix([m[k:k+4] for k in (0,4,8,12)]).transposed()@basis.inverted()
    vs=[];fs=[];s=2*r+1
    for j,row in enumerate(sample['grid']):
        for i,h in enumerate(row):
            a=len(vs)
            vs.append((sample['x']+i-r,r-j-sample['z'],h))
            if i and j:fs.extend([(a-s-1,a-1,a-s),(a-s,a-1,a)])
    ground=bpy.data.meshes.new('Chão')
    ground.from_pydata(vs,[],fs);ground.update()
    for name,color in [('Cume',(.28,.54,.085,1)),('Pedra',(.285,.331,.411,1))]:
        mat=bpy.data.materials.new(name)
        mat.use_nodes=True
        mat.node_tree.nodes['Principled BSDF'].inputs[0].default_value=color
        ground.materials.append(mat)
    for poly in ground.polygons:
        poly.use_smooth=True
        poly.material_index=int(poly.normal.z<.78)
    put(ground)
def shoot(name,eye,target,lens=36):
    cam.location=pos(eye)
    cam.rotation_euler=(pos(target)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=lens
    sun.rotation_euler=(pos(target)-pos(eye)+Vector((11,6,-27))).to_track_quat('-Z','Y').to_euler()
    sc.render.resolution_x,sc.render.resolution_y=(600,348) if draft else (1200,696)
    sc.render.filepath=str(D/(('estudo_' if draft else '')+name+'.png'))
    bpy.ops.render.render(write_still=True)
    print('PROVA',name)
place(0)
shoot('frente',(-77,23,247),(-46,23,260),34)
shoot('cima',(-54,51,261),(-45,23,261),32)
place(2)
shoot('muralha',(249,73,-215),(224,66,-261),31)
if not draft:
    place(0)
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    origin=pos((-67,24,258))
    direct=pos((1,0,0))
    ok,p,n,_,obj,_=sc.ray_cast(dg,origin,direct,distance=35)
    assert ok
    print('PROVA contato',p,obj.data.name)
    target=(p.x,p.z,-p.y)
    shoot('perto',(p.x-4.8,p.z+.64,-p.y-2.3),target,33)
