"""Maré e voo. Curvas autorais no referencial Y-up da Iara. Blender 5.3 em background."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
from math import tau,radians
from mathutils import Quaternion,Matrix
vrm,data=load(OUT/'characters/iara.vrm')
mapping=json.loads((OUT.parent/'character/hero.json').read_text(encoding='utf8'))['animations']['sources'][0]['boneMap']
bones=vrm['extensions']['VRMC_vrm']['humanoid']['humanBones']
ids={h:bones[h]['node'] for h in mapping.values()}
index={h:i for i,h in enumerate(mapping.values())}
j=dict(asset=dict(version='2.0',generator='Maré / Blender 5.3'),scene=0,scenes=[dict(nodes=[0])],nodes=[],accessors=[],bufferViews=[],animations=[])
buf=bytearray()
parents={}
for n,h in mapping.items():
    src=vrm['nodes'][ids[h]];children=[index[k] for k,v in ids.items() if v in src.get('children',[])]
    node=dict(name=n,translation=src['translation'])
    if children:node['children']=children
    for k in children:parents[k]=index[h]
    j['nodes'].append(node)
assert len(parents)==len(index)-1
def X(a):return Quaternion((1,0,0),radians(a))
def Y(a):return Quaternion((0,1,0),radians(a))
def Z(a):return Quaternion((0,0,1),radians(a))
# Hermite centrípeta por tempo, tangente compartilhada na costura.
def curve(keys,t,loop=False):
    k=np.array(keys,dtype=float)
    if loop:
        t%=1
        k=np.vstack((k[-1],k,k[0],k[1]));k[0,0]-=1;k[-2:,0]+=1
    else:
        k=np.vstack((k[0],k,k[-1]));k[0,0]-=1;k[-1,0]+=1
    i=min(len(k)-3,max(1,int(np.searchsorted(k[:,0],t))-1))
    a,b,c,d=k[i-1:i+3];dt=c[0]-b[0];u=(t-b[0])/dt
    return ((1-3*u*u+2*u**3)*b+(3*u*u-2*u**3)*c+dt*u*(1-u)*((1-u)*(c-a)/(c[0]-a[0])-u*(d-b)/(d[0]-b[0])))[1:]
def aim(s,v):
    return Vector((s,0,0)).rotation_difference(Vector((s*v[0],v[1],v[2])).normalized())
# Direções de úmero e antebraço em eixos lateral, rumo e profundidade.
crawl=[
(0,.26,.96,-.12, -.06,.99,.06,-15),
(.10,.18,.97,.14, -.13,.92,.36,-20),
(.21,.54,.68,.47, -.38,.24,.91,-36),
(.31,.64,.14,.84, -.27,-.35,.91,-46),
(.42,.39,-.56,.71, -.33,-.80,.53,-29),
(.545,.24,-.94,.24, .05,-.98,.16,-10),
(.616,.29,-.94,-.32, .29,-.945,.11,-4),
(.70,.51,-.50,-.82, .32,-.85,.41,4),
(.78,.58,.12,-.99, .55,-.37,.49,14),
(.855,.61,.62,-.83, -.08,.87,.45,5),
(.935,.38,.88,-.46, -.15,.965,.115,-7)]
def swim(t,fast=False):
    a=t*tau;roll=(26 if fast else 32)*cos(a-4.94)
    breath=max(0,cos(a-4.86))**4
    q={};pitch=82 if fast else 80
    q['hips']=X(pitch)@Y(.38*roll)
    q['spine']=Y(.25*roll);q['chest']=Y(.23*roll)@X(-3)
    q['upperChest']=Y(.14*roll)@X(-2)
    q['neck']=Y(-roll*.4+17*breath)@X(-13)
    q['head']=Y(-roll*.46+37*breath)@X(-13-6*breath)
    torso=q['hips']@q['spine']@q['chest']@q['upperChest']
    for s,l in [(1,'left'),(-1,'right')]:
        u=(t+(0 if s==1 else .5))%1
        v=curve(crawl,u,True)
        # No fim da puxada, tirar os dedos da barra da saia antes de recuperar o braço.
        if not fast and .44<u<.61:
            v[0]+=.05*sin(pi*(u-.44)/.17)**2
        if fast:v[2]*=.96;v[5]*=.95
        shoulder=Z(s*(7+11*cos(tau*u)))
        q[l+'Shoulder']=shoulder
        frame=X(90)@Y(roll*.24)
        upper=frame@aim(s,v[:3])@X(s*v[6])
        fore=frame@aim(s,v[3:6])@X(s*(v[6]-9))
        # Ao passar sobre a cabeça a abertura em Z apontaria para dentro.
        out=json_arm*(.5+.5*max(-1,min(1,v[1]*2)))
        q[l+'UpperArm']=Z(-s*out)@(torso@shoulder).inverted()@upper
        q[l+'LowerArm']=upper.inverted()@fore
        q[l+'Hand']=Y(s*(6+7*cos(tau*(u-.3))))
        kick=3*tau*u+.64
        q[l+'UpperLeg']=Z(s*3)@X((-12 if fast else -9)*sin(kick)-4)
        q[l+'LowerLeg']=X(5+(18 if fast else 14)*(.5+.5*sin(kick-.93)))
        q[l+'Foot']=X(43+6*cos(kick-1.2))
    return q,.971+.012*cos(2*a-.75)+.013*breath
def float_pose(t):
    a=t*tau;q=dict(hips=X(9)@Y(5*sin(a)),spine=X(2),chest=Y(-8*sin(a)),upperChest=X(-4),neck=X(-6),head=Y(6*cos(a))@X(-3))
    for s,l in [(1,'left'),(-1,'right')]:
        b=a+(.0 if s>0 else pi)
        q[l+'UpperLeg']=Z(s*(16+7*cos(b)))@X(-31+17*sin(b))
        q[l+'LowerLeg']=X(54-24*sin(b-.82));q[l+'Foot']=X(23+12*cos(b))
        q[l+'Shoulder']=Z(-s*5)
        q[l+'UpperArm']=aim(s,[.89,-.31,.24+.18*cos(a)])@X(-s*17)
        q[l+'LowerArm']=q[l+'UpperArm'].inverted()@aim(s,[.51+.56*sin(a),.07+.22*cos(a),.79])@X(-s*(22+21*cos(a)))
        q[l+'Hand']=Y(-s*(10+21*sin(a)))
    return q,.663+.023*cos(a-.6)
# Quadril, flexão do tronco, torção, coxa/joelho/pé e braços (balanço, abertura, cotovelo).
air=[(0,1.022,13,-9,-30,44,19,13,19,32,-41,17,52,31,21,36),
(.18,1.034,17,-15,-54,72,24,17,45,38,-55,21,50,46,25,33),
(.48,1.043,12,-11,-70,91,20,9,69,39,-49,40,37,42,44,24),
(.70,1.03,8,-5,-48,73,17,6,55,33,-28,36,46,26,34,42),
(.88,1.014,9,3,-21,36,9,2,26,22,-6,30,44,12,28,42),
(1,.996,12,6,-15,23,4,-5,17,10,14,27,34,18,25,34)]
land=[(0,*air[-1][1:]),(.25,.873,32,8,-42,70,0,-32,65,0,39,24,21,43,22,23),
(.46,.895,26,6,-38,63,0,-30,56,0,33,21,23,36,19,24),
(.76,.992,9,2,-14,21,0,-10,19,0,3,15,19,7,14,20),
(1,1.01,3,0,-4,7,0,-3,5,0,-4,10,13,-2,10,15)]
def leap(t,landing=False):
    h,lean,tw,*v=curve(land if landing else air,t)
    q=dict(hips=Y(tw*.28),spine=X(lean*.46),chest=X(lean*.37)@Y(tw*.44),upperChest=X(lean*.17)@Y(tw*.28),neck=X(-lean*.38),head=X(-lean*.37)@Y(-tw*.8))
    for s,l,k in [(1,'left',0),(-1,'right',3)]:
        thigh,knee,foot=v[k:k+3];swing,spread,elbow=v[k+6:k+9]
        q[l+'UpperLeg']=Z(s*(4 if landing else 6))@X(thigh)
        q[l+'LowerLeg']=X(knee);q[l+'Foot']=X(foot-thigh-knee)
        q[l+'Shoulder']=Z(s*(spread-16)*.18)
        q[l+'UpperArm']=X(swing-lean*.63)@Z(s*(spread-90))@Y(s*9)
        q[l+'LowerArm']=Y(-s*elbow);q[l+'Hand']=Y(s*5)
    return q,h
json_arm=json.loads((OUT.parent/'character/hero.json').read_text(encoding='utf8'))['model']['armOut']
takes=[('Crawl',1.92,96,swim),('Corrente',1.32,72,lambda t:swim(t,True)),('Boiar',2.48,96,float_pose),('Salto',.68,60,leap),('Pouso',.4,36,lambda t:leap(t,True))]
def pose(fn,t):
    q,y=fn(t);pos=vec(j['nodes'][0]['translation']);pos[1]=y
    return [q.get(h,X(0)) for h in index],pos
for name,duration,n,fn in takes:
    anim=dict(name=name,samplers=[],channels=[]);j['animations'].append(anim)
    tm=acc(j,buf,np.linspace(0,duration,n+1),'SCALAR')
    j['accessors'][tm].update(min=[0],max=[float(np.float32(duration))])
    samples=[pose(fn,i/n) for i in range(n+1)]
    if name in ['Crawl','Corrente','Boiar']:samples[-1]=samples[0]
    def channel(i,attr,values,typ):
        anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=i,path=attr)))
        anim['samplers'].append(dict(input=tm,output=acc(j,buf,values,typ),interpolation='LINEAR'))
    for i,h in enumerate(index):
        qs=np.array([list(s[0][i]) for s in samples])[:,[1,2,3,0]]
        for k in range(1,n+1):
            if qs[k-1]@qs[k]<0:qs[k]*=-1
        assert np.min(np.sum(qs[1:]*qs[:-1],axis=1))>.956,(name,h)
        channel(i,'rotation',qs,'VEC4')
    channel(0,'translation',[s[1] for s in samples],'VEC3')
    if name in ['Crawl','Corrente']:
        for side in ['left','right']:
            heights=[]
            for qs,pos in samples:
                w=[pos];rot=[qs[0]]
                for i,b in enumerate(j['nodes'][1:],1):
                    p=parents[i];w.append(w[p]+vec(rot[p]@Vector(b['translation'])));rot.append(rot[p]@qs[i])
                heights.append(w[index[side+'Hand']][1])
            print(name,side,'entrada',[(k/n) for k in range(n) if heights[k]>=1.075>heights[k+1]],min(heights),max(heights),np.round(heights[::4],3))
save(OUT/'anims/mare.glb',j,buf)
