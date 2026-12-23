"""Iara VII • lê characters/iara.vrm da v6 (ou -- base.vrm), grava characters/iara.vrm.
Blender 5.3 --background --python design/blender/iara_v7.py [-- base.vrm]
Guarda a matriz v6 e as provas intermediárias em .v6-cache/iara7/. Não altera os clipes.
"""
import sys, shutil, copy
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
T=Path(__file__).parent/'.v6-cache'/'iara7'
T.mkdir(parents=True,exist_ok=True)
out=OUT/'characters/iara.vrm'
base=Path(sys.argv[sys.argv.index('--')+1]) if '--' in sys.argv else T/'base.vrm'
if not base.exists() and '--' not in sys.argv: shutil.copyfile(out,base)
j,d=load(base)
assert 'iara7' not in j['asset'].get('extras',{}), 'Usar a matriz v6'
j['asset']['extras']['iara7']=1
nodes=j['nodes'];mats=j['materials'];meshes=j['meshes'];sp=j['extensions']['VRMC_springBone']
face=meshes[0]['primitives']
meshes[0]['extras']=face[0]['extras']
presets=j['extensions']['VRMC_vrm']['expressions']['preset']
presets['surprised']=dict(morphTargetBinds=[dict(node=0,index=4,weight=1.)])
for key in ('happy','surprised','angry','sad'):
    presets[key]['overrideBlink']='blend'
def mt(i):return mats[i]['extensions']['VRMC_materials_mtoon']
def pbr(i):return mats[i]['pbrMetallicRoughness']
def A(i):return arr(j,d,i).copy()
def surface(i,tex,color='ffffff',shade=(.54,.52,.76)):
    c=vec(rgb(color))
    pbr(i).update(baseColorFactor=[*c,1],baseColorTexture=dict(index=tex))
    mt(i).update(shadeMultiplyTexture=dict(index=tex),shadeColorFactor=list(c*shade))
    mats[i]['emissiveFactor']=[0,0,0]
def loadtex(i,w,h):
    img=j['images'][i];v=j['bufferViews'][img['bufferView']];o=v.get('byteOffset',0)
    f=T/f'src{i}.png';f.write_bytes(d[o:o+v['byteLength']])
    im=bpy.data.images.load(str(f),check_existing=False)
    im.colorspace_settings.name='Non-Color';im.alpha_mode='CHANNEL_PACKED'
    if tuple(im.size)!=(w,h):im.scale(w,h)
    buf=np.empty(w*h*4,'f');im.pixels.foreach_get(buf)
    bpy.data.images.remove(im)
    return buf.reshape(h,w,4)[::-1].copy()
def emit(a,name,i=None):
    h,w=a.shape[:2];path=T/(name+'.png')
    im=bpy.data.images.new(name,w,h,alpha=True,float_buffer=False,is_data=True)
    im.alpha_mode='CHANNEL_PACKED';im.colorspace_settings.name='Non-Color'
    im.pixels.foreach_set(np.ascontiguousarray(np.clip(a[::-1],0,1),dtype='f').ravel())
    im.update();im.file_format='PNG';im.filepath_raw=str(path);im.save();bpy.data.images.remove(im)
    if i is None:
        i=len(j['images']);j['images'].append({});j['textures'].append(dict(source=i,sampler=0))
    j['images'][i]=dict(name=name,mimeType='image/png',bufferView=block(j,d,path.read_bytes()))
    return i
def grid(w,h):
    return (np.arange(w,dtype='f')[None,:]+.5)/w,(np.arange(h,dtype='f')[:,None]+.5)/h
def G(a,r):return np.exp(-(a/r)**2)
def mix(c,color,mask):
    a=np.clip(mask,0,1)[...,None]
    c[:]=c*(1-a)+a*np.array(color,'f')
def noise(w,h,seed,scale=1):
    return np.random.default_rng(seed).standard_normal((h,w),dtype='f')*scale
