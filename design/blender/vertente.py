"""Vertente • Iara. Blender 5.3 --background --python design/blender/vertente.py
A origem acompanha a parede. As curvas das extremidades vivem no espaço da rocha.
"""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from gesto import *
from brisa import spline
from math import tau
cfg=json.loads((OUT.parent/'game/feel.json').read_text(encoding='utf8'))['movement']['climb']
clips=hero['animations']['clips']
wall=cfg['offset']
hz=wall-cfg['handOffset']
fz=wall-cfg['footOffset']
sides=[(1,'left'),(-1,'right')]
idle=readclip(0)('Idle_Loop',0)
errors={}
def smooth(x):
    x=max(0,min(1,x))
    return x*x*(3-2*x)
def ramp(t,a,b):return smooth((t-a)/(b-a))
def swing(t,a,b):
    u=max(0,min(1,(t-a)/(b-a)))
    return smooth(u),sin(pi*u)**2
def travel(name,t):
    if name=='mantle':
        a,b,c=zip(*cfg['mantlePath'])
        return V((0,np.interp(t,a,c),.65*np.interp(t,a,b)))
    if name=='climbJump':
        e=.04;v=pi*.5*sin(pi*e)
        def rise(x):
            if x>1-e:return 1-rise(1-x)
            return (1-cos(pi*max(x,e)))/2+min(0,x-e)*v
        return V((0,cfg['jumpDistance']*(rise(t)-rise(0)),0))
    spec=clips[name]
    if 'pace' not in spec:return V()
    area=total=0
    for (a,x),(b,y) in zip(spec['pace'],spec['pace'][1:]):
        u=max(0,min(1,(t-a)/(b-a)))
        area+=(b-a)*u*(x+(y-x)*u*.5)
        total+=(b-a)*(x+y)*.5
    return V((0,1,0) if name=='climb' else (-1,0,0))*(spec['stride']*area/total)

# Bacia, arco torácico e contra-rotação dos ombros. A cabeça antecipa o apoio.
def body(y,tilt,bow,yaw,roll,look,gaze,hipturn=None,bank=None):
    pos=off['hips'].copy();pos.y=y
    hy=-yaw*.53 if hipturn is None else hipturn
    hr=-roll*.68 if bank is None else bank
    q=dict(hips=Y(hy)@X(tilt)@Z(hr))
    for h,k in zip(('spine','chest','upperChest'),(.48,.34,.18)):
        q[h]=Z((roll-hr)*k)@X(bow*k)@Y((yaw-hy)*k)
    q['neck']=Y((gaze-yaw)*.42)@X(look*.42)
    q['head']=Y((gaze-yaw)*.58)@X(look*.58)@Z(-roll*.8)
    return q,pos
def base(s):
    return V((s*.161,1.523+s*.13,hz)),V((s*.122,.349-s*.13,fz))
def palm(s):
    return X(2)@Z(-s*6)@frame(V((0,s,0)),V((0,0,-1)))
def boot(s):return Y(s*9)@X(-4)
def put(q,r,s,l,h,f,hand,foot,free=0,toe=0,fold=0,elbow=0):
    # A clavícula sobe com o alcance. O cotovelo recua ao comprimir o tronco.
    raiseArm=ramp(h.y-r.y,.35,.69)
    q[l+'Shoulder']=Y(-s*(13+9*raiseArm))@Z(s*(-4+29*raiseArm-10*fold))
    ep=V((s*(.33+.32*raiseArm+.18*free),-1+.61*fold,-.27-.78*fold-elbow))
    err=ik(q,r,l,arm,h,ep,hand)
    errors[l+'Hand']=err
    # O joelho avança no plano do segundo dedo até faltar espaço para a patela.
    # Só então roda o fêmur para fora, sem abrir a perna estendida.
    p,_=fk(q,r);a=p[l+'UpperLeg'];d=f-a;u=d.normalized()
    L=min(.827,d.length);A=off[l+'LowerLeg'].length;B=off[l+'Foot'].length
    mid=(L*L+A*A-B*B)/(2*L);radius=sqrt(max(0,A*A-mid*mid))
    front=V((0,0,1));forward=(front-u*u.z).normalized()
    out=forward.cross(u).normalized()*s
    space=(wall-.058-a.z-u.z*mid)/max(.001,radius*forward.z)
    # Limite suave para a rotação externa quando a perna passa da flexão à extensão.
    z=.976-space
    angle=math.acos(max(.03,.976-.5*(z+sqrt(z*z+.008))))
    over=fold*ramp(a.y+u.y*mid,.92,1.13)
    angle=angle*(1-over)+over*(.34+.18*max(0,s))
    pole=forward*cos(angle)+out*sin(angle)
    errors[l+'Foot']=ik(q,r,l,leg,f,pole,foot)
    q[l+'Toes']=X(toe)

