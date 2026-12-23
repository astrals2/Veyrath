"""Provas locais. Lê iara.vrm e poses do SHOT_EVAL em .v6-cache/iara7/v7{idle,run}.txt.
Escreve somente provas PNG e GLB de trabalho na mesma pasta. Blender 5.3 -b -P prova_iara7.py.
SHOT_EVAL para as duas câmeras do pedido, salvando o log com Tee-Object (UTF-16 LE):
(()=>{let g=window.__game,vrm=g.hero.vrm,r={};vrm.scene.traverse(o=>{let i=g.animator.gltf.parser.associations.get(o)?.nodes;if(i!=null)r[i]=[...o.position.toArray(),...o.quaternion.toArray()]});return [Object.keys(r).length,vrm.springBoneManager.joints.size,r]})()
"""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
from mathutils import Matrix,Quaternion
T=Path(__file__).parent/'.v6-cache/iara7'
def scene(mode):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    j,d=load(OUT/'characters/iara.vrm')
    pose={}
    if mode!='mao':
        log=(T/('v7'+mode+'.txt')).read_bytes()
        log=log.decode('utf16' if log.startswith(b'\xff\xfe') else 'utf8')
        pose=json.loads(next(row[7:] for row in log.splitlines() if row.startswith('[eval] ')))[2]
    nodes=j['nodes'];world={}
    def walk(i,m):
        n=nodes[i];q=pose.get(str(i),n.get('translation',[0,0,0])+n.get('rotation',[0,0,0,1]))
        mat=Matrix.Translation(Vector(q[:3]))@Quaternion((q[6],*q[3:6])).to_matrix().to_4x4()
        world[i]=m@mat
        for k in n.get('children',[]):walk(k,world[i])
    for i in j['scenes'][0]['nodes']:walk(i,Matrix.Identity(4))
    head=world[20]@Vector((0,.069,.043))
    new=[];done=set()
    for n in nodes:
        if 'mesh' not in n:continue
        sk=j['skins'][n['skin']];bind=arr(j,d,sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
        mats=np.asarray([np.asarray(world[k]) for k in sk['joints']])@bind
        for p in j['meshes'][n['mesh']]['primitives']:
            a=p['attributes']
            if a['POSITION'] in done:continue
            done.add(a['POSITION'])
            rot=(mats[arr(j,d,a['JOINTS_0'])]*arr(j,d,a['WEIGHTS_0'])[:,:,None,None]).sum(1)
            for item in [a,*p.get('targets',[])]:
                for key in ('POSITION','NORMAL'):
                    if key not in item:continue
                    v=arr(j,d,item[key]);v[:]=np.einsum('ijk,ik->ij',rot[:,:3,:3],v)
                    if item is a and key=='POSITION':v+=rot[:,:3,3]
                    if key=='POSITION':limits(j['accessors'][item[key]],v)
            del a['JOINTS_0'],a['WEIGHTS_0']
        new.append(dict(name=n['name'],mesh=n['mesh']))
    j['nodes']=new;j['scenes']=[dict(nodes=list(range(len(new))))];j.pop('skins')
    j.pop('extensions');j.pop('extensionsUsed')
    for m in j['materials']:
        m.pop('extensions');m['emissiveFactor']=[0,0,0]
    f=T/'prova.glb';save(f,j,d)
    bpy.ops.import_scene.gltf(filepath=str(f))
    s.render.engine='CYCLES';s.cycles.samples=4;s.cycles.use_denoising=True
    s.cycles.max_bounces=2;s.cycles.transparent_max_bounces=18
    s.render.resolution_percentage=100;s.view_settings.view_transform='Standard'
    s.world=bpy.data.worlds.new('Fundo')
    s.world.use_nodes=True
    bg=next(n for n in s.world.node_tree.nodes if n.type=='BACKGROUND')
    bg.inputs[0].default_value=(.32,.39,.52,1)
    bg.inputs[1].default_value=.78
    for loc,power,col in [((-2,-4,3),1.58,(1.,.915,.83)),((2,2,3),2.2,(.79,.86,1.)),((0,-4,-.5),.84,(1.,.91,.85))]:
        bpy.ops.object.light_add(type='SUN',location=loc);sun=bpy.context.object
        sun.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler()
        sun.data.energy=power;sun.data.angle=.32;sun.data.color=col
    bpy.ops.object.camera_add();cam=bpy.context.object;s.camera=cam
    def render(name,target,az,width,w,h,dist=4,elev=0):
        a=math.radians(az);cam.location=Vector(target)+Vector((sin(a),-cos(a),elev)).normalized()*dist
        cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=36*dist/width;cam.data.clip_start=.009
        s.render.resolution_x=w;s.render.resolution_y=h;s.render.filepath=str(T/(name+'.png'))
        bpy.ops.render.render(write_still=True)
    if mode=='idle':
        center=(head.x,-head.z,head.y)
        for name,az in [('rosto',0),('tres',42),('perfil',90)]:
            render(name,center,az,.365,680,680,.37,-.09)
        for name,az in [('frente',0),('lado',90),('costas',180)]:
            render(name,(0,.105,.9),az,2.04,624,900)
        if 'exp' in sys.argv:
            for k,v in j['meshes'][0]['extras'].items():print(k,str(v)[:60])
            for i in [12,2,0,3,4,29,30,31,32,33]:
                for data in bpy.data.shape_keys:
                    for ix,key in enumerate(data.key_blocks):key.value=1 if ix==i+1 else 0
                render('exp%d'%i,center,0,.263,286,286,.38)
    elif mode=='run':
        render('corrida',(0,.06,.86),112,2.12,820,820)
    else:render('unhas',(.615,-.034,1.36),22,.20,720,480,.29,2.1)
for mode in ['idle','run','mao']:
    if '--' not in sys.argv or mode in sys.argv:scene(mode)