def skin():
    a=loadtex(11,2048,2048);x,y=grid(2048,2048);u=abs(x-.5);c=a[:,:,:3]
    def dab(col,X,Y,w,h,k):mix(c,col,G(u-X,w)*G(y-Y,h)*k)
    dab([.92,.36,.35],.173,.618,.093,.054,.14)
    dab([1,.82,.67],.146,.611,.051,.016,.24)
    dab([.92,.38,.31],.002,.674,.036,.024,.31)
    dab([.86,.34,.31],.412,.062,.095,.085,.34)
    dab([.78,.29,.23],.435,.94,.06,.06,.24)
    dab([.60,.22,.27],.15,.504,.113,.042,.16)
    dab([.84,.43,.36],.02,.894,.34,.054,.33)
    dab([.91,.52,.42],.322,.622,.068,.234,.15)
    dab([1,.99,.89],.004,.665,.009,.004,.78)
    dab([1,.95,.87],.006,.637,.008,.024,.29)
    dab([.7,.23,.27],.017,.749,.024,.005,.49)
    dab([.97,.41,.38],.001,.763,.036,.009,.38)
    dab([1,.99,.93],.015,.766,.006,.0016,.91)
    dab([.66,.32,.29],.001,.782,.026,.004,.19)
    rng=np.random.default_rng(107)
    for _ in range(32):
        X=rng.uniform(.068,.221);Y=.619+rng.uniform(-.007,.043)
        r=rng.uniform(.0008,.0024);dab([.69,.31,.26],X,Y,r,.9*r,rng.uniform(.15,.37))
    c+=noise(2048,2048,9,.0055)[:,:,None]
    # Perfil mais arredondado sem deslocar as órbitas ou os lábios.
    xyz=arr(j,d,face[0]['attributes']['POSITION'])
    xyz[:,2]-=.0037*G(xyz[:,0],.007)*G(xyz[:,1]-1.525,.007)*G(xyz[:,2]-.11,.009)
    limits(j['accessors'][face[0]['attributes']['POSITION']],xyz)
    del xyz
    emit(a,'Pessego',11)
    a=loadtex(15,2048,2048);c=a[:,:,:3]
    dab([.65,.27,.23],0,.068,.112,.041,.49)
    dab([.81,.36,.26],.37,.30,.121,.037,.25)
    dab([.93,.43,.34],.326,.713,.08,.047,.19)
    c+=noise(2048,2048,174,.004)[:,:,None]*(y<.49)[:,:,None]
    emit(a,'Pele',15)
    grain=noise(1024,1024,110)
    buf=np.ones((1024,1024,4),'f')
    for axis in (0,1):
        buf[:,:,1-axis]=.5+.032*(np.roll(grain,1,axis)-np.roll(grain,-1,axis))
    tex=emit(buf,'Poros')
    for i in (7,9,28):
        mats[i]['normalTexture']=dict(index=tex,scale=.24 if i!=28 else .32)
        mt(i).update(shadingToonyFactor=.66,shadingShiftFactor=-.052)
    # Luva sem dedos. Os leitos das unhas têm ilhas próprias no atlas original.
    a=np.ones((2048,2048,4),'f');c=a[:,:,:3]
    c[:]=[.32,.176,.249]
    c+=noise(2048,2048,50,.021)[:,:,None]*((u<.2)&(y<.21))[:,:,None]
    w=abs(u-.224)
    finger=(y>.70)&(u<.265)
    mix(c,[1,.832,.735],finger*1.)
    mix(c,[.95,.494,.434],finger*(.42*G(u-.214,.004)+.29*G(u-.237,.005)+.37*G(u-.193,.006)))
    mix(c,[.48,.211,.198],finger*(.37*G(u-.215,.0007)+.23*G(u-.234,.00065)))
    mix(c,[.30,.127,.188],finger*(u>.248))
    mix(c,[.93,.635,.288],finger*G(u-.25,.00075))
    nail=finger&(u<.188);mix(c,[.927,.541,.527],nail*1.)
    mix(c,[1,.842,.774],nail*(G(u-.181,.003)*.84+G(u-.162,.002)*.91))
    mix(c,[1,.98,.94],nail*G(u-.171,.005)*G((y-.002)% .02-.01,.0012)*.83)
    surface(28,emit(a,'Falanges'),shade=(.67,.48,.54))
    mt(28)['outlineWidthFactor']=.00032
