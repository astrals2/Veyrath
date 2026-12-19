"""Catorze tomadas de esgrima. Unidades em segundos, graus e centímetros nas cartas."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from gesto import *
cfg=dict(model='assets/weapons/nichirin.glb',
    points=dict(grip=-.308,leftGrip=-.428,mouth=-.228,bladeBase=-.2,tip=.34455,sayaHold=-.186),
    sheath=dict(position=[.171,.141,.079],direction=[.195,-.52,-.832],up=[.72,.75,0],
                biki=dict(position=[.214,.027,-.104],direction=[.195,-.52,-.832])),
    hold=dict(offset=[-.055,-.016,.003],blade=[0,0,1],edge=[-1,0,0]),
    sheatheAfter=5.6,comboReset=.84,chargeTime=.48,deflectWindow=.158,
    trail=dict(color='#ff5425',coreColor='#ffe8a5'),
    guard=dict(grip=[-.142,.137,.322],blade=[.165,.463,.871],edge=[.086,-.886,.455],twist=9,lean=6),
    carry=dict(grip=[-.292,.015,.094],blade=[-.271,-.532,-.802],edge=[.162,-.846,.509]),moves={})
# x y z do punho, azimute e elevação da lâmina, giro do fio, altura da pelve,
# giro dos quadris e do tórax, flexão, inclinação lateral, abertura da base.
guard=(-14.2,13.7,32.2,10.7,27.6,0,98,1,9,6,0,0)
right=(-34,29,26,-76,35,67,92,-11,-35,5,6,.55)
left=(15,9,32,73,-24,184,89,18,42,22,-4,1)
low=(-37,1,19,-90,-21,36,89,-20,-41,23,9,1)
top=(-8,57,26,-5,88,48,93,-3,-10,-6,2,.62)
cut=(-6,8,42,4,-25,85,86,9,18,31,1,1)
cross=(-18,30,34,63,31,-78,91,9,19,13,2,.6)
loadup=(-24,49,19,-65,70,79,86,-17,-34,1,11,.95)
def take(name,dur,frames,hit=None,cancel=None,burst=None,trail=None,two=None,attach=None):
    obj=dict(duration=dur,clip=dict(source=2,clip=name,speed=1,blendIn=.036,blendOut=.053))
    if hit is not None:obj.update(hit=hit,cancel=cancel,lunge=dict(t=burst[0],speed=burst[1]))
    if trail:obj['trail']=trail
    if two:obj['twoHanded']=two
    if attach:obj['attach']=attach
    cfg['moves'][name]=obj
    cards[name]=[(t,*v)for t,v in frames]
    assert frames[0][0]==0 and frames[-1][0]==dur
cards={}
take('slash1',.46,[(0,guard),(.085,right),(.135,(-26,36,39,-43,36,72,91,-6,-11,12,3,.86)),(.178,(-7,23,48,6,7,86,88,6,18,21,0,1)),(.247,left),(.305,(14,6,31,85,-32,214,89,19,43,23,-6,1)),(.46,guard)],.174,.302,(.103,3.3),[.116,.275])
take('slash2',.425,[(0,left),(.078,(12,24,31,96,4,175,90,22,48,14,-6,1)),(.153,(-6,27,47,9,1,149,88,2,17,19,0,1)),(.22,(-38,29,28,-77,10,106,89,-18,-29,16,7,1)),(.286,(-43,28,12,-117,14,92,91,-22,-46,11,10,1)),(.425,guard)],.159,.277,(.092,2.85),[.092,.256])
take('slash3',.505,[(0,right),(.095,low),(.148,(-27,1,37,-55,-36,69,85,-9,-8,25,5,1)),(.196,(-8,20,49,-3,2,88,87,5,16,18,3,1)),(.266,(10,47,31,54,57,72,95,17,38,-2,-7,.88)),(.335,(5,53,25,62,77,38,96,13,34,-6,-6,.58)),(.505,guard)],.198,.326,(.12,3.65),[.119,.298])
take('slash4',.39,[(0,(-3,44,29,37,64,43,94,15,28,0,-6,.7)),(.082,(9,37,28,78,39,108,91,21,42,6,-6,.95)),(.143,(-7,23,45,6,5,97,88,6,19,16,-1,1)),(.212,(-37,1,19,-90,-21,35,89,-20,-41,23,9,1)),(.267,(-39,3,12,-112,-26,39,89,-17,-37,22,8,1)),(.39,guard)],.146,.254,(.075,3.1),[.086,.243])
take('slash5',.672,[(0,(-37,1,19,-90,-21,35,89,-20,-41,23,9,1)),(.109,(-31,35,26,-73,39,77,90,-13,-25,9,5,.88)),(.182,top),(.232,(-6,45,43,-3,56,47,91,1,6,11,0,.98)),(.279,(-5,26,50,0,1,72,86,9,18,24,0,1)),(.34,cut),(.416,(-6,2,36,4,-43,97,84,12,22,36,1,1)),(.53,(-10,5,36,8,-28,54,88,9,18,24,0,.95)),(.672,guard)],.278,.526,(.204,4.1),[.217,.376],[.1,.58])
take('charge',.55,[(0,guard),(.147,(-16,19,36,1,46,11,90,0,5,15,0,.46)),(.345,(-24,41,29,-45,62,49,88,-10,-24,6,7,.97)),(.474,(-25,51,19,-71,72,75,87,-18,-36,0,12,1)),(.55,loadup)],two=[.03,.55])
take('charged',.83,[(0,loadup),(.103,(-24,54,21,-67,76,79,89,-13,-28,-4,10,1)),(.17,(-18,44,44,-39,46,66,89,-4,-1,13,4,1)),(.222,(-5,20,52,4,0,84,84,10,22,27,0,1)),(.31,(14,0,32,74,-40,175,81,20,46,37,-3,1)),(.424,(12,-3,29,82,-47,200,82,20,47,38,-5,1)),(.6,(7,4,32,46,-18,256,89,14,34,23,-3,.91)),(.83,guard)],.22,.61,(.143,5.15),[.142,.373],[0,.351])
take('air',.55,[(0,guard),(.094,(-20,55,19,-50,80,57,102,-14,-27,-8,4,.4)),(.171,(-10,38,44,-17,31,68,102,0,8,18,2,.8)),(.213,(-6,12,46,8,-18,92,100,14,23,31,0,1)),(.292,(4,-2,28,33,-64,126,97,21,38,41,-7,1)),(.385,(2,0,28,42,-59,103,96,18,32,35,-5,1)),(.55,guard)],.201,.398,(.133,2.2),[.136,.322],[.024,.372])
take('dashcut',.465,[(0,(-37,1,19,-90,-21,35,89,-20,-41,23,9,1)),(.066,(-39,3,10,-121,-14,59,83,-19,-40,36,13,1)),(.109,(-35,8,39,-62,-12,77,82,-8,-6,35,7,1)),(.152,(-7,16,52,2,0,103,83,9,21,30,1,1)),(.222,(14,29,35,84,14,195,88,23,48,19,-7,1)),(.29,(14,34,28,103,16,219,90,25,52,13,-9,1)),(.465,guard)],.15,.303,(.045,4.55),[.068,.25])
take('block',.225,[(0,guard),(.074,(-22,23,34,51,36,-48,93,6,15,11,0,.48)),(.143,(-19,34,33,69,26,-91,90,10,21,15,4,.62)),(.225,cross)],two=[0,.225])
take('deflect',.337,[(0,cross),(.056,(-19,24,29,58,26,-74,86,13,23,20,5,.74)),(.113,(-23,41,37,75,23,-103,91,1,1,9,6,.86)),(.182,(-32,48,25,39,64,-58,94,-10,-18,1,8,.93)),(.246,(-29,43,24,-9,75,-25,94,-8,-14,1,6,.84)),(.337,cross)],trail=[.057,.194],two=[0,.337])
# A mão chega primeiro. A janela inteira de troca de suporte fica no patamar.
seat=(14,17,12,160,-31,-138,94,-15,35,12,1,.44)
out=(-25,41,51,140,-26,-135,88,-23,33,39,10,1)
pivot=(-17,36,53,90,-15,-121,89,-12,27,28,6,1)
salute=(-14,28,44,43,8,-88,92,1,21,17,3,.72)
rest=(-27,-4,8,153,-32,-145,99,-12,0,3,0,0)
take('draw',.91,[(0,rest),(.22,seat),(.33,seat),(.565,out),(.65,pivot),(.751,salute),(.91,guard)],attach=.275)
take('iai',.675,[(0,rest),(.16,seat),(.258,seat),(.343,out),(.376,pivot),(.418,(-21,27,48,4,7,-174,86,1,8,29,9,1)),(.492,(-41,31,18,-95,13,-239,88,-19,-38,16,12,1)),(.54,(-41,33,13,-109,18,-253,91,-18,-39,12,11,1)),(.675,guard)],.418,.526,(.31,4.25),[.345,.511],attach=.217)
take('sheathe',1.56,[(0,guard),(.19,(-25,10,33,-32,7,21,96,1,2,6,1,.14)),(.37,(-22,18,39,2,9,-21,95,2,12,11,3,.31)),(.55,salute),(.696,pivot),(.824,out),(.896,out),(1.203,seat),(1.338,seat),(1.56,rest)],attach=1.27)
slides={'draw':(.22,.33,.565,.65),'iai':(.16,.258,.343,.376),'sheathe':(.696,.896,1.203,1.338)}
def smooth(t):
    u=max(0,min(1,t));return u*u*(3-2*u)
def interp(keys,t):
    a=np.array(keys,float)
    a[:,6]=np.unwrap(a[:,6],period=360)
    k=max(0,min(len(a)-2,int(np.searchsorted(a[:,0],t))-1))
    b,c=a[k:k+2];u=(t-b[0])/(c[0]-b[0])
    def tangent(i):
        if i<=0 or i>=len(a)-1:return np.zeros(len(b))
        p=a[i]-a[i-1];r=a[i+1]-a[i]
        return np.where(p*r>0,(p+r)/(p[0]+r[0]),0.)
    return ((1-smooth(u))*b+smooth(u)*c+(c[0]-b[0])*u*(1-u)*((1-u)*tangent(k)-u*tangent(k+1)))[1:]
def handq(blade,edge):
    return frame(-edge,-blade.cross(edge))
def on_axis(u,biki=0):
    sh=cfg['sheath'];P=cfg['points']
    di=V(sh['direction']).normalized()
    basis=frame(di,-V(sh['up']))
    travel=(P['tip']-P['mouth'])*u
    # Deslizar sobre o arco do dorso, incluindo a distância guarda-punho.
    r=5.925;theta=travel/r
    gap=P['mouth']-P['grip']
    vec=V((-gap*cos(theta)-r*sin(theta),r*(1-cos(theta))+gap*sin(theta),0))
    grip=V(sh['position']).lerp(V(sh['biki']['position']),biki)+basis@vec
    sword=basis@Z(-degrees(theta))
    return grip,handq(sword@V((1,0,0)),sword@V((0,-1,0)))
def rail(take,t,hip):
    a,b,c,d=slides[take]
    u=smooth((t-b)/(c-b))
    if take=='sheathe':
        u=1-u;weight=smooth((t-a)/(.824-a))*smooth((1.56-t)/(1.56-d))
    else:weight=smooth(t/a)*smooth((d-t)/(d-c))
    # A ponta ultrapassa a boca antes da rotação de saída.
    over=smooth((u-.75)/.25)*.023
    g,q=on_axis(u+over)
    return weight,hip@g,hip@q
def walking():
    # As chaves de locomoção seguem o quadril. O recuo corre pela presilha.
    def key(t,g,q,**kw):
        v=lambda a:[round(float(x),5) for x in a]
        return dict(t=t,grip=v(g),blade=v(q@V((0,0,1))),edge=v(q@V((-1,0,0))),**kw)
    def move(t,g,az,el,roll,**kw):
        return key(t,g,Y(az)@X(-el)@Z(90+roll),**kw)
    def slide(t,u):
        return key(t,*on_axis(u,u),biki=u,left='saya',twist=40,lean=6+22*u)
    def seatkey(t,w):
        return dict(t=t,slide=0,arm=w,twist=40*w,lean=6*w,**({'left':'saya'} if w>.45 else {}))
    def pivotkey(t):
        return move(t,[-.053,.299,.464],89,-16,-104,biki=.64,left='saya',twist=30,lean=17)
    def upkey(t):
        return move(t,[-.19,.162,.341],22,10,-57,left='saya',twist=15,lean=8)
    def sidekey(t):
        return move(t,[-.339,.095,.201],-65,-10,-22,twist=2,lean=4)
    cfg['moves']['draw']['keys']=[
        seatkey(0,0),seatkey(.107,.53),seatkey(.219,1),seatkey(.33,1),
        slide(.394,.16),slide(.46,.57),slide(.516,.89),slide(.565,1),
        pivotkey(.673),upkey(.752),sidekey(.843),dict(t=.91,**cfg['carry'])]
    cfg['moves']['sheathe']['keys']=[
        dict(t=0,**cfg['carry']),sidekey(.245),upkey(.527),pivotkey(.691),
        slide(.824,1),slide(.896,1),slide(.982,.83),slide(1.094,.29),
        slide(1.165,.055),seatkey(1.203,1),seatkey(1.338,1),seatkey(1.445,.54),seatkey(1.56,0)]
walking()
def pose(name,t):
    x,y,z,az,el,roll,h,turn,tw,lean,bank,stance=interp(cards[name],t)
    root=off['hips'].copy();root.y=h*.01
    hip=Y(turn)
    q={'hips':hip}
    prev=hip
    for bone,k in [('spine',.5),('chest',.83),('upperChest',1)]:
        dest=Z(bank*k)@X(lean*k)@Y(turn+(tw-turn)*k)
        q[bone]=prev.inverted()@dest;prev=dest
    head=Y(tw*.19)@X(lean*.22+2)@Z(bank*.18)
    q['neck']=prev.inverted()@prev.slerp(head,.49);q['head']=(prev@q['neck']).inverted()@head
    reach=8*smooth((lean-15)/19) if name in slides else 0
    q['rightShoulder']=Y(8+reach+.21*tw+.62*bank)@Z(-max(-4,(y-20)*.29))
    q['leftShoulder']=Y(-6+.12*tw)@Z(3)
    for sign,side in [(1,'left'),(-1,'right')]:
        # O calcanhar de trás ancora a base até o pé da frente voltar.
        step=smooth((stance-.08)/.82) if sign<0 else 0
        target=V((sign*(.118+.089*step),.144,-.024-sign*(.09+.129*step)))
        target.y+=.044*sin(pi*step)**2
        foot=Y(sign*(24 if sign>0 else 9+3*step))
        if name=='air':
            u=t/.55;f=sin(pi*u)
            target=V((sign*.153,.175+f*(.49 if sign>0 else .29),-.03+f*(.236 if sign>0 else -.441)))
            foot=foot@X(15+f*(6 if sign>0 else 39))
        ik(q,root,side,leg,target,V((sign*(.27+.33*step),0,1)),foot)
    grip=V((x,y,z))*.01
    if name=='air':
        grip.z+=.105*smooth((t-.19)/.115)*smooth((.538-t)/.093)
    hand=Y(az)@X(-el)@Z(90+roll)
    guide=0
    if name in slides:
        guide,g,rot=rail(name,t,hip)
        grip=grip.lerp(g,guide);hand=hand.slerp(rot,guide)
        if name=='sheathe' and t>1.338 or name!='sheathe' and t<slides[name][0]:
            grip.z+=.155*sin(pi*guide)
            hand=Z(66).slerp(rot,guide)
        elif 0<guide<1:
            grip.z+=.025*sin(pi*guide)**2
    wrist=root+grip-hand@V(cfg['hold']['offset'])
    pole=V((-.82,-1,-.51))
    f=hand@V((-1,0,0))
    axis=(wrist-fk(q,root)[0]['rightUpperArm']).normalized()
    side=(pole-axis*pole.dot(axis)).normalized()
    adjust=(1-guide)*smooth((.7-axis.dot(f))/.85)
    pole=side-f*(.91*adjust)
    err=ik(q,root,'right',arm,wrist,pole,hand)
    if name in slides and (t<slides[name][0] if name!='sheathe' else t>slides[name][-1]):
        p,_=fk(q,root)
        aim=(p['rightHand']-p['rightLowerArm']).normalized()
        swing=f.rotation_difference(aim)
        q['rightHand']=q['rightHand']@hand.inverted()@X(0).slerp(swing,.75*sin(pi*guide)**2)@hand
    if guide>.999:errors.append((err,t))
    # A mão livre estabiliza a bainha ou acompanha o cabo no golpe a duas mãos.
    left=V((.33+.065*stance,.058+.0011*abs(tw),.14-.002*tw))
    lq=Z(-64)@Y(-19)@X(-16)
    if name in slides:
        reach=guide if name=='sheathe' else max(guide,smooth(t/.14)*smooth((cfg['moves'][name]['duration']-t)/.22))
        axis=V(cfg['sheath']['direction']).normalized()
        anchor=V(cfg['sheath']['position'])+axis*(cfg['points']['sayaHold']-cfg['points']['mouth'])
        f=V((-.29,-1,.17))
        # Assentar o polegar junto à boca, acima da presilha do talabarte.
        anchor+=V((.047,.009,.026))
        palm=frame(f-axis*axis.dot(f),axis.cross(f))
        left=left.lerp(hip@(anchor-palm@V((.068,-.005,.003))),reach)
        lq=lq.slerp(hip@palm,reach)
    two=cfg['moves'][name].get('twoHanded')
    if two:
        u=smooth((t-two[0]+.07)/.118)*smooth((two[1]-t+.07)/.118)
        target=grip-hand@V((0,0,cfg['points']['grip']-cfg['points']['leftGrip']))
        shoulder=fk(q,root)[0]['leftUpperArm']-root
        axis=hand@V((0,0,1));f=target-shoulder+V((0,-.24,0))
        orient=frame(f-axis*axis.dot(f),axis.cross(f))
        left=left.lerp(target-orient@V((.06,-.022,0)),u)
        left.z+=.14*sin(pi*u)
        if name=='air':left.y+=.154*sin(pi*u)
        lq=lq.slerp(orient,u)
    ik(q,root,'left',arm,root+left,V((.85,-1,-.95)),lq)
    return q,root
def bake(name,t):
    q,r=pose(name,t)
    if name not in ('draw','iai') or t>.42:return encode(q,r)
    # Na entrada a camada do movimento ainda divide o peso com a locomoção.
    # Corrigir a pequena tendência à pose T nos dois espaços do retarget:
    # rotação global no avatar e canais locais do mixer de origem.
    a=slides[name][0]
    fade=smooth((t-.06)/(a-.06))*smooth((.42-t)/.08)
    residue=fade*math.exp(-2.2*(t+.012)/hero['animations']['crossfade'])
    def extend(q):
        if q.w<0:q=-q
        return q@X(0).slerp(q,residue)
    _,world=fk(q,r)
    world={h:extend(v) for h,v in world.items()}
    local={h:world[parent[h]].inverted()@v if h in parent else v for h,v in world.items()}
    result,p=encode(local,r)
    return {h:extend(v)for h,v in result.items()},p
def export():
    j=dict(asset=dict(version='2.0',generator='Mirante / Espada · Blender 5.3'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,accessors=[],bufferViews=[],animations=[])
    d=bytearray()
    for name,m in cfg['moves'].items():
        errors.clear()
        hz=240 if name=='iai' else 120 if name in slides else 90
        times=np.unique(np.round(np.r_[np.linspace(0,m['duration'],1+round(hz*m['duration'])),[k[0] for k in cards[name]]],6).astype('f'))
        poses=[bake(name,float(t)) for t in times]
        anim=dict(name=name,samplers=[],channels=[]);j['animations'].append(anim)
        time=acc(j,d,times,'SCALAR');limits(j['accessors'][time],times[:,None])
        def channel(i,attr,v,tp):
            anim['channels'].append(dict(sampler=len(anim['samplers']),target=dict(node=i,path=attr)))
            anim['samplers'].append(dict(input=time,output=acc(j,d,v,tp),interpolation='LINEAR'))
        worst=(1,'')
        for i,h in enumerate(names):
            qs=np.array([list(q.get(h,X(0))) for q,r in poses])[:,[1,2,3,0]]
            for k in range(1,len(qs)):
                if qs[k-1]@qs[k]<0:qs[k]*=-1
            dots=np.sum(qs[1:]*qs[:-1],axis=1)
            worst=min(worst,(float(dots.min()),h,float(times[dots.argmin()])))
            channel(i,'rotation',qs,'VEC4')
        channel(0,'translation',[list(p) for q,p in poses],'VEC3')
        print(name,'reach',max(errors,default=(0,0)),'rotation',worst)
    save(OUT/'anims/espada.glb',j,d)
    (OUT.parent/'character/weapon.json').write_text(json.dumps(cfg,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
errors=[]
if __name__=='__main__':export()
