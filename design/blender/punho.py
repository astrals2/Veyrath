"""Mãos da Iara. Referencial normalizado VRM, rotações intrínsecas XYZ."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from gesto import *

def fingers(thumb,rows):
    pose={'Thumb':dict(zip(('Metacarpal','Proximal','Distal'),thumb))}
    for f,(splay,a,b,c) in zip(('Index','Middle','Ring','Little'),rows):
        pose[f]=dict(Proximal=[0,splay,a],Intermediate=[0,0,b],Distal=[0,0,c])
    return pose
def setup():
    return dict(
        right=fingers([[62,18,-11],[40,-31,55],[-7,-3,53]],
            [(-11,44,25,44),(-11,53,27,43),(-11,61,28,25),(-11,63,28,21)]),
        relaxed=fingers([[12,-7,4],[0,-13,6],[0,-11,4]],
            [(2,8,7,4),(1,12,12,7),(-2,16,15,9),(-5,21,18,11)]),
        palm=[.05,.0305],tilt=-18,free=.32)
def fingerQuat(a,mirror=False):
    x,y,z=a
    return X(x)@Y(-y if mirror else y)@Z(-z if mirror else z)
def curl(q,G,side,w):
    for f,segs in G.get(side,G['right']).items():
        for s,a in segs.items():
            op=fingerQuat(G['relaxed'][f][s],side=='left')
            q[side+f+s]=op.slerp(fingerQuat(a,side=='left'),float(w))
def hand_frame(G,side,shoulder,grip,blade):
    sign=1 if side=='right' else -1
    f=(grip-shoulder).normalized()+V((0,-.45,0))
    f=(f-blade*f.dot(blade)).normalized()
    palm=blade.cross(f)*sign
    tilt=Quaternion(palm,radians(sign*G['tilt']))  # cabo na diagonal da palma, como numa mão de verdade
    f=tilt@f
    return frame(-sign*f,-palm),f*G['palm'][0]+palm*G['palm'][1]
def hold(G):
    return dict(offset=[-a for a in G['palm']]+[0],blade=list(Y(G['tilt'])@V((0,0,1))),edge=list(Y(G['tilt'])@V((-1,0,0))))

# Auditoria em milímetros, com os pesos reais da luva.
def glove():
    j,d=load(OUT/'characters/iara.vrm')
    skin=j['skins'][1]
    human=j['extensions']['VRMC_vrm']['humanoid']['humanBones']
    keys={b['node']:k for k,b in human.items()}
    p=next(p for p in j['meshes'][1]['primitives'] if p['material']==28)
    a=p['attributes']
    ids=np.unique(arr(j,d,p['indices']))
    v,b,w=[arr(j,d,a[k])[ids] for k in ('POSITION','JOINTS_0','WEIGHTS_0')]
    keep=v[:,0]<-.536
    v,b,w=v[keep],b[keep],w[keep]
    bind=-arr(j,d,skin['inverseBindMatrices'])[:,12:15]
    origin=bind[skin['joints'].index(human['rightHand']['node'])]
    links=[]
    for ix in np.unique(b):
        k=keys.get(skin['joints'][ix],'')
        m=(w*(b==ix)).sum(1)
        idx=np.where(m>0)[0]
        if len(idx):links.append((k,idx,m[idx,None],(v[idx]-bind[ix])*1000,(bind[ix]-origin)*1000))
    def skinpose(G):
        q={};curl(q,G,'right',1)
        pos={};rot={}
        for f,segs in G['right'].items():
            pt=V((0,0,0));r=X(0)
            for seg in segs:
                key='right'+f+seg
                pt=pt+r@V(j['nodes'][human[key]['node']]['translation'])*1000
                r=r@q[key];pos[key]=np.array(pt);rot[key]=np.array(r.to_matrix())
        out=np.zeros_like(v)
        for k,idx,m,x,c in links:
            out[idx]+=(x@rot[k].T+pos[k] if k in rot else x+c)*m
        return out
    return skinpose,[(k,idx[m[:,0]>.49])for k,idx,m,x,c in links]
if __name__=='__main__':
    skinpose,sets=glove()
    G=setup()
    def coords():
        return (skinpose(G)-np.array(hold(G)['offset'])*1000)@np.array(Y(G['tilt']).to_matrix())
    def info():
        v=coords()
        for k,idx in sets:
            if not len(idx):continue
            p=v[idx];d=np.linalg.norm(p[:,:2]/[20,15.5],axis=1)
            print(k,len(idx),np.round(p.mean(0),1),np.round(p[d.argmin()],1),round(d.min(),3),round(p[:,2].max(),1))
    info()
    if 'fit' in sys.argv:
        def score():
            v=coords()
            # Envelope conservador inclui a fita de seda em qualquer rotação.
            d=np.linalg.norm(v[:,:2],axis=1)
            total=(np.minimum(0,d-19.7)**2).sum()*2
            for k,idx in sets:
                if not len(idx) or k=='rightLowerArm':continue
                p=v[idx];x,y,z=p.mean(0)
                total+=1.2*(d[idx].min()-19)**2
                if 'Thumb' in k:
                    a,b,c=([32,-1,27] if 'Meta' in k else [22,-19,27] if 'Prox' in k else [5,-34,16])
                    total+=.65*((x-a)**2+(y-b)**2+(z-c)**2)
                elif k!='rightHand':
                    c=next(z0 for f,z0 in zip(('Index','Middle','Ring','Little'),(24,7,-9,-25)) if f in k)
                    a,b=((-21,19) if 'Prox' in k else (-27,-7) if 'Inter' in k else (-7,-24))
                    total+=.6*((x-a)**2+(y-b)**2)+1.2*(z-c)**2
            return total
        params=[(G['palm'],0,.001,.038,.056),(G['palm'],1,.001,.024,.036),(G,'tilt',1,-20,-14)]
        for f,segs in G['right'].items():
            for i,a in enumerate(segs.values()):
                if f=='Thumb':
                    params.extend([(a,j,4,-85,90)for j in range(3)])
                else:
                    if not i:params.append((a,1,2,-11,11))
                    params.append((a,2,3,[22,25,16][i],[80,85,72][i]))
        rng=np.random.default_rng(16)
        for step in [2]*6+[1]*7+[.5]*8+[.25]*6:
            for i in rng.permutation(len(params)):
                obj,key,delta,lo,hi=params[i]
                x=obj[key];best=(score(),x)
                for sign in (-1,1):
                    obj[key]=min(hi,max(lo,x+sign*delta*step))
                    best=min(best,(score(),obj[key]))
                obj[key]=best[1]
        print(G);info()