def eyes():
    a=loadtex(9,2048,1024);x,y=grid(2048,1024)
    u=(abs(x-.5)-.25)/.116;v=(y-.5)/.26;r=np.hypot(u,v);t=np.arctan2(v,u)
    c=a[:,:,:3];p=np.hypot(u*1.12,(v+.05)*.86)
    ring=G(r-.703,.212)*np.clip((p-.438)*19,0,1)
    fibers=np.sin(t*97+np.sin(11*t+r*4)*3+r*5)*.055+np.cos(t*167+r*13)*.031+np.cos(t*47-r*9)*.079
    c+=(fibers*ring)[:,:,None]*[.69,1.,.89]
    mix(c,[.45,1,.91],.47*G(p-.476,.018)*(.55+.42*np.sin(38*t))*ring)
    mix(c,[.053,.079,.172],.64*G(r-.944,.05))
    mix(c,[.45,.7,1],.32*G(v+.48+.34*u*u,.065)*G(u,.59))
    mix(c,[1,1,.97],.95*G(u-.16,.045)*G(v+.35,.051))
    mix(c,[1,.965,.66],.69*G(v-.73+.47*u*u,.019)*G(u,.36))
    emit(a,'Mar_de_vidro',9)
    for i in (7,8):
        a=loadtex(i,2048,512);x,y=grid(2048,512)
        u=abs(x-.5);t=(u-.087)/.34
        arc=.54-.101*np.sin(t*pi)+.077*t
        if i==8:
            q=(y-arc)*61+6*np.sin(t*5)+t*23
            a[:,:,3]*=.83+.13*np.cos(q)+.04*np.cos(2.7*q)
            a[:,:,:3]=.84+.15*np.sin(q)[:,:,None]
            for k in range(42):
                f=(k+.5)/42;z=(t-f)*5
                yy=arc+.075+.038*np.sin(k*54)-(.109-.048*f)*z
                line=G(y-yy,.006)*np.clip(np.sin(np.clip(z,0,1)*pi)*1.7,0,1)
                a[:,:,3]=np.maximum(a[:,:,3],line*.71)
        else:
            for k in range(24):
                f=k/24;z=(u-.154-.242*f)/(.024+.029*f)
                yy=.514-(.22+.13*np.sin(3*f)+.038*np.sin(k*7))*z-.068*np.sin(z*pi)
                line=G(y-yy,.011)*np.clip((1-z)*3,0,1)*(z>0)
                a[:,:,3]=np.maximum(a[:,:,3],line*.96)
            a[:,:,:3]=.83
        emit(a,'Cilios' if i==7 else 'Sobrancelhas',i)
def textiles():
    a=loadtex(17,2048,2048);c=a[:,:,:3];x,y=grid(2048,2048)
    bias=x+.015*np.sin(y*19)
    grain=np.sin(2*pi*(x*412+y*182))*np.sin(2*pi*(y*439-x*106))
    fold=.045*np.cos(bias*161+y*9)+.036*np.cos(bias*313-y*12)
    c*=1+(.047*grain+fold*(.35+.65*G(y-.554,.102))-.13*G(y-.535,.009))[:,:,None]
    for h in (.551,.839,.846):
        mix(c,[1,.863,.48],G(y-h,.00085)*(.71+.26*np.sin(x*914)))
    mix(c,[.7,.964,.817],G(y-.817-.01*np.sin(52*x),.0011)*(np.sin(621*x)>.12)*.8)
    emit(a,'Sarja',17)
    x,y=grid(512,512)
    for name,ids in [('Vitela',[25,26,27]),('Tafetá',[19,20,21,31]),('Metal',[22,29])]:
        a=np.ones((512,512,4),'f')
        if name=='Vitela':b=.89+noise(512,512,82,.043)+.042*np.cos(251*x+4*np.sin(y*198))
        elif name=='Metal':b=.91+.065*np.cos(pi*8*x+pi*4*y)+noise(512,512,11,.008)
        else:b=.94+.042*np.cos(2*pi*123*x)*np.sin(2*pi*151*y)
        a[:,:,:3]=b[:,:,None];tex=emit(a,name)
        for i in ids:
            pbr(i)['baseColorTexture']=dict(index=tex);mt(i)['shadeMultiplyTexture']=dict(index=tex)
            if name=='Metal':mt(i).update(parametricRimColorFactor=[.37,.208,.075],parametricRimFresnelPowerFactor=2.7,rimLightingMixFactor=.62)
            p=next(p for p in meshes[3]['primitives'] if p['material']==i)
            v=A(p['attributes']['POSITION'])
            p['attributes']['TEXCOORD_0']=acc(j,d,np.column_stack((v[:,0]+.47*v[:,2],v[:,1]+.51*v[:,2]))*5,'VEC2')
