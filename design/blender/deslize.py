"""Deslize: a Iara escorrega numa encosta de 55 graus, olhando para baixo (+Z). Gera assets/anims/deslize.glb.
blender --background --python design/blender/deslize.py
Sentada na encosta: a perna da frente estica e freia, a outra dobra, a mao direita arrasta na rocha e a esquerda equilibra.
"""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from gesto import *
from math import tau,tan
SLOPE=55
def ground(z):return -z*tan(radians(SLOPE))
def slide(t):
    a=t*tau
    # Tremor da pedra: harmonicos inteiros, o ciclo fecha.
    jolt=.011*sin(3*a)+.007*sin(5*a+.8)
    sway=sin(a)
    root=off['hips'].copy();root.y=.335+jolt
    q=dict(hips=Y(-15+3*sway)@X(-31+2*sin(2*a))@Z(3*sway),
        spine=X(13+2*sin(2*a+.5))@Y(5)@Z(-3-2*sway),chest=X(11)@Y(5-2*sway)@Z(-3-2*sway),
        upperChest=X(5)@Y(3),neck=X(3)@Y(2),head=X(5-2*sin(2*a+.5))@Y(1+2*sway)@Z(3+2*sway))
    for s,l in [(1,'left'),(-1,'right')]:
        if s>0:
            z=.40+.012*sin(a+.6);foot=V((.12,ground(z)+.215+.4*jolt,z));turn=Y(8)@X(12+4*sin(3*a))
        else:
            z=.17+.01*sin(a);foot=V((-.15,ground(z)+.2+.5*jolt,z));turn=Y(-18)@X(36)
        ik(q,root,l,leg,foot,V((s*(.16 if s>0 else .34),1,.75)),turn)
        q[l+'Toes']=X(-16 if s<0 else -8)
        if s>0:
            q[l+'Shoulder']=Z(9+3*sway)@Y(-6)
            hand=V((.55,.93+.05*sin(a-.5),.07+.04*sin(2*a)));pole=V((.3,-1,-.5));ori=Z(8+9*sin(a-.9))@Y(-28)
        else:
            q[l+'Shoulder']=Z(4)@Y(16)
            z=-.3+.012*sin(3*a);hand=V((-.33,ground(z)+.09,z));pole=V((-1,.25,-.55));ori=Y(35)@Z(38)
        ik(q,root,l,arm,hand,pole,ori)
        q[l+'UpperArm']=Z(-s*hero['model']['armOut'])@q[l+'UpperArm']
    return q,root
def export(n=72,duration=1.5):
    j=dict(asset=dict(version='2.0',generator='Iara / Deslize · Blender 5.3'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,accessors=[],bufferViews=[],animations=[])
    d=bytearray();poses=[encode(*slide(k/n)) for k in range(n)];poses.append(poses[0])
    anim=dict(name='slide',samplers=[],channels=[]);j['animations'].append(anim)
    times=np.linspace(0,duration,n+1,dtype='f');time=acc(j,d,times,'SCALAR');limits(j['accessors'][time],times[:,None])
    def channel(i,path,v,tp):
        anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=i,path=path)))
        anim['samplers'].append(dict(input=time,output=acc(j,d,v,tp),interpolation='LINEAR'))
    for i,h in enumerate(names):
        qs=np.array([list(q[h]) for q,r in poses])[:,[1,2,3,0]]
        for k in range(1,len(qs)):
            if qs[k-1]@qs[k]<0:qs[k]*=-1
        channel(i,'rotation',qs,'VEC4')
    channel(0,'translation',[list(p) for q,p in poses],'VEC3')
    save(OUT/'anims/deslize.glb',j,d)
if __name__=='__main__':export()
