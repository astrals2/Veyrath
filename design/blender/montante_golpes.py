"""Maré de jade. Cartas em centímetros, graus e segundos. Executar no Blender após montante.py."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from gesto import *
import punho
G=punho.setup()
G.update(free=.12,palm=[.0505,.030],tilt=-19)
H=punho.hold(G)
hi=frame(V(H['blade']),-V(H['edge'])).inverted()
D=V((sin(radians(31)),-cos(radians(31)),-math.tan(radians(12)))).normalized()
E=Quaternion(D,radians(1))@V((D.y,-D.x,0)).normalized()
# Calibração nas costas com as mechas soltas em corrida e o lenço em repouso.
rail=frame(D,-E)
socket=V((-.276,.172,-.149))+rail@V((-.01544,.02001,.00204))
seatQ=rail@Z(-3.01084)@Y(-1.11638)@X(-2.0827)
# Afasta o fio da costura do lenço quando o ombro se levanta.
socket+=seatQ@V((-.00492,.00026,.00050))
seatQ=seatQ@Z(-1.24171)@Y(.22673)@X(.21922)
# Folga no retorno da mecha longa, medida no ciclo de corrida.
socket+=seatQ@V((-.00151,.00046,.00232))
seatQ=seatQ@Z(.07383)@Y(.09216)@X(.07966)
D=seatQ@V((1,0,0));E=seatQ@V((0,-1,0))
def vec3(v):return [round(float(x),7) for x in v]
P=dict(grip=-.110,leftGrip=-.270,mouth=.072,bladeBase=.071,tip=1.584,tipSheathed=1.33056,sayaHold=.193)
cfg=dict(model='assets/weapons/montante.glb',nodes=dict(blade='Jade',sheath='Fecho'),points=P,
    sheath=dict(bone='upperChest',position=vec3(socket+D*(P['mouth']-P['grip'])),direction=vec3(D),up=vec3(E)),
    grip=G,hold={k:vec3(v)for k,v in H.items()},carrySpeed=.79,sheatheAfter=6.2,comboReset=.78,chargeTime=.445,
    deflectWindow=.17,recover=.21,hitStop=.112,trail=dict(color='#00a59a',coreColor='#fff7c3'),
    fire=dict(colors=['#fffef2','#baffe8','#04c9a7','#03476c'],glow=3.24,height=.505,under=1,scale=4.1,speed=1.18,
        lag=.006,rise=.012,drift=0,stretch=[.012,.026],idle=.085,attack=.69,charge=1,ignite=.285,extinguish=.092,opacity=.135,
        arc=dict(life=.238,reach=.346,inner=0,core=.071,scale=.52,opacity=.81,heat=-.084,taper=.79,expand=.042,rise=.006),
        light=dict(color='#89ffdc',intensity=.69,distance=2.55),
        emissive=dict(materials=['Fio de jade'],color='#a6ffdf',strength=4.65)),
    guard=dict(grip=[-.23,.12,.34],blade=[-.835,-.326,.444],edge=[.405,-.908,.101],left='hilt',twist=-31,lean=16,
               hips=[0,-.147,0],footL=[.17,.29],footR=[-.188,-.28]),
    carry=dict(grip=[-.227,.123,.294],blade=[-.943,-.274,-.187],edge=[.239,-.949,.19],left='hilt',twist=-34,lean=10),moves={})
# Punho, azimute, elevação, rotação do fio, pelve, quadril, peito, flexão, inclinação, salto, giro.
def k(x,y,z,az,el,roll=None,h=88,turn=0,tw=0,lean=10,bank=0,jump=0,spin=0):
    return (x,y,z,az,el,roll,h,turn,tw,lean,bank,jump,spin)
def follow(name,t):return tuple(interp(cards[name],t))
def edges(keys):
    # O fio aponta para onde a lâmina anda.
    out=[]
    for i,c in enumerate(keys):
        c=list(c)
        if c[6] is None:
            a,b=keys[max(0,i-1)],keys[min(len(keys)-1,i+1)]
            c[6]=degrees(math.atan2(cos(radians(c[5]))*(b[4]-a[4]),-(b[5]-a[5])))
        out.append(tuple(c))
    return out
def take(name,dur,frames,hit=None,cancel=None,trail=None,two=None,attach=None,step=None,feet=None,rate=1,**extra):
    """step=(pé que anda, início, distância, duração); feet=(z direito, z esquerdo no início, z final do pé que anda)."""
    r=lambda v:round(v*rate,4)
    ease={'draw':.09,'iai':.073,'sheathe':.082,'charge':.092,'charged':.068,'tackle':.063,'block':.06}
    obj=dict(duration=r(dur),clip=dict(source=2,clip=name,speed=1,blendIn=ease.get(name,.036),blendOut=.06))
    if hit is not None:obj.update(hit=r(hit),cancel=r(cancel))
    if step:obj['lunge']=dict(t=r(step[1]),distance=step[2],duration=r(step[3]))
    if trail:obj['trail']=[r(v)for v in trail]
    if two:obj['twoHanded']=[r(v)for v in two]
    if attach:obj['attach']=r(attach)
    if 'extend' in extra:extra['extend']=[r(v)for v in extra['extend']]
    obj.update(extra)
    cfg['moves'][name]=obj
    cards[name]=edges([(t,*v)for t,v in frames])
    steps[name]=(step,feet or (-.2,.22,None));rates[name]=rate
    assert frames[0][0]==0 and frames[-1][0]==dur
def feet_at(name,t):
    step,(zr,zl,end)=steps[name]
    if not step or end is None:return zr,zl,0,0
    side,t0,dist,dur=step
    u=max(0,min(1,(t-t0)/dur));moved=dist*(1-(1-u)**2)
    w=smooth((t-t0+.03)/(dur*.85+.03));up=.075*sin(pi*w)
    # O pé de apoio fica cravado até a perna esticar; daí é colhido e pousa atrás dela, sem patinar.
    def trail(z):
        total=max(0,dist-(z+.44));over=max(0,moved-(z+.44))
        return max(z-moved,-.44),.07*sin(pi*min(1,over/total)) if total>.02 else 0
    if side=='R':
        z,lift=trail(zl);return zr+(end-zr)*w,z,up,lift
    z,lift=trail(zr);return z,zl+(end-zl)*w,lift,up
cards={};steps={};rates={}
def smooth(t):
    u=max(0,min(1,t));return u*u*(3-2*u)
def interp(keys,t):
    a=np.array(keys,float)
    i=max(0,min(len(a)-2,int(np.searchsorted(a[:,0],t))-1))
    b,c=a[i:i+2];u=(t-b[0])/(c[0]-b[0])
    def tangent(i):
        if i<=0 or i>=len(a)-1:return np.zeros(len(b))
        p=a[i]-a[i-1];r=a[i+1]-a[i]
        # Passa pelas chaves do meio sem parar; só zera onde o movimento inverte.
        return np.where(p*r>0,2*p*r/np.where(p*r>0,p+r,1)/((p[0]+r[0])/2),0.)
    d=c[0]-b[0];u2=u*u;u3=u2*u
    value=((2*u3-3*u2+1)*b+(u3-2*u2+u)*d*tangent(i)+(3*u2-2*u3)*c+(u3-u2)*d*tangent(i+1))[1:]
    if abs(b[4]-c[4])>140 and max(b[5],c[5])>90:
        # Mesma direção escrita nos dois hemisférios da elevação. Interpolar no arco menor.
        _,ax,ed=axes(*b[1:7]);_,bx,be=axes(*c[1:7])
        q=frame(ax,-ed).slerp(frame(bx,-be),smooth(u))
        z=q@V((1,0,0))
        az=degrees(math.atan2(z.x,z.z));el=degrees(math.asin(max(-1,min(1,z.y))))
        _,d,e=axes(0,0,0,az,el,0)
        r=frame(d,-e).inverted()@q
        value[3:6]=az,el,swivel(r)
    return value
AMBAS=[-1,9]
guard=k(-23,12,34,-62,-19,22,81,-14,-31,16,-4)
def nextpose(n):
    return follow(n,cfg['moves'][n]['cancel'])
def impact(dist,arc,armor,knock,stop,shake,fire=1,**more):
    return dict(range=dist,arc=arc,armor=armor,knock=knock,hitStop=stop,shake=shake,fire=fire,**more)
# O pé avança antes das mãos. A espada fica no chão até a pelve começar a puxar.
def buried(h=61,az=0,turn=24,lean=50):
    return k(-3,4,59,az,-degrees(math.asin((h+6)/169.4)),6,h,turn,turn+12,lean,6)
def lift():
    return k(-12,11,43,-21,-16,12,72,1,-4,29,-2)
take('slash1',1.245,[(0,guard),(.115,k(-32,13,25,-101,-17,45,71,-33,-59,27,-7)),
    (.302,k(-35,42,11,36,126,47,75,-56,-94,14,-8)),
    (.406,k(-26,62,12,22,142,4,82,-39,-72,3,-10)),
    (.455,k(-16,65,27,14,121,2,80,-7,-40,9,-6)),
    (.511,k(-7,41,57,6,45,0,72,17,7,30,1)),(.563,buried(64)),(.626,buried(57,2,29,57)),
    (.744,buried(59,5,32,54)),(.866,buried(62,12,34,47)),(.97,k(3,7,51,21,-22,14,68,27,35,38,4)),
    (1.11,lift()),(1.245,guard)],.563,.866,[.451,.597],AMBAS,
    step=('R',.368,.88,.212),feet=(-.28,.29,.39),**impact(2.53,100,[.105,.65],8,.133,.57,1.24,burst='jadeSlam',burstAt=2.13))
# Varrida de retorno: o plano do fio desce na entrada e só sobe depois de cruzar a segunda perna.
take('slash2',1.165,[(0,nextpose('slash1')),(.116,k(21,4,39,65,-20,-49,60,49,77,42,10)),
    (.287,k(34,7,13,139,-15,-89,65,58,103,26,11)),(.366,k(34,9,19,126,-16,-91,66,25,80,30,8)),
    (.411,k(21,5,49,70,-17,-90,61,2,35,40,3)),(.467,k(-8,4,55,-5,-14,-90,58,-29,-22,46,-6)),
    (.538,k(-35,7,30,-95,-13,-91,60,-50,-76,34,-11)),(.665,k(-34,14,9,-146,-12,-98,65,-62,-106,25,-13)),
    (.762,k(-33,13,12,-142,-14,-101,65,-59,-100,27,-11)),(.934,k(-32,7,20,-115,-20,-65,68,-38,-68,31,-6)),
    (1.165,guard)],.467,.762,[.359,.581],AMBAS,step=('L',.302,.84,.245),feet=(.39,-.44,.40),
    **impact(2.48,246,[.14,.586],8,.108,.46,1.08))
# Subida diagonal, quadril inicia a extensão; pausa no alto enquanto a guarda vira sobre o ombro.
take('slash3',1.29,[(0,nextpose('slash2')),(.157,k(-32,6,14,-132,-22,-56,62,-54,-99,39,-13)),
    (.32,k(-34,11,22,-113,-21,-47,56,-52,-86,47,-14)),(.393,k(-36,12,30,-102,-21,-47,58,-14,-67,39,-12)),
    (.445,k(-19,14,49,-54,-15,-42,67,13,-25,24,-6)),(.502,k(5,31,54,12,14,-40,79,35,26,13,4)),
    (.582,k(26,50,27,84,54,-44,87,50,78,-6,11)),(.719,k(26,55,13,131,66,-28,88,57,94,-12,10)),
    (.816,k(23,52,16,128,62,-27,84,51,88,-7,8)),(.988,k(16,37,37,69,38,-16,78,32,52,14,7)),
    (1.134,k(-8,22,46,-7,1,3,73,2,-4,22)),(1.29,guard)],.502,.816,[.385,.604],AMBAS,
    step=('R',.34,.86,.225),feet=(-.44,.4,.39),**impact(2.54,164,[.122,.61],10,.123,.53,1.14))
# Finalizador. Salto curto, suspensão, queda numa só batida. O joelho cede depois da ponta.
take('slash4',1.48,[(0,nextpose('slash3')),(.137,k(32,39,14,141,32,-41,66,50,94,18,9)),
    (.283,k(31,51,12,-31,142,-15,80,38,77,9,9,.35)),(.438,k(17,63,17,-18,143,-14,111,14,42,-14,9,1)),
    (.505,k(13,67,28,-18,126,-10,99,-5,25,-4,7,.83)),(.56,k(2,43,54,-7,54,-8,78,-19,-6,28,1,.34)),
    (.618,buried(62,-2,-22,52)),(.696,buried(54,-4,-28,61)),(.84,buried(56,-6,-31,57)),(1.016,buried(62,-10,-26,49)),
    (1.163,k(-16,8,47,-32,-25,17,67,-21,-32,41,-6)),(1.33,k(-27,11,32,-65,-12,19,76,-19,-38,24,-4)),(1.48,guard)],
    .618,1.016,[.496,.651],AMBAS,step=('L',.253,1.23,.36),feet=(.39,-.44,.42),
    **impact(2.86,175,[.09,.837],15,.166,.83,1.48,burst='jadeSlam',burstAt=2.12))
# Três ondas de contração, com tremor de alta frequência só perto dos patamares.
coil=k(-32,49,7,-151,36,44,59,-61,-106,31,-13)
take('charge',1.88,[(0,k(-33,53,15,-88,71,34,82,-29,-56,8,-6)),(.225,k(-35,37,17,-115,31,51,71,-45,-76,26,-10)),
    (.482,k(-32,41,15,-128,47,49,69,-50,-84,23,-9)),(.56,k(-32,46,16,-126,52,44,73,-45,-79,19,-7)),
    (1.071,k(-33,45,11,-140,41,48,64,-56,-95,27,-11)),(1.165,k(-32,51,13,-137,46,43,67,-51,-91,24,-10)),
    (1.751,coil),(1.813,k(-31,53,8,-150,41,44,62,-59,-100,27,-11)),(1.88,coil)],
    two=AMBAS,feet=(-.39,.38,None),levels=[.482,1.071,1.751],armor=[0,6])
take('charged',1.54,[(0,coil),(.164,k(-36,45,3,-156,17,49,55,-58,-110,39,-15)),
    (.342,k(-31,58,11,23,148,28,70,-41,-86,15,-12)),(.45,k(-21,68,20,23,147,13,88,-9,-58,-7,-9)),
    (.476,k(-15,68,29,18,130,11,86,5,-38,4,-7)),(.534,k(-6,39,61,9,46,4,70,23,13,37,1)),
    (.588,buried(57,0,34,57)),(.665,buried(51,3,38,64)),(.795,buried(53,5,39,61)),(1.017,buried(60,9,37,54)),
    (1.18,k(6,6,52,16,-24,21,68,28,46,43,8)),(1.348,lift()),(1.54,guard)],
    .588,1.017,[.467,.636],AMBAS,step=('R',.272,1.59,.316),feet=(-.39,.38,.42),
    **impact(3.16,218,[0,.873],21,.128,.89,1.65,burst='jadeNova',burstAt=2.16))
take('air',1.19,[(0,guard),(.154,k(-30,52,10,30,128,36,94,-42,-79,9,-9,.85)),
    (.303,k(-13,66,24,8,136,3,95,-11,-35,-6,-5,.72)),(.359,k(-6,49,48,3,68,1,82,6,1,18,0,.35)),
    (.418,buried(59)),(.491,buried(52,1,26,60)),(.631,buried(55,4,27,57)),(.79,buried(62,6,21,49)),
    (.968,lift()),(1.19,guard)],.418,.79,[.297,.465],AMBAS,slam=dict(fall=24),feet=(.39,-.41,None),
    **impact(2.95,360,[.035,.637],14,.152,.8,1.5,burst='jadeQuake',burstAt=2.16))
take('dashcut',1.032,[(0,guard),(.145,k(-34,9,15,-130,-18,73,63,-47,-91,32,-9)),
    (.307,k(-32,11,14,-142,-19,68,60,-35,-93,39,-11)),(.354,k(-23,12,39,-85,-11,73,62,4,-33,38,-7)),
    (.413,k(0,18,56,1,0,80,65,27,12,35,2)),(.481,k(30,26,32,93,16,79,69,46,69,24,10)),
    (.605,k(32,32,10,138,28,72,73,59,101,16,11)),(.707,k(29,31,18,117,26,65,72,48,83,19,9)),
    (.879,k(1,18,46,19,0,45,72,14,24,26,4)),(1.032,guard)],.413,.707,[.298,.527],AMBAS,
    step=('R',.223,1.48,.235),feet=(-.32,.3,.4),**impact(2.57,214,[.103,.539],10,.109,.51,1.2))
cross=k(-25,25,38,88,24,0,70,22,28,22,6)
take('block',.392,[(0,guard),(.114,k(-32,18,36,4,38,0,74,-6,-10,22)),
    (.253,k(-26,31,39,77,38,0,73,15,20,18,4)),(.35,cross),(.392,cross)],feet=(-.35,.36,None))
take('deflect',.643,[(0,cross),(.098,k(-26,23,34,95,18,0,62,31,44,29,9)),
    (.169,k(-22,38,48,73,36,-7,72,4,14,14)),(.223,k(-21,49,38,55,53,-11,81,-12,-27,6,-4)),
    (.38,k(-24,45,36,62,45,-8,79,-7,-15,9,-3)),(.643,cross)],trail=[.11,.241],feet=(-.35,.36,None),fire=.61)
take('tackle',.9,[(0,coil),(.145,k(-36,42,13,-94,64,25,61,-36,-74,26,-11)),
    (.265,k(-13,22,42,64,35,5,59,10,18,35,3)),(.326,k(-6,24,49,89,29,0,57,27,44,40,7)),
    (.416,k(4,22,58,92,19,0,61,42,61,47,11)),(.504,k(3,23,55,88,23,2,62,39,54,43,10)),
    (.686,k(-8,26,46,76,32,0,69,21,27,23,5)),(.9,k(-28,28,32,33,49,2,75,3,7,19))],.416,.686,two=AMBAS,step=('R',.294,1.69,.168),
    feet=(-.39,.38,.41),**impact(1.64,110,[0,.9],13,.102,.58))
# Saída lateral no plano das costas, com a ponta inclinada para trás ao passar a vertical.
seat=k(-23,51,-15,93,-48,-90,96,0,0,0)
outside=k(-42,54,-17,-115,-30,65,93,-8,-13,3,-3)
rise=k(-43,54,4,-107,21,68,86,-26,-43,8,-7)
crown=k(-28,62,19,-72,74,31,84,-32,-53,3,-7)
take('draw',1.02,[(0,seat),(.279,seat),(.476,outside),(.547,rise),(.693,crown),
    (.834,k(-28,37,31,-57,25,19,81,-19,-32,13,-4)),(1.02,guard)],two=[.667,2],attach=.242,extend=[.452,.664],feet=(-.28,.29,None))
take('iai',1.257,[(0,seat),(.251,seat),(.379,outside),(.445,rise),(.506,crown),
    (.546,k(-23,61,28,-46,84,19,82,-8,-35,8,-6)),(.603,k(-17,38,48,-24,39,12,72,12,-4,28,-2)),
    (.66,buried(64,2,23,47)),(.74,buried(58,7,29,54)),(.888,buried(62,19,32,48)),
    (1.064,lift()),(1.257,guard)],.66,.9,[.539,.713],[.463,2],.216,('R',.441,.97,.23),(-.28,.29,.39),extend=[.37,.519],
    **impact(2.59,143,[.26,.783],10,.135,.61,1.32,burst='jadeSlam',burstAt=2.13))
take('sheathe',1.595,[(0,guard),(.158,k(-28,9,32,-78,-22,25,76,-19,-42,22,-6)),
    (.406,k(-33,41,29,-65,31,43,86,-27,-49,12,-7)),(.571,crown),(.735,rise),(.897,outside),
    (1.214,seat),(1.336,seat),(1.595,seat)],attach=1.272,extend=[.895,.591],feet=(-.28,.29,None))

def axes(x,y,z,az,el,roll):
    r=Y(az)@X(-el)@Z(90+roll)
    return V((x,y,z))*.01,r@V((0,0,1)),r@V((-1,0,0))
def release(name,t,grip,rot,anchor,b):
    a,c={'draw':(.279,.476),'iai':(.251,.379),'sheathe':(1.214,.897)}[name]
    f=max(0,min(1,(t-a)/(c-a)))
    if f>=1:return grip,rot
    # Primeiro desliza sem rodar, depois inclina para trás. O cabo descreve
    # um arco independente do da ponta para a guarda contornar o ombro.
    l=smooth(f/.46)
    r=b@frame(D,-E)
    g=anchor+b@socket+r@V((-.069*l,-.142*l,-.024*l))
    if name=='draw':
        # A ponta do lenço acompanha o cotovelo por alguns quadros.
        g-=b@V((0,0,.043))*smooth((f-.13)/.21)*smooth((.79-f)/.21)
    u=smooth((f-.385)/.615)
    g2,ax,e=axes(*outside[:6])
    # Até a lâmina liberar as três sapatas, girar apenas no plano da bainha.
    mid=r@Z(-44)
    end=frame(ax,-e)
    swing=r.slerp(mid,u*2) if u<.5 else mid.slerp(end,u*2-1)
    return g.lerp(g2,u)+V((.012,.115,-.035))*sin(pi*u),swing

def body(name,t,v):
    x,y,z,az,el,roll,h,turn,tw,lean,bank,jump,spin=v
    root=off['hips'].copy();root.y=h*.01
    prev=Y(turn);q={'hips':prev}
    for bone,f in [('spine',.46),('chest',.83),('upperChest',1)]:
        r=Z(bank*f)@X(lean*f)@Y(turn+(tw-turn)*f)
        q[bone]=prev.inverted()@r;prev=r
    head=Y(.26*tw)@X(.26*lean+1)@Z(.21*bank)
    q['neck']=prev.inverted()@prev.slerp(head,.47);q['head']=(prev@q['neck']).inverted()@head
    q['rightShoulder']=Y(13+.17*tw)@Z(-max(-6,(y-20)*.4))
    q['leftShoulder']=Y(-13+.13*tw)@Z(max(-5,(y-20)*.28))
    zr,zl,ur,ul=feet_at(name,t)
    # Recolher a passada na guarda e abri-la no saque, sem suspender os calcanhares.
    narrow=(smooth((t-.83)/.48) if name=='sheathe' else
            1-smooth((t-.12)/.32) if name in ('iai','draw') else 0)
    for sign,side,z0,up in [(1,'left',zl,ul),(-1,'right',zr,ur)]:
        z0+=(sign*.055-z0)*narrow
        back=smooth((-z0+.05)/.35);heel=smooth((-z0-.22)/.2)
        target=V((sign*(.22+.041*back-.089*narrow),.144+up+.045*heel+.054*sin(pi*narrow),z0))
        foot=Y(sign*(8+29*back))@X(26*heel)
        if jump>0:
            tuck=V((sign*.13,h*.01-(.59 if sign>0 else .70),.185 if sign>0 else -.245))
            target=target.lerp(tuck,smooth(jump));foot=foot.slerp(Y(sign*8)@X(24 if sign>0 else 48),smooth(jump))
        ik(q,root,side,leg,target,V((sign*(.53+.51*back),0,1)),foot)
    return q,root
def leftweight(name,t):
    m=cfg['moves'][name]
    if name=='sheathe':return 1-smooth(t/.3)
    if 'twoHanded' not in m:return 0
    return smooth((t-m['twoHanded'][0]+.087)/.132)
def aim(name,t,v,p,w,root):
    g,d,e=axes(*v[:6]);rot=frame(d,-e)
    if name in ('draw','iai','sheathe'):
        g,rot=release(name,t,g,rot,p['upperChest']-root,w['upperChest'])
    return root+g,rot
def swivel(r):return (degrees(2*math.atan2(r.x,r.w))+180)%360-180
def balance(name,t,g,rot,p,u):
    hand=rot@hi
    offset=hand@V(H['offset']);axis=rot@V((1,0,0))
    right=p['rightUpperArm'];left=p['leftUpperArm']
    # Projetar a empunhadura no alcance comum dos braços, sem alongar os ossos.
    for i in range(7):
        if u:
            target=g-axis*.16
            _,o=punho.hand_frame(G,'left',left,target,axis)
            d=target-o-left
            if d.length>.427:g-=d.normalized()*(d.length-.427)*u
        d=g-offset-right
        if d.length>.427:g-=d.normalized()*(d.length-.427)
    return g
def arm_pose(q,root,g,rot,p,high=0):
    hand=rot@hi
    wrist=g-hand@V(H['offset'])
    f=hand@V((-1,0,0))
    pole=V((-.82,-1,-.51))
    axis=(wrist-p['rightUpperArm']).normalized()
    side=(pole-axis*pole.dot(axis)).normalized()
    pole=side-f*(.79*smooth((.7-axis.dot(f))/.85))
    pole=pole.lerp(V((-.8,.54,1.42)),high)
    ik(q,root,'right',arm,wrist,pole,hand)
    angle=swivel(q['rightHand'])
    # Torção contínua no eixo real do antebraço, inclusive ao passar de +180° a -180°.
    half=Quaternion(-off['rightHand'].normalized(),.85*sin(radians(angle)));q['rightLowerArm']=q['rightLowerArm']@half;q['rightHand']=half.inverted()@q['rightHand']
    return angle
def guide(name,t,v,q,root,p,w):
    g,rot=aim(name,t,v,p,w,root)
    return balance(name,t,g,rot,p,leftweight(name,t)),rot
rolls={}
def solve(name):
    # Seleção temporal de rotação axial. Punho neutro, com preferência pelo fio durante o corte.
    m=cfg['moves'][name];win=m.get('trail')
    ts=np.linspace(0,m['duration'],round(72*m['duration'])+1)
    grid=np.arange(-180,180,10);cost=[];orient=[]
    for t in ts:
        v=interp(cards[name],t);q,root=body(name,t,v);p,w=fk(q,root)
        g,r=aim(name,t,v,p,w,root);row=[];dirs=[]
        lock=name in ('block','deflect') or name=='tackle' and .15<t<.735
        fixed=name in ('draw','iai') and t<({'iai':.364,'draw':.451}[name]) or name=='sheathe' and t>.937
        for a in grid:
            rot=r@X(a);dirs.append(list(rot))
            if fixed or lock:
                row.append(abs(a)*50);continue
            alt=q.copy()
            hand=rot@hi
            target=g-hand@V(H['offset']);delta=target-p['rightUpperArm']
            if delta.length>.422:target=p['rightUpperArm']+delta.normalized()*.422
            angle=arm_pose(alt,root,target+hand@V(H['offset']),rot,p)
            pts,_=fk(alt,root)
            bend=degrees((target-pts['rightLowerArm']).angle(hand@V((-1,0,0))))
            blade=min(abs(a),180-abs(a))
            costEdge=(blade/20)**2 if win and win[0]<t<win[1] else (blade/62)**2
            row.append(max(0,bend-39)**2/50+max(0,abs(angle)-72)**2/180+costEdge+.00002*a*a)
        cost.append(row);orient.append(np.array(dirs))
    total=np.array(cost[0]);back=[]
    if name.startswith('slash') and name!='slash1':
        last='slash'+str(int(name[-1])-1)
        want=np.interp(cfg['moves'][last]['cancel'],*rolls[last])
        total+=np.abs((grid-want+180)%360-180)*50
    for i in range(1,len(ts)):
        dist=1-np.minimum(1,np.abs(orient[i]@orient[i-1].T))
        mat=total[None,:]+dist*560
        k=mat.argmin(1);back.append(k);total=mat[np.arange(len(grid)),k]+cost[i]
    path=[int(total.argmin())]
    for parent_ in reversed(back):path.append(int(parent_[path[-1]]))
    angles=np.rad2deg(np.unwrap(np.deg2rad(grid[path[::-1]])))
    for _ in range(3):angles[1:-1]=(angles[:-2]+2*angles[1:-1]+angles[2:])/4
    rolls[name]=ts,angles
def pose(name,t):
    v=interp(cards[name],t)
    if name=='charge':
        tension=smooth(t/1.8)*smooth((1.88-t)/.12)
        v[1]+=tension*.62*sin(77*t);v[3]+=tension*1.17*sin(72*t);v[6]+=tension*.42*sin(67*t)
    q,root=body(name,t,v);p,w=fk(q,root)
    g,rot=aim(name,t,v,p,w,root)
    rot=rot@X(float(np.interp(t,*rolls[name])))
    u=leftweight(name,t)
    g=balance(name,t,g,rot,p,u)
    # No impacto, a rotação compensa a pequena variação de altura do punho
    # quando o cotovelo chega ao limite. A ponta é a âncora da recuperação.
    m=cfg['moves'][name]
    if 'burst' in m:
        force=smooth((t-m['hit']+.026)/.026)*smooth((m['cancel']+.104-t)/.104)
        if force:
            for _ in range(3):
                axis=rot@V((1,0,0));flat=V((axis.x,0,axis.z)).normalized()
                # Compensar o recuo da coluna durante a frenagem do passo no jogo.
                sink={'slash1':.094,'iai':.112,'slash4':.145,'charged':.11}.get(name,0)
                dt=t-m['hit']
                depth=.016+sink*smooth((dt+.045)/.116)*smooth((m['cancel']+.06-t)/.255)
                if name in ('slash4','charged'):depth+=.05*smooth((.135-dt)/.09)
                dy=-(g.y+depth)/(P['tip']-P['grip'])
                direction=flat*sqrt(1-dy*dy)+V((0,dy,0))
                rot=axis.rotation_difference(axis.lerp(direction,force))@rot
                g=balance(name,t,g,rot,p,u)
    high=0
    if name in ('draw','iai'):high=smooth(((.49 if name=='draw' else .407)-t)/.126)
    if name=='sheathe':high=smooth((t-.856)/.147)
    arm_pose(q,root,g,rot,p,high)
    # A mão livre passa por fora do ombro antes de tocar no cabo.
    if name in ('draw','iai','sheathe'):
        f=smooth((.161-t)/.161) if name!='sheathe' else smooth((t-1.336)/.259)
        if f:
            palm=Z(69)@Y(19)
            wrist=g-(rot@hi)@V(H['offset'])
            ik(q,root,'right',arm,wrist.lerp(root+V((-.31,.007,.105)),f)+V((-.128,.08,.17))*sin(f*pi),
               V((-.8,.54,1.42)).lerp(V((-.85,-.42,-.51)),f),(rot@hi).slerp(palm,f))
    axis=rot@V((1,0,0))
    left=root+V((.342,.103,.216));lq=Z(-56)@Y(-21)@X(-19)
    if name in ('block','deflect'):
        f=smooth((t-.173)/.168) if name=='block' else 1
        normal=rot@V((0,0,1))
        upward=rot@V((0,1,0))
        palm=frame(upward,-normal)
        contact=g+axis*.428-normal*.066-palm@V((.061,0,0))
        if name=='deflect':
            # Na repulsão a palma desliza em direção à guarda e se abre.
            f*=1-.95*smooth((t-.039)/.063)*smooth((.56-t)/.192)
            left.z-=.126
        left=left.lerp(contact,f)
        # Apoio de chapa com os dedos voltados para cima, sem inverter o pulso na aproximação.
        rest=frame(V((-.38,.92,0)),V((0,0,-1)))
        lq=lq.slerp(rest,f).slerp(palm,smooth(f))
    if u:
        target=g-axis*.16
        orient,offset=punho.hand_frame(G,'left',p['leftUpperArm'],target,axis)
        left=left.lerp(target-offset,u);left.z+=.075*sin(pi*u);lq=lq.slerp(orient,u)
    err=ik(q,root,'left',arm,left,V((.75,-.55,-.4)),lq)
    if u>.99 or name in ('block','deflect') and f>.99:errors.append((round(err,4),round(t,4)))
    q['hips']=Y(v[-1])@q['hips']
    return q,root

def bake(name,t):
    return encode(*pose(name,t))
def export():
    j=dict(asset=dict(version='2.0',generator='Mirante / Maré de jade · Blender 5.3'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,accessors=[],bufferViews=[],animations=[])
    d=bytearray()
    for name,m in cfg['moves'].items():
        errors.clear()
        end=cards[name][-1][0];hz=240 if name=='iai' else 120
        times=np.unique(np.round(np.r_[np.linspace(0,end,1+round(hz*end)),[k[0] for k in cards[name]]],6).astype('f'))
        poses=[bake(name,float(t)) for t in times]
        anim=dict(name=name,samplers=[],channels=[]);j['animations'].append(anim)
        real=(times*rates[name]).astype('f')
        time=acc(j,d,real,'SCALAR');limits(j['accessors'][time],real[:,None])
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
for name in cards:
    solve(name)
if __name__=='__main__':export()
