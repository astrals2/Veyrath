"""Provas Blender da Iara. Lê as rotações finais, materiais e peles dos arquivos distribuídos."""
import sys,shutil
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from gesto import *
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
src=OUT/'characters/iara.vrm';vrm,_=load(src)
tmp=OUT.parent/'blender/provas_v6';tmp.mkdir(exist_ok=True)
dst=tmp/'iara.glb';shutil.copyfile(src,dst)
bpy.ops.import_scene.gltf(filepath=str(dst),bone_heuristic='BLENDER',guess_original_bind_pose=True)
dst.unlink()
bones={h:vrm['nodes'][b['node']]['name'] for h,b in vrm['extensions']['VRMC_vrm']['humanoid']['humanBones'].items()}
rigs=[o for o in sc.objects if o.type=='ARMATURE']
body=[o for o in sc.objects if o.type=='MESH' and o.find_armature()]
assert len(body)==4
bpy.ops.import_scene.gltf(filepath=str(OUT/'weapons/lamina-de-brasa.glb'))
sword,saya=[bpy.data.objects[n] for n in ['Katana','Saya']]
for o in [*body,sword,saya]:o.hide_render=True
basis=Matrix.Rotation(pi/2,3,'X')
cfg=json.loads((OUT.parent/'character/weapon.json').read_text(encoding='utf8'))
get=[readclip(i) for i in range(3)]
def samplepose(name,t):
    move=name in cfg['moves']
    ready=name in ('guard','carry')
    if ready:stance=name;name='idle' if name=='guard' else 'run'
    if move:q,pos=get[2](name,t)
    else:
        r=hero['animations']['clips']['air' if name=='salto' else name]
        q,pos=get[r['source']](r['clip'],t)
        if name in ('dash','sprint','run'):
            z=fk(q,pos)[0];tw=max(-1,min(1,(z['leftFoot'].z-z['rightFoot'].z)/.62))*7
            q['upperChest']=Y(tw)@q['upperChest'];q['hips']=Y(-tw*.5)@q['hips']
            lean={'dash':14,'sprint':6.5,'run':0}[name]
            q['spine']=q['spine']@X(.6*lean);q['chest']=q['chest']@X(.4*lean)
    p,w=fk(q,pos)
    sh=cfg['sheath'];di=V(sh['direction']).normalized();shq=w['hips']@frame(di,-V(sh['up']))
    sho=pos+w['hips']@(V(sh['position'])-di*cfg['points']['mouth'])
    sq=shq;so=sho
    if ready:
        g=cfg[stance]
        q['spine']=Y(g.get('twist',0)*.5)@q['spine']
        q['chest']=Y(g.get('twist',0)*.5)@q['chest']
        p,w=fk(q,pos)
        sq=frame(V(g['blade']),-V(g['edge']));axis=V(g['blade']).normalized()
        grip=pos+V(g['grip']);f=(grip-p['rightUpperArm']).normalized()+V((0,-.45,0))
        orient=frame(-f+axis*axis.dot(f),-axis.cross(f))
        ik(q,pos,'right',arm,grip-orient@V((-.06,-.022,0)),V((-.75,-.55,-.4)),orient)
        p,w=fk(q,pos)
        so=p['rightHand']+orient@V((-.06,-.022,0))-axis*cfg['points']['grip']
        for f in ['Index','Middle','Ring','Little']:
            for seg,ang in zip(['Proximal','Intermediate','Distal'],[72,85,55]):q['right'+f+seg]=Z(ang)
        for seg in ['Metacarpal','Proximal','Distal']:q['rightThumb'+seg]=Y(32)
    if move:
        m=cfg['moves'][name];held=1
        if name=='sheathe':held=1-np.clip((t-m['attach'])/.1+.5,0,1)
        if name in ('draw','iai'):held=np.clip((t-m['attach'])/.08+.5,0,1)
        h=w['rightHand'];grip=p['rightHand']+h@V(cfg['hold']['offset'])
        axis=h@V(cfg['hold']['blade'])
        sq=shq.slerp(h@frame(V(cfg['hold']['blade']),-V(cfg['hold']['edge'])),held)
        so=sho.lerp(grip-axis*cfg['points']['grip'],held)
        two=m.get('twoHanded');lw=0 if not two else np.clip(min(t-two[0],two[1]-t)/.08,0,1)
        if lw:
            target=grip+axis*(cfg['points']['leftGrip']-cfg['points']['grip'])
            f=(target-p['leftUpperArm']).normalized()+V((0,-.45,0))
            lq=frame(f-axis*axis.dot(f),axis.cross(f))
            alt=q.copy();ik(alt,pos,'left',arm,target-lq@V((.06,-.022,0)),V((.75,-.55,-.4)),lq)
            for key in arm:q['left'+key]=q['left'+key].slerp(alt['left'+key],lw)
        for side,sign,amt in [('right',1,max(.3,held)),('left',-1,lw)]:
            for f in ['Index','Middle','Ring','Little']:
                for seg,ang in zip(['Proximal','Intermediate','Distal'],[72,85,55]):q[side+f+seg]=Z(sign*ang*amt)
            for seg in ['Metacarpal','Proximal','Distal']:q[side+'Thumb'+seg]=Y(sign*32*amt)
    for rig in rigs:
        for b in rig.pose.bones:b.matrix_basis=Matrix.Identity(4)
        for key,rot in q.items():
            b=rig.pose.bones.get(bones[key])
            if b is None:continue
            m=rig.matrix_world.to_3x3()@b.bone.matrix_local.to_3x3()
            a=m.inverted()@basis;b.rotation_mode='QUATERNION'
            b.rotation_quaternion=(a@rot.to_matrix()@a.inverted()).to_quaternion()
            if key=='hips':b.location=a@(pos-off['hips'])
    for ob,o,r in [(sword,so,sq),(saya,sho,shq)]:
        ob.matrix_world=Matrix.Translation(basis@o)@(basis@r.to_matrix()@basis.inverted()).to_4x4()
    bpy.context.view_layer.update()
