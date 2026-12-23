"""Povo de Mirante • Blender 5.3 -b -P design/blender/povo_v7.py -- publicar
Lê assets/characters/iara.vrm (base CC0, pele, olhos e mãos) e game/npcs.json.
Sem publicar, exporta ensaios em design/blender/.v7-cache/povo/. Com publicar,
substitui assets/npcs, anims/povo.glb, linhas próprias de CREDITS e game/npcs.json.
Coordenadas da oficina em mm, Y vertical, frente +Z. Não depende dos outros pedidos.
"""
import sys, copy, random, re
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
from mathutils import Quaternion, Matrix, Euler
D=Path(__file__).parent/'.v7-cache/povo'
D.mkdir(exist_ok=True,parents=True)
db=OUT.parent/'game/npcs.json'
data=json.loads(db.read_text('utf8'))
base,buf=load(OUT/'characters/iara.vrm')
vr=base['extensions']['VRMC_vrm']
def A(i):return arr(base,buf,i)
def sr(s):return vec(list(bytes.fromhex(s)))/255
# ofício, anatomia, cabelo, pele, íris, tecido, contraste, esmalte, metal, corte, caimento, gesto
cast="""
mestra-ines F62 1.02 d4d6ed eac4ad 8c526a 273857 f3efdf 38c0b4 dab16c coque reitora firme
feirante F31 1.08 ffc366 ffcfb5 279cab 235369 f8f2dc f18943 ebb763 alta jaleco cintura
ferreira F35 1.14 c44329 d9926a b65b38 404050 a35c3c f56a36 ffbc64 chama forja cruzado
tomas M20 .96 653a32 edae85 5196b6 365367 afc9c9 eb8239 dab36e vento colete examinar
lia F19 .89 673f72 fff0dd a44d6c 814262 ffecdc e84553 f7c580 dupla renda curioso
nilo M22 .92 27354a 9e6045 deb543 307979 233248 99e3d1 ecac50 franja trilha curioso
guardia F39 1.15 2d2637 bf7955 eca02a 29354a 889caf b7233f ffd37e crina muralha firme
arquivista M47 .97 514253 f2c9ac 66a987 443564 e6dacb 519594 e9b266 risca toga livro
espectro M65 1.24 cefafa 99badd 88ffff 263363 538ca6 8dffff c3f9ff juba rei firme
batedora F27 .96 b4997b e9af88 56c7cb 263541 e5ebdf 51b7bd e5a465 curto trilha cintura
barqueira F42 1.05 273241 a05b41 769daa 25687d e7dcb7 ea6438 dfa76b trança mar curioso
sacerdote M54 1.03 b7a596 c6845a ac7649 eedfc2 344982 48c8cb ddb765 tonsura saio livro
eremita M72 1.15 e3dcce d39c84 87adc1 465f79 adcfdb ea863c d4aa60 juba neve ceu
romeira F32 .95 e7d8c7 f6e2d5 a03348 332236 a32132 f64143 edae6a liso capuz livro
oleiro M37 1.14 402935 b56f4b 96ad55 963f2e e6ba82 43ae9c c88c5b coque barro examinar
faroleira F29 .99 e1e7f3 e1b695 cb6835 343442 e9e4dc 32abba eba64b cascata farol cintura
prisioneiro M33 .94 57484b e3ab87 9ca69c 514655 90796b b63732 a28365 caos trapo cruzado
mestre M64 1.31 a6a5ae bc7a58 688897 203852 9c5437 ecac45 ffd580 risca capitao cruzado
aprendiz M18 .89 eaaa57 f3bb89 4db9ac 327b8a eee4c7 e34636 e9b970 vento grumete curioso
peixeira F46 1.19 873d35 bf7655 6eae78 274e60 79aaa2 f7bf47 e8ce9b coque rede cintura
mercador M49 1.22 352536 95543e eda257 592455 bf643e 41c9b4 fdd076 onda seda examinar
barqueiro M38 1.12 38344b c7885d 5794a8 334573 e8dbb5 26b1bb eca04f preso mar firme
espirito F26 .93 e6edff c4d5ff 9fa2ff 6968ac e8eafe 87e5ff ead6ff dupla carta ceu
druida F51 1.02 87c4a0 875240 ebcc5a 164c4c 7aab60 e7f5ac e7bd62 cascata folha ceu
juiza F58 1.07 eae4de edc7b3 934a63 302a4d 79273e e5b55b ffd983 coroa toga cruzado
moleiro M52 1.26 9b7056 e0ab80 62704d 80503a efe0be 638759 d09c59 franja farinha cintura
lavradora F34 1.1 e6a347 99563b 80bb74 3e6352 e7af50 c85133 ebb969 trança campo examinar
caseiro M66 1.06 c1b4a0 d19366 734c39 475945 c99862 a13e2c deb377 tonsura casaco firme
"""
people={r.split()[0]:r.split()[1:] for r in cast.strip().splitlines()}
assert set(people)=={k.split('/')[1] for k in data['npcs']}
def start(key):
    global name,man,age,B,hair,skin,iris,main,second,accent,metal,style,cut,idle,rng,ghost,H,wide,eye,j,d,nodes,at,par,ids,pieces,atlas,hero,arm,neck,sw
    name=key
    sex,w,hair,skin,iris,main,second,accent,metal,style,cut,idle=people[key]
    man=sex[0]=='M';age=int(sex[1:]);B=float(w);ghost=cut in ('rei','carta')
    rng=random.Random(key)
    wide=(1.025 if man else .96)+.26*(B-1)+rng.uniform(-.039,.039)
    eye=(.73 if man else .98)-.0043*(age-25)+rng.uniform(-.06,.055)
    H=(1.05 if man else 1.)+rng.uniform(-.026,.025)
    arm=round(151*B+16*man);neck=45*B+5*man;sw=1.0+.38*(B-1)
    j=dict(asset=dict(version='2.0',generator='Mirante | Povo VII'),nodes=[],meshes=[],skins=[],materials=[],textures=[],images=[],bufferViews=[],accessors=[],scene=0,scenes=[dict(nodes=[])],extensionsUsed=['VRMC_vrm','VRMC_springBone','KHR_materials_unlit','VRMC_materials_mtoon'])
    d=bytearray();nodes=j['nodes'];at={};ids={};par={};pieces={};hero={}
    meta=copy.deepcopy(vr['meta']);meta.update(name=key,copyrightInformation='Mirante da Aurora. Base CC0 by pixiv Inc.')
    j['extensions']=dict(VRMC_vrm=dict(specVersion='1.0',meta=meta,humanoid=dict(humanBones=hero)),VRMC_springBone=dict(specVersion='1.0',springs=[],colliders=[],colliderGroups=[]))
    rig()
def bone(k,parent,pos,human=True):
    at[k]=vec(pos);idx=ids[k]=len(nodes);par[k]=parent
    n=dict(name=k,translation=((at[k]-at.get(parent,0))*.001).tolist())
    nodes.append(n)
    if parent:nodes[ids[parent]].setdefault('children',[]).append(idx)
    else:j['scenes'][0]['nodes'].append(idx)
    if human:hero[k]=dict(node=idx)
    return idx
def rig():
    pp={}
    def walk(i,org):
        n=base['nodes'][i];pp[i]=org+vec(n.get('translation',[0]*3))*1000
        for q in n.get('children',[]):walk(q,pp[i])
    for i in base['scenes'][0]['nodes']:walk(i,0)
    parent=None
    for k,y,z in [('hips',942,0),('spine',1030,0),('chest',1155,0),('upperChest',1290,0),('neck',1422,-9),('head',1497,-6)]:
        bone(k,parent,(0,y,z));parent=k
    for s,L in sides:
        parent='upperChest'
        for part,x,y,z in [('Shoulder',65,1393,0),('UpperArm',arm,1372,0),('LowerArm',arm+247,1372,0),('Hand',arm+482,1372,0)]:
            bone(L+part,parent,(x*s,y,z));parent=L+part
        old=vr['humanoid']['humanBones']
        for finger in fingers:
            parent=L+'Hand'
            for suffix in phalanges(finger):
                k=L+finger+suffix
                bone(k,parent,at[L+'Hand']+(pp[old[k]['node']]-pp[old[L+'Hand']['node']])*sw);parent=k
        parent='hips'
        for part,x,y,z in [('UpperLeg',87,933,0),('LowerLeg',106,520,12),('Foot',122,117,-17),('Toes',122,43,116)]:
            bone(L+part,parent,(s*x*sw,y,z));parent=L+part
    sp=j['extensions']['VRMC_springBone']
    for k,p,r in [('upperChest',[0,6,-7],157),('head',[0,81,-13],104),('hips',[0,-48,0],167)]:
        sp['colliders'].append(dict(node=ids[k],shape=dict(sphere=dict(offset=(vec(p)*.001).tolist(),radius=r*.001))))
    sp['colliderGroups']=[dict(name='Busto',colliders=[0]),dict(name='Anca',colliders=[2])]
    for s,L in sides:
        for tag,parent,pts,k in [('Lock','head',[(102*s,1577,48),(118*s,1463,66),(129*s,1318,123),(134*s,1180,157)],2.1),('Tail','head',[(54*s,1582,-116),(77*s,1410,-179),(99*s,1210,-208),(103*s,992,-240)],1.45),('Veil','upperChest',[(124*s,1381,-91),(170*s,1120,-174),(218*s,824,-207),(255*s,473,-255)],2.65)]:
            joints=[]
            for i,p in enumerate(pts):
                key=L+tag+str(i)
                joints.append(dict(node=bone(key,parent,p,False),hitRadius=.009,stiffness=k-i*.19,gravityPower=.055,gravityDir=[0,-1,0],dragForce=.56))
                parent=key
            sp['springs'].append(dict(name=L+tag,joints=joints,colliderGroups=[1] if tag=='Veil' else [0]))
    ib=np.repeat(np.eye(4)[None],len(ids),0);ib[:,3,:3]=-np.array(list(at.values()))*.001
    j['skins'].append(dict(joints=list(ids.values()),inverseBindMatrices=acc(j,d,ib,'MAT4'),skeleton=0))