def hands():
    # Subdivisão com tangentes da superfície. Mantém a costura do punho e as ilhas das unhas.
    p=next(p for p in meshes[1]['primitives'] if p['material']==28)
    a=p['attributes'];ii,local=np.unique(A(p['indices']).ravel(),return_inverse=True)
    f=local.reshape(-1,3)
    edges,ix=np.unique(np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1),axis=0,return_inverse=True)
    i0,i1=edges.T
    m,n,o=ix.reshape(3,-1)+len(ii)
    l,r,b=f.T
    f=np.vstack([np.column_stack(x) for x in [(l,m,o),(m,r,n),(o,n,b),(m,n,o)]])
    co,no,uv,bo,we=[A(a[k])[ii] for k in ('POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0')]
    delta=co[i1]-co[i0]
    def project(k):return no[k]*(delta*no[k]).sum(1,keepdims=True)
    mid=(co[i0]+co[i1])*.5
    # No leito ungueal preservar a distância entre as duas superfícies originais.
    uu=(uv[i0]+uv[i1])*.5
    influence=np.where(uu[:,1:]>.7,np.clip((abs(uu[:,:1]-.5)-.215)*80,0,1),1.)
    mid+=np.clip((project(i1)-project(i0))*.112,-.0007,.0007)*np.clip((abs(mid[:,:1])-.539)*38,0,1)*influence
    ns=no[i0]+no[i1];ns/=np.maximum(1e-7,np.linalg.norm(ns,axis=1,keepdims=True))
    weights=np.zeros((len(edges),len(j['skins'][1]['joints'])),dtype='f')
    for ix in (i0,i1):
        np.add.at(weights,(np.arange(len(ix))[:,None],bo[ix]),we[ix]*.5)
    ids=np.argsort(-weights,axis=1)[:,:4]
    ws=np.take_along_axis(weights,ids,axis=1);ws/=ws.sum(1,keepdims=True)
    p['attributes']=dict(POSITION=acc(j,d,np.vstack([co,mid])),NORMAL=acc(j,d,np.vstack([no,ns])),
        TEXCOORD_0=acc(j,d,np.vstack([uv,(uv[i0]+uv[i1])*.5]),'VEC2'),
        JOINTS_0=acc(j,d,np.vstack([bo,ids]),'VEC4',5123),
        WEIGHTS_0=acc(j,d,np.vstack([we,ws]),'VEC4'))
    p['indices']=acc(j,d,f.ravel(),'SCALAR',5123)
skin();eyes();textiles();hands()
# Duas paletas no mesmo penteado. Reflexo quebrado pela direção de cada fio.
def fibers(silver):
    x,y=grid(1024,1536)
    a=np.ones((1536,1024,4),'f')
    u=x+.008*np.sin(6*y+14*x)+.0022*np.cos(43*x+13*y)
    q=2*pi*u
    fleck=np.sin(317*q+1.3*np.cos(q*17))*.054+np.sin(151*q+y*3)*.071+np.sin(71*q)*.056
    broad=.08*np.cos(16*q+2*y)+.056*np.cos(9*q-y)
    line=y-.35-.062*np.cos(4*q)-.022*np.sin(11*q)-.024*fleck
    light=(G(line,.083)*.22+G(line,.021)*.15+G(line-.43,.075)*.095)*(.86+2*fleck)
    if silver:
        a[:,:,:3]=[.83,.823,.904]+(fleck*.69+broad*.54+light*.75-.145*G(y,.24)+.065*y)[:,:,None]*[1.,1.,.79]
    else:
        a[:,:,:3]=[.194,.168,.366]+(fleck*.52+broad*.51+light*.77)[:,:,None]*[.78,.77,1.]
        a[:,:,:3]+=y[:,:,None]**1.65*[.16,.112,.21]
    a[:,:,3]=np.clip((1.013-y-.089*(.5+.5*np.cos(q*55))**4-.045*np.sin(q*31)**8)*24,0,1)
    return emit(a,'Perola' if silver else 'Anil')