def cycle(name,t):
    a=tau*t;wave=cos(a);sway=sin(a);side=name=='climbSide'
    if name=='climbIdle':
        q,r=body(1.004+.0045*sway,9+1.2*sway,9-.7*sway,-10+1.8*(1-wave),5-.9*sway,
                 -33+2*sway,5+7*sin(a)*sin(a*.5)**2)
    elif side:
        shift=sin(a*.5)**2
        q,r=body(1.004-.010*shift+.007*sin(2*a),9+3*shift,9+3*shift,-10+8*sway,
                 5-9*shift,-33+12*shift,5-27*shift,5.3-12*shift,-3.4+6*shift)
    else:
        q,r=body(1.004+.011*sin(2*a)-.006*(1-cos(2*a)),9+2.4*sin(2*a),9-2.5*sin(2*a),
                 -10*wave+6*sway,5*wave+5*sway,-33+4*sin(2*a),5*wave-10*sway)
    origin=travel(name,t)
    for s,l in sides:
        h,f=base(s);free=lift=0
        if name!='climbIdle':
            for end,v in [('Hand',h),('Foot',f)]:
                a0,b0=clips[name]['contacts'][l+end]
                k,w=swing(t,a0[1],b0[0])
                v+=travel(name,1)*k-origin
                if end=='Hand':
                    free=w
                    v+=V((s*.027*w,(.065 if side else .022)*w,-.077*w))
                else:
                    lift=w
                    v+=V((s*.014*w,(.061 if side else .018)*w,-.108*w))
        put(q,r,s,l,h,f,X(14*free)@palm(s),boot(s)@X(24*lift),free,-11*lift)
    return q,r

def catch(t):
    y,p,b,tw,roll,look,gaze=spline([
        (0,.941,14,9,5,-3,-39,0),(.13,.9,21,5,3,-2,-45,2),
        (.35,1.037,13,3,-2,1,-37,3),(.46,1.051,10,4,-1,1,-31,1),
        (.59,.987,12,5,-3,2,-24,-2),(.77,1.009,10,8,-7,4,-29,-4),
        (.94,1.002,9,9,-10,5,-33,4),(1,1.004,9,9,-10,5,-33,5)],t)
    q,r=body(y,p,b,tw,roll,look,gaze)
    for s,l in sides:
        h,f=base(s)
        hit=.41 if s>0 else .38
        reach=ramp(t,.06 if s>0 else .025,hit)
        regrip,w=swing(t,.63,.94) if s<0 else (1,0)
        h.y+=(1-regrip)*.245
        h=V((s*.205,1.13+.06*s,.228)).lerp(h,reach)
        h.z+=.092*sin(pi*reach)-.064*w
        h.x+=s*.032*w
        step=ramp(t,.47 if s>0 else .43,.86 if s>0 else .77)
        tuck=sin(pi*ramp(t,.19,.78 if s>0 else .64))
        f=V((s*.109,.146+.094*tuck,-.04+.033*s-.129*tuck)).lerp(f,step)
        put(q,r,s,l,h,f,X(38*(1-reach)+14*w)@palm(s),
            boot(s)@X((5+31*tuck)*(1-step)),w,-7*tuck)
    return q,r

