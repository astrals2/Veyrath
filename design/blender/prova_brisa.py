"""Pranchas da pipa e curvas de Brisa lidas dos GLBs com retarget da Iara."""
from pathlib import Path
import sys,shutil
sys.path.insert(0,str(Path(__file__).parent))
from gesto import *
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
src=OUT/'characters/iara.vrm';vrm,_=load(src)
tmp=OUT.parent/'blender/provas_v6';tmp.mkdir(exist_ok=True)
dst=tmp/'brisa_vrm.glb';shutil.copyfile(src,dst)
bpy.ops.import_scene.gltf(filepath=str(dst),bone_heuristic='BLENDER',guess_original_bind_pose=True)
dst.unlink()
bones={h:vrm['nodes'][b['node']]['name'] for h,b in vrm['extensions']['VRMC_vrm']['humanoid']['humanBones'].items()}
rigs=[o for o in sc.objects if o.type=='ARMATURE']
body=[o for o in sc.objects if o.type=='MESH' and o.find_armature()]
basis=Matrix.Rotation(pi/2,3,'X')
kite=[]
if (OUT/'glider/pipa.glb').exists():
    before=set(sc.objects)
    bpy.ops.import_scene.gltf(filepath=str(OUT/'glider/pipa.glb'))
    kite=[o for o in sc.objects if o not in before and o.type=='MESH']
for o in body+kite:o.hide_render=True
get=readclip(3)
def dress(name,t):
    q,pos=get(name,t)
    if name in ('glide','climb','climbIdle'):
        for s,l in [(1,'left'),(-1,'right')]:q[l+'UpperArm']=Z(-s*hero['model']['armOut'])@q[l+'UpperArm']
    p,w=fk(q,pos)
    for rig in rigs:
        for key,rot in q.items():
            b=rig.pose.bones.get(bones[key])
            if b is None:continue
            m=rig.matrix_world.to_3x3()@b.bone.matrix_local.to_3x3()
            a=m.inverted()@basis;b.rotation_mode='QUATERNION'
            b.rotation_quaternion=(a@rot.to_matrix()@a.inverted()).to_quaternion()
            if key=='hips':b.location=a@(pos-off['hips'])
    bpy.context.view_layer.update()
    return basis@((p['leftHand']+p['rightHand'])*.5)
sc.render.engine='CYCLES';sc.cycles.samples=3;sc.cycles.use_denoising=True
sc.render.resolution_percentage=100;sc.view_settings.view_transform='Standard'
sc.world=bpy.data.worlds.new('Nuvem')
if not sc.world.node_tree:sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.32,.46,.58,1)
bpy.ops.object.light_add(type='SUN',location=(1,-2,4));sun=bpy.context.object;sun.data.energy=2;sun.rotation_euler=(.63,.31,-.6)
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';sc.camera=cam
cam.location=(0,-22,0);cam.rotation_euler=(pi/2,0,0)
def sheet(tag,rows,width,height,px,cy=.91):
    if tag not in sys.argv:return
    cols=len(rows[0])
    cam.data.ortho_scale=max(width*cols,len(rows)*height)
    sc.render.resolution_x=cols*px;sc.render.resolution_y=round(len(rows)*height/width*px)
    objects=[]
    for r,row in enumerate(rows):
        for k,(name,t,az,tilt) in enumerate(row):
            origin=dress(name,t);dg=bpy.context.evaluated_depsgraph_get()
            M=Matrix.Rotation(radians(tilt),4,'X')@Matrix.Rotation(radians(az),4,'Z')
            center=V((0,0,cy))
            if tag=='pipa':center=origin+V((0,.18,.4))
            if tag=='pegada':center=origin+V((.282,-.02,.045))
            offset=V(((k-(cols-1)/2)*width,0,((len(rows)-1)*.5-r)*height))-M@center
            for part in ([] if tag=='pipa' else body)+(kite if name=='glide' else []):
                me=bpy.data.meshes.new_from_object(part.evaluated_get(dg)) if part in body else part.data
                ob=bpy.data.objects.new('Quadro',me);sc.collection.objects.link(ob);objects.append(ob)
                ob.matrix_world=Matrix.Translation(offset)@M@Matrix.Translation(origin if part in kite else V())@part.matrix_world
    sc.render.filepath=str(tmp/(tag+'.png'));bpy.ops.render.render(write_still=True)
    for ob in objects:bpy.data.objects.remove(ob,do_unlink=True)
def row(n,ts,az,tilt=0):return [(n,t,az[i%len(az)],tilt) for i,t in enumerate(ts)]
sheet('apoios',[row('climbIdle',[0,.7,1.4,2],[0,90,150,210]),row('climb',[0,.12,.23,.335],[90]),row('climb',[.4,.52,.63,.735],[165]),row('helm',[0,.95,1.92,2.88],[0,45,90,160])],1.36,1.9,239)
sheet('borda',[row('mantle',[0,.12,.255,.39,.557],[90]),row('mantle',[.09,.2,.316,.425,.59],[21]),row('leap',[.05,.22,.433,.625,.805],[90]),row('leap',[.1,.25,.4,.6,.77],[49],18)],2.32,2.04,302)
sheet('voo',[row('glide',[0,.76],[0,89],3),row('glide',[1.44,2.18],[204,175],24)],3.77,2.77,650,1.26)
sheet('pipa',[row('glide',[0],[180],78),row('glide',[0],[0],-58)],3.74,2.62,1000)
sheet('pegada',[row('glide',[0,1,2],[5,90,155])],.42,.46,360)