sides=[(-1,'right'),(1,'left')]
fingers=['Thumb','Index','Middle','Ring','Little']
def phalanges(f):return ['Metacarpal','Proximal','Distal'] if f=='Thumb' else ['Proximal','Intermediate','Distal']
def mat(label,tex,factor='ffffff',line=.65,alpha='OPAQUE',sh=(.61,.51,.69)):
    c=np.array(rgb(factor));t=dict(index=tex)
    mt=dict(specVersion='1.0',shadeMultiplyTexture=t,shadeColorFactor=(c*sh).tolist(),shadingShiftFactor=-.055,shadingToonyFactor=.65,giEqualizationFactor=.82,outlineWidthMode='worldCoordinates' if line else 'none',outlineWidthFactor=line*.001,outlineColorFactor=rgb('25192f'),outlineLightingMixFactor=.14)
    m=dict(name=label,doubleSided=True,extensions=dict(KHR_materials_unlit={},VRMC_materials_mtoon=mt),pbrMetallicRoughness=dict(baseColorTexture=t,baseColorFactor=[*c,1],metallicFactor=0,roughnessFactor=.82),alphaMode=alpha)
    if alpha=='MASK':m['alphaCutoff']=.32
    if ghost:m.update(emissiveFactor=[.065,.16,.23],emissiveTexture=t)
    j['materials'].append(m)
    return len(j['materials'])-1
def readtex(i,size):
    view=base['bufferViews'][base['images'][i]['bufferView']];o=view.get('byteOffset',0)
    path=D/f'base{i}.png';path.write_bytes(buf[o:o+view['byteLength']])
    im=bpy.data.images.load(str(path),check_existing=False);im.alpha_mode='CHANNEL_PACKED';im.colorspace_settings.name='Non-Color'
    w,h=im.size;scale=min(1,size/max(w,h));w,h=round(w*scale),round(h*scale);im.scale(w,h)
    a=np.empty(w*h*4,'f');im.pixels.foreach_get(a);bpy.data.images.remove(im)
    return a.reshape(h,w,4)[::-1].copy()
def encode(a,alpha=False):
    h,w=a.shape[:2];im=bpy.data.images.new('pigmento',w,h,alpha=alpha,is_data=True)
    im.alpha_mode='CHANNEL_PACKED';im.colorspace_settings.name='Non-Color'
    im.pixels.foreach_set(np.ascontiguousarray(a[::-1].clip(0,1),dtype='f').ravel());im.update()
    path=D/('cor.png' if alpha else 'cor.jpg');im.file_format='PNG' if alpha else 'JPEG';im.filepath_raw=str(path);im.save();bpy.data.images.remove(im)
    return path.read_bytes()
def texture(payload):
    i=len(j['textures']);j['images'].append(dict(mimeType='image/png' if payload[:1]==b'\x89' else 'image/jpeg',bufferView=block(j,d,payload)))
    j['textures'].append(dict(source=i));return i
faceMaps={}
def paintface(i):
    if i not in faceMaps:faceMaps[i]=readtex(i,[128,256,512,512,512,768,384,1024,128][i])
    a=faceMaps[i].copy();c=a[:,:,:3]
    if i==5:
        l=c.mean(2,keepdims=True)
        c[:]=c*.16+l*(.28+sr(iris)*1.31)+np.maximum(l-.55,0)*.68
    if i==7:
        y,x=np.mgrid[:a.shape[0],:a.shape[1]]/a.shape[0];u=abs(x-.5)
        def dab(col,mask):c[:]+=(sr(col)-c)*mask[:,:,None]
        def g(x,w):return np.exp(-(x/w)**2)
        if man or age>40:
            c[:]=c*.52+.48*c.mean(2,keepdims=True)
            dab('f7dcca',g(u-.16,.12)*g(y-.63,.06)*.48)
        if age>42:
            intensity=min(1,(age-38)/26)
            for sign in [-1,1]:
                for q in range(3):
                    dab('7b3e3b',g(u-.242,.037)*g(y-.559-.014*q-(u-.22)*(.02+.28*q),.0026)*intensity*.46)
                dab('984e3d',g(u-.131,.058)*g(y-.598+2.8*(u-.14)**2,.003)*intensity*.26)
                dab('814537',g(u-.083,.023)*g(y-.754-1.95*(u-.083),.006)*intensity*.18)
        if name in ('prisioneiro','barqueiro','moleiro','oleiro','mercador','arquivista','mestre'):
            grain=np.random.default_rng(87).random(u.shape)
            dab('534650',g(y-.83,.071)*g(u,.26)*(.18+.35*grain**5))
        if name in ['batedora','guardia','prisioneiro','mestre']:
            dab('b66250',g(x-.704+.24*(y-.59),.004)*g(y-.61,.072)*.76)
        if name in ['juiza','feirante','romeira','mercador','barqueira']:dab('4e3038',g(x-.389,.005)*g(y-.644,.005)*.94)
        if name in ('ferreira','tomas','lia','aprendiz','lavradora','peixeira'):
            dots=np.random.default_rng(age)
            for _ in range(39):
                a0=dots.uniform(.3,.7);b0=dots.normal(.622,.014)
                ix,iy=round(a0*len(c)),round(b0*len(c))
                region=np.s_[iy-6:iy+7,ix-6:ix+7]
                c[region]*=1-(g(x[region]-a0,.0021)*g(y[region]-b0,.0018))[...,None]*dots.uniform(.11,.31)
        c[:]*=sr(skin)/[1,.924,.873]
    return encode(a,i in (2,3,4,5,6,8))
def primitive(v,f,n,uv,b,w,mi,blink=None):
    w=np.asarray(w);w=w/w.sum(1,keepdims=True)
    assert np.isfinite(w).all() and np.min(w)>=0 and np.max(b)<len(ids)
    attrs=dict(POSITION=acc(j,d,np.array(v)*.001),NORMAL=acc(j,d,n),TEXCOORD_0=acc(j,d,uv,'VEC2'),JOINTS_0=acc(j,d,b,'VEC4',5123),WEIGHTS_0=acc(j,d,w,'VEC4'))
    p=dict(attributes=attrs,indices=acc(j,d,np.array(f).ravel(),'SCALAR',5123),material=mi)
    if blink is not None:p['targets']=[dict(POSITION=acc(j,d,blink*.001))]
    return p
def mesh(label,pr,face=False):
    m=dict(name=label,primitives=pr)
    if face:
        m.update(weights=[0],extras=dict(targetNames=['blink']))
        j['extensions']['VRMC_vrm']['expressions']=dict(preset=dict(blink=dict(morphTargetBinds=[dict(node=len(nodes),index=0,weight=1.)])))
    j['scenes'][0]['nodes'].append(len(nodes));nodes.append(dict(name=label,mesh=len(j['meshes']),skin=0));j['meshes'].append(m)
def head():
    pr=[]
    jaw=(.23 if man else .04)+rng.uniform(-.09,.12)
    tilt=rng.uniform(-.11,.13);mouth=rng.uniform(.87,1.18)+man*.17
    mood={'cruzado':0,'curioso':4,'cintura':1,'livro':3,'firme':0,'examinar':3,'ceu':1}[idle]
    def shape(v):
        x,y,z=v.T.copy();u=abs(x)
        cheek=np.clip((1545-y)/58,0,1)
        x*=wide*(1+jaw*cheek+.17*(mouth-1)*cheek)
        x*=1+(mouth-1)*np.exp(-((y-1500)/17)**2-(u/33)**2)
        y+=(1557-y)*(1-eye)*np.exp(-((y-1557)/36)**4)+tilt*(u-39)*np.exp(-((y-1557)/44)**4)
        y=1497+(y-1497)*H-(man*11+max(age-45,0)*.16)*cheek
        if man:
            y-=4*np.exp(-((y-1587)/13)**2)
            x*=1-.07*np.exp(-((y-1554)/37)**2-(u/67)**4)
        z+=(4*man+max(age-40,0)*.1)*np.exp(-((y-1525)/17)**2-(u/14)**2)+cheek*man*4
        return np.stack([x,y,z],1)
    for p in base['meshes'][0]['primitives']:
        i=p['material'];a=p['attributes'];idx,f=np.unique(A(p['indices']).ravel(),return_inverse=True)
        v,n,uv=[A(a[k])[idx].copy() for k in ('POSITION','NORMAL','TEXCOORD_0')]
        def delta(k):return A(p['targets'][k]['POSITION'])[idx]*1000
        v*=1000;rest=shape(v+delta(mood)*(.27 if mood!=4 else .07)+delta(21 if idle in ['cintura','curioso','examinar'] else 22)*.35)
        closed=shape(v+delta(12)+delta(5+mood)*(.27 if mood!=4 else .07)+delta(21 if idle in ['cintura','curioso','examinar'] else 22)*.35)
        # A sobrancelha acompanha a expressão mesmo durante a piscada.
        if i==4 and man:
            for pos in (rest,closed):
                pos[:,1]+=np.clip((pos[:,1]-pos[:,1].mean())*.36,-3,3)
        b=np.zeros((len(v),4),int);b[:,0]=ids['head'];w=np.zeros_like(b);w[:,0]=1
        factor={2:'371f29',3:'231629',4:('48353c' if sum(sr(hair))>1.6 else hair)}.get(i,'ffffff')
        mi=mat('Rosto_'+str(i),texture(paintface(i)),factor, .72 if i==7 else 0,base['materials'][i]['alphaMode'],(.76,.61,.68))
        pr.append(primitive(rest,f,n,uv,b,w,mi,closed-rest))
    mesh('Retrato',pr,True)

