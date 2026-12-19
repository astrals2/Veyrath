"""Transferência das passadas CC0 para a Iara e ajuste do balanço às mangas e à cintura."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from gesto import *
hero['animations']['sources'][0]['file']='assets/anims/iara.glb'
get=readclip(0)
j=dict(asset=dict(version='2.0',generator='Mirante / Passos · Blender 5.3'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,accessors=[],bufferViews=[],animations=[])
d=bytearray()
def adjust(key,t):
    q,root=get(key,t)
    for s,side in [(1,'left'),(-1,'right')]:
        p,w=fk(q,root)
        a=side+'UpperArm';hand=side+'Hand'
        # A palma e as pontas dos dedos têm raios diferentes no arco da passada.
        for i in range(3):
            p,w=fk(q,root)
            center=p[hand]+w[hand]@V((s*.087,-.004,.006))
            rel=w['hips'].inverted()@(center-root)
            goal=.321 if key in ('Idle_Loop','Walk_Loop') else .306
            goal-=min(.14,max(0,abs(rel.z)-.115)*.77)
            goal-=min(.09,max(0,rel.y-.12)*.52)
            delta=goal-s*rel.x
            if delta<.001:break
            direction=center-p[a]
            dest=direction+w['hips']@V((s*delta,0,0))
            q[a]=w[side+'Shoulder'].inverted()@direction.rotation_difference(dest)@w[a]
        if side=='left':
            # A mão passa pela frente da boca da bainha. Acima da cintura volta ao balanço original.
            p,w=fk(q,root)
            rel=w['hips'].inverted()@(p[hand]-root)
            u=np.clip((.24-rel.y)/.14,0,1)
            if key in ('Idle_Loop','Walk_Loop'):
                dz=max(0,.141-.36*(rel.x-.26)-rel.z)*u
            else:
                dz=.0
            dx=max(0,.355-rel.x)*u*max(0,1-abs(rel.z)/.245)
            direction=p[hand]-p[a]
            dest=direction+w['hips']@V((dx,0,dz))
            q[a]=w[side+'Shoulder'].inverted()@direction.rotation_difference(dest)@w[a]
        q[a]=Z(-s*hero['model']['armOut'])@q[a]
    return encode(q,root)
for name,dur in [('Idle_Loop',2.5),('Walk_Loop',4/3),('Jog_Fwd_Loop',28/30),('Sprint_Loop',2/3),('Jump_Start',4/3),('Jump_Loop',2.5)]:
    times=np.linspace(0,dur,round(dur*60)+1)
    poses=[adjust(name,float(t)) for t in times]
    if name.endswith('Loop'):poses[-1]=poses[0]
    anim=dict(name=name,samplers=[],channels=[]);j['animations'].append(anim)
    time=acc(j,d,times,'SCALAR');limits(j['accessors'][time],times.astype('f')[:,None])
    def channel(i,attr,v,tp):
        anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=i,path=attr)))
        anim['samplers'].append(dict(input=time,output=acc(j,d,v,tp),interpolation='LINEAR'))
    for i,h in enumerate(names):
        qs=np.array([list(q[h])for q,r in poses])[:,[1,2,3,0]]
        for k in range(1,len(qs)):
            if qs[k-1]@qs[k]<0:qs[k]*=-1
        channel(i,'rotation',qs,'VEC4')
    channel(0,'translation',[list(p)for q,p in poses],'VEC3')
save(OUT/'anims/passos.glb',j,d)