def jump(t):
    q,r=body(*spline([(0,1.004,9,9,-10,5,-33,5),(.13,.963,15,8,-8,4,-40,6),
         (.29,1.023,12,3,-4,1,-38,3),(.48,1.055,9,4,6,-3,-34,-2),
         (.68,1.042,12,6,-4,3,-34,4),(.815,1.015,12,7,-10,5,-32,5),
         (.905,.986,10,8,-12,6,-26,6),(1,1.004,9,9,-10,5,-33,5)],t))
    dy=travel('climbJump',t).y
    for s,l in sides:
        h,f=base(s)
        for end,v in [('Hand',h),('Foot',f)]:
            (_,start),(stop,_)=clips['climbJump']['contacts'][l+end]
            k,w=swing(t,start,stop)
            v.y+=travel('climbJump',1).y*k-dy
            if end=='Hand':
                free=w
                v.z-=.122*w
                v.x+=s*.058*w
                v.y+=(-.103 if s>0 else .136)*w
            else:
                lift=w;v.z-=(.24 if s>0 else .187)*w
                v.y+=(.159 if s>0 else .024)*w
        put(q,r,s,l,h,f,X(19*free)@palm(s),boot(s)@X(37*lift),free,-14*lift)
    return q,r


# Apoio na cornija, compressão do peito, joelho esquerdo, pé de trás, extensão.
# As posições aqui estão no mundo. A borda fica a um metro de altura.
def mantle(t):
    o=travel('mantle',t)
    y,p,b,tw,roll,look,gaze,turn,bank=spline([
      (0,1.004,9,9,-10,5,-33,5,5.3,-3.4),
      (.10,.992,19,12,4,1,-29,-8,-2,-1),
      (.18,.971,34,17,7,-4,-33,-4,-5,1),
      (.24,1.008,44,21,1,-6,-38,1,-7,4),
      (.32,1.15,52,20,-4,-5,-43,3,-12,8),
      (.405,1.277,64,18,-6,-4,-43,1,-13,7),
      (.47,1.361,72,17,-4,-3,-41,0,-14,8),
      (.55,1.458,65,19,6,3,-38,-6,-12,6),
      (.65,1.535,51,21,14,8,-33,-9,-11,7),
      (.72,1.585,43,18,15,7,-38,-6,0,4),
      (.82,1.79,28,10,7,3,-27,-3,7,-3),
      (.915,1.966,7,2,-1,0,-10,0,4,-1),
      (1,1.964,0,0,0,0,0,0,0,0)],t)
    q,r=body(y-o.y,p,b,tw,roll,look,gaze,turn,bank)
    fold=ramp(t,.03,.22)*(1-ramp(t,.56,.86))
    for s,l in sides:
        h,f=base(s)
        start,stop=clips['mantle']['contacts'][l+'Hand'][0]
        k,w=swing(t,.04 if s>0 else 0,start)
        h=h.lerp(V((s*.203,1+cfg['handOffset'],.411 if s>0 else .39)),k)
        h.z-=.082*w
        h.x+=s*.038*w
        release=ramp(t,stop,stop+.135)
        hand=X(90*k)@palm(s)
        if t>stop:
            # O cotovelo conduz a retirada. O pulso só gira depois de sair da borda.
            sweep=V(spline([(stop,s*.21,-.34,-.045),(.52,s*.255,-.268,.086),
                    (.64,s*.25,-.233,.163),(.76,s*.22,-.282,.117),
                    (.88,s*.166,-.32,.05),(1,s*.165,-.32,.037)],t))
            # O braço do lado da passada passa pela frente do joelho.
            sweep.z+=s*.083*sin(pi*ramp(t,stop,.84))
            q[l+'Shoulder']=Y(-s*13)@Z(-s*(4+10*fold))
            sh=fk(q,r)[0][l+'UpperArm']+o
            h=h.lerp(sh+sweep,release)
            hand=hand.slerp(Z(-s*76)@Y(-s*16),ramp(t,stop+.018,.79))
        if s>0:
            low,high=.14,.65
            path=[(low,*f),(.23,.131,.286,.138),(.32,.163,.498,.064),
              (.40,.226,.825,.061),(.48,.277,1.07,.158),(.54,.299,1.204,.338),
              (.60,.237,1.21,.568),(high,.188,1.154,.738)]
        else:
            low,high=.32,.88
            path=[(low,*f),(.40,-.12,.579,.113),(.51,-.104,.724,.071),
              (.61,-.091,.903,.064),(.70,-.105,1.147,.148),(.76,-.126,1.231,.305),
              (.815,-.145,1.221,.437),(high,-.145,1.154,.51)]
        lift=sin(pi*ramp(t,low,high))
        if t>=high:f=V(path[-1][1:])
        elif t>low:f=V(spline(path,t))
        foot=boot(s)@X(4*ramp(t,low,high)+lift*(37 if s<0 else 21))
        put(q,r,s,l,h-o,f-o,hand,foot,w,-9*lift,fold,.85*release)
    # Terminar exatamente na primeira amostra do repouso.
    iq,ir=idle
    for h in names:
        u=ramp(t,.83 if 'Arm' in h or 'Hand' in h or 'Shoulder' in h else .91,1)
        q[h]=q[h].slerp(iq[h],u)
    return q,r.lerp(ir,ramp(t,.94,1))

