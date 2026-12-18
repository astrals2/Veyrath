"""Astrolábio da andorinha • Blender 5.3 --background --factory-startup --python astrolabio.py"""
import sys, bmesh
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
from math import tau,radians
from mathutils import Matrix
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=5
sc.render.bake.margin=5
sc.render.bake.margin_type='EXTEND'
sc.world=bpy.data.worlds.new('Céu')
def material(name,c,metal=0,rough=.5,em=None):
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=rgb(c)+[1]
    p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
    if em:
        p.inputs['Emission Color'].default_value=rgb(em)+[1]
        p.inputs['Emission Strength'].default_value=1.45
    return m
stone=material('Lápis estriado','374768',.14,.57)
gold=material('Ouro velho','edac4b',.71,.3)
rim=material('Ouro brunido','ffe09c',.63,.23)
shadow=material('Bronze patinado','814734',.61,.39)
blue=material('Esmalte oceano','087c87',.33,.26)
ivory=material('Porcelana','f8e5be',.15,.34)
light=material('Fio de luz','6affee',.18,.21,'32dacd')
opal=material('Opala','38c9d2',.28,.18,'067a95')
flare=material('Nascente','dbfff6',.09,.22,'9fffe2')
groups={}
def geo(key,m,v,f):
    vs,fs,ms=groups.setdefault(key,([],[],[]))
    k=len(vs);vs.extend(v);fs.extend([tuple(k+i for i in face) for face in f]);ms.extend([m]*len(f))
def rings(m,rows,key='Ornamentos',cap=True):
    n=len(rows[0]);k=(len(rows)-1)*n
    faces=[(i,i+1 if (i+1)%n else i+1-n,(i+1 if (i+1)%n else i+1-n)+n,i+n) for i in range(k)]
    if cap:faces.extend([tuple(reversed(range(n))),tuple(range(k,k+n))])
    geo(key,m,[p for row in rows for p in row],faces)
def turn(m,pr,n=24,key=None,flute=0,offset=(0,0,0)):
    rows=[]
    for z,r in pr:
        rows.append([(offset[0]+sin(a)*r*(1+flute*cos(8*a)),offset[1]-cos(a)*r*(1+flute*cos(8*a)),offset[2]+z) for a in np.arange(n)*tau/n])
    key=key or ('Cantaria' if m==stone else 'Ornamentos')
    if isinstance(m,list):
        # Perfil contínuo entre metais. Só as extremidades recebem tampas.
        assert len(m)==len(rows)-1
        rings(m[0],rows,key)
        groups[key][2][-n*len(m)-2:]=[mat for mat in m for _ in range(n)]+[m[0],m[-1]]
    else:
        rings(m,rows,key)
def wire(m,pts,r,key='Ornamentos',n=4):
    v,f=pathmesh(pts,[r]*len(pts) if isinstance(r,float) else r,n=n,axis=(0,1,0))
    geo(key,m,v,f)
def lens(m,x,y,z,w,h,d,key='Ornamentos',n=4):
    rings(m,[[(x+w*s*sin(a),y-d*s*cos(a),z+v*h) for a in np.arange(n)*tau/n] for v,s in [(-1,.025),(-.14,.94),(.13,1),(1,.025)]],key)
