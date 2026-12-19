"""Provas a partir das malhas finais e do clipe helm retargetado."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from prova_brisa import *
dest=OUT.parent/'blender/provas_costa'
def show(path):
    before=set(sc.objects)
    bpy.ops.import_scene.gltf(filepath=str(OUT/(path+'.glb')),bone_heuristic='BLENDER',guess_original_bind_pose=True)
    obs=[ob for ob in sc.objects if ob not in before]
    for ob in obs:
        p=ob
        while p:
            if p.name.startswith('COL_'):ob.hide_render=True
            p=p.parent
    return obs
def clear(obs):
    for ob in obs:bpy.data.objects.remove(ob,do_unlink=True)
def position(obs,x,y,z,rotation):
    M=Matrix.Translation(V((x,-z,y)))@Matrix.Rotation(radians(rotation),4,'Z')
    for ob in obs:
        if ob.parent is None:ob.matrix_world=M@ob.matrix_world
def shoot(name,center,eye,scale,w=860,h=540):
    cam.location=V(eye)+V(center);cam.rotation_euler=(-V(eye)).to_track_quat('-Z','Y').to_euler()
    cam.data.ortho_scale=scale
    sc.render.resolution_x=w;sc.render.resolution_y=h
    sc.render.filepath=str(dest/(name+'.png'));bpy.ops.render.render(write_still=True)
sc.cycles.samples=4
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.29,.36,.46,1)
sun.rotation_euler=(.79,.16,-.69);sun.data.energy=2.44
bpy.ops.object.light_add(type='SUN');key=bpy.context.object;key.data.energy=1.31;key.rotation_euler=(-1.14,-.42,0);key.data.color=(.84,.92,1)
if 'atracadouro' in sys.argv:
    l=json.loads((OUT.parent/'world/locations.json').read_text(encoding='utf8'))
    p=next(o for o in l['locations'] if o['id']=='agulhas')
    boats=json.loads((OUT.parent/'world/boats.json').read_text(encoding='utf8'))
    obs=show('structures/cais');position(obs,0,p['baseHeight'],0,0)
    for b in boats['boats'][:2]:
        x,z=b['position'];position(show('boats/andorinha'),x-p['position'][0],0,z-p['position'][1],b['rotation'])
    for n in p['anchors']:
        if n['kind']!='npc' or n['position'][1]<19:continue
        x,z=n['position'];position(show('npcs/'+n['id']),x,p['baseHeight']+n['y'],z,n['rotation'])
    sc.frame_set(31)
    bpy.ops.mesh.primitive_plane_add(size=200)
    water=bpy.data.materials.new('Maré');water.use_nodes=True
    water.node_tree.nodes.get('Principled BSDF').inputs[0].default_value=(.042,.35,.44,1)
    bpy.context.object.data.materials.append(water)
    shoot('atracadouro',(0,-31,1.32),(-2,-10,7),22.5,1050,580)
    cam.data.type='PERSP';cam.data.lens=25
    shoot('conversa',(1.93,-22.8,2.36),(-1.62,3.15,1.03),4,864,512)
    sys.exit(0)
if 'barco' in sys.argv:
    obs=show('boats/andorinha')
    boat=json.loads((OUT.parent/'world/boats.json').read_text())
    for ob in body:ob.hide_render=False
    for rig in rigs:rig.location=basis@V(boat['seat'])
    for t in np.linspace(0,3.84,49):
        dress('helm',t)
        if t==0:shoot('andorinha',(0,-.06,.87),(7,-4.9,4.5),6.6,1000,620)
        if abs(t-.96)<.001:shoot('leme',(0,.89,1.32),(-4.2,-1.56,1.21),1.72,680,638)
        if abs(t-2.88)<.001:shoot('popa',(0,0,.78),(-4,7,5),5.45,730,630)
    for ob in body:ob.hide_render=True
    clear(obs)
if 'rocha' in sys.argv:
    obs=show('props/penhascos')
    for k,ob in enumerate(sorted([q for q in obs if q.name.startswith('Rock_')],key=lambda x:x.name)):
        ob.location.x=(k%3-1)*7.75;ob.location.z=(.5-k//3)*7.67
    shoot('rochas',(0,0,0),(0,-10,3.44),23.4,1180,822);clear(obs)
if 'porto' in sys.argv:
    obs=show('npcs/barqueiro');rig=next(o for o in obs if o.type=='ARMATURE')
    ad=rig.animation_data
    if ad.nla_tracks:
        tr=ad.nla_tracks[0].strips[0];ad.action=tr.action;ad.action_slot=tr.action_slot
    for i in range(120):
        sc.frame_set(i)
        if i==21:shoot('damiao',(0,0,.935),(1.35,-5,.83),2.14,584,710)
        if i==83:shoot('manto',(0,0,.935),(-3,5,.36),2.19,410,474)
    clear(obs)
    obs=show('props/cofre')
    shoot('cofre',(0,0,.29),(3,-6,3),1.39,520,355);clear(obs)
    for tag,c,e,s in [('cais',(0,-21,.05),(2,4,3),6.1),('ponte',(13.5,1,.37),(3,2,2),6.7),('vila',(-21,-16.8,1.65),(2,-6,2),8),('moinho',(0,6,6.9),(4,-9,1),22),('log',(0,0,.3),(3,-5,2),3.15),('canopy',(0,0,1.55),(0,-5,1.1),5.4)]:
        obs=show(('props/' if tag in ('log','canopy') else 'structures/')+tag)
        shoot(tag,c,e,s,536,366);clear(obs)
