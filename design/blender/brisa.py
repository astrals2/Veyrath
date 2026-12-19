"""Seis estudos de movimento para Iara. Blender 5.3, coordenadas do jogo."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from gesto import *
from math import tau
sides=[(1,'left'),(-1,'right')]
reach=[]
def spline(keys,t):
    i=min(len(keys)-2,max(0,sum(k[0]<=t for k in keys)-1))
    a,b,c,d=map(vec,(keys[max(i-1,0)],keys[i],keys[i+1],keys[min(i+2,len(keys)-1)]))
    dt=c[0]-b[0];u=(t-b[0])/dt
    return ((1-3*u*u+2*u**3)*b+(3*u*u-2*u**3)*c+dt*u*(1-u)*((1-u)*(c-a)/(c[0]-a[0])-u*(d-b)/(d[0]-b[0])))[1:]
def torso(h,pitch,bend,tw,roll,look,gaze=0):
    root=off['hips'].copy();root.y=h
    return dict(hips=Y(-tw*.42)@X(pitch)@Z(-roll*.32),
        spine=X(.45*bend)@Y(.49*tw)@Z(.55*roll),chest=X(.38*bend)@Y(.58*tw)@Z(.45*roll),
        upperChest=X(.17*bend)@Y(.35*tw)@Z(.32*roll),neck=Y(.38*gaze-.42*tw)@X(look*.46),
        head=Y(.62*gaze-.58*tw)@X(look*.54)@Z(-.7*roll)),root
def place(q,r,l,bones,target,pole,orient):
    err=ik(q,r,l,bones,V(target),V(pole),orient)
    reach.append((err,l,bones[0]))
def palm(s,angle=0,spread=0):
    return X(angle)@Z(-s*spread)@frame(V((0,s,0)),V((0,0,-1)))
def glide(t):
    a=t*tau
    q,r=torso(1.005+.018*cos(a),21+3*sin(a-.7),-5+1.7*sin(2*a),3*sin(a),2.8*sin(a-.6),-9,5*cos(a))
    for s,l in sides:
        b=a+s*.84
        q[l+'Shoulder']=Z(s*(17+2*cos(b)))@Y(-s*7)
        place(q,r,l,arm,(s*.282,1.672+.008*cos(a-.43),.288+.012*sin(a)),(s*.65,-.55,-1),palm(s,38))
        q[l+'UpperLeg']=Z(s*(5+2*cos(b)))@X(-9-6*s+5*sin(b))
        q[l+'LowerLeg']=X(29+10*s+8*cos(b-.85))
        q[l+'Foot']=X(29+4*sin(b-1.2))@Y(8*s)
        q[l+'Toes']=X(-6)
    return q,r
# Cada mão e cada pé percorre a distância exata da passada durante a fase de apoio.
stride=.842
def contact(t):
    u=t%1;v=max(0,(u-.59)/.41)
    return stride*(.295-u+v*v*(3-2*v)),sin(pi*v)**2
def wall(t,idle=False):
    a=t*tau;w=.12 if idle else 1
    tw=6+1.8*cos(a) if idle else 10*sin(a+.64)
    q,r=torso(.827+.012*cos((1 if idle else 2)*a-.45),6,9+2*cos(a),tw,3.6*w*cos(a),-29+3*sin(a),5*sin(a-.82))
    for s,l in sides:
        u=t+(0 if s>0 else .5)
        h,free=contact(u);f,swing=contact(u+.455)
        if idle:h=.193*s;f=-.174*s;free=swing=0
        q[l+'Shoulder']=Z(s*(5+39*h))@Y(-s*9)
        place(q,r,l,arm,(s*(.211+.068*free),1.247+h,.329-.112*free),
              (s*.86,-1,-.56),palm(s,-8+23*free,8+12*free))
        place(q,r,l,leg,(s*(.163+.058*swing),.399+f,.189-.081*swing),
              (s*(1.01+.21*swing),.06,.63),Y(s*22)@X(8+19*swing))
        q[l+'Toes']=X(-12-14*swing)
    return q,r
def helm(t):
    a=tau*t;b=sin(a);c=cos(2*a-.35)
    q,r=torso(.959+.009*c,3,6+1.5*c,3+4*b,-2.7*b,-12+1.8*sin(2*a),11*sin(a-.6))
    for s,l in sides:
        place(q,r,l,leg,(s*.175,.145,s*.137-.036),(s*.58,.1,1),Y(s*13))
        q[l+'Shoulder']=Y(-s*9)@Z(-s*6)
        place(q,r,l,arm,(s*.204,1.164+.046*s*b,.385-.009*s*c),
              (s*.76,-1,-.64),frame(V((-.32,.48*s,s)),V((s,.07,.21))))
    return q,r
# Altura, ângulo da bacia, coluna, olhar, abertura, flexão dos braços, quadril e joelho.
arc=[(0,.96,64,-12,-22,46,27,-14,33),(.14,.99,45,-14,-9,22,16,-8,24),
     (.29,1.02,46,4,-8,8,8,-9,19),(.47,1.042,72,15,1,6,4,-8,10),
     (.65,1.02,99,17,6,5,5,-5,7),(.83,.991,122,11,-2,6,6,-6,9),
     (1,.97,126,3,-12,13,11,-8,18)]
def dolphin(t):
    h,p,b,look,wide,flex,thigh,knee=spline(arc,t)
    q,r=torso(h,p,b,3*sin(t*tau),2*cos(t*tau),look)
    for s,l in sides:
        q[l+'Shoulder']=Z(s*(16-wide*.19))@Y(-s*8)
        q[l+'UpperArm']=Z(s*(90-16-wide))@Y(-s*flex*.36)@X(s*4)
        q[l+'LowerArm']=Z(s*(wide*.5+3))@Y(-s*flex)
        q[l+'Hand']=Z(s*5)@Y(s*(flex*.6+4))
        q[l+'UpperLeg']=Z(s*(2+5*(1-t)**3))@X(thigh+s*(12*(1-t)**3+3*sin(7*t)))
        q[l+'LowerLeg']=X(knee-s*6*(1-t))
        q[l+'Foot']=X(41+5*sin(t*tau-.65))@Y(s*5)
    return q,r
# Subida da borda. O controlador já mudou a origem para cima da plataforma.
ledge=[ # t, quadril, bacia, curvatura, giro, altura mão, avanço, perna de trás, pé da frente, abertura
 (0,.458,38,31,-5,.261,.409,-.32,.192,.206),
 (.16,.413,51,33,-6,.122,.398,-.39,.159,.195),
 (.34,.552,39,30,-9,.279,.422,-.398,.145,.217),
 (.51,.727,22,22,-12,.594,.394,-.381,.146,.31),
 (.69,.874,12,14,1,.838,.231,-.31,.144,.355),
 (.84,.973,6,4,7,.972,.047,-.197,.144,.29),
 (1,.99,2,2,3,.957,.028,-.111,.144,.244)]
def mantle(t):
    h,p,b,tw,y,z,back,fy,wide=spline(ledge,t)
    q,r=torso(h,p,b,tw,5*sin(t*tau),-.72*(p+b))
    for s,l in sides:
        high=.045+(.045 if s==1 else .101)*sin(pi*t)
        plant=max(0,min(1,(t-.26+.05*s)/.46));plant=plant**2*(3-2*plant)
        hand=frame(V((0,0,s)),V((0,1,0))).slerp(Z(-s*82)@Y(-s*12),plant)
        q[l+'Shoulder']=Z(-s*(13+7*sin(pi*t)))@Y(-s*11)
        place(q,r,l,arm,(s*(wide+.025),y+high,z-.064*sin(t*pi)),(s*.92,-.28,-1),hand)
        if s>0:
            place(q,r,l,leg,(.159,fy,.16-.11*t),(.8,.13,1),Y(14)@X(9*(1-t)))
        else:
            lift=sin(min(1,t/.86)*pi)**2
            place(q,r,l,leg,(-.13,.144+.146*lift,back),(-.65,.03,1),Y(-12)@X(lift*42))
    return q,r
takes=[('glide',2.8,140,glide),('climbIdle',2.6,104,lambda t:wall(t,True)),('climb',.8,96,wall),
       ('mantle',.68,68,mantle),('leap',.925,74,dolphin),('helm',3.84,160,helm)]
def export():
    j=dict(asset=dict(version='2.0',generator='Iara / Brisa · Blender'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,accessors=[],bufferViews=[],animations=[])
    d=bytearray()
    for name,duration,n,fn in takes:
        reach.clear();poses=[]
        for t in np.linspace(0,1,n+1):
            q,r=fn(t)
            if name in ('mantle','leap','helm'):
                for s,l in sides:q[l+'UpperArm']=Z(-s*hero['model']['armOut'])@q[l+'UpperArm']
            poses.append(encode(q,r))
        if name not in ('mantle','leap'):poses[-1]=poses[0]
        anim=dict(name=name,samplers=[],channels=[]);j['animations'].append(anim)
        times=np.linspace(0,duration,n+1,dtype='f')
        time=acc(j,d,times,'SCALAR');limits(j['accessors'][time],times[:,None])
        def channel(i,attr,v,tp):
            anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=i,path=attr)))
            anim['samplers'].append(dict(input=time,output=acc(j,d,v,tp),interpolation='LINEAR'))
        worst=(1,'')
        for i,h in enumerate(names):
            qs=np.array([list(q[h]) for q,r in poses])[:,[1,2,3,0]]
            for k in range(1,len(qs)):
                if qs[k-1]@qs[k]<0:qs[k]*=-1
            dots=np.sum(qs[1:]*qs[:-1],axis=1)
            worst=min(worst,(float(dots.min()),h,float(times[dots.argmin()])))
            channel(i,'rotation',qs,'VEC4')
        channel(0,'translation',[list(p) for q,p in poses],'VEC3')
        print(name,'reach',max(reach,default=(0,0)),'rotation',worst)
    save(OUT/'anims/brisa.glb',j,d)
if __name__=='__main__':export()