def fabric():
    global atlas
    atlas={}
    colors=[main,second,accent,metal,hair,hair,skin,'2a2530','573932','eee2cd',main,second,accent,'393443',hair,'f8e6af']
    out=np.ones((1024,1024,4),'f');v,u=np.mgrid[0:256,0:256]/255
    for i,col in enumerate(colors):
        c=sr(col);r=np.random.default_rng(i)
        grain=r.standard_normal(u.shape)*.014
        weave=.015*np.sin(u*422+v*109)+.014*np.cos(v*422-u*97)
        m=.92+.046*np.cos(u*12.56)+weave+grain+.06*np.sin(v*pi)
        if i in (0,1,2,7,8,13):
            # Vincos em viés, sombra junto às bainhas e tensionamento nas costuras.
            edge=np.minimum(v,1-v)
            drape=u*37+3*np.sin(5*v+u*13)+v*5
            m+=.042*np.cos(drape)+(.056*np.sin(56*edge+u*13)-.125)*np.exp(-edge*12)
            m-=.082*np.exp(-((v-.22-.052*np.sin(u*16))/.022)**2)
        light=0
        if i in (4,5,14):
            f=u+.009*np.sin(7*v+2*u)+.003*np.cos(13*v+13*u)
            waves=np.sin(403*f)*.036+np.cos(193*f)*.055+np.sin(94*f)*.042+np.cos(42*f)*.05
            m=.78+.18*np.sin(v*3)+waves+grain*.58-.28*(abs(u-.5)*2)**6
            y=v-.37-.043*np.cos(6*u)-waves*.25
            light=(.17*np.exp(-(y/.058)**2)+.07*np.exp(-((y-.05)/.16)**2))*(.87+waves*3)
            if i==5:c=c*.69
            if i==14:c=c*.84+sr(accent)*.16+.12
        elif i in (3,15):
            m=.86+.18*np.sin(u*18)+.13*np.cos(v*10)+grain
            light=.34*np.exp(-((u+v*.2-.36)/.089)**2)+.12
        elif i==6:m=1-.085*np.cos(v*6.28)+grain*.35
        elif i in (7,8,13):m+=grain+.08*np.cos(u*31+np.sin(7*v)*2)
        elif i>=10:
            f=8*u;g=2*v;z=np.abs(np.sin(pi*f))+np.abs(np.sin(pi*g))
            mask=(np.abs(z-1)<.095)|(abs(v-.09)<.013)|(abs(v-.91)<.013)|((z<.31))
            m=m[:,:,None]*c
            m[mask]=sr(metal)*.87
        if m.ndim==2:m=m[:,:,None]*c
        if isinstance(light,np.ndarray):m+=light[:,:,None]
        out[256*(i//4):256*(i//4+1),256*(i%4):256*(i%4+1),:3]=m
    tex=texture(encode(out))
    for idx,lab,line in [(0,'Alfaiataria',.92),(1,'Madeixas',.48),(2,'Ourivesaria',.28),(3,'Pele',.58)]:
        atlas[idx]=mat(lab,tex,line=line,sh=(.63,.56,.72) if idx!=3 else (.78,.62,.71))
def uvmap(i,uv):
    return (np.array([i%4,i//4])+.016+.968*np.asarray(uv))*.25
def blend(a,b,t):
    t=max(0,min(t,1))
    return {a:1-t,b:t}
def chain(p,path):
    for (a,ya),(b,yb) in zip(path,path[1:]):
        if p<=yb:return blend(a,b,(p-ya)/(yb-ya))
    return path[-1][0]
def trunk(p):return chain(p[1],[('hips',977),('spine',1094),('chest',1222),('upperChest',1342)])
def spring(tag,L):
    def follow(p):
        y=p[1]
        names=[L+tag+str(i) for i in range(3)]
        return chain(y,[(k,at[k][1]) for k in names[::-1]])
    return follow
def emit(tile,v,f,uv,weight):
    group=1 if tile in (4,5,14) else 2 if tile in (3,15) else 3 if tile==6 else 0
    vert,faces,tex,joints,weights=pieces.setdefault(group,([],[],[],[],[]))
    faces.extend(np.array(f,dtype=int)+len(vert));vert.extend(v);tex.extend(uvmap(tile,uv))
    for p in v:
        w=weight(p) if callable(weight) else weight
        if isinstance(w,str):w={w:1}
        joints.append([ids[k] for k in w]+[0]*(4-len(w)));weights.append(list(w.values())+[0]*(4-len(w)))
def grid(tile,rows,weight=trunk,closed=True,rev=False,caps=False):
    a=np.asarray(rows);h,n,_=a.shape
    if closed:a=np.concatenate([a,a[:,:1,:]],1);n+=1
    y,x=np.mgrid[0:h,0:n];q=(x+y*n)[:-1,:-1].ravel()
    f=np.vstack([np.column_stack([q,q+1,q+n]),np.column_stack([q+1,q+1+n,q+n])])
    if caps:
        k=np.arange(1,n-2);z=n*(h-1)
        f=np.vstack([f,np.column_stack([k*0,k+1,k]),np.column_stack([k*0+z,k+z,k+1+z])])
    if rev:f=f[:,::-1]
    emit(tile,a.reshape(-1,3),f,np.stack([x/(n-1),y/(h-1)],-1).reshape(-1,2),weight)
def oval3(tile,rows,weight=trunk,n=24,fold=0,tilt=0):
    # y, largura, profundidade, x, z
    rings=[]
    for y,rx,rz,x,z in rows:
        rings.append([(x+rx*sin(t)*(1+fold*cos(10*t)),y+tilt*sin(t),z+rz*cos(t)*(1+fold*cos(10*t))) for t in np.arange(n)*2*pi/n])
    grid(tile,rings,weight,caps=True)
def bead(tile,xyz,r,weight=trunk,n=9,q=5):
    x,y,z=xyz;rx,ry,rz=(r,r,r) if np.isscalar(r) else r
    oval3(tile,[(y+ry*sin(t),rx*cos(t),rz*cos(t),x,z)for t in np.linspace(-1.53,1.53,q)],weight,n)
def smooth(pts,n):
    a=np.array(pts,float);t=np.linspace(0,len(a)-1,n)
    i=np.minimum(t.astype(int),len(a)-2);u=(t-i)[:,None]
    p,q,r,s=a[np.maximum(i-1,0)],a[i],a[i+1],a[np.minimum(i+2,len(a)-1)]
    return q+.5*u*((r-p)+u*((2*p-5*q+4*r-s)+u*(3*(q-r)+s-p)))
def sweep(tile,pts,width,weight=trunk,depth=None,axis=(1,0,0),n=7,count=0):
    if count:pts=smooth(pts,count)
    points=np.asarray(pts,float);t=np.gradient(points,axis=0)
    def unit(a):return a/np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1e-7)
    b=unit(np.cross(t,axis))
    if np.min(np.linalg.norm(b,axis=1))<.1:
        other=unit(np.cross(t,(0,0,1) if axis!=(0,0,1) else (0,1,0)))
        bad=np.linalg.norm(b,axis=1)<.1;b[bad]=other[bad]
    a=unit(np.cross(b,t))
    def widthat(w):return np.interp(np.linspace(0,1,len(t)),np.linspace(0,1,np.size(w)),np.atleast_1d(w))[:,None,None]
    u=np.arange(n)[None,:,None]*2*pi/n
    rings=points[:,None,:]+a[:,None,:]*np.cos(u)*widthat(width)+b[:,None,:]*np.sin(u)*widthat(width if depth is None else depth)
    grid(tile,rings,weight,caps=True)
def hoop(tile,p,rx,ry,r,weight,n=22):
    x,y,z=p
    sweep(tile,[(x+rx*cos(t),y+ry*sin(t),z) for t in np.linspace(0,pi*2,n)],r,weight,axis=(0,0,1),n=5)
def hands():
    p=base['meshes'][1]['primitives'][-1];assert p['material']==28
    a=p['attributes'];f=A(p['indices']).reshape(4,-1,3)
    ii,ff=np.unique(np.stack([f[0,:,0],f[1,:,1],f[2,:,2]],1).ravel(),return_inverse=True)
    v,n,uv,b,w=[A(a[k])[ii].copy() for k in ('POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0')]
    lookup={q['node']:k for k,q in vr['humanoid']['humanBones'].items()}
    v*=1000
    for s,L in sides:
        sel=v[:,0]*s>0
        v[sel]=(v[sel]-[541*s,1368,16])*sw+at[L+'Hand']
        for i in np.unique(b[sel]):
            k=lookup.get(base['skins'][1]['joints'][i],L+'Hand')
            # remapeamento feito abaixo, sempre a partir da matriz original
    ob=b.copy()
    for i in np.unique(ob):
        mix=ob==i;key=lookup.get(base['skins'][1]['joints'][i])
        if key in ids:b[mix]=ids[key]
        else:
            for s,L in sides:b[mix&(v[:,0,None]*s>0)]=ids[L+'Hand']
    mi=7 if cut in ('forja','capitao','muralha','trilha','farol','capuz','neve','toga','rei','jaleco','seda') else 6
    mesh('Dedos',[primitive(v,ff,n,uvmap(mi,uv),b,w,atlas[3 if mi==6 else 0])])
def finish():
    pr=[]
    for g,(v,f,uv,b,w) in pieces.items():
        v=np.array(v);f=np.array(f)
        n=np.zeros_like(v,float);a,c,e=v[f].transpose(1,0,2)
        fn=np.cross(c-a,e-a);fn/=np.maximum(1e-10,np.linalg.norm(fn,axis=1,keepdims=True))
        for i in range(3):np.add.at(n,f[:,i],fn)
        _,ii=np.unique(v.round(3),axis=0,return_inverse=True);ii=ii.ravel()
        nn=np.zeros_like(n);np.add.at(nn,ii,n);n=nn[ii]
        n[np.linalg.norm(n,axis=1)<1e-6]=[0,1,0];n/=np.linalg.norm(n,axis=1,keepdims=True)
        pr.append(primitive(v,f,n,uv,b,w,atlas[g]))
    mesh('Traje',pr)
def locks():
    # Raízes contínuas e mechas com seção lenticular, reflexo e pontas soltas.
    short=style in ('risca','vento','curto','caos','tonsura','onda','franja')
    loose=style in ('cascata','dupla','liso','juba','coroa')
    volume=1.08 if style in ('caos','chama','curto','onda','juba') else 1
    cropped=man and style in ('risca','tonsura','vento','coque','onda','caos','franja')
    curl=style in ('chama','caos','onda','vento','cascata')
    def skull(x,y,z):return (x*wide,1497+(y-1497)*H,z)
    def lock(pts,r,tile=4,axis=(1,0,0),wt='head',n=8):
        sweep(tile,[skull(*p) for p in pts],[r*.32,r,r*.84,r*.48,.6],wt,[r*.18,r*.48,r*.32,.6],axis,7,n)
    def dome(a,v,extra=0):
        m=(1-cos(a))*.5
        t=(1.26+1.36*min(1,m*2.32))*v
        return ((111*volume+extra)*sin(t)*sin(a),1593+(131+extra)*cos(t),-13+(122*volume+extra)*sin(t)*cos(a))
    grid(5,[[skull(*dome(a,v)) for a in np.arange(36)*pi/18] for v in np.linspace(1,.01,12)],'head')
    for i in range(22):
        a=(i+.45)*2*pi/22
        if cos(a)>.66:continue
        u=sin(a);c=cos(a);length=rng.uniform(20,89) if short else rng.uniform(24,57)
        pts=[dome(a+.22*(1-v),v,5) for v in [.05,.38,.67,.88]]
        x,y,z=pts[-1]
        if cropped:length*=.42
        pts.append((x*(1.31 if curl else 1.06),y-length,z*1.04-7))
        lock(pts,rng.uniform(20,31),14 if i%7==2 else 4,(c,0,-u),n=10)
    part={'coque':-36,'risca':36,'alta':-48,'trança':28,'cascata':-18,'chama':18,'curto':-14,'dupla':4,'preso':48,'juba':0,'liso':12,'coroa':-38,'onda':-36,'vento':-28,'caos':6,'franja':22,'crina':-6,'tonsura':0}[style]
    for i in range(13):
        x=(i-6)*15
        p=(x-part)/130;flip=1 if p>0 else -1
        tip=x+flip*(16 if style not in ('franja','curto','caos') else -9)+rng.uniform(-7,7)
        y=1592+rng.uniform(-9,18)-max(0,abs(tip)-57)*.94
        if style in ('risca','coque','coroa','preso','crina','tonsura'):y+=25
        if style=='tonsura' and abs(x)<58:y+=5
        if style in ('vento','chama','caos','franja','curto') and abs(tip)<28:y-=rng.uniform(19,40)
        if style=='onda':y+=16
        if cropped:
            y+=16 if style not in ('caos','vento') else 7
            if style in ('tonsura','risca','coque'):y+=15
        z=lambda a:127-57*(a/99)**2
        pts=[(part*.47+x*.19,1719,6),(part*.71+x*.34,1706,68),(x*.8+part*.18,1664,z(x*.8)-4),(x,1629+(y-1595)*.42,z(x)),(tip,y,z(tip)-8)]
        if style in ('alta','trança','cascata','crina','risca','preso'):
            side=1 if part<0 else -1
            fan=math.exp(-((x-part*.41)/49)**2)
            pts[-2]=(x-side*20*fan,1642,z(x)+9*fan)
            tx=tip+side*42*fan
            pts[-1]=(tx,max(y-37*fan,1577 if 24<abs(tx)<65 else 1555),z(tx)+7)
        if curl:
            pts[-2]=(x+flip*11,1634+(y-1595)*.38,z(x)+8)
            pts.insert(-1,(x+flip*16,1610+(y-1595)*.7,z(x)+6))
        lock(pts,rng.uniform(13,21),14 if i%6==2 else 4,(1,0,-x/120),n=12 if curl else 10)
    for s,L in sides:
        length=(125 if short else 213 if loose else 155)+rng.uniform(-33,34)
        if cropped:length*=.46
        for i in range(4):
            end=1636-length-i*9
            pts=[(48*s,1701,36),((86+i*5)*s,1653,77-i*13),((101+i*5)*s,1591,64-i*9),((99+i*8)*s,1590+(end-1590)*.57,58-i*8),((83+i*10+15*sin(i))*s,end,81-i*8)]
            if curl and not cropped:
                pts[-2]=((115+7*i)*s,1552,91-i*9)
                pts[-1]=((83+7*i)*s,1508,86-i*8)
                pts.append(((119+10*i)*s,1460-10*i,85-i*8))
            lock(pts,14+i*1.4,14 if i==1 else 4,(.58*s,0,-.81),spring('Lock',L),12 if curl else 10)
        if loose or style in ('crina','alta','chama','preso','trança'):
            high=style in ('alta','chama','crina')
            for i in range(7):
                f=(i+.4)/7;root=42 if high else 85
                x=s*(21+f*(62 if high else 117));y=(1050 if loose else 1180)+rng.uniform(-90,95)+(90 if style=='juba' else 0)
                if style=='dupla':x+=s*66
                if style=='trança':x*=.38
                if high:x+=90 if style=='alta' else -62 if style=='chama' else 39
                lock([(s*root*f,1668 if high else 1596,-100),(s*(root*f+25),1617 if high else 1522,-186+40*f),(x*.87,1445,-194+38*f),(x+s*26,1328,-199+16*f),(x*.76,1216,-213),(x+s*41,y,-246-19*sin(i))],22+f*10,14 if i in (1,5) else (5 if i%2==0 else 4),(1,0,.18*s),spring('Tail',L),12)
        if style=='trança' and s==(1 if name=='barqueira' else -1):
            for i in range(3):
                pts=[]
                for t in np.linspace(0,1,31):
                    a=2*pi*(3.6*t+i/3)
                    pts.append((s*(109+39*sin(pi*t)+22*cos(a)),1553-504*t,34+146*ease(0,.5,t)+11*sin(a*2)))
                sweep([4,5,14][i],pts,[16,19,17,14,9],spring('Lock',L),n=7)
            bead(3,(s*109,1053,181),(30,15,21),spring('Lock',L),12)
            lock([(s*109,1052,181),(s*100,1013,193),(s*140,973,187)],24,4,wt=spring('Lock',L))
        if style in ('dupla','cascata','liso','juba') or (style=='alta' and s==1):
            for i in range(3):
                x=116+i*13
                flare=51 if style in ('cascata','alta') else 18
                lock([(s*95,1598,7),(s*x,1489,64),(s*(x+2),1390,113),(s*(x-32),1272,164),(s*(x+flare),1164+i*23,162)],19,14 if i==0 else 4,(1,0,-.18*s),spring('Lock',L),12)
    if style in ('coque','chama','coroa','alta','crina','preso','trança'):
        y=1704 if style in ('coque','chama','coroa') else 1654 if style!='preso' else 1532
        bead(5,skull(0,y,-110),(73,68,67),'head',16,9)
        for i in range(9):
            a=pi*i/4.5;x=72*cos(a);z=69*sin(a)
            lock([(0,y-59,-103),(x,y-24,-110+z),(x,y+26,-110+z),(x*.46,y+63,-110+z*.46),(x*.22,y+71,-108)],24,4,(sin(a),0,-cos(a)))
        sweep(3,[(-109,y-17,-96),(85,y+25,-96),(126,y+33,-96)],[1,5,4],'head',axis=(0,1,0))
        bead(2,(128,y+34,-96),11,'head')
    if style in ('curto','vento','chama','alta','caos','dupla','franja','cascata'):
        for i in range(1 if style in ('curto','alta','cascata','franja') else 2):
            s=1 if i!=1 else -1
            lock([(0,1712,0),(s*17,1748,7),(s*(39+i*10),1757+i*6,19),(s*(63+i*15),1734,39)],7+i,14 if i==0 else 4,(0,0,1))

def lower():
    formal=cut in ('toga','rei','saio','renda','capuz','folha','carta','reitora','seda','neve')
    bag=cut in ('barro','trapo','grumete','campo','farinha','rede','mar','casaco')
    for s,L in sides:
        def leg(p):return chain(p[1],[(L+'Foot',103),(L+'LowerLeg',172),(L+'LowerLeg',477),(L+'UpperLeg',562),(L+'UpperLeg',886),('hips',964)])
        x=122*s*sw
        def tube(tile,rows,n=18,fold=0,tilt=0):
            def size(y):
                return sw*(1+(.035 if man else -.078)*ease(60,195,y)*ease(880,502,y))
            oval3(tile,[(y,rx*size(y),rz*size(y),x-s*sw*max(0,y-140)*.045,z) for y,rx,rz,z in rows],leg,n,fold,tilt*s)
        tube(13 if bag else 7,[(178,41,45,-10),(369,64,63,-6),(457,55,53,6),(493,58,60,8),(516,60,64,10),(559,59,63,6),(611,76 if bag else 66,74,4),(690,82 if bag else 71,82,-1),(781,91 if bag else 81,93,-2),(887,98,112,0),(963,89,106,0)],22,.033 if bag else .01)
        # Bota anatômica, sola, vira, biqueira, cano e tiras
        tube(7,[(0,55,122,45),(7,60,126,46),(23,59,124,46),(28,57,121,46)],24)
        tube(8 if bag else 13,[(23,58,124,46),(40,60,124,46),(60,57,114,39),(75,52,94,20),(105,46,61,-7),(136,48,56,-13),(157,52,57,-12),(179,48,52,-10),(204,52,54,-8),(257,61,65,-9),(321,72,76,-8),(361,72,75,-7)],22,.015)
        tube(3,[(23,59,125,46),(28,60,126,46)],22)
        tube(1 if bag else 0,[(312,72,80,-7),(339,79,81,-7),(368,77,79,-7),(379,73,76,-7)],20,.013,9)
        for y,rx,z in [(141,52,-11),(323,77,-7),(370,77,-7)]:
            tube(3 if y!=141 else 7,[(y,rx,rx+6,z),(y+(6 if y!=141 else 20),rx+1,rx+7,z)],18,0,9 if y>300 else -8)
        for y,rx in [(153,56),(345,79)]:
            front=rx*sw*(1.035 if man else .933)-5
            hoop(3,(x+s*24,y,front),13,10,3,leg,11)
            bead(2,(x+s*24,y,front),6,leg,7,4)
        for k in range(4):
            y=194+k*26;z=(49+k*5)*sw*(1.035 if man else .93)
            sweep(9 if bag else 8,[(x-23,y,z-6),(x,y+10,z+3),(x+21,y+17,z-6)],3,leg,axis=(0,1,0),n=5)
        if cut in ('muralha','trilha','forja','capitao'):
            bead(1 if cut=='muralha' else 8,(x-16*s,513,57),(64,85,39),leg,14,8)
            tube(8,[(576,69,73,4),(607,74,77,4)],16,0,-10)
            bead(3,(x-16*s,518,96),(15,25,6),leg)
    # Junção das calças e cristas ilíacas
    oval3(7,[(830,150*B,94,0,-9),(881,181*B,119,0,-8),(951,172*B,126,0,-5),(1017,141*B,102,0,-4)],n=32)
    if formal or cut in ('rede','campo','jaleco','farol','forja','barro','farinha','casaco','mar','capitao','colete','muralha','trilha','grumete'):
        hem={'renda':607,'carta':408,'rei':206,'toga':246,'saio':156,'capuz':381,'folha':309,'neve':338,'reitora':301,'seda':514,'jaleco':431,'farol':466,'mar':707,'grumete':771,'casaco':569,'muralha':609,'trilha':696,'forja':662,'capitao':472,'colete':760}.get(cut,466)
        apron=cut in ('forja','barro','farinha','campo','rede')
        gap=.0 if formal or apron else .72
        def panel(t,a,offset=0):
            wave=cos(a*(14 if formal else 10)+.5*t);r=1+(.014+.052*t)*wave
            h=hem+32*sin(a*3+.3)+16*cos(a*5)+(119*sin(a+.6) if cut in ('folha','renda','trilha','carta','capuz') else 0)
            if cut in ('jaleco','farol','casaco','muralha','capitao','grumete'):h+=162*cos(a)+45*sin(a*2)
            if cut in ('barro','rede','campo','farinha'):h+=100*(a/.86)**4+(74 if cut=='rede' else -55)*sin(2*a)
            if cut=='rei':h+=58*cos(a*4)
            y=1009+(h-1009)*t
            x=(np.interp(t,[0,.14,.45,1],[160,196,218,255+(700-hem)*.088])*B*r+offset)
            x+=t*t*({'carta':90,'capuz':52,'folha':59,'rei':29,'renda':46,'saio':-24,'seda':-24}.get(cut,0))
            z=(np.interp(t,[0,.14,.45,1],[121,147,160,192+(700-hem)*.095])*r+offset)
            return [x*sin(a),y,z*cos(a)-6-31*t]
        a0,a1=(-.86,.86) if apron else (gap,2*pi-gap)
        count=24 if apron else 56
        def skirt(tile,r0,r1,off,steps=2,start=a0,end=a1):
            grid(tile,[[panel(t,a,off) for a in np.linspace(start,end,count+1)] for t in np.linspace(r0,r1,steps)],'hips',False,True)
        skirt(1 if apron or cut in ('jaleco','farol') else 0,0,1,0,12)
        skirt(10 if formal else 2,.876,.959,3,4)
        for v in [.858,.962,.987]:skirt(3,v,v+.011,5)
        for a in ([-.88,.88] if apron else [gap,-gap] if gap else [-.55,.55]):
            sweep(3,[panel(t,a,4) for t in np.linspace(.02,.995,14)],4,'hips',axis=(0,0,1),n=5)
        if formal:
            skirt(1,.04,.995,11,16,-.41,.41)
            for i in range(4):
                t=.39+i*.13
                x,y,z=panel(t,0,15)
                for s,L in sides:
                    sweep(3,[(0,y+17,z),(s*27,y,z+1),(0,y-17,z)],3,'hips',axis=(0,0,1),n=5)
                bead(2,(0,y,z+4),(7,12,5),'hips',7,4)
def sleeves():
    for s,L in sides:
        fore=L+'LowerArm';upper=L+'UpperArm'
        def wt(p):
            x=p[0]*s-arm
            return chain(x,[('upperChest',-58),(upper,24),(upper,202),(fore,285),(fore,450),(L+'Hand',487)])
        def sl(tile,rows,fold=0,n=20,cap=True):
            rings=[]
            for x,r in rows:
                fit=(.99 if man else .87)+(.06 if cut in ('forja','muralha','capitao','barro') else 0)
                if cut in ('jaleco','farol','trilha','grumete','colete'):fit-=.06
                radius=r*sw*(fit+(1-fit)*ease(377,475,x))
                rings.append([((arm+x)*s,1372+radius*cos(t)*(1+fold*sin(8*t)),radius*sin(t)*(1+fold*sin(8*t))) for t in np.arange(n)*2*pi/n])
            grid(tile,rings,wt,rev=s<0,caps=cap)
        rolled=cut in ('forja','campo','barro','farinha','trilha','mar','rede','colete','trapo','grumete')
        puff=cut in ('renda','seda','neve','rei','carta','folha','capuz') or name=='arquivista'
        sl(6 if rolled else 7,[(-57,47),(-19,63),(14,65),(63,58),(117,52),(179,46),(211,41),(243,40),(273,44),(312,46),(360,41),(419,30),(458,26),(478,26)],.006)
        if cut!='forja' or s<0:
            end={'trilha':91,'mar':116,'colete':174,'farinha':192,'campo':103,'rede':188,'trapo':102 if s<0 else 164}.get(cut,135 if rolled else 208)
            sl(1 if cut not in ('muralha','trapo','capuz','seda','rei') else 0,[(-75,40),(-49,57),(-32,66),(-14,71),(5,75),(22,77),(38,81 if puff else 72),(end*.63,84 if puff else 65),(end-23,71 if puff else 61),(end,60)],.032)
            sl(10 if puff else 0,[(end-16,73 if puff else 64),(end+8,68 if puff else 62),(end+16,60)],.026)
            sl(3,[(end+6,69 if puff else 64),(end+12,67 if puff else 63)])
        else:
            for x in [73,103]:sl(9,[(x,60),(x+23,57)],.026)
        if not rolled:
            bell=cut in ('saio','reitora','folha')
            sl(1 if puff or cut in ('jaleco','farol','reitora') else 0,[(183,50),(227,60),(241,56),(262,62),(309,73 if puff else 57),(376,75 if puff or bell else 47),(415,80 if bell else 64 if puff else 44),(436,85 if bell else 37)],.036,cap=not bell)
            if bell:
                sl(10,[(407,83),(428,88),(436,89)],cap=False)
                sl(3,[(430,89),(437,90),(437,83)],cap=False)
                sl(7,[(437,83),(415,76),(385,68),(366,36)],cap=False)
        if cut in ('forja','mar','trapo','barro','trilha','campo','grumete') and s==1:
            for i in range(6):
                x=302+i*23;r=51-i*3.65
                sl(9 if i%2 else 1,[(x,r),(x+10,r+1),(x+25,r-3)],.023,14)
        if cut=='muralha' or (cut in ('forja','trilha','capitao','farol') and s<0):
            for x,r in [(0,89),(44,83),(82,75)]:
                sl(1 if cut=='muralha' else 13,[(x-43,r-11),(x-23,r),(x+18,r+1),(x+30,r-3)],.016)
                sl(3,[(x+18,r+3),(x+24,r+2)])
            sl(8,[(295,61),(332,66),(419,48),(433,43)])
        sl(7,[(424,46),(436,47),(460,36),(480,34),(488,29)])
        for x,r in [(431,49),(472,37)]:sl(3,[(x,r),(x+6,r)])
        bead(2,((arm+450)*s,1412,0),(13,6,16),wt)
def costume():
    classic=cut in ('toga','rei','saio','reitora','seda','capuz','folha','carta','renda','neve')
    coat=cut in ('jaleco','farol','casaco','capitao','colete','mar','grumete','rede','trilha')
    # Pences da cintura e recorte anatômico do busto
    rows=np.array([(936,151,112,-4),(988,153,113,-5),(1039,137,102,-4),(1096,120,91,-1),(1150,125,94,1),(1192,136,100,1),(1231,148,113,5),(1264,157,120,9),(1294,161,118,7),(1324,163,106,1),(1364,177,91,0),(1396,164,79,-4),(1413,104,69,-9),(1427,53,52,-9)],float)
    rows[:,1]*=B;rows[:,2]*=sw
    if man:
        rows[2:7,1]+=14*B;rows[2:6,2]+=9*B;rows[6:9,2]-=8;rows[7:12,1]+=10
    girth={'mercador':29,'moleiro':22,'mestre':16,'sacerdote':10,'oleiro':14,'peixeira':19,'mestra-ines':7,'eremita':-6,'batedora':-7,'faroleira':-6,'lia':-4,'prisioneiro':-11}.get(name,0)
    waist=np.exp(-((rows[:,0]-1085)/130)**2)
    rows[:,1]+=waist*girth;rows[:,2]+=waist*girth*.64;rows[:,3]+=waist*girth*.47
    rows[10:13,1]*=.965
    def surface(y,a,o=0):
        rx,rz,z=[np.interp(y,rows[:,0],rows[:,k]) for k in [1,2,3]]
        bust=(0 if man else 27)*math.exp(-((y-1265)/65)**2)*math.exp(-((abs(sin(a))-.46)/.42)**2)*max(0,cos(a))
        return ((rx+o)*sin(a),y,z+(rz+o)*cos(a)+bust)
    def wrap(tile,ys,aa,off=0,weight=trunk,closed=False):
        grid(tile,[[surface(y,a,off) for a in aa] for y in ys],weight,closed)
    wrap(0,rows[:,0],np.arange(36)*pi/18,0,trunk,True)
    oval3(6,[(1382,neck+22,neck+14,0,-10),(1426,neck,neck,0,-8),(1472,neck-4,neck-2,0,-8),(1518,neck+8,neck+5,0,-7)],lambda p:chain(p[1],[('upperChest',1410),('neck',1450),('head',1496)]))
    # Faixa dupla com pesponto, colete aberto, debrum e lapelas
    for s,L in sides:
        a=.7*s
        ys=[1004,1044,1090,1150,1192,1231,1264,1294,1324,1364,1396,1413]
        if coat or classic:
            edge=[(.54 if coat else .29)+.08*sin((y-1040)/100) for y in ys]
            if classic:edge=[.14+.0012*(y-1004) for y in ys]
            tile=1 if coat else (11 if cut in ('rei','toga','seda','renda') else 0)
            grid(tile,[[surface(y,s*t,9) for t in np.linspace(e,pi,20)] for y,e in zip(ys,edge)],trunk,False,s<0)
            sweep(3,[surface(y,s*e,12) for y,e in zip(ys,edge)],4,trunk,n=6)
            sweep(7 if coat else 2,[surface(y,s*(e+.085),12) for y,e in zip(ys,edge)],5,trunk,n=5)
            if coat:
                grid(0 if cut not in ('jaleco','farol') else 9,[[surface(y,s*t,17) for t in np.linspace(e,f,8)] for y,e,f in [(1210,.56,.63),(1270,.48,.88),(1310,.44,1.09),(1340,.38,.8),(1350,.36,1.03),(1396,.24,.78),(1413,.13,.63)]],trunk,False,s<0)
        else:
            wrap(7,ys,np.linspace(s*.61,s*.91,6),7)
            for a in [.61,.9]:sweep(3,[surface(y,s*a,10) for y in ys],2.4,trunk,n=5)
            for y in (1303,1336,1363):bead(3,surface(y,s*.76,12),6,trunk,7,4)
        if cut in ('muralha','forja','barro','farinha','campo','rede'):
            panel=[(1061,.86),(1150,.84),(1192,.84),(1231,.86),(1264,.86),(1294,.77),(1324,.67),(1338,.61)]
            grid(1 if cut!='muralha' else 13,[[surface(y,s*t,16) for t in np.linspace(0,e,10)] for y,e in panel],trunk,False,s<0)
            sweep(3,[surface(y,s*e,20) for y,e in panel],3,trunk,n=5)
            bead(3,surface(1321,s*.55,22),8)
    if cut in ('capuz','renda','seda','trilha','carta'):
        for i in range(5):
            y=1075+i*26
            for s,L in sides:
                pts=[surface(y+26*t,s*(.25-.5*t),20) for t in np.linspace(0,1,6)]
                sweep(2 if classic else 9,pts,3,trunk,axis=(0,1,0),n=5)
                bead(3,pts[0],5,trunk,6,4)
    else:
        for i in range(6):
            y=1105+i*44
            bead(3,surface(y,0,19 if cut in ('forja','barro','campo','muralha','farinha','rede') else 5),(5,6,4),trunk,7,4)
    for y0,y1,tile,ext in [(973,1060,7,19),(984,1026,8,24),(1034,1053,2,22),(976,981,3,25),(1022,1026,3,26)]:
        wrap(tile,np.linspace(y0,y1,4),np.arange(32)*pi/16,ext,trunk,True)
    for a in [-1.25,-.71,.63,1.15]:
        wrap(7,[972,1009,1057],np.linspace(a-.082,a+.082,4),29)
        for y in (984,1043):bead(3,surface(y,a,32),5,trunk,6,4)
    buckle=surface(1006,0,38)[2]
    hoop(3,(0,1006,buckle),39,26,6,trunk,13)
    bead(2,(0,1006,buckle+2),(18,18,8))
    for s,L in sides:
        sweep(3,[(0,1006+18*s,buckle+10),(s*17,1006,buckle+10),(0,1006-18*s,buckle+10)],2.8,trunk,axis=(0,0,1),n=5)
    if cut in ('trilha','colete','mar','campo','casaco','grumete','trapo','muralha','capitao','farol'):
        for off,tile,wid in [(0,8,17),(-.1,3,2),(.1,3,2)]:
            pts=[surface(y,(y-1217)*.0046+off,32) for y in np.linspace(1046,1402,22)]
            sweep(tile,pts,wid,trunk,5 if wid>3 else 2,axis=(1,-.7,0),n=8)
        for y in (1114,1139,1164):bead(3,surface(y,(y-1217)*.0046,39),5,trunk,6,4)
    # Golas, lenços drapeados e medalhões
    tall=cut in ('farol','trilha','jaleco','reitora','toga','casaco','muralha','saio','rei','seda')
    if tall:
        for y,r,t in [(1402,78,7),(1410,82,3),(1416,78,0),(1437,73,10),(1453,76,3)]:
            oval3(t,[(y,r*B,r,0,-8),(y+([9,6,22,16,5][[1402,1410,1416,1437,1453].index(y)]),r*B+1,r+1,0,-8)],'upperChest',26,.015)
    else:
        for i in range(3):
            r=118-i*15
            oval3(2 if i!=1 else 12,[(1372+i*19,r,95-i*8,0,-8),(1394+i*19,r+7,101-i*8,0,-8),(1410+i*17,r-3,91-i*9,0,-8)],'upperChest',28,.045,(-1)**i*13)
    for s,L in sides:
        pts=[(s*67,1422,56),(s*57,1385,86),(s*33,1353,108),(0,1342,120)]
        sweep(3,pts,3,'upperChest',n=6,count=9)
        if classic:
            for pt in smooth(pts,8)[1:-1]:bead(9,pt,6,'upperChest',7,4)
    bead(3,(0,1344,124),(21,29,9),'upperChest',12,6)
    bead(2,(0,1344,132),(14,21,7),'upperChest',10,6)
    bead(15,(-5,1353,138),4,'upperChest',6,4)

def rot(x=0,y=0,z=0):
    return Euler(tuple(math.radians(a) for a in (x,y,z)),'XYZ').to_quaternion()
def ease(a,b,x):
    t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)
def animate(clip,t):
    held=clip.endswith('_mao') or clip in ('livro','examinar')
    clip=clip.removesuffix('_mao')
    wave=2*pi*t;c=cos(wave);u=sin(wave);v=sin(2*wave+.68);w=sin(wave-.89)
    move=ease(.03,.4,t)*ease(.975,.61,t)
    beat=ease(.12,.32,t)*ease(.84,.59,t)
    talk=clip in ('explica','segredo','ordem')
    breath=1.4*v;pitch=1.3+breath;yaw=2.6*u;lean=.8*w
    hx=2*w;hy=4*w;hz=-1.2*u
    if clip=='curioso':hy+=23*sin(wave+.36)**3;hx-=4*c;yaw+=7*u
    if clip=='ceu':hx-=11+4*w;hz+=4
    if clip=='livro':hx+=12+2*c;hy+=4;pitch+=3.2
    if clip=='examinar':hx+=14+3*c;hy-=6;pitch+=4
    if clip=='cruzado':hx-=3;yaw-=6;lean-=2
    if clip=='cintura':lean+=4;hz-=4;yaw+=7
    if clip=='mesura':pitch+=21*move;hx+=13*beat
    if clip=='saudar':hx+=17*beat-4*move;pitch+=4*move;hz+=4*move
    if clip=='aceno':hz+=7*move;hy-=6*beat;lean+=3*move
    if clip=='horizonte':hx-=25*move;hy+=16*beat;pitch-=4*beat
    if clip=='nuca':hx+=10*beat;hz-=11*beat
    if clip=='alongar':pitch-=8*beat;hx-=9*move;lean+=6*move
    if clip=='franja':hz+=8*beat;hy-=8*move
    if talk:hx+=3.8*sin(3*wave-.4)+2*v;hy+=5*u;pitch+=1.4*u+1.2*v;yaw+=4*w
    pose=dict(spine=rot(pitch*.38,yaw*.23,lean*.57),chest=rot(pitch*.33,yaw*.32,lean*.28),upperChest=rot(pitch*.29,yaw*.45,lean*.15),neck=rot(hx*.36,hy*.32,hz*.38),head=rot(hx*.64,hy*.68,hz*.62))
    # Transfere o peso para uma perna. O contragiro no tornozelo mantém a sola no chão.
    bias={'cintura':32,'cruzado':-19,'livro':12,'curioso':16,'examinar':-13,'ceu':-21}.get(clip,0)
    dx=bias+(.005 if clip=='firme' else .009)*1000*sin(wave-.45)
    if clip=='alongar':dx-=23*move
    if clip=='aceno':dx+=15*move
    if talk:dx+=12*w
    angle=-math.asin(dx/816)
    pose['hips']=[dx*.001,.942-.816*(1-cos(angle)),0]
    for s,L in sides:
        pose[L+'UpperLeg']=rot(0,0,math.degrees(angle))
        pose[L+'Foot']=rot(0,0,-math.degrees(angle))@rot(0,8*s,0)
        # IK no plano de flexão, polo do cotovelo e torção independente da palma
        tw=0;curl=.33+.046*w;lift=0;roll=0
        p=vec([104+s*7+5*w,-451+3*v,61+10*s*u]);pole=vec([.62,-.64,-1.])
        def reach(pos,f=1):
            nonlocal p
            p=p+(vec(pos)-p)*f
        if clip=='cintura' and s==1:
            reach([38,-295,127]);pole=vec([1,-.52,-.85]);tw=-26;curl=.21;roll=13
        if clip=='cruzado':
            reach([-208,-164+42*s,234+19*s]);pole=vec([.53,-1,.32]);tw=21;curl=.46
        if clip=='livro':
            reach([-81,-216+s*7,235+3*v]);pole=vec([.42,-1,-.59]);tw=-39;curl=.4
        if clip=='examinar':
            reach([-99+17*s*u,-215+35*s+9*v,237+12*s*w]);tw=-58 if s==1 else 8;curl=.73 if s==1 else .62;roll=7*v
        if clip=='ceu' and s==1:reach([-70,-229,210]);tw=-28
        if clip=='explica':
            reach([8+54*sin(wave*s+.2),-218+s*65*w+22*v,291+s*31*u],.85 if s==-1 else .68)
            tw=-67+s*18*w;curl=.19+.12*c;roll=-7+9*u
        if clip=='segredo' and s==1:
            reach([-96+12*v,-88+22*w,192+22*u]);tw=10;curl=.36+.15*v
        if clip=='ordem' and s==-1:
            reach([-55+43*w,-163+66*v,297+48*u]);tw=63;curl=.51
        if clip=='aceno' and s==-1:
            reach([166+54*sin(3*wave),176+18*v,163],move);pole+=vec([.56,-1.9,1.55])*move;tw=74*move;curl=.32-.27*move;roll=move*16*sin(3*wave+.4);lift=move
        if clip=='mesura' and s==-1:reach([-125,-129,203],move);tw=move*22
        if clip=='franja' and s==1:
            reach([-23+28*w,137+14*u,153+47*(1-beat)],move);tw=-15*move;curl=.32-.2*move;lift=move
        if clip=='nuca' and s==-1:
            reach([-18,70+12*v,-88],move);pole+=vec([.92*move,0,1.24*move**5]);curl=.35+move*.23;lift=move
        if clip=='alongar':
            reach([135,409-17*s,99],move);tw=-38*move;curl=.28+move*.44;lift=move
        # O punho contorna o ombro. Uma reta junto à articulação inverte o polo do cotovelo.
        if lift:
            arc={'aceno':(60,0,91),'alongar':(98,0,157),'nuca':(155,70,95),'franja':(24,0,106)}[clip]
            p+=vec(arc)*sin(pi*move)
        if held and s<0:
            if clip not in ('examinar','livro'):reach([-63,-284+9*v,237+9*w]);tw=-12
            curl=.88
        pose[L+'Shoulder']=rot(0,-s*(1+3*lift),s*(.64*v+6*lift))
        length=min(479,np.linalg.norm(p));direction=p/np.linalg.norm(p)
        h=(247**2-235**2+length**2)/(2*length)
        orth=pole-direction*np.dot(pole,direction);orth/=np.linalg.norm(orth)
        elbow=direction*h+orth*sqrt(max(0,247**2-h*h))
        a=Vector((elbow[0]*s,*elbow[1:])).normalized();b=Vector((s*(p[0]-elbow[0]),*(p-elbow)[1:])).normalized()
        def basis(x,z):
            x=x*s;y=z.cross(x).normalized();z=x.cross(y).normalized()
            return Matrix([x,y,z]).transposed().to_quaternion()
        qa=basis(a,b);qb=basis(b,-a)@rot(tw*s,0,0)
        pose[L+'UpperArm']=qa;pose[L+'LowerArm']=qa.inverted()@qb
        pose[L+'Hand']=rot(0,s*(roll+3*w),-s*5)
        for i,f in enumerate(fingers):
            curlf=curl*(.7+.125*i)
            if clip=='ordem' and s<0 and i==1:curlf=.04
            for k,suffix in enumerate(phalanges(f)):
                pose[L+f+suffix]=rot(0,s*(11 if i==0 else (i-2.5)*1.6)*(k==0),-s*((14+curl*9) if i==0 else [43,56,31][k]*curlf))
                if held and s<0 and i==0:
                    pose[L+f+suffix]=rot(*[(53,13,-9),(36,-28,46),(-5,-3,44)][k])
    return pose
durations=dict(firme=5.4,cintura=5.9,cruzado=6.1,curioso=7.4,examinar=4.6,livro=6.5,ceu=6.8,explica=3.6,segredo=4.1,ordem=3.8,aceno=2.15,saudar=1.48,mesura=2.48,horizonte=4.1,alongar=3.6,nuca=3.16,franja=2.78)
for action in ('segredo','saudar','mesura','horizonte','franja'):
    durations[action+'_mao']=durations[action]
def library():
    a=dict(asset=dict(version='2.0',generator='Povo / Mirante'),nodes=copy.deepcopy(nodes[:len(ids)]),scenes=[dict(nodes=[0])],scene=0,accessors=[],bufferViews=[],animations=[]);b=bytearray()
    for k,duration in durations.items():
        gesture=k.removesuffix('_mao') in ('nuca','alongar','aceno','franja','mesura')
        frames=np.linspace(0,duration,round(duration*(30 if gesture else 15))+1)
        poses=[animate(k,t/duration) for t in frames];sam=[];ch=[]
        if k=='nuca':
            # Redistribuir o arco do cotovelo no tempo sem alterar o contato com a nuca.
            high=np.linspace(0,1,361)
            path=[animate(k,t) for t in high]
            for lo,hi in ((.03,.4),(.61,.975)):
                take=np.flatnonzero((high>=lo)&(high<=hi))
                turn=np.array([list(path[i]['rightUpperArm']) for i in take])
                length=2*np.arccos(np.clip(abs((turn[1:]*turn[:-1]).sum(1)),0,1))
                clock=np.r_[0,np.cumsum(length+.008)]
                for i,t in enumerate(frames/duration):
                    if lo<t<hi:
                        phase=np.interp(ease(lo,hi,t)*clock[-1],clock,high[take])
                        poses[i].update({b:q for b,q in animate(k,phase).items() if b.startswith('right') and b not in ('rightUpperLeg','rightFoot')})
        tm=acc(a,b,frames,'SCALAR');a['accessors'][tm].update(min=[0],max=[float(np.float32(duration))])
        for bone in poses[0]:
            if bone=='hips':
                ch.append(dict(sampler=len(sam),target=dict(node=ids[bone],path='translation')))
                sam.append(dict(input=tm,output=acc(a,b,[p[bone] for p in poses]),interpolation='LINEAR'))
                continue
            q=np.array([list(p[bone]) for p in poses])[:,[1,2,3,0]]
            for i in range(1,len(q)):
                if np.dot(q[i-1],q[i])<0:q[i]*=-1
            if gesture and bone.endswith(('UpperArm','LowerArm','Hand')):
                # Filtro circular em quaternions do mesmo hemisfério, sem emenda no loop.
                v=q[:-1]
                v=sum(w*np.roll(v,i,axis=0) for i,w in enumerate([1,4,6,4,1],-2))
                q[:-1]=v/np.linalg.norm(v,axis=1,keepdims=True)
                q[-1]=q[0]
            assert np.isfinite(q).all() and abs(np.dot(q[0],q[-1]))>.9999
            ch.append(dict(sampler=len(sam),target=dict(node=ids[bone],path='rotation')))
            sam.append(dict(input=tm,output=acc(a,b,q,'VEC4'),interpolation='LINEAR'))
        a['animations'].append(dict(name=k,channels=ch,samplers=sam))
    save(D/'povo.glb',a,b)
def roles():
    talk='ordem' if idle in ('cruzado','firme') else 'segredo' if idle in ('ceu','livro') or name=='barqueira' else 'explica'
    greet='mesura' if cut in ('saio','seda','toga','capuz','renda','reitora','carta','folha') else 'saudar' if age>=42 or idle in ('cruzado','firme') else 'aceno'
    variants=['horizonte','franja' if not man and cut!='capuz' else 'alongar' if age<42 else 'nuca']
    if idle=='curioso':variants=['nuca','alongar','horizonte']
    if idle in ('examinar','livro'):
        talk='segredo_mao'
        greet='mesura_mao' if greet=='mesura' else 'saudar_mao'
        variants=['horizonte_mao','franja_mao']
    return dict(idle=idle,talk=talk,greet=greet,idleVariants=variants)
def produce(keys):
    data['library']='assets/anims/povo.glb'
    for key in keys:
        start(key);head();fabric();hands();locks();lower();sleeves();costume()
        if 'details' in globals():details()
        finish()
        v=next(v for k,v in data['npcs'].items() if k.split('/')[1]==key)
        height=max(j['accessors'][p['attributes']['POSITION']]['max'][1] for m in j['meshes'] for p in m['primitives'])
        v.update(model='assets/npcs/'+key+'.vrm',rotation=0,scale=round(v['height']/height,5),animations=roles())
        save(D/(key+'.vrm'),j,d)
    library()
    (D/'npcs.json').write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n','utf8')

def details():
    # Capa em dois panos, ou pontas do lenço. Costura ao centro e bainha contrastante.
    grand=cut in ('rei','capuz','toga','saio','neve','folha','carta','muralha','reitora')
    for s,L in sides:
        hem={'rei':180,'muralha':491,'capuz':289,'carta':330,'folha':416,'neve':389,'toga':608}.get(cut,748 if grand else 904+110*s)
        size=(279 if grand else 98)
        def cape(t,u):
            radius=(136+size*.59*t) if grand else (79+57*t)
            f=sin(t*pi*.74)
            x=s*(radius*u+58*t*u+22*sin(4*t)*t) if grand else s*(44+u*56+t*(65+s*37)+31*sin(7*t)*t)
            y=1407+(hem-1407)*t-72*t**4*(1-abs(2*u-1))
            z=-87-147*f-74*t+16*cos(u*4*pi)*t+u*24
            return (x,y,z)
        W=spring('Veil',L)
        for tile,a,b,off,n in [(1 if cut=='capuz' else 0 if grand else 2,0,1,0,11),(3,.943,.967,-4,2),(10,.86,.937,-5,3)]:
            grid(tile,[[(x,y,z+off)for x,y,z in [cape(t,u) for u in np.linspace(0,1,13 if grand else 6)]] for t in np.linspace(a,b,n)],W,False,s<0)
        sweep(3,[cape(t,1) for t in np.linspace(0,1,11)],3,W,n=5)
    faceacc()
    props()
def faceacc():
    hd='head'
    if name in ('mestra-ines','arquivista','faroleira','mercador','caseiro'):
        y=1554 if name!='faroleira' else 1548
        for s,L in sides:
            x=42*s
            hoop(7,(x,y,108),34,24 if name!='mercador' else 31,2.6,hd,26)
            sweep(3,[(s*8,y+3,109),(s*3,y+7,111),(0,y+7,111)],2,hd,axis=(0,0,1),n=5)
            sweep(3,[(s*75,y+4,108),(s*94,y+7,59),(s*106,y+6,1)],2.4,hd,axis=(0,1,0),n=5)
            bead(3,(s*76,y+4,108),4,hd,6,4)
            if s==1 and name in ('mestra-ines','mercador'):
                sweep(3,[(74,y,108),(92,y-58,94),(119,y-80,57),(132,y-38,12),(109,y,0)],1.65,hd,axis=(0,0,1),n=5,count=11)
    if not man or cut in ('seda','mar','rei','capitao'):
        for s,L in sides:
            if s<0 and name in ('ferreira','mestre','batedora','barqueiro'):continue
            x=s*111*wide
            hoop(3,(x,1504,23),15,24,3,hd,15)
            bead(3,(x,1526,23),7,hd,8,4)
            bead(2,(x,1471,25),(9,20,8),hd,8,5)
    if name in ('batedora','feirante','faroleira','lia','juiza','guardia','espirito','nilo','barqueira','ferreira'):
        s=-1 if name in ('faroleira','juiza','nilo','ferreira') else 1
        for i in range(2):
            p=[(s*66,1624-i*14,109),(s*88,1637-i*14,95),(s*107,1642-i*14,70)]
            sweep(3,p,6,hd,3,axis=(0,1,0),n=7,count=6)
            sweep(2,[(x,y,z+3) for x,y,z in p],3,hd,2,axis=(0,1,0),n=6,count=6)
        if name in ('lia','espirito','feirante'):
            for a in np.arange(6)*pi/3:
                sweep(9,[(s*89,1629,102),(s*89+cos(a)*15,1629+sin(a)*15,107),(s*89+cos(a)*26,1629+sin(a)*26,105)],[3,8,1],hd,4,axis=(-sin(a),cos(a),0),n=6)
            bead(3,(s*89,1629,111),9,hd)
    if man and age>=33 and name!='prisioneiro':
        long=cut in ('rei','saio','neve','capitao','casaco')
        for s,L in sides:
            if name not in ('oleiro','moleiro'):
                for i in range(3):
                    sweep(4 if i else 5,[(s*.1,1510-i*2,107),(s*17,1510-i*2,105),(s*31,1506-i*2,101),(s*(49+i*4),1493-i*3,87)],[5,7,6,.7],hd,5,axis=(0,1,0),n=6,count=7)
            for i in range(7):
                t=i/7;x=(i+.25)*10*s;z=93-41*t*t
                y=1465+43*t*t
                end=({'eremita':108,'espectro':84,'mestre':63,'caseiro':53,'sacerdote':83,'mercador':48,'arquivista':44}.get(name,31))*(1-t*(.8 if long else .54))+6*sin(i*43)
                sweep(14 if i%4==2 else 4,[(x,y+19,z-12),(x*1.04,y,z+4),(x*.91,y-end*.43,z+6),(x*(.67 if long else .84),y-end,z+10)],[6,12,9,.6],hd,[6,13,8,1],n=6,count=7)
    if (cut in ('folha','toga') and not man) or cut=='rei':
        oval3(3,[(1644,130,142,0,-9),(1652,133,144,0,-9),(1665,132,144,0,-9)],hd,30)
        for i in range(13):
            a=2*pi*i/13;x=132*sin(a);z=143*cos(a);h=103 if i==0 else 51+26*cos(i*2.4)
            sweep(1 if cut=='folha' else 3,[(x,1653,z-9),(x*1.02,1672,z*1.03-9),(x*1.14,1662+h,z*1.12-9)],[13,22,.6],hd,[6,7,1],axis=(cos(a),0,-sin(a)),n=6)
            bead(2,(x*1.08,1666,z*1.08-9),(7,14,7),hd,7,4)
    if cut in ('capuz','neve'):
        def hood(t,a):
            q=1-t
            return (sin(a)*(148+62*t*t),1654+q*130*cos(a)-t*284+26*cos(3*a)*t,166-363*t+41*cos(a)-35*sin(a)**2)
        # Abertura em arco e nuca forrada
        rows=[]
        for i in range(12):
            t=i/11
            rows.append([(sin(a)*(149+33*t-25*t**4),1594+185*cos(a)-43*t+18*cos(a*3)*t,154-344*t+17*cos(a)+15*cos(2*a)) for a in np.linspace(-2.45,2.45,33)])
        grid(1,rows,hd,False)
        for i,t in [(0,3),(1,12)]:sweep(t,rows[i],6 if i==0 else 10,hd,axis=(0,0,1),n=6)
        for s,L in sides:
            sweep(1,[(s*96,1453,145),(s*140,1434,82),(s*195,1409,-20),(s*188,1355,-121)],[24,54,62,55],'upperChest',26,axis=(0,1,0),n=9,count=7)
        bead(1,(0,1568,-163),(167,183,51),hd,18,9)
    if name in ('mestre','caseiro','lavradora','peixeira','barqueiro','arquivista'):
        brim=226 if cut in ('campo','casaco') else 157 if cut in ('capitao','mar') else 136
        straw=brim>180
        oval3(1 if straw else 0,[(1642,121,140,0,-8),(1655,brim,brim+14,0,-3),(1663,brim,brim+18,0,0),(1670,135,143,0,-8),(1702,139,150,0,-12),(1743,129 if straw else 157,143,-11,-18),(1762,98,128,-21,-22),(1775,51,86,-32,-26)],hd,30,.015,11)
        oval3(10 if not straw else 2,[(1672,139,148,0,-8),(1702,143,155,0,-10)],hd,30,0,11)
        bead(3,(0,1690,147),(21,19,6),hd)
        bead(2,(0,1691,153),(11,13,5),hd)
    if name in ('aprendiz','moleiro'):
        oval3(2 if name=='aprendiz' else 9,[(1634,135,145,0,-4),(1649,140,149,0,-4),(1670,137,145,0,-4)],hd,32,.01,-13)
        bead(0,(-123,1664,63),(24,23,20),hd)
        for k in (0,1):sweep(2 if name=='aprendiz' else 9,[(-122,1662,63),(-152-k*9,1620,30),(-137-k*26,1550+k*35,10)],[11,16,4],hd,5,n=7,count=7)
    if name in ('ferreira','tomas','guardia'):
        for s,L in sides:
            x=53*s
            bead(7,(x,1683,99),(46,35,18),hd,14,7)
            hoop(3,(x,1683,113),38,29,5,hd,19)
            bead(13,(x,1683,113),(34,26,9),hd,12,6)
            sweep(9,[(x-17,1680,121),(x-6,1695,123)],2,hd,n=5)
            sweep(8,[(s*95,1683,103),(s*118,1667,16),(s*113,1651,-53)],12,hd,6,axis=(0,1,0))
        sweep(8,[(-14,1687,115),(14,1687,115)],7,hd,axis=(0,1,0))
def props():
    # Suspensão lateral do ofício, com presilhas, botão e rebite
    x=144*B;z=112*sw
    for s,L in sides:
        sweep(8,[(s*x,1029,z-20),(s*x,1002,z+3),(s*x,954,z+31),(s*x,903,z+47)],15,'hips',6,n=7)
        bead(3,(s*x,997,z+15),7,'hips',7,4)
    oval3(8,[(842,49,26,-x,z+28),(855,65,38,-x,z+27),(919,64,40,-x,z+31),(951,54,29,-x,z+28)],'hips',14)
    oval3(7,[(900,63,45,-x,z+30),(931,68,43,-x,z+30),(951,55,36,-x,z+29)],'hips',14,0,8)
    bead(3,(-x,908,z+76),10,'hips',8,5)
    def bottle(x,y,z,tile,sz):
        oval3(tile,[(y+dy*sz,r*sz,r*sz,x,z) for dy,r in [(-41,21),(-37,29),(-20,33),(6,32),(24,19),(28,12),(38,12),(41,16),(47,16)]],'hips',12)
        for dy,r in [(39,17),(-16,34)]:
            oval3(3,[(y+(dy+k)*sz,r*sz,r*sz,x,z) for k in [0,8]],'hips',12)
        bead(8,(x,y+53*sz,z),(12*sz,14*sz,12*sz),'hips',8,4)
    if name in ('feirante','oleiro','faroleira','sacerdote','mercador','moleiro'):
        for i in range(2 if name in ('feirante','mercador') else 1):
            bottle(x-i*58,905,z+51+21*i,2 if i==0 else 1,.84 if name in ('feirante','mercador') else 1.22)
        if name=='faroleira':
            for r in [-42,42]:sweep(7,[(x+r,847,z+60),(x+r,952,z+60),(x,981,z+60)],4,'hips',n=6)
    elif name in ('mestra-ines','guardia','juiza','druida','nilo','espirito','caseiro'):
        bead(3,(x,903,z+58),(52,52,13),'hips',16,7)
        bead(0,(x,903,z+68),(44,44,9),'hips',16,6)
        for i in range(12):
            a=i*pi/6
            bead(15,(x+36*sin(a),903+36*cos(a),z+76),3.6,'hips',6,4)
        for a in [.84,4.8]:
            sweep(3,[(x,903,z+79),(x+32*sin(a),903+32*cos(a),z+79)],[4,1],'hips',axis=(0,0,1),n=5)
    elif name in ('ferreira','tomas','lavradora','batedora','peixeira'):
        sweep(8,[(x+32,757,z+58),(x,936,z+56),(x-11,983,z+56)],[12,15,12],'hips',n=9)
        if name in ('ferreira','tomas'):
            sweep(13,[(x-96,925,z+56),(x-67,930,z+56),(x-46,933,z+56),(x+31,949,z+56),(x+60,953,z+56)],[33,34,25,28,18],'hips',[29,31,22,27,12],axis=(0,1,0),n=8)
            bead(3,(x,941,z+83),10,'hips')
        else:
            sweep(13,[(x,949,z+57),(x-44,936,z+57),(x-78,890,z+61),(x-92,794,z+67)],[13,24,26,2],'hips',6,n=7,count=8)
    elif name in ('arquivista','romeira','eremita','prisioneiro','espectro'):
        bead(7,(x,894,z+46),(35,59,27),'hips',10,6)
        hoop(3,(x,936,z+48),19,30,4,'hips',13)
        for dy in [-31,34]:
            oval3(3,[(894+dy,36,29,x,z+46),(901+dy,36,29,x,z+46)],'hips',12)
        bead(2,(x,900,z+72),(13,20,8),'hips')
    else:
        for i in range(3):
            hoop(9 if cut in ('mar','grumete','capitao') else 3,(x+i*7,879+i*7,z+45+i*5),44-i*6,69-i*7,5,'hips',18)
    if idle in ('examinar','livro'):
        # Ferramentas pequenas e rolos presos à palma direita, no espaço do punho
        mid=at['rightHand']+vec([-57,-30,0])*sw
        def P(x,y,z):return mid+vec([x,y,z])
        w='rightHand';scroll=idle=='livro'
        sweep(9 if scroll else 8,[P(0,0,-76),P(0,0,80)],18 if scroll else 10,w,n=12)
        for k in [-72,65]:sweep(3,[P(0,0,k),P(0,0,k+8)],20 if scroll else 13,w,n=10)
        if not scroll:
            for s,L in sides:
                sweep(3,[P(0,0,73),P(10*s,0,98),P(s*27,0,116)],[11,8,2],w,6,n=6)
            bead(2,P(0,-8,81),8,w)
        else:
            sweep(2,[P(0,0,44),P(0,0,60)],20,w,n=10)
            bead(3,P(0,-18,52),9,w)

def publish():
    import shutil
    cfg=json.loads((D/'npcs.json').read_text('utf8'))
    old=json.loads(db.read_text('utf8'))
    files=[];rig0=None
    assert len(cfg['npcs'])==28 and cfg['npcs'].keys()==old['npcs'].keys()
    lib,bb=load(D/'povo.glb');clips={c['name'] for c in lib['animations']}
    assert all(c['target']['path']=='rotation' or (c['target']['path']=='translation' and lib['nodes'][c['target']['node']]['name']=='hips') for a in lib['animations'] for c in a['channels'])
    for key,n in cfg['npcs'].items():
        k=key.split('/')[1];path=D/(k+'.vrm');obj,b=load(path)
        assert all(old['npcs'][key][x]==n[x] for x in ('name','greeting','height'))
        assert n['model']=='assets/npcs/'+path.name
        roles=n['animations'];assert {roles['idle'],roles['talk'],roles['greet'],*roles['idleVariants']}<=clips
        names=[obj['nodes'][i]['name'] for i in obj['skins'][0]['joints']]
        assert names==[a['name'] for a in lib['nodes']]
        assert sum(obj['accessors'][p['indices']]['count']//3 for m in obj['meshes']for p in m['primitives'])<=40000
        assert path.stat().st_size<8000000 and len(obj['extensions']['VRMC_springBone']['springs'])==6
        assert obj['extensions']['VRMC_vrm']['expressions']['preset']['blink']
        for m in obj['meshes']:
            for p in m['primitives']:
                a=p['attributes'];w=arr(obj,b,a['WEIGHTS_0']);v=arr(obj,b,a['POSITION'])
                assert np.isfinite(v).all() and np.allclose(w.sum(axis=1),1) and v[:,1].min()>=-.0001
        files.append(path)
    assert sum(f.stat().st_size for f in files)<110000000
    dest=OUT/'npcs';credit=OUT/'CREDITS.md';lines=credit.read_text('utf8').splitlines()
    lines=[x for x in lines if not any(x.startswith('`npcs/'+k+'.') for k in people) and not x.startswith('`anims/povo.glb`')]
    for f in sorted(files):
        shutil.copyfile(f,dest/f.name)
        lines.append(f'`npcs/{f.name}` | https://github.com/madjin/vrm-samples/blob/master/vroid/beta/Victoria_Rubin.vrm | pixiv / VRoid Studio · base Iara, adaptação e figurino original por Codex ([Povo](../blender/povo_v7.py)) | CC0 1.0 | {f.stat().st_size}')
    lib=D/'povo.glb';shutil.copyfile(lib,OUT/'anims/povo.glb')
    lines.append(f'`anims/povo.glb` | [Povo](../blender/povo_v7.py) | Codex · GameNew | Criação própria (§10) | {lib.stat().st_size}')
    credit.write_text('\n'.join(lines)+'\n','utf8',newline='\n')
    db.write_text(json.dumps(cfg,indent=2,ensure_ascii=False)+'\n','utf8',newline='\n')
    for key,n in old['npcs'].items():
        k=key.split('/')[1]
        if n['model']==f'assets/npcs/{k}.glb' and k in people:(dest/(k+'.glb')).unlink(missing_ok=True)
if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if 'gestos' in args:
        start('barqueiro');library()
        if 'publicar' in args:
            import shutil
            clip=D/'povo.glb';credit=OUT/'CREDITS.md'
            text,count=re.subn(r'(?m)^(`anims/povo\.glb` .*\| )\d+$',lambda m:m[1]+str(clip.stat().st_size),credit.read_text('utf8'))
            assert count==1
            shutil.copyfile(clip,OUT/'anims/povo.glb')
            credit.write_text(text,'utf8',newline='\n')
        sys.exit(0)
    if 'aplicar' not in args:produce([k for k in args if k in people] or people)
    if 'publicar' in args or 'aplicar' in args:publish()