takes=[('climbIdle',2.85,144),('climb',.52/cfg['speed'],120),('climbSide',.36/cfg['speed'],120),
       ('climbGrab',.54,100),('climbJump',.6,100),('mantle',1.63,200)]
def pose(name,t):
    fn={'climbGrab':catch,'climbJump':jump,'mantle':mantle}.get(name)
    return fn(t) if fn else cycle(name,t)
def export():
    j=dict(asset=dict(version='2.0',generator='Iara / Vertente · Blender 5.3'),scene=0,scenes=[dict(nodes=[0])],
        nodes=nodes,accessors=[],bufferViews=[],animations=[])
    d=bytearray()
    for name,duration,n in takes:
        poses=[];miss={};held={}
        for k in range(n+1):
            t=k/n;q,r=pose(name,t)
            for h,err in errors.items():
                if err>.00001:
                    miss[h]=max(miss.get(h,(0,0)),(round(err,4),round(t,4)))
                    if any(a<=t<=b for a,b in clips[name]['contacts'][h]):
                        held[h]=max(held.get(h,(0,0)),(round(err,4),round(t,4)))
            poses.append(encode(q,r))
        anim=dict(name=name,samplers=[],channels=[]);j['animations'].append(anim)
        times=np.linspace(0,duration,n+1,dtype='f')
        time=acc(j,d,times,'SCALAR');limits(j['accessors'][time],times[:,None])
        def channel(i,attr,v,tp):
            anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=i,path=attr)))
            anim['samplers'].append(dict(input=time,output=acc(j,d,v,tp),interpolation='LINEAR'))
        worst=[]
        for i,h in enumerate(names):
            qs=np.array([list(q[h]) for q,r in poses])[:,[1,2,3,0]]
            for k in range(1,len(qs)):
                if qs[k-1]@qs[k]<0:qs[k]*=-1
            dots=np.sum(qs[1:]*qs[:-1],axis=1)
            worst.append((round(degrees(2*math.acos(min(1,dots.min()))),2),h,round(dots.argmin()/n,3)))
            channel(i,'rotation',qs,'VEC4')
        channel(0,'translation',[list(p) for q,p in poses],'VEC3')
        print(name,'reach',miss,'support',held,'delta',sorted(worst,reverse=True)[:3])
    save(OUT/'anims/vertente.glb',j,d)
if __name__=='__main__':export()