pearl=fibers(True);blue=fibers(False)
for i in (12,13,14,16,17,18,32):
    pale=i in (13,14)
    surface(i,pearl if pale else blue,'ffffff' if i not in (17,18) else ('d8d3fb' if i==17 else 'efe9ff'),
            (.67,.67,.81) if pale else (.58,.55,.79))
    mats[i].update(alphaMode='MASK',alphaCutoff=.28,doubleSided=True)
    mt(i).update(outlineWidthMode='none',outlineWidthFactor=0,
                 parametricRimColorFactor=[.068,.058,.113],parametricRimFresnelPowerFactor=3.5,rimLightingMixFactor=.65)
# O atlas da franja original ocupava um quinto da largura.
a=meshes[2]['primitives'][0]['attributes']
uv=A(a['TEXCOORD_0']);uv[:,0]*=1.46
arr(j,d,a['TEXCOORD_0'])[:]=uv
for i in (18,32):
    mats[i].update(alphaMode='BLEND')
    mats[i].pop('alphaCutoff',None)
    mt(i).update(transparentWithZWrite=True,renderQueueOffsetNumber=0)
surface(32,pearl,'fff8f3',(.64,.65,.84))
j['samplers'].append(dict(minFilter=9987,magFilter=9729,wrapS=10497,wrapT=33071))
for ix in (pearl,blue):j['textures'][ix]['sampler']=len(j['samplers'])-1
# Abrir uma janela para as sobrancelhas, sem mover o encaixe na raiz.
fr=meshes[2]['primitives'][1]
ix=np.unique(A(fr['indices']));xyz=arr(j,d,fr['attributes']['POSITION'])
x,y,z=xyz[ix].T
xyz[ix,1]+=(.013+.009*G(abs(x)-.037,.022))*np.clip((1.664-y)/.072,0,1)**1.5
limits(j['accessors'][fr['attributes']['POSITION']],xyz)
del xyz
parent={k:i for i,n in enumerate(nodes) for k in n.get('children',[])}
def pos(i):return vec(nodes[i].get('translation',[0]*3))+(pos(parent[i]) if i in parent else 0)
def bone(name,par,p):
    k=len(nodes);nodes[par].setdefault('children',[]).append(k)
    nodes.append(dict(name=name,translation=(p-pos(par)).tolist()));parent[k]=par
    return k
def capsule(k,a,b,r):
    sp['colliders'].append(dict(node=k,shape=dict(capsule=dict(offset=a,tail=b,radius=r))))
    return len(sp['colliders'])-1
neck=capsule(19,[0,-.035,0],[0,.058,0],.054)
shoulders=capsule(14,[-.142,.064,-.022],[.142,.064,-.022],.059)
back=capsule(14,[0,.02,-.018],[0,-.256,-.018],.117)
scabbard=capsule(14,[-.126,.061,-.145],[.13,-.297,-.169],.119)
sp['colliderGroups'][0]['colliders']+=[neck,shoulders,back]
sp['colliderGroups'][1]['colliders']+=[neck,shoulders]
sp['colliderGroups'].append(dict(name='Montante',colliders=[scabbard]))
def spring(name,ids,groups,stiff,drag,power,r):
    sp['springs'].append(dict(name=name,colliderGroups=groups,center=14,
        joints=[dict(node=k,hitRadius=r,stiffness=stiff*(1-.33*i/len(ids)),gravityPower=power,
                     gravityDir=[0,-1,0],dragForce=drag) for i,k in enumerate(ids)]))
for k in (31,38,40):spring('Franja '+str(k),[k,k+1],[1],4.6,.63,.045,.004)
for s in sp['springs']:
    if s['joints'][0]['node'] in (42,47):
        s['center']=14
        for i,b in enumerate(s['joints']):
            b.update(stiffness=4.8-i*.26,dragForce=.57,hitRadius=.008,gravityPower=.086)
    if s['name']=='Rabo alto':
        s['colliderGroups']=[0,2]
        for i,b in enumerate(s['joints']):
            b.update(stiffness=3.24-i*.125,dragForce=.475,hitRadius=.044,gravityPower=.16)
