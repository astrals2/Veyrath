"""Iara. Remodelagem e pintura da base CC0 da pixiv, exportação VRM 1.0."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
import atelier
j,d=load(T/'Victoria_Rubin.vrm')
T=atelier.T=OUT.parent/'blender'/'provas_v6'
T.mkdir(exist_ok=True)
old=j['extensions']['VRM'];nodes=j['nodes'];mats=j['materials'];meshes=j['meshes']
# Bake the change of forward axis into the bind pose, including all facial shapes.
flip=vec([-1,1,-1])
for n in nodes:
    n['translation']=(vec(n.get('translation',[0]*3))*flip).tolist()
for i,a in enumerate(j['accessors']):
    v=arr(j,d,i)
    if a['type']=='VEC3':
        v[:]*=flip
        if 'min' in a:limits(a,v)
    if a['type']=='MAT4':v[:,12:15]*=flip
P={0:np.zeros(3),1:np.zeros(3),2:np.zeros(3)}
for i,n in enumerate(nodes):
    for k in n.get('children',[]):P[k]=P.get(i,vec([0,0,0]))+vec(nodes[k]['translation'])
def bone(name,parent,p):
    idx=len(nodes);P[idx]=vec(p)
    nodes.append(dict(name=name,translation=(P[idx]-P[parent]).tolist()))
    nodes[parent].setdefault('children',[]).append(idx)
    return idx
bones={b['bone'].replace('ThumbProximal','ThumbMetacarpal').replace('ThumbIntermediate','ThumbProximal'):dict(node=b['node']) for b in old['humanoid']['humanBones']}
ex={}
for g in old['blendShapeMaster']['blendShapeGroups']:
    key={'a':'aa','i':'ih','u':'ou','e':'ee','o':'oh','blink':'blink','blink_l':'blinkLeft','blink_r':'blinkRight','angry':'angry','fun':'relaxed','joy':'happy','sorrow':'sad'}.get(g['presetName'])
    if key:ex[key]=dict(morphTargetBinds=[dict(node=b['mesh'],index=b['index'],weight=b['weight']/100)for b in g['binds']])
meta=dict(name='Iara',version='1.0',authors=['Mirante da Aurora'],references=['https://vroid.pixiv.help/hc/ja/articles/360014900233'],copyrightInformation='Iara, Mirante da Aurora. Base CC0 by pixiv Inc.',licenseUrl='https://vrm.dev/licenses/1.0/',avatarPermission='everyone',commercialUsage='corporation',creditNotation='unnecessary',allowRedistribution=True,modification='allowModificationRedistribution')
spring=dict(specVersion='1.0',colliders=[],colliderGroups=[],springs=[])
j['extensions']={'VRMC_vrm':dict(specVersion='1.0',meta=meta,humanoid=dict(humanBones=bones),expressions=dict(preset=ex)),'VRMC_springBone':spring}
j['extensionsUsed']=['KHR_materials_unlit','VRMC_vrm','VRMC_materials_mtoon','VRMC_springBone']
j['asset']=dict(version='2.0',generator='Blender / Mirante da Aurora')
for node,offset,r in [(20,[0,.084,-.001],.1),(14,[0,.006,0],.105),(13,[0,0,.025],.108),(3,[0,-.03,0],.135)]:
    spring['colliders'].append(dict(node=node,shape=dict(sphere=dict(offset=offset,radius=r))))
spring['colliderGroups']=[dict(name='Costas',colliders=[0,1,2,3]),dict(name='Rosto',colliders=[0])]
def chain(name,ids,stiff,drag,gravity,r,coll=None):
    joints=[dict(node=k,hitRadius=r,stiffness=stiff*(1-.32*i/len(ids)),gravityPower=gravity,gravityDir=[0,-1,0],dragForce=drag)for i,k in enumerate(ids)]
    s=dict(name=name,joints=joints)
    if coll==0:s['center']=14
    if coll is not None:s['colliderGroups']=[coll]
    spring['springs'].append(s)
for idx in [5,9,140,144,153,157]:chain(nodes[idx]['name'],[idx,idx+1,idx+2],2.5,.56,.055,.012)
for idx in [42,47]:chain(nodes[idx]['name'],list(range(idx,idx+5)),1.6,.42,.085,.009,1)
# Hand-painted palette masks preserve embroidery, lace, lash cutouts and folds.
def dye(i):
    def brush(a,x,y):
        c=a[:,:,:3];r,g,b=c.copy().transpose(2,0,1)
        if i==17:
            gold=(g>b+.16)&(r>g+.055)
            pink=(r-g>.065)&(b>g+.02)
            ivory=(y<.47)&~pink
            panels=(y>.52)&(b<g-.032)
            trim=(abs(y-.479)<.006)|(abs(y-.512)<.005)
            c[:]=np.where(ivory[:,:,None],vec([1,.96,.825]),np.where(panels[:,:,None],vec([.06,.48,.43]),vec([.07,.26,.31])))*(.28+.72*g[:,:,None])
            c[pink]=vec([.095,.64,.55])*(.35+.65*g[pink,None])
            c[gold|np.broadcast_to(trim,g.shape)]=vec([.98,.72,.27])
            edge=(y>.59)&(abs(r-g)<.045)&(g>.85)
            c[edge]=vec([1,.89,.64])
            waist=(y>.469)&(y<.522)&(x>.262)&(x<.738)
            c[waist]=vec([.13,.32,.33])*(.42+.58*g[waist,None])
            seam=waist&(abs(abs(x-.5)-.068-(y-.48)*.6)<.002)
            c[seam]=vec([.94,.71,.31])
        if i==18:c[:]=np.where((g>b+.04)[:,:,None],vec([1,.72,.29]),vec([.32,.16,.125]))*r[:,:,None]
        if i==15:
            socks=(y>.493)&((abs(x-.5)>.26)|(y<.77))
            c[socks]=vec([.125,.155,.255])*(.36+.64*g[socks,None])
            c[socks & (y<.638)]=vec([.09,.115,.197])*(.36+.64*g[socks & (y<.638),None])
        from aurora import pigment
        pigment(i,c,x,y)
    return brush
for i in (9,11,15,17,18,22,25):
    v=j['bufferViews'][j['images'][i]['bufferView']];o=v.get('byteOffset',0)
    src=T/f'tear_{i}.png';src.write_bytes(d[o:o+v['byteLength']])
    tex(j,d,i,src,dye(i),2048 if i in (17,15,11) else 1024)
    src.unlink()
(T/'atelier.png').unlink(missing_ok=True)
def toon(m,shade,width=0):
    m.pop('normalTexture',None);m.pop('emissiveTexture',None)
    mt=dict(specVersion='1.0',shadeColorFactor=shade,shadingShiftFactor=-.085,shadingToonyFactor=.79,giEqualizationFactor=.86,outlineWidthMode='worldCoordinates' if width else 'none',outlineWidthFactor=width,outlineColorFactor=rgb('271c40'),outlineLightingMixFactor=.12)
    p=m['pbrMetallicRoughness']
    if 'baseColorTexture'in p:mt['shadeMultiplyTexture']=p['baseColorTexture']
    m['extensions']={'KHR_materials_unlit':{},'VRMC_materials_mtoon':mt}
    if m.get('alphaMode')=='MASK':m['alphaCutoff']=.36
for i,m in enumerate(mats):
    p=m['pbrMetallicRoughness'];c={2:'37203c',3:'27152f',4:'473356',12:'433e80',13:'433879',14:'464087',15:'e9a533'}.get(i)
    if c:p['baseColorFactor']=rgb(c)+[1]
    shade=vec(p['baseColorFactor'][:3])*vec([.74,.54,.56] if i in [7,9] else [.49,.55,.76])
    toon(m,shade.tolist(),.00115 if i in (7,9,10,11,13,14) else 0)
    if i in (13,14):m['extensions']['VRMC_materials_mtoon'].update(parametricRimColorFactor=[.16,.115,.23],parametricRimFresnelPowerFactor=4.0,rimLightingMixFactor=.65)
def material(name,color,width=.001):
    c=rgb(color);m=dict(name=name,pbrMetallicRoughness=dict(baseColorFactor=c+[1],metallicFactor=0,roughnessFactor=.8),doubleSided=True)
    toon(m,(vec(c)*[.52,.51,.68]).tolist(),width);mats.append(m)
    return len(mats)-1
indigo=material('Índigo','332e65');violet=material('Ameixa','484688');light=material('Reflexo de seda','6563ae',0)
amber=material('Açafrão','ffa91c');honey=material('Dobra de seda','dc681d');butter=material('Pesponto','ffdf79',0)
gold=material('Latão','eda945');jade=material('Amazonita','18d2ad');glint=material('Luz','acfff0',0)
hide=material('Couro','653d32');suede=material('Camurça','955331');dark=material('Sola','392536')
# Keep fringe and two front locks. Rebuild the crown swept to a high knot.
hair=meshes[2];hp=hair['primitives']
hair['primitives']=hp[11:25]
hair['name']='Franja'
for m in meshes:
    groups={}
    for p in m['primitives']:groups.setdefault(p['material'],[]).append(p)
    m['primitives']=[]
    for mat,parts in groups.items():
        p=parts[0]
        if len(parts)>1:
            assert all(q['attributes']==p['attributes'] for q in parts)
            p['indices']=acc(j,d,np.concatenate([arr(j,d,q['indices']).ravel() for q in parts]),'SCALAR',5123)
        m['primitives'].append(p)
# The accessories share a single skin and are grouped by fabric.
geo={}
def add(mat,shape,boneid):
    v,f=shape;vs,fs,weights=geo.setdefault(mat,([],[],[]));offset=len(vs)
    vs.extend(v);fs.extend([[i+offset for i in face]for face in f])
    weights.extend([boneid]*len(v) if isinstance(boneid,int)else boneid)
def orb(mat,center,radii,bind,n=14):
    x,y,z=center;rx,ry,rz=radii
    add(mat,loft([oval(x,y+ry*sin(a),z,rx*cos(a),rz*cos(a),n) for a in np.linspace(-1.54,1.54,9)]),bind)
def ribbon(name,parent,points):
    ids=[]
    for k,pos in enumerate(points):ids.append(bone(name+'_'+str(k),ids[-1] if ids else parent,pos))
    return ids
def smoothweights(f,n,ids):
    result=[]
    for u in f:
        k=min(len(ids)-2,int(u));result.extend([(ids[k],ids[k+1],u-k)]*n)
    return result
def sample(points,u):
    k=min(len(points)-2,int(u));t=u-k
    a,b,c,e=[vec(points[max(0,min(len(points)-1,q))]) for q in (k-1,k,k+1,k+2)]
    return b+.5*t*(c-a+t*(2*a-5*b+4*c-e+t*(3*(b-c)+e-a)))
orb(indigo,(0,1.598,-.019),(.104,.125,.108),20,32)
for k in range(15):
    phi=(k-7)*.225
    line=[]
    for v in np.linspace(0,1,16):
        angle=2.32-1.56*v
        q=phi*(1-.89*v**2)
        line.append([.109*sin(q)*sin(angle),1.594+.133*cos(angle)+.016*v,.012-.124*cos(q)*sin(angle)-.045*v**3])
    widths=[.003+.021*(sin(pi*v)**.48) for v in np.linspace(0,1,16)]
    add(indigo if k%3 else violet,pathmesh(line,widths,[.009]*16,8,axis=(cos(phi),0,sin(phi))),20)
pon=[(0,1.699,-.115),(0,1.714,-.199),(.006,1.623,-.248),(.02,1.484,-.263),(.009,1.325,-.257),(-.032,1.156,-.28),(-.036,1.011,-.323),(.025,.91,-.376)]
tail=ribbon('Trança',20,pon);chain('Rabo alto',tail,3.35,.54,.23,.042,0)
for k in range(13):
    angle=2*pi*k/13;u=np.linspace(0,7-(k%5)*.27,27);v=u/u[-1]
    pts=[];w=[];shine=[]
    for a,s in zip(u,v):
        pos=sample(pon,a);phase=angle+1.6*s
        pos+=vec([cos(phase),.18*sin(phase),sin(phase)])*(.01+.053*sin(pi*s)**.55+.032*s**4)
        pos[0]+=.032*sin(7*s+k)*s**2
        pts.append(pos);w.append(.001+(.024+.012*sin(pi*s))*(1-s**4))
        shine.append(pos+vec([cos(phase),0,sin(phase)])*w[-1]*.79)
    add(violet if k%3==0 else indigo,pathmesh(pts,w,[q*.82 for q in w],9),smoothweights(u,9,tail))
    if k%2==0:add(light,pathmesh(shine,[.001+.003*sin(s*pi) for s in v],n=5),smoothweights(u,5,tail))
orb(gold,pon[0],(.056,.055,.041),20)
orb(amber,(0,1.701,-.145),(.058,.055,.038),20)
for sign in [-1,1]:
    add(amber,pathmesh([(sign*x,y,z) for x,y,z in [(.01,1.69,-.136),(.06,1.716,-.126),(.091,1.713,-.15),(.115,1.684,-.191)]],[.012,.022,.017,.001],[.008]*4,9,axis=(0,1,0)),20)
# Folded scarf, gold stitched tails, cabochon and map case.
for mat,ys in [(honey,[(1.327,.119,.116),(1.37,.154,.117),(1.417,.108,.096)]),(amber,[(1.351,.127,.122),(1.386,.163,.121),(1.409,.133,.11),(1.439,.091,.09)]),(butter,[(1.365,.144,.124),(1.37,.151,.125)])]:
    add(mat,loft([oval(0,y,.012,x,z,40,-.018,.012)for y,x,z in ys]),14)
for sign in (-1,1):
    points=[(sign*x,y,z) for x,y,z in [(.074,1.397,-.073),(.135,1.357,-.113),(.182,1.254,-.127),(.204,1.134,-.136),(.234,1.04,-.181),(.268,.958 if sign==1 else 1.007,-.212)]]
    ids=ribbon('Lenço'+str(sign),14,points);chain('Fita '+str(sign),ids,2,.48,.12,.011,0)
    f=np.linspace(0,5,19);line=[sample(points,u) for u in f];widths=[.034+.011*sin(i*.5) for i in f];widths[-1]=.002
    add(amber,pathmesh(line,widths,[.005]*len(line),8),smoothweights(f,8,ids))
    for side in (-1,1):
        border=[p+vec([side*w*.77,0,-.004])for p,w in zip(line,widths)]
        add(butter,pathmesh(border,[.0018]*len(border),n=5),smoothweights(f,5,ids))
for mat,y,z,rx in [(gold,1.342,.142,.036),(jade,1.342,.154,.026),(glint,1.355,.167,.006)]:
    orb(mat,(.023,y,z),(rx,rx*1.18,rx*.54),14)
for mat,y,w in [(hide,1.112,.052),(suede,1.128,.013),(gold,1.089,.005)]:
    add(mat,loft([oval(0,h,.031,.144-(h-1.085)*.39,.12-(h-1.085)*.58,36,0,.012)for h in (y-w/2,y+w/2)]),12)
orb(gold,(.014,1.108,.145),(.038,.03,.009),12)
orb(dark,(.014,1.108,.153),(.024,.015,.006),12)
for mat,x,y,z,r in [(hide,.111,1.017,-.096,(.066,.079,.055)),(suede,.116,1.046,-.102,(.067,.055,.057)),(gold,.148,1.025,-.15,(.01,.012,.012))]:orb(mat,(x,y,z),r,3)
for sign,bind in [(1,147),(-1,160)]:
    for mat,profile in [(hide,[(.125,.045,-.03,.046),(.181,.043,-.034,.047),(.215,.044,-.04,.043),(.325,.058,-.045,.058),(.413,.067,-.04,.069),(.465,.064,-.032,.065)]),(suede,[(.428,.07,-.038,.071),(.482,.074,-.032,.071)]),(gold,[(.454,.073,-.033,.072),(.461,.074,-.033,.073)]),(dark,[(.171,.05,-.033,.052),(.196,.05,-.034,.051)])]:
        add(mat,loft([oval(sign*(.044+(y-.14)*.041),y,z,rx*.842,rz,20,0,.008*sign) for y,rx,z,rz in profile]),bind)
exec((Path(__file__).parent/'filigrana.py').read_text(encoding='utf8'))
# Pack one set of weighted accessories. The original skeleton has identity rest rotations.
joints=sorted(set(q for _,_,weights in geo.values() for w in weights for q in ([w] if isinstance(w,int)else w[:2])))
ib=[]
for k in joints:
    matrix=np.eye(4);matrix[3,:3]=-P[k];ib.append(matrix.flatten())
skin=dict(joints=joints,skeleton=2,inverseBindMatrices=acc(j,d,ib,'MAT4'))
prim=[]
for mat,(v,f,weights) in geo.items():
    idx=[];wt=[]
    for w in weights:
        a,b,t=(w,w,0) if isinstance(w,int) else w
        idx.append([joints.index(a),joints.index(b),0,0]);wt.append([1-t,t,0,0])
    attributes=dict(POSITION=acc(j,d,v),NORMAL=acc(j,d,norms(v,f)),JOINTS_0=acc(j,d,idx,'VEC4',5123),WEIGHTS_0=acc(j,d,wt,'VEC4'))
    attributes['COLOR_0']=acc(j,d,patina(mat,vec(v)))
    prim.append(dict(material=mat,indices=acc(j,d,np.ravel(f),'SCALAR',5123),attributes=attributes))
j['scenes'][0]['nodes'].append(len(nodes));nodes.append(dict(name='Iara_Atelier',mesh=len(meshes),skin=len(j['skins'])))
j['skins'].append(skin);meshes.append(dict(name='Traje da cartógrafa',primitives=prim))
j['images'].pop();j['textures'].pop()
save(OUT/'characters/iara.vrm',j,compact(j,d))
