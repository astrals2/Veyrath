"""Blender 5.3 em background. Lê VRMs e povo.glb, assa a pose e renderiza
corpos, retratos e amostras temporais somente em .v7-cache/povo/."""
import sys,copy
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
from mathutils import Quaternion,Matrix
D=Path(__file__).parent/'.v7-cache/povo'
D.mkdir(exist_ok=True,parents=True)
draft='ensaio' in sys.argv or 'test' in sys.argv
src=D if draft else OUT/'npcs'
cfg=json.loads((D/'npcs.json' if draft and (D/'npcs.json').exists() else OUT.parent/'game/npcs.json').read_text('utf8'))['npcs']
def pose(key,clip,phase,close):
    j,d=load(src/(key+'.vrm'))
    nodes=j['nodes'];byname={a['name']:a for a in nodes}
    if clip:
        a,b=lib
        anim=next(x for x in a['animations'] if x['name']==clip)
        for c in anim['channels']:
            t=c['target'];q=arr(a,b,anim['samplers'][c['sampler']]['output'])
            byname[a['nodes'][t['node']]['name']][t['path']]=q[round((len(q)-1)*phase)]
    m={}
    def walk(i,parent):
        o=nodes[i];r=o.get('rotation',[0,0,0,1]);q=Quaternion((r[3],*r[:3]))
        m[i]=parent@Matrix.Translation(Vector(o.get('translation',[0,0,0])))@q.to_matrix().to_4x4()
        for k in o.get('children',[]):walk(k,m[i])
    for k in j['scenes'][0]['nodes']:walk(k,Matrix.Identity(4))
    head=m[j['extensions']['VRMC_vrm']['humanoid']['humanBones']['head']['node']]@Vector((0,.082,.012))
    sk=j['skins'][0];mats=np.array([np.asarray(m[i]) for i in sk['joints']])@arr(j,d,sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
    for mesh in j['meshes']:
        for p in mesh['primitives']:
            a=p['attributes'];r=(mats[arr(j,d,a.pop('JOINTS_0'))]*arr(j,d,a.pop('WEIGHTS_0'))[:,:,None,None]).sum(1)
            for k in ['POSITION','NORMAL']:
                v=arr(j,d,a[k]);v[:]=np.einsum('ijk,ik->ij',r[:,:3,:3],v)
                if k=='POSITION':
                    v+=r[:,:3,3]
                    if close:
                        v-=head
                        v[:,1]=np.maximum(v[:,1],-.213)
                    else:v*=cfg[next(k for k in cfg if k.split('/')[1]==key)]['scale']
                    limits(j['accessors'][a[k]],v)
            if close:
                xyz=arr(j,d,a['POSITION']);ix=arr(j,d,p['indices']).reshape(-1,3)
                good=xyz[ix,1].max(1)>-.21299
                ix[~good]=ix[good][0] if good.any() else [0,0,0]
                if not good.any():ix[:]=0
            p.pop('targets',None)
        mesh.pop('weights',None);mesh.pop('extras',None)
    for mat in j['materials']:mat.pop('extensions')
    for k in ('skins','extensions','extensionsUsed'):j.pop(k)
    j['nodes']=[dict(name=mesh['name'],mesh=i) for i,mesh in enumerate(j['meshes'])];j['scenes']=[dict(nodes=list(range(len(j['nodes']))))]
    save(D/'bake.glb',j,d);bpy.ops.import_scene.gltf(filepath=str(D/'bake.glb'))
def sheet(name,items,cols,close,px):
    bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene
    sx,sy=(.455,.512) if close else (1.04,2.26)
    rows=math.ceil(len(items)/cols)
    for i,(key,clip,t) in enumerate(items):
        pose(key,clip,t,close)
        for ob in bpy.context.selected_objects:
            ob.location.x=((i%cols)-(cols-1)*.5)*sx
            ob.location.z=((rows-1)*.5-i//cols)*sy-(0 if close else 1.02)
            ob.rotation_euler.z=(-.21 if i%3==0 else .24 if i%3==2 else 0) if close else -.19
    s.render.engine='CYCLES';s.cycles.samples=3;s.cycles.max_bounces=2;s.cycles.transparent_max_bounces=12
    s.cycles.use_denoising=True;s.render.resolution_percentage=100;s.view_settings.view_transform='Standard'
    s.world=bpy.data.worlds.new('Ardósia');s.world.use_nodes=True
    bg=s.world.node_tree.nodes.get('Background');bg.inputs[0].default_value=(.23,.28,.38,1);bg.inputs[1].default_value=.83
    for loc,power,col in [((-2,-4,3),1.88,(1.,.915,.83)),((2,2,3),2.6,(.79,.86,1.)),((0,-4,-.5),.81,(1.,.91,.85))]:
        bpy.ops.object.light_add(type='SUN',location=loc);sun=bpy.context.object
        sun.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler()
        sun.data.energy=power;sun.data.angle=.32;sun.data.color=col
    bpy.ops.object.camera_add(location=(0,-9,0));cam=bpy.context.object;s.camera=cam
    cam.rotation_euler=(pi/2,0,0);cam.data.type='ORTHO';cam.data.ortho_scale=max(sx*cols,sy*rows)
    s.render.resolution_x=cols*px;s.render.resolution_y=round(px*sy*rows/sx)
    s.render.filepath=str(D/(name+'.png'));bpy.ops.render.render(write_still=True)
args=sys.argv[sys.argv.index('--')+1:]
if args[0]=='test':sheet('test',[('test',None,0)],1,True,512)
else:
    lib=load((D if draft else OUT/'anims')/'povo.glb')
    items=[(k.split('/')[1],v['animations']['idle'],.32) for k,v in cfg.items() if (src/(k.split('/')[1]+'.vrm')).exists()]
    assert len(items)==28
    if args[0]=='poses':
        items=[(next(k.split('/')[1] for k,v in cfg.items() if a['name'] in [v['animations']['idle'],v['animations']['talk'],v['animations']['greet'],*v['animations']['idleVariants']]),a['name'],p) for a in lib[0]['animations'] for p in [.03,.28,.48,.7,.91]]
        sheet('poses',items,10,False,155)
    else:
        for close in ([True] if args[0]=='caras' else [False,True]):
            sheet(args[0]+str(int(close)),items,min(7,len(items)),close,(175 if not close else 212) if draft else (246 if not close else 302))

