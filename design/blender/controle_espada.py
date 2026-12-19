"""Auditoria geométrica das tomadas exportadas, no sistema de coordenadas do jogador."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from gesto import *
from mathutils.bvhtree import BVHTree
cfg=json.loads((OUT.parent/'character/weapon.json').read_text(encoding='utf8'))
vrm,d=load(OUT/'characters/iara.vrm')
bones={b['node']:h for h,b in vrm['extensions']['VRMC_vrm']['humanoid']['humanBones'].items()}
par={c:i for i,n in enumerate(vrm['nodes'])for c in n.get('children',[])}
def link(i):
    while i not in bones or bones[i] not in names:
        if i not in par:return 'hips'
        i=par[i]
    return bones[i]
rest=fk({'hips':X(0)},off['hips'])[0]
parts={}
for n in vrm['nodes']:
    if 'mesh' not in n or 'skin' not in n:continue
    joints=vrm['skins'][n['skin']]['joints']
    for prim in vrm['meshes'][n['mesh']]['primitives']:
        mat=prim['material']
        if mat not in (7,9,10,19,20,25,26,28):continue
        a=prim['attributes'];f=arr(vrm,d,prim['indices']).reshape(-1,3)
        v=arr(vrm,d,a['POSITION'])
        if mat==10:f=f[abs(v[f,0]).mean(1)<.155+(v[f,1].mean(1)<1.14)*.22]
        if mat in (19,20):f=f[v[f,1].mean(1)>1.32]
        if mat==28:f=f[abs(v[f,0]).mean(1)>.564]
        if mat==9:f=f[abs(v[f,0]).mean(1)<.22]
        uniq,remap=np.unique(f.ravel(),return_inverse=True)
        ids=arr(vrm,d,a['JOINTS_0'])[uniq]
        w=arr(vrm,d,a['WEIGHTS_0'])[uniq]
        links=[]
        w=w/np.maximum(w.sum(axis=1,keepdims=True),.00001)
        for joint in np.unique(ids):
            k=link(joints[joint]);weights=(w*(ids==joint)).sum(1)
            idx=np.where(weights>.00001)[0]
            if len(idx):links.append((k,idx,v[uniq[idx]]-vec(rest[k]),weights[idx,None]))
        parts[mat]=(len(uniq),links,remap.reshape(-1,3).tolist())
def mesh(mat,p,w):
    n,links,faces=parts[mat];pts=np.zeros((n,3))
    for key,ids,v,weights in links:
        pts[ids]+=(v@np.array(w[key].to_matrix()).T+vec(p[key]))*weights
    return pts,faces
def check(i,name,duration):
    hits={};get=clips[i];nearest=100;lo=100
    for t in np.linspace(0,duration,round(duration*(65 if i==2 else 32))+1):
        q,pos=get(name,t)
        if name in ('Jog_Fwd_Loop','Sprint_Loop'):
            z=fk(q,pos)[0];tw=max(-1,min(1,(z['leftFoot'].z-z['rightFoot'].z)/.62))*7
            q['upperChest']=Y(tw)@q['upperChest'];q['hips']=Y(-tw*.5)@q['hips']
            lean=13 if name.startswith('Sprint') else 0
            q['spine']=q['spine']@X(.6*lean);q['chest']=q['chest']@X(.4*lean)
        p,w=fk(q,pos)
        sh=cfg['sheath'];di=V(sh['direction']).normalized();shq=w['hips']@frame(di,-V(sh['up']))
        mouth=pos+w['hips']@V(sh['position'])
        h=w['rightHand'];grip=p['rightHand']+h@V(cfg['hold']['offset'])
        axis=h@V(cfg['hold']['blade']);up=-(h@V(cfg['hold']['edge']))
        P=cfg['points']
        blade=[grip+axis*(s-P['grip'])+up*(.5*(s-P['mouth']+.016)**2/5.925)for s in np.linspace(P['bladeBase'],P['tip'],20)]
        if name in ('draw','iai','sheathe'):
            if (name=='sheathe' and t>cfg['moves'][name]['attach']) or (name in ('draw','iai') and t<cfg['moves'][name]['attach']):blade=[]
        palm,faces=mesh(28,p,w)
        if i==2:
            # Ao fechar a mão, as falanges dobram para dentro do cabo.
            ids=np.linalg.norm(palm-vec(p['rightHand']),axis=1)<.175
            palm[ids]=vec(grip)+.32*(palm[ids]-vec(grip))
            two=cfg['moves'][name].get('twoHanded')
            if two and two[0]<t<two[1]:
                ids=np.linalg.norm(palm-vec(p['leftHand']),axis=1)<.175
                palm[ids]=vec(p['leftHand'])+(palm[ids]-vec(p['leftHand']))*.5
        hands=BVHTree.FromPolygons(palm.tolist(),faces,all_triangles=True)
        for mat in (10,19,25,26,9,7):
            pts,fs=mesh(mat,p,w)
            if mat==7 and i!=1:continue
            tree=BVHTree.FromPolygons(pts.tolist(),fs,all_triangles=True)
            overlap=hands.overlap(tree)
            if overlap:
                pt=V(palm[faces[overlap[0][0]][0]])
                side=min(('left','right'),key=lambda s:(pt-p[s+'Hand']).length)
                hits.setdefault(side+str(mat),[]).append(round(float(t),3))
                if 'detail' in sys.argv:print(name,round(float(t),3),mat,side,np.round(vec(w['hips'].inverted()@(pt-pos)),3),np.round([vec(w['hips'].inverted()@(V(pts[v])-pos))for v in fs[overlap[0][1]]],2).flatten())
            if i==2 and blade:
                for a,b in zip(blade,blade[1:]):
                    if tree.ray_cast(a,b-a,(b-a).length)[0] is not None:
                        hits.setdefault('blade'+str(mat),[]).append(round(float(t),3));break
        if i==2 and blade:
            for point in blade:
                local=shq.inverted()@(point-mouth)
                if 0<local.x<P['tip']-P['mouth']+.026:
                    delta=math.hypot(local.y-.5*(local.x+.016)**2/5.925,local.z)
                    if delta<.04 and delta>.009:hits.setdefault('rail',[]).append(round(float(t),3))
            lo=min(lo,min(a.y for a in blade))
    print(name,round(lo,3),{k:(min(v),max(v),len(v)) for k,v in hits.items()},flush=True)
clips=[readclip(i)for i in range(3)]
for i,source in enumerate(hero['animations']['sources'][:3]):
    j,b=load(OUT.parent/source['file'])
    for a in j['animations']:
        if i==0 and a['name'] not in ('Idle_Loop','Walk_Loop','Jog_Fwd_Loop','Sprint_Loop'):continue
        ts=max(float(arr(j,b,s['input'])[-1,0]) for s in a['samplers'])
        if sys.argv[-1]=='all' or a['name'] in sys.argv:check(i,a['name'],ts)