# Remover apenas o cabelo procedural v6. Mechas de seção elíptica têm costura UV fechada.
prims=meshes[3]['primitives']
prims[:]=[p for p in prims if p['material'] not in (16,17,18,32)]
# Retirar os aros antigos que flutuavam sobre os nós dos dedos.
bronze=next(p for p in prims if p['material']==29)
f=A(bronze['indices']).reshape(-1,3)
v=A(bronze['attributes']['POSITION'])
bronze['indices']=acc(j,d,f[np.abs(v[f,0]).mean(1)<.59].ravel(),'SCALAR',5123)
geo={}
def unit(v):return v/max(1e-10,np.linalg.norm(v))
def spline(points,u):
    k=min(len(points)-2,int(u));t=u-k
    a,b,c,e=[vec(points[max(0,min(len(points)-1,q))]) for q in (k-1,k,k+1,k+2)]
    return b+.5*t*(c-a+t*(2*a-5*b+4*c-e+t*(3*(b-c)+e-a)))
def lock(mat,line,width,depth,axis,ids,steps,n,phase=0,reverse=False):
    vs,ns,uv,fs,wt=geo.setdefault(mat,([],[],[],[],[]))
    start=len(vs);line=vec(line)
    for i,p in enumerate(line):
        t=i/(len(line)-1);tangent=unit(line[min(i+1,len(line)-1)]-line[max(i-1,0)])
        side=unit(np.cross(tangent,axis));across=np.cross(side,tangent)
        k=min(len(ids)-2,int(steps[i])) if len(ids)>1 else 0
        for h in range(n+1):
            a=2*pi*h/n;w=width[i];r=depth[i]
            vs.append(p+across*w*cos(a)+side*r*sin(a))
            ns.append(unit(across*r*cos(a)+side*w*sin(a)))
            uv.append([phase+h/n*(.38 if n>=7 else .087),.006+.991*(1-t if reverse else t)])
            wt.append((ids[k],ids[min(k+1,len(ids)-1)],steps[i]-k))
            if i and h:
                m=start+i*(n+1)+h
                fs.extend([(m-n-2,m-n-1,m),(m-n-2,m,m-1)])
def sweep(mat,line,w,depth,axis,n,phase=0,ids=(20,),steps=None,reverse=False):
    lock(mat,line,w,w*depth,axis,ids,np.zeros(len(line)) if steps is None else steps,n,phase,reverse)
# Volume de base e canais da nuca convergindo na fita.
t=np.linspace(0,1,25)
for k in range(21):
    phi=(k-10)*.159
    q=phi*(1-.91*t**2)
    ang=2.41-1.66*t
    line=np.column_stack((.109*np.sin(q)*np.sin(ang),1.594+.132*np.cos(ang)+.015*t,
                          .012-.124*np.cos(q)*np.sin(ang)-.045*t**3))
    sweep(16 if k%3 else 17,line,.0015+.019*np.sin(pi*t)**.54,.51,(cos(phi),0,sin(phi)),8,k*.137,reverse=True)
# Calota subjacente, coberta pela franja e pelas mechas penteadas.
u=np.linspace(.012,pi-.012,22)
lock(17,[(0,1.598-.122*cos(a),-.018) for a in u],.103*np.sin(u),.107*np.sin(u),
     (1,0,0),[20],np.zeros(len(u)),36,.09,True)
# A cauda central e sete grupos de pontas com inércias ligeiramente diferentes.
pon=vec([pos(i) for i in range(167,175)])
chains=[list(range(167,175))]
for k in range(7):
    phi=k*2*pi/7;chain=[]
    for i,p in enumerate(pon):
        shift=vec([cos(phi),0,sin(phi)])*.039*sin(pi*i/8)
        chain.append(bone('Maré_%02d_%d'%(k,i),chain[-1] if chain else 20,p+shift))
    chains.append(chain);spring('Anil '+str(k),chain,[0,2],3.06+.13*(k%4),.443+.023*(k%3),.14+.013*(k%4),.023)
for k in range(48):
    outer=k>=14;fine=k>=29
    phi=k*2.399963;phase=(phi%(2*pi))
    stop=7-(k%9)*.126+(0 if not fine else -.21)
    t=np.linspace(0,1,32 if not fine else 24)
    steps=stop*t
    line=[]
    for s,b in zip(t,steps):
        p=spline(pon,b);a=phi+.87*s+.28*sin(s*7+k)
        radius=(.012+(.060 if outer else .037)*sin(pi*s)**.57+.033*s**4)
        if fine:radius+=.013+.017*sin(s*pi*3+phi)
        p+=vec([cos(a),.26*sin(a),sin(a)])*radius
        p[0]+=(.056 if fine else .035)*sin(7*s+k)*s**2
        p[2]-=.026*s+.036*sin(pi*s)
        line.append(p)
    w=(.00014+(.033 if not outer else .016 if not fine else .0029)*(.41+.64*np.sin(pi*t)**.6)*(1-t**3.6))
    ix=1+round(phase*7/(2*pi))%7 if outer else 0
    sweep(18 if fine else (17 if k%4==0 else 16),line,w,.48 if outer else .77,
          (1,0,.22*cos(phi)),4 if fine else 9,k*.173,chains[ix],steps)