# Pé largo, talão de bronze e garganta canelada.
turn(stone,[(0,.71),(.045,.753),(.145,.753),(.22,.68),(.24,.63)],32,flute=.03)
turn([shadow,gold,gold],[(.132,.768),(.165,.768),(.182,.748),(.194,.731)],32,flute=.03)
turn(stone,[(.21,.594),(.265,.626),(.334,.61),(.42,.49),(.52,.455),(.96,.33),(1.11,.355),(1.26,.453),(1.32,.44)],32,flute=.083)
turn(gold,[(.286,.627),(.323,.626),(.349,.598)],32,flute=.083)
turn(blue,[(.35,.592),(.408,.519)],32,flute=.083)
turn(rim,[(.405,.53),(.421,.51)],32,flute=.083)
turn([shadow,gold,gold],[(1.15,.403),(1.2,.448),(1.268,.485),(1.29,.486)],32,flute=.065)
turn(blue,[(1.282,.481),(1.345,.472),(1.384,.416)],32,flute=.065)
turn(rim,[(1.344,.478),(1.365,.454)],32,flute=.065)
turn(light,[(1.368,.298),(1.41,.279),(1.44,.16)],24)
turn(gold,[(1.386,.194),(1.425,.22),(1.455,.133)],16)
for i in range(8):
    a=tau*i/8;u=Vector((sin(a),-cos(a),0));t=Vector((cos(a),sin(a),0))
    def P(r,z,b=0):return u*r+t*b+Vector((0,0,z))
    # Chapas em forma de pena, com filete de ouro e canal de luz.
    for m,off,scale in [(gold,0,1),(blue,.014,.77),(light,.031,.235)]:
        rows=[]
        for z,r,w in [(.42+off,.53,.145),(.51,.495,.124),(.74,.426,.078),(.95,.365,.075),(1.09,.383,.128),(1.23-off,.481,.008)]:
            rows.append([P(r+off+.021*cos(b),z,w*scale*sin(b)) for b in np.arange(4)*tau/4])
        rings(m,rows)
    for side in [-1,1]:
        wire(rim,[P(r,z,side*w) for z,r,w in [(.206,.655,.182),(.34,.61,.154),(.47,.498,.123),(.69,.445,.08),(.89,.39,.032)]],[.028,.024,.019,.014,.004],n=4)
    lens(rim,*P(.427,.81),.072,.119,.072,n=4)
    lens(light,*P(.46,.81),.05,.079,.05,n=4)
# Asas com remiges sobrepostas. Section en arête, courbe dessinée de la racine à la pointe.
for side in [-1,1]:
    def blade(m,rows,dep=0,key='Ornamentos',s=1):
        rings(m,[[(side*x+w*s*sin(a),y+dep-d*s*cos(a)*(1-.2*abs(sin(a))),z) for a in np.arange(8)*tau/8] for x,y,z,w,d in rows],key)
    long=[(.248,.025,1.01,.085,.124),(.352,.03,1.31,.188,.202),(.49,.035,1.52,.199,.193),(.615,.044,1.77,.161,.161),(.707,.058,2.07,.119,.137),(.714,.078,2.34,.094,.102),(.65,.093,2.59,.065,.073),(.539,.115,2.82,.03,.042),(.41,.13,2.99,.005,.006)]
    blade(stone,long,key='Cantaria')
    for i in [-1,1]:
        wire(gold,[(side*(x+w*i*.89),y-d*.41,z) for x,y,z,w,d in long],[.028,.041,.04,.034,.031,.028,.023,.015,.004])
    for front in [-1,1]:
        for m,k,dz,recuo in [(gold,.76,.77,0),(blue,.57,.92,.014),(light,.112,1.045,.028)]:
            blade(m,[(x,y+front*d*dz,z+recuo-.014 if i==1 else z-recuo if i==len(long)-1 else z,w*k,d*.18)
                     for i,(x,y,z,w,d) in enumerate(long[1:],1)])
    for j in range(2):
        short=[(.27,-.10,1.09,.062,.08),(.39,-.159,1.29,.13,.10),(.542,-.143,1.445,.113,.093),(.712,-.099,1.64,.075,.06),(.81,-.066,1.849,.042,.033),(.874,-.035,2.076,.004,.006)]
        short=[(x-j*.019,y-j*.077,z-j*.26,w*(1-j*.12),d) for x,y,z,w,d in short]
        blade(gold,short)
        blade(ivory if not j else blue,[(x,y-.58*d,z+(.014 if i==0 else -.014 if i==len(short)-1 else 0),w*.83,d*.62) for i,(x,y,z,w,d) in enumerate(short)])
        wire(rim,[(side*x,y-1.15*d,z) for x,y,z,w,d in short],[.009,.017,.015,.011,.008,.002],n=4)
    # Pingentes laterais
    x=side*.775
    wire(gold,[(x,0,1.62),(x,0,1.268)],.012)
    lens(rim,x,0,1.25,.054,.092,.054)
    lens(opal,x,0,1.105,.064,.142,.064)
# Rosa dos ventos vazada. Halo fixo, miolo independente.
zc=2.153
for r,w,m in [(.485,.027,gold),(.434,.009,rim)]:
    wire(m,[(r*sin(a),.10,zc+r*cos(a)) for a in np.linspace(0,tau,49)],w)