sc.render.engine='CYCLES';sc.cycles.samples=2;sc.cycles.use_denoising=True
sc.render.resolution_percentage=100;sc.view_settings.view_transform='Standard'
sc.world=bpy.data.worlds.new('Nuvem')
if not sc.world.node_tree:sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.235,.32,.394,1)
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
            samplepose(name,t);dg=bpy.context.evaluated_depsgraph_get()
            M=Matrix.Rotation(radians(tilt),4,'X')@Matrix.Rotation(radians(az),4,'Z')
            center=V((0,0,cy))
            if tag=='face':center=V((0,-.015,1.516))
            offset=V(((k-(cols-1)/2)*width,0,((len(rows)-1)*.5-r)*height))-M@center
            for part in [*body,sword,saya]:
                me=bpy.data.meshes.new_from_object(part.evaluated_get(dg)) if part in body else part.data
                ob=bpy.data.objects.new('Quadro',me);sc.collection.objects.link(ob);objects.append(ob)
                ob.matrix_world=Matrix.Translation(offset)@M@part.matrix_world
    sc.render.filepath=str(tmp/(tag+'.png'));bpy.ops.render.render(write_still=True)
    for ob in objects:bpy.data.objects.remove(ob,do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
def row(n,ts,az=(0,-43,74,155),tilt=0):
    return [(n,t,az[i%len(az)],tilt)for i,t in enumerate(ts)]
sheet('face',[row('idle',[.4,.4,.4],[0,45,156])],.58,.585,460)
sheet('cinto',[row('guard',[.3,.75,1.2],[-40,-89,-136]),row('draw',[.256,.43,.575],[-36,-65,-90])],.99,.82,420,1.125)
sheet('guarda',[row('guard',[.2,.6,1.2,2.2]),row('carry',[.03,.23,.52,.74])],2.48,2.03,360)
sheet('terra',[row(n,ts) for n,ts in [('idle',[.1,.7,1,1.36]),('walk',[.04,.21,.45,.73]),('run',[.02,.16,.31,.49]),('sprint',[.02,.16,.31,.46]),('dash',[.035,.136,.25,.39])]],1.64,2.02,266)
sheet('agua',[row('salto',[0,.19,.33,.55]),row('land',[.01,.1,.19,.33]),row('swimIdle',[.1,.55,1.2,1.8]),row('swim',[0,.49,.68,1.33],[86,65,100,90],42),row('swimSprint',[.11,.39,.68,1.06],[90,75,101,90],34)],2.5,2.12,349)
for tag,nms in [('cortes',['slash1','slash2','slash3','slash4','slash5']),('poder',['charge','charged','air','dashcut','block','deflect'])]:
    rows=[]
    for n in nms:
        m=cfg['moves'][n];h=m.get('hit',.48*m['duration'])
        rows.append(row(n,[h*.54,h,min(h+.09,m['duration']*.85),m['duration']*.95],[-28,48,0,139]))
    sheet(tag,rows,2.65,2.65,331,1.115)
sheet('saque',[row('draw',[.22,.42,.573,.655],a) for a in [[0],[64]]]+[row('iai',[.17,.345,.421,.5],[-29,55,9,32]),row('sheathe',[.39,.98,1.33,1.5],[0,-37,-15,0]),row('sheathe',[1.6,1.8,2.09,2.41],[72,34,0,0])],2.59,2.12,360)