# Têmporas, fios escapando junto às orelhas, franja leve e nuca.
for sign in (-1,1):
    def smallchain(name,path):
        ids=[20]
        for i,(x,y,z) in enumerate(path):
            ids.append(bone(name+str(sign)+'_'+str(i),ids[-1],vec([sign*x,y,z])))
        spring(name+str(sign),ids[1:],[1],5.1,.63,.061,.006)
        return ids
    temple=smallchain('Têmpora',[(.108,1.562,.027),(.111,1.511,.019),(.109,1.446,-.007)])
    nape=smallchain('Nuca',[(.078,1.539,-.079),(.086,1.484,-.065),(.083,1.435,-.04)])
    for k in range(10):
        t=np.linspace(0,1,21);f=k/9
        path=[(.021,1.707,-.051),(.067+.009*f,1.681,.044-.055*f),
              (.093+.016*f,1.604,.064-.056*f),(.101+.012*f,1.535,.052-.066*f),
              (.099+.014*f,1.458-.019*f,.023-.064*f)]
        line=[spline(path,4*u)*[sign,1,1] for u in t]
        w=.00016+(.009 if k%2==0 else .0012)*np.sin(pi*t)**.69
        sweep(16 if k%2==0 else 18,line,w,.56,(0,0,1),7 if k%2==0 else 4,f,
              temple,np.interp(t,[0,.44,.63,.87,1],[0,0,1,2,2.8]))
    for k in range(9):
        t=np.linspace(0,1,19);f=k/8
        line=[(sign*(.032+.05*sin(2.12*u)+f*.009+.005*sin(6*u+k)),
               1.582-.149*u+.017*sin(k)*u,-.048-.036*sin(2.5*u)+.014*f+.035*u**3) for u in t]
        sweep(18,line,.00007+.00078*np.sin(t*pi)**.76,.43,(0,0,1),4,f,
              nape,np.interp(t,[0,.34,.69,1],[0,1,2,2.9]))
    for k in range(13):
        t=np.linspace(0,1,19);f=(k+.4)/13
        end=1.594-.017*f+.005*cos(k*4)+.011*sin(pi*f)
        line=[(sign*(.076*f+.006*sin(u*pi+k*.31)-.003*u),
               1.698-(1.698-end)*u,.051+.059*sin(1.61*u)-.034*f**2+.001*sin(k+4*u)) for u in t]
        root=40 if f<.38 else 38 if sign==1 else 31
        sweep(32,line,.00007+(.0011 if k%4==0 else .00051)*np.sin(t*pi)**.71,.42,
              (1,0,0),4,f,[20,root],np.clip((t-.25)*1.9,0,1))
    for k in range(6):
        t=np.linspace(0,1,29);f=k/5;root=42 if sign==1 else 47
        line=[(sign*(.064+.031*sin(2.45*u)+.009*f+.005*sin(u*6+k)),
               1.663-(.258+.027*f)*u,.054+.015*sin(6*u+k*.21)+.039*u**4) for u in t]
        sweep(32,line,.00008+.0015*np.sin(t*pi)**.67,.48,(1,0,0),4,f,
              [20,*range(root,root+5)],np.interp(t,[0,.36,.59,.8,1],[0,1,2,3,4.46]))
# Ferragens de cinto com fivela vazada, passador e pesponto em relevo.
def cord(mat,pts,r,bind,axis=(0,0,1),n=6):
    v,f=pathmesh(pts,[r]*len(pts),n=n,axis=axis)
    vs,ns,uv,fs,wt=geo.setdefault(mat,([],[],[],[],[]))
    m=len(vs);vs.extend(v);ns.extend(norms(v,f))
    uv.extend([(x*4+y*2,z*5+y*4) for x,y,z in v])
    fs.extend([tuple(m+i for i in tri) for tri in f]);wt.extend([(bind,bind,0)]*len(v))
