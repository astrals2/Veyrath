"""Cinemática da Iara e amostragem dos GLB no espaço normalizado do avatar."""
from atelier import *
from mathutils import Quaternion,Matrix
from math import radians,degrees
V=Vector
def X(a):return Quaternion((1,0,0),radians(a))
def Y(a):return Quaternion((0,1,0),radians(a))
def Z(a):return Quaternion((0,0,1),radians(a))
def quat(v):return Quaternion((v[3],*v[:3])).normalized()
hero=json.loads((OUT.parent/'character/hero.json').read_text(encoding='utf8'))
mp=hero['animations']['sources'][1]['boneMap']
nodes=load(OUT/'anims/mare.glb')[0]['nodes']
names=list(mp.values())
parent={names[k]:names[i]for i,n in enumerate(nodes)for k in n.get('children',[])}
off={h:V(n['translation']) for h,n in zip(names,nodes)}
def fk(q,pos):
    w={};p={}
    for h in names:
        if h=='hips':p[h]=pos;w[h]=q[h]
        else:
            b=parent[h];p[h]=p[b]+w[b]@off[h];w[h]=w[b]@q.get(h,X(0))
    return p,w
def frame(x,y):
    x=x.normalized();z=x.cross(y).normalized()
    return Matrix((x,z.cross(x),z)).transposed().to_quaternion()
def ik(q,root,side,chain,target,pole,orient):
    a,b,c=[side+n for n in chain]
    p,w=fk(q,root);o=p[a]
    l=off[b].length;r=off[c].length
    d=target-o;L=min(d.length,l+r-.00035);u=d.normalized()
    f=(L*L+l*l-r*r)/(2*L)
    joint=u*f+(pole-u*pole.dot(u)).normalized()*sqrt(max(0,l*l-f*f))
    distal=u*L-joint
    # Posição do cotovelo define o plano de flexão e a rotação do bíceps.
    arm='Arm' in a
    normal=joint.cross(distal).normalized()
    local=V((0,1 if side=='right' else -1,0)) if arm else V((1,0,0))
    upper=frame(joint,normal)@frame(off[b],local).inverted()
    lower=frame(distal,normal)@frame(off[c],local).inverted()
    q[a]=w[parent[a]].inverted()@upper
    q[b]=upper.inverted()@lower
    q[c]=lower.inverted()@orient
    return d.length-L
def sample(j,d,anim,t):
    local={};trans={}
    for i,n in enumerate(j['nodes']):
        local[i]=quat(n.get('rotation',[0,0,0,1]))
        trans[i]=V(n.get('translation',[0]*3))
    if anim:
        for ch in anim['channels']:
            k=ch['target']['node'];s=anim['samplers'][ch['sampler']]
            times=arr(j,d,s['input']).ravel();v=arr(j,d,s['output'])
            i=max(0,min(len(v)-2,int(np.searchsorted(times,t))-1))
            u=float(np.clip((t-times[i])/max(1e-8,times[i+1]-times[i]),0,1)) if len(v)>1 else 0
            if ch['target']['path']=='rotation':local[k]=quat(v[i]).slerp(quat(v[min(i+1,len(v)-1)]),u)
            else:trans[k]=V(v[i]).lerp(V(v[min(i+1,len(v)-1)]),u)
    p={};w={}
    def traverse(i,wp,wq):
        n=j['nodes'][i];a=wp+wq@trans[i];b=wq@local[i]
        if n.get('name') in mp:
            h=mp[n['name']];p[h]=a;w[h]=b
        for c in n.get('children',[]):traverse(c,a,b)
    for i in j['scenes'][0]['nodes']:traverse(i,V((0,0,0)),X(0))
    return p,w
def readclip(index):
    j,d=load(OUT.parent/hero['animations']['sources'][index]['file'])
    p,w=sample(j,d,None,0)
    a=frame(p['leftUpperLeg']-p['rightUpperLeg'],p['head']-p['hips']).inverted()
    tr,_=fk({'hips':X(0)},off['hips'])
    corr={h:X(0) for h in names}
    for k,h in parent.items():
        if k.endswith('Shoulder') or k.endswith('UpperLeg'):continue
        corr[h]=(tr[k]-tr[h]).normalized().rotation_difference((a@(p[k]-p[h])).normalized())
    ratio=(tr['hips']-tr['leftFoot']).y/(a@(p['hips']-p['leftFoot'])).y
    def get(name,t):
        anim=next(m for m in j['animations'] if m['name']==name)
        pt,wt=sample(j,d,anim,t)
        wo={h:a@wt[h]@w[h].inverted()@a.inverted()@corr[h] for h in names}
        q={h:(wo[parent[h]].inverted()@wo[h] if h in parent else wo[h]) for h in names}
        pos=off['hips'].copy();pos.y+=(a@(pt['hips']-p['hips'])).y*ratio
        if index!=2:
            for s,side in [(1,'left'),(-1,'right')]:
                key=side+'UpperArm'
                q[key]=Z(s*hero['model']['armOut'])@q[key]
        return q,pos
    return get
arm=('UpperArm','LowerArm','Hand')
leg=('UpperLeg','LowerLeg','Foot')

# Inverso da calibração de repouso. O centro da cabeça fica 14 mm atrás da pelve.
rest,_=fk({'hips':X(0)},off['hips'])
align=frame(rest['leftUpperLeg']-rest['rightUpperLeg'],rest['head']-rest['hips']).inverted()
calib={h:X(0)for h in names}
for k,h in parent.items():
    if k.endswith('Shoulder') or k.endswith('UpperLeg'):continue
    d=off[k].normalized();calib[h]=d.rotation_difference(align@d)
def encode(q,root):
    _,w=fk(q,root)
    src={h:align.inverted()@w[h]@calib[h].inverted()@align for h in names}
    ratio=(align@(rest['hips']-rest['leftFoot'])).y/(rest['hips']-rest['leftFoot']).y
    pos=off['hips'].copy();pos.y+=(root.y-pos.y)*ratio/(align@V((0,1,0))).y
    return {h:(src[parent[h]].inverted()@src[h] if h in parent else src[h])for h in names},pos
def carry3(q,root):
    """Como `encode`, com a pelve também de lado e para a frente (`rootXZ` na fonte do hero.json)."""
    qs,_=encode(q,root)
    ratio=(align@(rest['hips']-rest['leftFoot'])).y/(rest['hips']-rest['leftFoot']).y
    return qs,off['hips']+align.inverted()@((root-off['hips'])*ratio)
