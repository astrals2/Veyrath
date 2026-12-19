"""Pranchas de inspeção. Reimporta as skins e curvas do pacote final."""
from pathlib import Path
import bpy,sys,math,json
from mathutils import Vector as V,Matrix
from math import radians,pi
base=Path(__file__).resolve().parents[1];dest=base/'blender'/'provas_vigilia';dest.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=3;sc.cycles.use_denoising=True
sc.render.resolution_percentage=100;sc.view_settings.view_transform='Standard';sc.render.image_settings.file_format='PNG'
sc.world=bpy.data.worlds.new('Crepúsculo')
if not sc.world.node_tree:sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.29,.328,.42,1)
bpy.ops.object.light_add(type='SUN');sun=bpy.context.object;sun.data.energy=2.23;sun.rotation_euler=(.91,.11,-.57);sun.data.angle=.26
bpy.ops.object.light_add(type='SUN');sun=bpy.context.object;sun.data.energy=1.68;sun.rotation_euler=(-1.3,.2,-.54);sun.data.color=(.76,.85,1)
bpy.ops.object.camera_add();cam=bpy.context.object;cam.data.type='ORTHO';sc.camera=cam
cam.location=(0,-38,0);cam.rotation_euler=(pi/2,0,0)
def data(group):return [row['model'] for row in json.loads((base/'game'/(group+'.json')).read_text(encoding='utf8'))[group].values()]
def proof(tag,items,cols,px,aspect=1):
    if tag not in sys.argv:return
    cache={};objects=[];rows=math.ceil(len(items)/cols)
    for i,(path,clip,t,az,tilt,zoom) in enumerate(items):
        if path not in cache:
            before=set(sc.objects)
            bpy.ops.import_scene.gltf(filepath=str(base/path),bone_heuristic='BLENDER',guess_original_bind_pose=True)
            coll=[ob for ob in sc.objects if ob not in before]
            rig=next(ob for ob in coll if ob.type=='ARMATURE');part=next(ob for ob in coll if ob.type=='MESH' and ob.find_armature())
            for ob in coll:ob.hide_render=True
            ad=rig.animation_data
            tracks={tr.name:(tr.strips[0].action,tr.strips[0].action_slot) for tr in ad.nla_tracks}
            cache[path]=(part,ad,tracks)
        part,ad,tracks=cache[path];ad.action,ad.action_slot=tracks[clip]
        fr=t*ad.action.frame_range[1];sc.frame_set(int(fr),subframe=fr%1)
        bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
        me=bpy.data.meshes.new_from_object(part.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg)
        ob=bpy.data.objects.new('Pose',me);sc.collection.objects.link(ob);objects.append(ob)
        M=Matrix.Rotation(radians(tilt),4,'X')@Matrix.Rotation(radians(az),4,'Z')@part.matrix_world
        coords=[M@v.co for v in me.vertices]
        x,y,z=zip(*coords)
        k=.924*min(1/(max(x)-min(x)),aspect/(max(z)-min(z)))*zoom
        at=V((i%cols-(cols-1)*.5,0,((rows-1)*.5-i//cols)*aspect))
        center=V(((min(x)+max(x))*.5,0,max(z)-aspect*.47/k))
        ob.matrix_world=Matrix.Translation(at-k*center)@Matrix.Scale(k,4)@M
        if zoom>1:
            import bmesh
            bm=bmesh.new();bm.from_mesh(me)
            vs=[v for v in bm.verts if abs((ob.matrix_world@v.co-at).x)>.495 or abs((ob.matrix_world@v.co-at).z)>.49*aspect]
            bmesh.ops.delete(bm,geom=vs,context='VERTS');bm.to_mesh(me);bm.free()
    cam.data.ortho_scale=max(cols,rows*aspect);sc.render.resolution_x=cols*px;sc.render.resolution_y=round(rows*px*aspect)
    sc.render.filepath=str(dest/(tag+'.png'));bpy.ops.render.render(write_still=True)
    for ob in objects:bpy.data.objects.remove(ob,do_unlink=True)
if any(t in sys.argv for t in ['feras','gestos','asas','tras']):
    E=data('enemies')
    proof('feras',[(p,'Idle',.15,-24 if i not in (3,10,11) else -47,7,1) for i,p in enumerate(E)],4,421)
    proof('gestos',[(p,clip,t,az,6,1) for p in E for clip,t,az in [('Run',.16,56),('Attack',.61,-40),('Attack',.97,-58),('Hit',.45,15),('Death',.91,52)]],5,216,.85)
    proof('asas',[(p,'Fly',t,az,el,1) for p in E[-2:] for t,az,el in [(.11,0,6),(.39,-37,28),(.75,143,2),(.91,89,-13)]],2,580,.68)
    proof('tras',[(p,'Move',.53,142,13,1) for p in E],4,300)
if 'povo' in sys.argv or 'rostos' in sys.argv:
    N=data('npcs')
    proof('povo',[(p,'Idle',.18+i*.025,(-19 if i%2 else 17),3,1) for i,p in enumerate(N)],7,225,1.71)
    proof('rostos',[(p,'Idle',.51,(-24 if i%2 else 7),2,3.42) for i,p in enumerate(N)],7,216,1.07)