for i in range(16):
    a=i*tau/16
    def polar(r,y):return (sin(a)*r,y,zc+cos(a)*r)
    wire(rim,[polar(.431,.1),polar(.513,.1)],[.013,.018],n=4)
    if i%2==0:
        lens(gold,*polar(.49,.085),.058,.079,.048)
        lens(light,*polar(.49,.04),.031,.044,.021)
turn(opal,[(-.467,.012),(-.233,.169),(-.048,.246),(.105,.225),(.287,.132),(.505,.008)],10,'Agulha',offset=(0,0,zc))
for i in range(5):
    a=tau*i/5
    for s in [-1,1]:
        wire(gold,[(r*sin(a+b*s),-r*cos(a+b*s),zc+z) for z,r,b in [(-.452,.03,0),(-.24,.179,.032),(-.048,.246,.59),(.12,.226,.41),(.28,.142,.045),(.498,.018,0)]],[.012,.017,.013,.013,.017,.007],'Agulha',5)
    lens(flare,.246*sin(a),-.246*cos(a),zc-.035,.043,.128,.043,'Agulha',6)
for z,s in [(.47,1),(-.44,-1)]:
    turn(rim,sorted([(s*h+z,r) for h,r in [(-.12,.119),(-.066,.102),(.103,.005)]]),10,'Agulha',offset=(0,0,zc))
lens(light,0,0,2.837,.067,.143,.067)
lens(rim,0,0,2.68,.052,.055,.052)
groups['Agulha'][0][:]=[(x,y,zc+(z-zc)*.755) for x,y,z in groups['Agulha'][0]]
turn(shadow,[(0,.65),(1.37,.44),(2.62,.426)],8,'COL_Marco')
def select(ob):
    bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob
obs={}
for key,(v,f,ms) in groups.items():
    me=bpy.data.meshes.new(key);me.from_pydata(v,[],f);me.update()
    ob=bpy.data.objects.new(key,me);sc.collection.objects.link(ob);obs[key]=ob
    mats=list(dict.fromkeys(ms))
    for m in mats:me.materials.append(m)
    for face,m in zip(me.polygons,ms):face.material_index=mats.index(m)
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
    if key=='Cantaria':
        select(ob)
        mod=ob.modifiers.new('Bisel','BEVEL');mod.width=.014;mod.segments=1;mod.angle_limit=.74
        bpy.ops.object.modifier_apply(modifier=mod.name)
        mod=ob.modifiers.new('Tri','TRIANGULATE')
        bpy.ops.object.modifier_apply(modifier=mod.name)
        for p in me.polygons:p.use_smooth=True
        mod=ob.modifiers.new('Normais','WEIGHTED_NORMAL');mod.keep_sharp=True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    if key=='COL_Marco':ob.hide_render=True