# O verso da presilha prende as pétalas à mecha lateral.
cord(22,[(.085,1.609,.071),(.089,1.608,.083),(.09,1.608,.096)],.0038,20,(1,0,0),9)
for sign in (-1,1):
    for k in range(2):
        a=sign*(.49+.17*k)
        def belt(t,y):return vec([.143*sin(t),y+.012*sin(t),.031+.116*cos(t)])
        pts=[belt(a+.063*np.sign(cos(t))*abs(cos(t))**.43,1.106+.022*np.sign(sin(t))*abs(sin(t))**.43)
             for t in np.linspace(0,2*pi,29)]
        cord(22,pts,.0025,12,(sin(a),0,cos(a)))
        cord(29,[belt(a-.073,1.106),belt(a,1.106)+[0,.001,.003],belt(a+.067,1.106)],.0018,12)
    for k in range(22):
        a=sign*(.31+.046*k)
        cord(21,[belt(a,h)+[0,0,.001] for h in [1.119,1.122]],.00075,12,n=4)
    leg=147 if sign>0 else 160
    for h in [.267,.454]:
        pts=[(sign*(.055+(.049 if h<.3 else .064)+.001*cos(t)),h+.009*np.sign(sin(t))*abs(sin(t))**.52,
              -.034+.016*np.sign(cos(t))*abs(cos(t))**.52) for t in np.linspace(0,2*pi,29)]
        cord(22,pts,.0022,leg,(1,0,0))
        cord(29,[pts[0],pts[14]],.0018,leg,(1,0,0))
skin3=j['skins'][3];joints=skin3['joints']
for v,n,uv,f,w in geo.values():
    for a,b,t in w:
        for k in (a,b):
            if k not in joints:joints.append(k)
ib=np.tile(np.eye(4).reshape(1,16),(len(joints),1))
ib[:,12:15]=[-pos(k) for k in joints]
skin3['inverseBindMatrices']=acc(j,d,ib,'MAT4')
for mat,(v,n,uv,f,w) in geo.items():
    ji=[[joints.index(a),joints.index(b),0,0] for a,b,t in w]
    wt=[[1-t,t,0,0] for a,b,t in w]
    at=dict(POSITION=acc(j,d,v),NORMAL=acc(j,d,n),TEXCOORD_0=acc(j,d,uv,'VEC2'),
            JOINTS_0=acc(j,d,ji,'VEC4',5123),WEIGHTS_0=acc(j,d,wt,'VEC4'))
    prims.append(dict(material=mat,indices=acc(j,d,np.ravel(f),'SCALAR',5123),attributes=at))
# Eliminar somente buffers não usados. Preservar os índices de materiais e dos nós.
used=set()
for m in meshes:
    for p in m['primitives']:
        used.add(p['indices']);used.update(p['attributes'].values())
        for t in p.get('targets',[]):used.update(t.values())
used.update(s['inverseBindMatrices'] for s in j['skins'])
remap={idx:k for k,idx in enumerate(sorted(used))}
j['accessors']=[j['accessors'][idx] for idx in sorted(used)]
for m in meshes:
    for p in m['primitives']:
        p['indices']=remap[p['indices']]
        for attr in [p['attributes'],*p.get('targets',[])]:
            for name in attr:attr[name]=remap[attr[name]]
for s in j['skins']:s['inverseBindMatrices']=remap[s['inverseBindMatrices']]
# Compactar texturas órfãs deixadas pelo exportador VRoid.
refs=[]
for m in mats:
    for group in [m,m['pbrMetallicRoughness'],m['extensions']['VRMC_materials_mtoon']]:
        refs.extend(v for k,v in group.items() if k.endswith('Texture') and 'index' in v)
texids=sorted(set(v['index'] for v in refs))
j['textures']=[j['textures'][k] for k in texids]
j['images']=[j['images'][t['source']] for t in j['textures']]
for idx,tex in enumerate(j['textures']):tex['source']=idx
for ref in {id(r):r for r in refs}.values():ref['index']=texids.index(ref['index'])
buf=compact(j,d)
target=T/'iara7.vrm';save(target,j,buf)
assert target.stat().st_size<40_000_000
assert sum(j['accessors'][p['indices']]['count']//3 for m in meshes for p in m['primitives'])<=120000
shutil.copyfile(target,out)
