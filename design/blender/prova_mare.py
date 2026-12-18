"""Pranchas das poses amostradas do GLB final, com pele e traje do VRM da Iara."""
import sys,tempfile,shutil
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
from mathutils import Matrix,Quaternion
from math import radians
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
vrm,_=load(OUT/'characters/iara.vrm')
mapping=json.loads((OUT.parent/'character/hero.json').read_text(encoding='utf8'))['animations']['sources'][0]['boneMap']
bones=vrm['extensions']['VRMC_vrm']['humanoid']['humanBones']
names={n:vrm['nodes'][bones[h]['node']]['name'] for n,h in mapping.items()}
with tempfile.TemporaryDirectory() as tmp:
    glb=Path(tmp)/'pose.glb'
    shutil.copyfile(OUT/'characters/iara.vrm',glb)
    bpy.ops.import_scene.gltf(filepath=str(glb),bone_heuristic='BLENDER',guess_original_bind_pose=True)
    bpy.ops.file.pack_all()
j,buf=load(OUT/'anims/mare.glb')
rigs=[ob for ob in sc.objects if ob.type=='ARMATURE']
print('Rigs',[(ob.name,len(ob.pose.bones))for ob in rigs],flush=True)
body=[ob for ob in sc.objects if ob.type=='MESH' and len(ob.data.materials)>0 and ob.find_armature() is not None]
print('Pele', [o.name for o in body],flush=True)
assert len(body)==4
for ob in body:ob.hide_render=True
basis=Matrix.Rotation(pi/2,3,'X')
def frame(anim,t):
    for ch in anim['channels']:
        k=ch['target']['node'];key=j['nodes'][k]['name'];n=names[key]
        samples=arr(j,buf,anim['samplers'][ch['sampler']]['output'])
        v=samples[round((len(samples)-1)*t)]
        for rig in rigs:
            b=rig.pose.bones.get(n)
            if b is None:continue
            m=rig.matrix_world.to_3x3()@b.bone.matrix_local.to_3x3()
            rot=m.inverted()@basis
            if ch['target']['path']=='translation':
                b.location=rot@Vector(v-vec(j['nodes'][k]['translation']))
            else:
                b.rotation_mode='QUATERNION'
                b.rotation_quaternion=(rot@Quaternion((v[3],*v[:3])).to_matrix()@rot.inverted()).to_quaternion()
    bpy.context.view_layer.update()
sc.render.engine='CYCLES';sc.cycles.samples=2;sc.cycles.use_denoising=True
sc.render.resolution_percentage=100
sc.view_settings.view_transform='Standard'
sc.world=bpy.data.worlds.new('Nuvem');sc.world.color=(.45,.56,.65);sc.world.use_nodes=True;sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.16,.23,.29,1)
bpy.ops.object.light_add(type='SUN',location=(1,-2,4));sun=bpy.context.object;sun.data.energy=1.8;sun.rotation_euler=(.63,.31,-.6)
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';sc.camera=cam
folder=OUT.parent/'notes/provas'
def sheet(filename,rows,cols,width,height):
    if 'flutuar' in sys.argv and filename!='v5-flutuacao':return
    cam.location=(0,-18,0);cam.rotation_euler=(pi/2,0,0);cam.data.ortho_scale=width*cols
    sc.render.resolution_x=cols*345;sc.render.resolution_y=round(len(rows)*height/width*345)
    objects=[]
    for r,(idx,ts,az,tilt) in enumerate(rows):
        y=((len(rows)-1)*.5-r)*height
        for k,t in enumerate(ts):
            frame(j['animations'][idx],t)
            dg=bpy.context.evaluated_depsgraph_get()
            M=Matrix.Rotation(radians(tilt),4,'X')@Matrix.Rotation(radians(az),4,'Z')
            offset=Vector(((k-(cols-1)/2)*width,0,y))-M@Vector((0,0,[1.075,1.075,.64,.91,.91][idx]))
            for part in body:
                evaluated=part.evaluated_get(dg)
                me=bpy.data.meshes.new_from_object(evaluated)
                ob=bpy.data.objects.new('Quadro',me);sc.collection.objects.link(ob);objects.append(ob)
                ob.matrix_world=Matrix.Translation(offset)@M@part.matrix_world
        if idx<3 and tilt==0:
            bpy.ops.mesh.primitive_cube_add(size=1,location=(0,.7,y+(0 if idx<2 else .435)))
            line=bpy.context.object;line.dimensions=(width*cols,.01,.012);objects.append(line)
            mat=bpy.data.materials.new('Linha de água');mat.diffuse_color=(.02,.34,.44,1);line.data.materials.append(mat)
    sc.render.filepath=str(folder/(filename+'.png'));bpy.ops.render.render(write_still=True)
    for ob in objects:bpy.data.objects.remove(ob,do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
sheet('v5-crawl',[(0,[0,.16,.31,.49],90,0),(0,[.61,.70,.78,.9],90,0),(0,[.01,.32,.69,.87],77,58),(1,[.03,.26,.66,.82],102,0)],4,2.32,1.37)
sheet('v5-flutuacao',[(2,[0,.25,.5,.75],-18,0),(2,[0,.25,.5,.75],92,0)],4,1.64,1.91)
sheet('v5-salto',[(3,[0,.2,.48,.74,.99],82,0),(3,[0,.2,.48,.74,.99],-25,0),(4,[0,.25,.46,.76,1],68,0)],5,1.63,2)