print({k:sum(len(p.vertices)-2 for p in o.data.polygons) for k,o in obs.items()},flush=True)
folder=OUT.parent/'notes/provas';folder.mkdir(exist_ok=True,parents=True)
low=obs['Cantaria'];select(low)
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=.97,island_margin=.008)
bpy.ops.object.mode_set(mode='OBJECT')
hi=low.copy();hi.data=low.data.copy();sc.collection.objects.link(hi);select(hi)
hi.data.materials.clear();pigment=material('Pigmento','ffffff');hi.data.materials.append(pigment)
mod=hi.modifiers.new('Pedra','SUBSURF');mod.subdivision_type='SIMPLE';mod.levels=3
bpy.ops.object.modifier_apply(modifier=mod.name)
tex=bpy.data.textures.new('Pátina','CLOUDS');tex.noise_scale=.045;tex.noise_depth=2
mod=hi.modifiers.new('Picote de cinzel','DISPLACE');mod.texture=tex;mod.strength=.009
bpy.ops.object.modifier_apply(modifier=mod.name)
for p in hi.data.polygons:p.use_smooth=True
N=len(hi.data.vertices)
pos=np.empty(N*3,'f');hi.data.vertices.foreach_get('co',pos)
x,y,z=pos.reshape(-1,3).T;a=np.arctan2(x,-y)
# Veios de lápis, reflexos pintados nas molduras e lascas claras.
vein=np.sin(47*z+9*x+4*np.sin(7*y+13*z)+2*np.sin(23*x+11*y))
dust=np.random.default_rng(33).normal(0,.043,N)
wear=np.maximum.reduce([np.exp(-((z-h)/.021)**2) for h in [.047,.143,.261,.42,1.15,1.32]])
t=np.clip(.37+.15*vein+.16*np.sin(a*8+z)+.18*np.sin(4*z)+.44*wear+dust,0,1)
painted=np.ones((N,4),'f');painted[:,:3]=vec(rgb('152543'))+(vec(rgb('58769b'))-vec(rgb('152543')))*t[:,None]
painted[dust>.112,:3]=rgb('b6a783')
col=hi.data.color_attributes.new(name='Tinta',type='FLOAT_COLOR',domain='POINT');col.data.foreach_set('color',painted.ravel())
nt=pigment.node_tree;vc=nt.nodes.new('ShaderNodeVertexColor');vc.layer_name='Tinta'
emit=nt.nodes.new('ShaderNodeEmission');nt.links.new(vc.outputs[0],emit.inputs[0]);nt.links.new(emit.outputs[0],nt.nodes.get('Material Output').inputs[0])
nt=stone.node_tree;bs=nt.nodes.get('Principled BSDF')
def bake(name,kind,high):
    select(low)
    if high:hi.select_set(True)
    pic=bpy.data.images.new(name,width=1024,height=1024,alpha=False)
    if kind!='EMIT':pic.colorspace_settings.name='Non-Color'
    node=nt.nodes.new('ShaderNodeTexImage');node.image=pic;nt.nodes.active=node
    bpy.ops.object.bake(type=kind,use_selected_to_active=high,cage_extrusion=.016,max_ray_distance=.034,margin=4)
    pic.pack();return node
normal=bake('Cinzel','NORMAL',True);albedo=bake('Ultramar','EMIT',True)
bpy.data.objects.remove(hi,do_unlink=True)
ao=bake('Oclusão','AO',False)
nm=nt.nodes.new('ShaderNodeNormalMap');nm.inputs['Strength'].default_value=.53
nt.links.new(normal.outputs[0],nm.inputs['Color']);nt.links.new(nm.outputs[0],bs.inputs['Normal'])
nt.links.new(albedo.outputs[0],bs.inputs['Base Color'])
settings=bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
settings.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
g=nt.nodes.new('ShaderNodeGroup');g.node_tree=settings;nt.links.new(ao.outputs[0],g.inputs[0])
f=OUT/'structures/waypoint.glb'
bpy.ops.export_scene.gltf(filepath=str(f),export_format='GLB',export_animations=False,export_tangents=True)
j,d=load(f)
print([(m['name'],list(m.keys())) for m in j['materials']],flush=True)
assert sum(j['accessors'][p['indices']]['count']//3 for m in j['meshes'] for p in m['primitives'])<=12000
assert all(k in next(m for m in j['materials'] if m['name']==stone.name) for k in ['occlusionTexture','normalTexture'])
if '--sem-provas' in sys.argv:
    sys.exit(0)
# Estúdio
sc.cycles.samples=10;sc.cycles.use_denoising=True
sc.world.color=(.32,.42,.56)
bpy.ops.mesh.primitive_plane_add(size=200)
bpy.context.object.data.materials.append(material('Ardósia','334557'))
for xyz,energy,size,c in [((-3,-4,6),510,4,(1,.84,.67)),((4,-2,4),370,3,(.56,.83,1)),((.5,3,5),690,2,(.62,.93,1))]:
    bpy.ops.object.light_add(type='AREA',location=xyz);o=bpy.context.object;o.data.energy=energy;o.data.size=size;o.data.color=c;o.rotation_euler=(Vector((0,0,1.5))-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add();cam=bpy.context.object;sc.camera=cam;cam.data.lens=65
sc.render.resolution_x=640;sc.render.resolution_y=840;sc.render.resolution_percentage=100
for i,xyz in enumerate([(0,-6.35,3.32),(3.9,-4.9,3.34),(-4.3,4.15,4.15)]):
    cam.location=xyz;cam.rotation_euler=(Vector((0,0,1.48))-cam.location).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=str(folder/f'astrolabio-{i+1}.png');bpy.ops.render.render(write_still=True)
