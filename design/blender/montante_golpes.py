"""Maré de jade. Cartas em centímetros, graus e segundos. Executar no Blender após montante.py."""
import sys,re
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from gesto import *
import punho
# Empunhadura, fogo e bainha são lidos do weapon.json atual: este script só reescreve `moves` e `hold`.
SRC=OUT.parent/'character/weapon.json'
cfg=json.loads(SRC.read_text(encoding='utf8'))
G=cfg['grip']
H=punho.hold(G)
hi=frame(V(H['blade']),-V(H['edge'])).inverted()
S=cfg['sheath'];P=cfg['points']
D=V(S['direction']).normalized();E=V(S['up']).normalized()
# Posição do punho e giro da espada embainhada, no referencial do osso da bainha.
socket=V(S['position'])-D*(P['mouth']-P['grip'])
seatQ=frame(D,-E)
def vec3(v):return [round(float(x),7) for x in v]
cfg['hold']={k:vec3(v)for k,v in H.items()}
cfg['moves']={}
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
def take(name,dur,frames,hit=None,cancel=None,trail=None,two=None,attach=None,root=(),R=None,L=None,hip=None,after=None,loop=False,mao=None,**extra):
    """root=[(início, distância, duração)]: avanço do corpo no jogo (`lunge`).
    R/L=(x,z no início ou None, [(sai, pousa, x, z[, altura])]): passos. O pé fica cravado no mundo entre um passo e outro.
    hip=[(t, lateral, frente)] em cm: transferência de peso. after=(golpe, t): a pose de partida é a dele nesse instante.
    mao=[(t,x,y,z,dedos,dorso)]: pulso esquerdo quando solto."""
    ease={'draw':.09,'iai':.073,'sheathe':.082,'charge':.092,'charged':.068,'tackle':.063,'block':.06,'guard':.16,'spin':.07,'counter':.05,'special':.09,'flourish':.12}
    obj=dict(duration=dur,clip=dict(source=2,clip=name,speed=1,blendIn=ease.get(name,.036),blendOut=.06))
    if loop:obj['loop']=True
    if hit is not None:obj['hit']=hit
    if cancel is not None:obj['cancel']=cancel
    if root:
        steps_=[dict(t=a,distance=d,duration=T)for a,d,T in root]
        obj['lunge']=steps_[0] if len(steps_)==1 else steps_
    if trail:obj['trail']=trail
    if two:obj['twoHanded']=two
    if attach:obj['attach']=attach
    obj.update(extra)
    cfg['moves'][name]=obj
    cards[name]=edges([(t,*v)for t,v in frames])
    start=lambda side,home:foot(after[0],side,after[1])[:2] if after else home
    plan=dict(root=root,after=after,mao=mao)
    for side,given,home in (('R',R,HOME['R']),('L',L,HOME['L'])):
        a,steps=given or (None,[])
        plan[side]=(a or start(side,home),steps)
    first=weight(after[0],after[1]) if after else (0,0)
    plan['hip']=[(t,*(first if a is None else (a,b)))for t,a,b in (hip or [(0,None,0),(dur,0,0)])]
    plans[name]=plan
    assert frames[0][0]==0 and frames[-1][0]==dur,name
HOME=dict(R=(-.25,-.26),L=(.235,.27))   # base da guarda
plans={};cards={}
def smooth(t):
    u=max(0,min(1,t));return u*u*(3-2*u)
def root_at(n,t):return sum(d*(1-(1-max(0,min(1,(t-a)/T)))**2)for a,d,T in plans[n]['root'])
def foot(n,side,t):
    """x, z no referencial da personagem, altura e fase do passo (None = cravado)."""
    (x,z),steps=plans[n][side];lift=0;phase=None
    for a,b,x1,z1,*up in steps:
        if t<=a:break
        u=min(1,(t-a)/(b-a));w=smooth(u)
        z1+=sum(d for s,d,T in plans[n]['root'] if s<b)
        x+=(x1-x)*w;z+=(z1-z)*w
        if u<1:lift=(up[0] if up else .085)*sin(pi*u**.8);phase=u
    rel=z-root_at(n,t)
    if rel<-.60:
        # Avanço maior que a perna: o pé de trás já saiu do chão e é colhido.
        lift=max(lift,min(.10,(-.60-rel)*.4));rel=-.60
    return x,rel,lift,phase
def curve(keys,t):
    a=np.array(keys,float)
    if t<=a[0,0]:return a[0,1:]
    if t>=a[-1,0]:return a[-1,1:]
    i=max(0,min(len(a)-2,int(np.searchsorted(a[:,0],t))-1))
    b,c=a[i:i+2];d=c[0]-b[0];u=(t-b[0])/d
    def tangent(i):
        if i<=0 or i>=len(a)-1:return np.zeros(len(b))
        p=a[i]-a[i-1];r=a[i+1]-a[i]
        # Passa pelas chaves do meio sem parar; só zera onde o movimento inverte.
        return np.where(p*r>0,2*p*r/np.where(p*r>0,p+r,1)/((p[0]+r[0])/2),0.)
    u2=u*u;u3=u2*u
    return ((2*u3-3*u2+1)*b+(u3-2*u2+u)*d*tangent(i)+(3*u2-2*u3)*c+(u3-u2)*d*tangent(i+1))[1:]
def weight(n,t):return tuple(curve(plans[n]['hip'],t))
def interp(keys,t):
    a=np.array(keys,float)
    value=curve(a,t)
    i=max(0,min(len(a)-2,int(np.searchsorted(a[:,0],t))-1))
    b,c=a[i:i+2]
    if a[0,0]<t<a[-1,0] and abs(b[4]-c[4])>140 and max(b[5],c[5])>90:
        # Mesma direção escrita nos dois hemisférios da elevação. Interpolar no arco menor.
        u=(t-b[0])/(c[0]-b[0])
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
def cam(*keys):
    """(t, afastar m, girar °, subir a mira °, altura m, fov °, rolar °)"""
    return [{'t':a[0],**{n:v for n,v in zip(('dist','yaw','pitch','height','fov','roll'),a[1:])if v}}for a in keys]
def turned(v,spin):return (*v[:-1],spin)
def nextpose(n):return follow(n,cfg['moves'][n]['cancel'])
def impact(dist,arc,armor,knock,stop,shake,fire=1,**more):
    return dict(range=dist,arc=arc,armor=armor,knock=knock,hitStop=stop,shake=shake,fire=fire,**more)
# O pé avança antes das mãos. A espada fica no chão até a pelve começar a puxar.
def buried(h=61,az=0,turn=24,lean=50):
    return k(-3,4,59,az,-degrees(math.asin((h+6)/169.4)),6,h,turn,turn+12,lean,6)
# Retomada: o peso arranca a ponta do chão, o corpo passa por cima do pé da frente e a lâmina assenta na guarda.
def haul(a,b,turn=0):
    d=b-a
    return [(round(a+d*.2,3),k(1,6,52,13,-22,14,67,18+turn,20+turn,38,3)),(round(a+d*.44,3),k(-9,15,43,-14,-9,12,78,4,-3,17,-1)),
        (round(a+d*.74,3),k(-25,16,33,-57,-14,20,85,-17,-33,11,-5)),(b,guard)]
def walk(a,b):
    """Dois passos que devolvem a base da guarda depois de um golpe que terminou com o pé direito na frente."""
    d=b-a
    return dict(root=(round(a+d*.18,3),.42,round(d*.5,3)),L=(round(a+d*.16,3),round(a+d*.62,3),*HOME['L']),R=(round(a+d*.6,3),round(a+d*.97,3),*HOME['R'],.05))
def settle(a,b):
    """Base já trocada: só dois acertos curtos."""
    d=b-a
    return dict(L=(round(a+d*.2,3),round(a+d*.55,3),*HOME['L'],.045),R=(round(a+d*.52,3),round(a+d*.92,3),*HOME['R'],.05))

take('guard',2.8,[(0,guard),(2.8,guard)],two=AMBAS,loop=True,hip=[(0,0,0),(2.8,0,0)])
W=walk(.866,1.68)
take('slash1',1.68,[(0,guard),(.115,k(-32,10,23,-101,-20,45,66,-36,-63,30,-9)),
    (.29,k(-36,42,10,36,126,47,73,-60,-100,12,-10)),
    (.406,k(-26,63,12,22,142,4,88,-40,-74,-1,-11)),
    (.455,k(-16,65,27,14,121,2,84,-7,-40,7,-6)),
    (.511,k(-7,41,57,6,45,0,72,17,7,32,1)),(.563,buried(61)),(.626,buried(54,2,29,60)),
    (.744,buried(57,5,32,55)),(.866,buried(61,11,34,48)),*haul(.866,1.68)],.563,.866,[.451,.597],AMBAS,
    root=[(.368,.88,.212),W['root']],R=(None,[(.36,.55,-.21,.42,.12),W['R']]),L=(None,[(.44,.67,.27,-.40,.05),W['L']]),
    hip=[(0,0,0),(.2,-4,-9),(.36,-5,-11),(.46,-1,2),(.563,2,11),(.68,3,14),(.866,1,9),(1.0,0,-5),(1.22,2,3),(1.45,-1,1),(1.68,0,0)],
    **impact(2.53,100,[.105,.65],8,.133,.57,1.24,burst='jadeSlam',burstAt=2.13))
# Varrida de retorno: o plano do fio desce na entrada e só sobe depois de cruzar a segunda perna.
W=settle(.80,1.5)
take('slash2',1.5,[(0,nextpose('slash1')),(.116,k(21,4,39,65,-20,-49,59,49,77,43,10)),
    (.27,k(34,7,12,141,-15,-89,60,61,109,28,12)),(.355,k(35,9,16,133,-16,-91,61,36,94,31,10)),
    (.411,k(21,5,49,70,-17,-90,59,-4,38,42,3)),(.467,k(-8,4,55,-5,-14,-90,56,-34,-22,47,-6)),
    (.538,k(-35,7,30,-95,-13,-91,58,-54,-78,33,-11)),(.655,k(-34,15,8,-149,-11,-98,64,-66,-111,22,-14)),
    (.762,k(-33,14,11,-145,-13,-101,65,-62,-104,25,-12)),(.9,k(-33,12,15,-133,-17,-88,69,-50,-84,27,-10)),
    (1.12,k(-31,12,25,-96,-21,-20,79,-30,-52,20,-8)),(1.3,k(-25,14,32,-66,-16,18,84,-16,-33,13,-4)),
    (1.5,guard)],.467,.762,[.359,.581],AMBAS,after=('slash1',.866),root=[(.302,.84,.245)],
    R=(None,[(.44,.66,-.27,-.42,.05),W['R']]),L=(None,[(.29,.50,.23,.41,.11),W['L']]),
    hip=[(0,None,0),(.2,5,-7),(.34,5,-6),(.467,-1,9),(.58,-5,10),(.72,-6,7),(.95,-3,3),(1.25,2,-1),(1.5,0,0)],
    **impact(2.48,246,[.14,.586],8,.108,.46,1.08))
# Subida diagonal, quadril inicia a extensão; pausa no alto enquanto a guarda vira sobre o ombro.
W=walk(.86,1.7)
take('slash3',1.7,[(0,nextpose('slash2')),(.157,k(-32,6,13,-136,-21,-56,58,-58,-105,43,-15)),
    (.30,k(-35,10,19,-120,-20,-47,54,-57,-96,50,-16)),(.385,k(-37,13,28,-106,-19,-47,57,-19,-76,42,-13)),
    (.445,k(-19,14,49,-54,-15,-42,67,14,-27,24,-6)),(.502,k(5,31,54,12,14,-40,82,38,27,10,5)),
    (.575,k(26,52,27,84,54,-44,93,54,80,-10,12)),(.70,k(26,57,12,133,67,-28,95,61,99,-16,11)),
    (.816,k(24,54,14,130,63,-27,90,56,93,-12,9)),(.95,k(20,46,25,102,53,-22,82,44,72,2,8)),
    (1.14,k(6,28,43,38,20,-6,74,20,28,18,4)),(1.36,k(-16,20,39,-26,-6,10,80,-6,-16,17,-1)),(1.54,k(-25,14,33,-60,-18,21,84,-16,-34,13,-5)),(1.7,guard)],
    .502,.816,[.385,.604],AMBAS,after=('slash2',.762),root=[(.34,.86,.225),W['root']],
    R=(None,[(.325,.52,-.21,.41,.11),W['R']]),L=(None,[(.45,.66,.27,-.40,.05),W['L']]),
    hip=[(0,None,0),(.16,-7,-6),(.31,-7,-8),(.445,-2,4),(.55,4,11),(.7,6,9),(.85,4,6),(1.1,1,2),(1.4,-1,2),(1.7,0,0)],
    **impact(2.54,164,[.122,.61],10,.123,.53,1.14))
# Finalizador. Salto curto, suspensão, queda numa só batida. O joelho cede depois da ponta.
W=settle(1.12,1.92)
take('slash4',1.92,[(0,nextpose('slash3')),(.137,k(33,38,12,143,32,-41,60,55,101,20,11)),
    (.283,k(31,51,12,-31,142,-15,82,40,82,6,9,.35)),(.40,k(20,62,14,-22,147,-14,116,18,52,-14,9,1)),(.462,k(15,65,17,-18,146,-13,118,8,36,-17,8,1)),
    (.518,k(12,67,30,-16,124,-10,102,-5,20,-4,6,.8)),(.565,k(2,43,54,-7,54,-8,78,-19,-6,30,1,.3)),
    (.618,buried(59,-2,-22,55)),(.696,buried(50,-4,-28,65)),(.84,buried(53,-6,-31,60)),(1.016,buried(58,-9,-27,53)),
    (1.16,k(-11,6,51,-20,-25,15,64,-22,-30,42,-4)),(1.38,k(-20,13,42,-40,-15,15,76,-19,-32,22,-4)),(1.66,k(-26,16,33,-62,-14,20,85,-17,-34,10,-5)),(1.92,guard)],
    .618,1.016,[.496,.651],AMBAS,after=('slash3',.816),root=[(.253,1.23,.36)],
    R=(None,[(.24,.62,-.28,-.42),W['R']]),L=(None,[(.2,.6,.24,.43),W['L']]),
    hip=[(0,None,0),(.15,3,-9),(.3,2,2),(.5,0,0),(.618,0,9),(.72,1,15),(1.016,0,10),(1.2,0,-5),(1.5,1,2),(1.92,0,0)],
    **impact(2.86,175,[.09,.837],15,.166,.83,1.48,burst='jadeSlam',burstAt=2.12,
    camera=cam((0,0),(.40,.35,0,-3,.12,2,-1.5),(.56,.1,0,2,0,-1,0),(.66,-.35,0,3,-.12,-3,1.5),(1.05,-.2,0,2,-.08,-1,.8),(1.6,0))))
# Três ondas de contração, com tremor de alta frequência só perto dos patamares.
coil=k(-32,49,7,-151,36,44,57,-64,-110,33,-14)
take('charge',1.88,[(0,k(-33,53,15,-88,71,34,82,-29,-56,8,-6)),(.225,k(-35,37,17,-115,31,51,70,-46,-78,27,-10)),
    (.482,k(-32,41,15,-128,47,49,67,-51,-86,24,-9)),(.56,k(-32,46,16,-126,52,44,72,-45,-79,19,-7)),
    (1.071,k(-33,45,11,-140,41,48,62,-58,-98,29,-12)),(1.165,k(-32,51,13,-137,46,43,66,-52,-92,25,-10)),
    (1.751,coil),(1.813,k(-31,53,8,-150,41,44,61,-61,-103,28,-11)),(1.88,coil)],
    two=AMBAS,R=(None,[(.03,.26,-.28,-.39,.06)]),L=(None,[(.2,.36,.24,.34,.03)]),
    hip=[(0,0,0),(.225,-3,-7),(.482,-4,-10),(.56,-2,-7),(1.071,-5,-13),(1.165,-3,-10),(1.751,-6,-15),(1.813,-4,-12),(1.88,-6,-15)],
    levels=[.482,1.071,1.751],armor=[0,6],
    camera=cam((0,0),(.482,-.15,0,-1,-.03,-1,-.4),(1.071,-.3,0,-1.5,-.06,-2,-1),(1.751,-.45,0,-2,-.08,-3.5,-2),(99,-.45,0,-2,-.08,-3.5,-2)))
W=walk(1.06,2.02)
take('charged',2.02,[(0,coil),(.164,k(-36,43,2,-158,15,49,51,-62,-116,42,-17)),
    (.342,k(-31,58,11,23,148,28,70,-43,-88,15,-12)),(.45,k(-21,69,18,23,149,13,91,-9,-58,-11,-9)),
    (.476,k(-15,68,29,18,130,11,88,5,-38,2,-7)),(.534,k(-6,39,61,9,46,4,70,23,13,39,1)),
    (.588,buried(54,0,34,60)),(.665,buried(46,3,38,70)),(.795,buried(49,5,39,65)),(1.06,buried(57,9,37,56)),
    *haul(1.06,2.02,6)],
    .588,1.06,[.467,.636],AMBAS,after=('charge',1.88),root=[(.272,1.59,.316),W['root']],
    R=(None,[(.255,.565,-.23,.45,.15),W['R']]),L=(None,[(.33,.66,.28,-.43,.06),W['L']]),
    hip=[(0,None,0),(.164,-8,-17),(.36,-4,-6),(.476,0,3),(.588,3,12),(.69,4,17),(.85,3,14),(1.06,1,9),(1.24,0,-6),(1.5,2,3),(1.75,-1,1),(2.02,0,0)],
    **impact(3.16,218,[0,.873],21,.16,.89,1.65,burst='jadeNova',burstAt=2.16,
    camera=cam((0,-.45,0,0,0,-3,-2),(.42,.15,0,-3,.1,1,-2.5),(.6,-.3,0,3,-.12,-4,2),(1.1,-.1,0,2,-.08,-1,1),(1.7,0))))
W=settle(.82,1.55)
take('air',1.55,[(0,guard),(.154,k(-30,54,8,30,130,36,97,-46,-86,4,-10,.9)),
    (.28,k(-14,67,18,8,146,3,98,-14,-42,-14,-6,.95)),(.352,k(-6,49,48,3,68,1,84,-2,-6,20,0,.45)),
    (.418,buried(56,0,-14)),(.491,buried(47,1,-16,66)),(.631,buried(50,3,-15,61)),(.82,buried(58,5,-14,52)),
    (.97,k(0,7,51,8,-22,14,66,-8,-8,38,1)),(1.15,k(-11,15,42,-20,-9,12,78,-9,-14,18,-3)),(1.35,k(-25,16,33,-59,-14,20,86,-16,-33,10,-5)),(1.55,guard)],
    .418,.82,[.297,.465],AMBAS,slam=dict(fall=24),R=((-.28,-.42),[W['R']]),L=((.24,.40),[W['L']]),
    hip=[(0,0,0),(.3,0,-3),(.418,0,7),(.52,1,14),(.82,0,9),(1.0,0,-5),(1.3,1,1),(1.55,0,0)],
    **impact(2.95,360,[.035,.637],14,.152,.8,1.5,burst='jadeQuake',burstAt=2.16))
W=walk(.76,1.5)
take('dashcut',1.5,[(0,guard),(.13,k(-34,9,14,-134,-18,73,59,-51,-97,34,-11)),
    (.285,k(-33,11,12,-147,-19,68,55,-44,-103,42,-13)),(.354,k(-23,12,39,-85,-11,73,58,4,-36,40,-7)),
    (.413,k(0,18,56,1,0,80,62,29,12,36,2)),(.481,k(30,26,32,93,16,79,66,50,71,23,10)),
    (.60,k(33,33,8,142,29,72,71,64,107,13,12)),(.70,k(31,32,13,130,27,68,70,58,97,15,11)),
    (.82,k(27,28,24,104,22,60,71,42,72,19,8)),(1.02,k(4,20,46,28,2,40,74,16,22,24,3)),(1.24,k(-20,17,36,-40,-10,24,84,-10,-22,14,-4)),(1.5,guard)],.413,.70,[.298,.527],AMBAS,
    root=[(.223,1.48,.235),W['root']],R=(None,[(.2,.42,-.21,.44,.1),W['R']]),L=(None,[(.27,.52,.28,-.44,.05),W['L']]),
    hip=[(0,0,0),(.2,-5,-9),(.3,-3,-2),(.413,1,10),(.55,5,12),(.70,5,9),(.95,2,1),(1.2,0,3),(1.5,0,0)],
    **impact(2.57,214,[.103,.539],10,.109,.51,1.2))
cross=k(-25,25,38,88,24,0,69,22,28,23,6)
APOIO=dict(x=.43,side=-1,reach=.076,gap=.024,lean=11,bend=17,thumb=18)   # palma aberta na face da lâmina (SCHEMA §37)
take('block',.392,[(0,guard),(.114,k(-32,18,36,4,38,0,74,-6,-10,22)),
    (.253,k(-26,31,39,77,38,0,71,15,20,18,4)),(.35,cross),(.392,cross)],
    R=(None,[(.04,.24,-.28,-.36,.05)]),L=(None,[(.2,.34,.25,.35,.03)]),hip=[(0,0,0),(.12,0,-3),(.25,0,-8),(.392,0,-6)],
    brace=dict(t=[.24,99],**APOIO))
# Repulsão: o quadril empurra para a frente no contato e a lâmina sobe varrendo o golpe inimigo.
take('deflect',.7,[(0,cross),(.08,k(-26,22,33,97,18,0,60,33,48,31,10)),
    (.15,k(-22,40,50,72,38,-7,76,0,8,10)),(.205,k(-20,52,38,50,56,-11,86,-18,-36,0,-6)),
    (.36,k(-23,48,34,57,49,-8,82,-11,-22,6,-4)),(.7,cross)],cancel=.26,trail=[.1,.23],after=('block',.392),
    hip=[(0,None,0),(.08,0,-9),(.17,1,6),(.3,1,4),(.7,0,-6)],fire=.61,brace=dict(t=[[-1,.06],[.52,99]],**APOIO))
W=walk(.70,1.4)
take('tackle',1.4,[(0,coil),(.145,k(-36,42,13,-94,64,25,57,-40,-80,28,-13)),
    (.265,k(-13,22,42,64,35,5,56,10,18,37,3)),(.326,k(-6,24,49,89,29,0,54,30,48,44,8)),
    (.416,k(4,22,58,92,19,0,57,46,66,51,13)),(.504,k(3,23,55,88,23,2,58,42,59,47,11)),
    (.70,k(-7,26,47,76,32,0,68,22,29,25,5)),(.9,k(-20,30,42,46,40,2,76,8,10,18,2)),(1.14,k(-27,22,36,-14,14,14,83,-9,-15,13,-2)),(1.4,guard)],.416,.70,two=AMBAS,after=('charge',1.88),
    root=[(.294,1.69,.168),W['root']],R=(None,[(.27,.45,-.18,.45,.1),W['R']]),L=(None,[(.31,.52,.26,-.45,.05),W['L']]),
    hip=[(0,None,0),(.145,-7,-15),(.3,-1,6),(.416,3,15),(.54,3,13),(.70,1,6),(.95,1,1),(1.2,-1,2),(1.4,0,0)],**impact(1.64,110,[0,.9],13,.102,.58))
# Giro: um passo de pivô, a lâmina puxa o corpo numa volta inteira.
W=walk(1.02,1.75)
take('spin',1.75,[(0,cross),(.19,k(-31,13,23,-98,-15,70,64,-42,-82,31,-10,0,-8)),(.35,k(-33,14,11,-144,-15,72,56,-55,-107,38,-13,0,-16)),
    (.43,k(-29,13,29,-116,-11,74,56,-30,-70,38,-10,0,22)),(.53,k(-14,14,50,-68,-5,78,60,-8,-26,32,-4,0,130)),
    (.64,k(3,18,56,-22,1,80,65,8,6,25,1,0,254)),(.74,k(21,23,45,36,9,80,68,28,40,20,6,0,334)),
    (.85,k(32,29,22,98,19,76,66,49,82,18,10,0,360)),(.97,k(33,31,12,130,24,72,64,58,99,17,12,0,363)),(1.02,k(33,31,12,130,24,71,64,57,97,17,12,0,363)),
    (1.18,k(24,27,30,92,18,58,71,38,62,20,8,0,361)),(1.36,k(1,20,45,20,0,38,76,12,16,21,2,0,360)),(1.55,k(-21,17,35,-46,-11,24,84,-11,-25,13,-4,0,360)),(1.75,turned(guard,360))],
    .5,1.02,[.40,.86],AMBAS,after=('block',.392),root=[(.37,.78,.42),(W['root'][0],.42,W['root'][2])],
    R=(None,[(.37,.56,.10,.10,.1),(.72,.90,-.22,.40,.08),W['R']]),L=(None,[(.53,.75,.26,-.30,.1),W['L']]),
    hip=[(0,None,0),(.2,-5,-9),(.35,-5,-10),(.48,2,2),(.64,2,2),(.85,3,8),(1.02,4,8),(1.25,1,0),(1.5,0,2),(1.75,0,0)],
    **impact(2.9,360,[.12,.9],13,.12,.62,1.4))
# Contra-ataque: mergulha por baixo do golpe repelido, corta passando e segura a pose com o joelho quase no chão.
W=walk(1.0,1.85)
take('counter',1.85,[(0,follow('deflect',.26)),(.10,k(-32,20,14,-104,2,66,64,-46,-92,30,-12)),(.19,k(-34,12,8,-151,-12,74,51,-62,-116,43,-16)),
    (.245,k(-25,11,36,-94,-9,76,49,-10,-48,45,-9)),(.295,k(0,15,58,0,-2,80,49,30,14,41,2)),(.35,k(31,20,33,98,6,80,47,54,78,28,11)),
    (.47,k(35,25,9,150,12,76,43,68,113,17,15)),(.66,k(35,26,8,152,14,75,44,68,113,16,14)),(1.0,k(34,27,11,143,15,72,49,62,103,18,12)),
    (1.2,k(24,24,32,92,10,58,64,38,60,24,8)),(1.42,k(-1,18,46,16,-3,38,75,10,12,22,2)),(1.64,k(-22,17,35,-48,-12,24,85,-12,-26,12,-4)),(1.85,guard)],
    .295,.72,[.225,.40],AMBAS,after=('deflect',.26),root=[(.175,2.15,.17),W['root']],
    R=(None,[(.15,.33,-.19,.50,.1),W['R']]),L=(None,[(.19,.42,.27,-.52,.05),W['L']]),
    hip=[(0,None,0),(.12,-6,-10),(.2,-5,-10),(.295,1,12),(.4,5,14),(.7,6,12),(1.0,5,10),(1.25,1,0),(1.55,0,2),(1.85,0,0)],
    **impact(3.1,230,[0,.5],12,.17,.78,1.7,burst='jadeRiposte',burstAt=1.5,
    camera=cam((0,-.2),(.17,-.7,9,0,-.12,-5,-3),(.33,-.55,22,-3,-.22,-3,3),(.75,-.7,26,-4,-.25,-5,2.5),(1.05,-.45,18,-2,-.15,-2,1),(1.7,0))))
# Queda da Aurora: recolhe o mundo atrás do corpo, sobe girando, para no ar e despenca.
W=settle(2.35,3.35)
low=k(-34,6,7,-150,-19,-57,47,-67,-120,52,-18)
take('special',3.35,[(0,guard),(.17,k(-32,9,22,-94,-22,20,66,-38,-66,30,-9)),(.44,k(-33,6,10,-141,-20,-52,51,-61,-111,49,-16)),
    (.66,low),(.735,k(-35,7,14,-138,-20,-52,46,-50,-112,52,-17,0,6)),(.80,k(-18,14,48,-58,-14,-43,70,10,-36,26,-6,.12,14)),
    (.87,k(8,36,52,22,24,-41,108,36,26,-2,5,.85,66)),(.96,k(26,55,20,108,60,-38,146,46,70,-14,10,1,196)),
    (1.07,k(24,60,12,-36,136,-20,178,34,66,-18,8,1,318)),(1.17,k(16,65,10,-24,147,-14,193,14,38,-23,5,1,360)),
    (1.29,k(9,68,8,-18,153,-11,197,2,20,-27,2,1,363)),(1.40,k(6,69,9,-16,154,-10,190,-4,10,-28,0,1,360)),
    (1.468,k(5,67,32,-12,122,-9,158,-10,2,-2,0,1,360)),(1.522,k(0,42,56,-5,50,-7,104,-12,-4,32,1,.6,360)),
    (1.575,turned(buried(50,0,-14,64),360)),(1.655,turned(buried(43,0,-15,74),360)),(1.80,turned(buried(46,0,-15,69),360)),(2.35,turned(buried(54,-2,-16,59),360)),
    (2.55,k(-7,5,53,-12,-25,14,62,-17,-22,44,-3,0,360)),(2.80,k(-15,13,45,-28,-13,14,74,-16,-25,23,-4,0,360)),
    (3.08,k(-26,18,32,-64,-10,20,87,-18,-37,7,-6,0,360)),(3.35,turned(guard,360))],
    1.575,2.35,[.76,1.62],AMBAS,root=[(.80,1.75,.70)],
    R=(None,[(.10,.34,-.29,-.44,.06),(.765,1.57,-.29,-.44,.24),W['R']]),L=(None,[(.30,.48,.25,.36,.03),(.84,1.56,.25,.45),W['L']]),
    hip=[(0,0,0),(.2,-4,-7),(.46,-7,-15),(.70,-7,-16),(.82,1,6),(1.0,0,0),(1.4,0,-3),(1.575,0,8),(1.68,0,16),(2.35,0,11),(2.57,0,-6),(2.9,1,2),(3.35,0,0)],
    **impact(4.2,360,[0,2.1],24,.2,1,2.2,burst='auroraQueda',burstAt=1.9,
    camera=cam((0,0),(.45,-.9,-14,-6,-.28,-7,-3),(.74,-1.1,-20,-9,-.34,-9,-4),(.98,.7,-6,-12,.75,5,2),(1.38,.9,8,-14,1.15,7,3),(1.56,.6,10,2,.25,3,0),(1.68,.2,12,4,-.1,-4,-2),(2.3,-.2,16,1,-.15,-3,-1),(3.2,0))))
# Floreio de quem descansa: a lâmina roda na palma por cima da cabeça e pousa no ombro.
quadril=(24,6,-1,V((-.1,-.42,.9)),V((1,.1,.05)))
livre=(35,-6,10,V((.35,-.86,.36)),V((.84,.38,.2)))
halo=k(-29,76,8,90,17,90,93,-8,-12,-2,-13)
rest_=k(-26,23,18,-172,56,0,92,-6,-8,-3,-3)
take('flourish',3.6,[(0,guard),(.22,k(-34,12,17,-118,-20,40,74,-34,-62,24,-9)),(.40,k(-35,30,24,-76,14,70,84,-26,-46,10,-9)),
    (.58,k(-32,64,20,20,20,88,92,-14,-24,0,-12)),(.72,halo),(1.46,halo),
    (1.64,k(-32,66,16,150,34,60,90,-10,-16,-1,-9)),(1.86,k(-27,34,20,178,52,6,86,-8,-12,4,-3)),(1.98,k(-26,22,18,-173,54,0,88,-6,-9,1,-3)),(2.12,rest_),
    (2.75,rest_),(2.98,k(-31,32,22,-112,46,24,84,-20,-34,9,-6)),(3.26,k(-29,18,30,-72,-8,24,84,-18,-38,13,-6)),(3.6,guard)],
    two=[[-1,.40],[3.02,9]],twirl=dict(t=[.70,1.48],turns=2,lift=.045),trail=[.36,1.6],fire=.5,
    mao=[(0,*livre),(.55,*livre),(1.5,*livre),(1.95,*quadril),(2.75,*quadril),(3.05,*livre),(3.6,*livre)],
    R=(None,[(.42,.62,-.17,-.10,.05),(2.95,3.2,*HOME['R'],.05)]),L=(None,[(1.5,1.78,.20,.17,.05),(3.1,3.36,*HOME['L'],.05)]),
    hip=[(0,0,0),(.22,-4,-6),(.6,-3,-2),(1.4,-2,-1),(1.95,-5,0),(2.7,-6,0),(3.1,0,-1),(3.6,0,0)])
# Saída lateral no plano das costas, com a ponta inclinada para trás ao passar a vertical.
seat=k(-23,51,-15,93,-48,-90,96,0,0,0)
outside=k(-42,54,-17,-115,-30,65,93,-8,-13,3,-3)
rise=k(-43,54,4,-107,21,68,86,-26,-43,8,-7)
crown=k(-28,62,19,-72,74,31,84,-32,-53,3,-7)
SOLTO=dict(R=(-.14,-.13),L=(.17,.16))
take('draw',1.15,[(0,seat),(.279,seat),(.476,outside),(.547,rise),(.693,crown),
    (.834,k(-28,37,31,-57,25,19,79,-19,-32,15,-4)),(.96,k(-24,13,36,-61,-22,22,77,-13,-29,20,-4)),(1.15,guard)],two=[.667,2],cancel=.96,attach=.242,extend=[.452,.664],
    R=(SOLTO['R'],[(.34,.58,*HOME['R'],.05)]),L=(SOLTO['L'],[(.66,.86,*HOME['L'],.06)]),hip=[(0,0,0),(.3,-2,-2),(.6,-4,-6),(.86,1,4),(1.15,0,0)])
W=walk(.9,1.72)
take('iai',1.72,[(0,seat),(.251,seat),(.379,outside),(.445,rise),(.506,crown),
    (.546,k(-23,61,28,-46,84,19,82,-8,-35,8,-6)),(.603,k(-17,38,48,-24,39,12,72,12,-4,28,-2)),
    (.66,buried(61,2,23,50)),(.74,buried(54,7,29,58)),(.9,buried(60,16,32,49)),*haul(.9,1.72,4)],.66,.9,[.539,.713],[.463,2],.216,
    root=[(.441,.97,.23),W['root']],R=(SOLTO['R'],[(.43,.645,-.21,.41,.11),W['R']]),L=(SOLTO['L'],[(.56,.76,.27,-.40,.05),W['L']]),
    hip=[(0,0,0),(.3,-2,-4),(.45,-4,-8),(.57,0,2),(.66,2,10),(.76,3,14),(.9,1,9),(1.06,0,-5),(1.3,2,3),(1.72,0,0)],extend=[.37,.519],
    **impact(2.59,143,[.26,.783],10,.135,.61,1.32,burst='jadeSlam',burstAt=2.13))
take('sheathe',1.595,[(0,guard),(.158,k(-28,9,32,-78,-22,25,76,-19,-42,22,-6)),
    (.406,k(-33,41,29,-65,31,43,86,-27,-49,12,-7)),(.571,crown),(.735,rise),(.897,outside),
    (1.214,seat),(1.336,seat),(1.595,seat)],attach=1.272,extend=[.895,.591],
    R=(None,[(.52,.76,*SOLTO['R'],.05)]),L=(None,[(.92,1.16,*SOLTO['L'],.05)]),hip=[(0,0,0),(.2,-3,-3),(.55,3,2),(.85,-2,-1),(1.25,1,0),(1.595,0,0)])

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
    sx,sz=weight(name,t)
    root=off['hips'].copy();root.y=h*.01
    prev=Y(turn);q={'hips':prev}
    for bone,f in [('spine',.46),('chest',.83),('upperChest',1)]:
        r=Z(bank*f)@X(lean*f)@Y(turn+(tw-turn)*f)
        q[bone]=prev.inverted()@r;prev=r
    # O olhar fica no alvo: a cabeça desfaz boa parte da torção e da flexão do tronco.
    head=Y(.22*tw)@X(.24*lean+1)@Z(.21*bank)
    q['neck']=prev.inverted()@prev.slerp(head,.47);q['head']=(prev@q['neck']).inverted()@head
    q['rightShoulder']=Y(13+.17*tw)@Z(-max(-6,(y-20)*.4))
    q['leftShoulder']=Y(-13+.13*tw)@Z(max(-5,(y-20)*.28))
    # A espada do cartão é relativa à pelve; os pés são do mundo. A pelve anda entre eles.
    root.x+=sx*.01;root.z+=sz*.01
    air=smooth(jump);unspin=Y(-spin);legs=[]
    for sign,side in [(1,'left'),(-1,'right')]:
        fx,fz,up,phase=foot(name,side[0].upper(),t)
        rel=fz-root.z
        back=smooth((-rel+.05)/.35);heel=smooth((-rel-.22)/.2)
        pitch=26*heel
        if phase is not None:pitch=pitch*(1-smooth(phase*2))+34*math.exp(-((phase-.22)/.16)**2)-15*math.exp(-((phase-.84)/.12)**2)
        target=V((fx,.144+up+.045*heel*(1 if phase is None else 1-phase),fz))
        target=root+unspin@(target-root)
        legs.append([sign,side,target,Y(sign*(8+29*back))@X(pitch),back])
    # A pelve desce até as duas pernas alcançarem o chão, em vez de o pé escorregar.
    top=root.y
    for sign,side,target,_,_ in legs:
        joint=Y(turn)@off[side+'UpperLeg'];d=target-root-joint
        reach=.822**2-d.x**2-d.z**2
        top=min(top,target.y-joint.y+sqrt(max(.01,reach)))
    root.y+=(top-root.y)*(1-air)
    for sign,side,target,sole,back in legs:
        if air>0:
            # No ar os pés são da pelve; perto do chão voltam a ser do mundo.
            tuck=V((root.x+sign*.13,root.y-(.57 if sign>0 else .66),root.z+(.19 if sign>0 else -.27)))
            sweep=smooth((air-.45)/.5)
            target=V((target.x+(tuck.x-target.x)*sweep,target.y+(tuck.y-target.y)*air,target.z+(tuck.z-target.z)*sweep));sole=sole.slerp(Y(sign*8)@X(26 if sign>0 else 58),air)
        strain[name]=max(strain.get(name,(0,0)),(round(ik(q,root,side,leg,target,V((sign*(.53+.51*back),0,1)),sole),4),round(t,3)))
    return q,root
strain={}
def leftweight(name,t):
    m=cfg['moves'][name]
    if name=='sheathe':return 1-smooth(t/.3)
    if 'twoHanded' not in m:return 0
    two=m['twoHanded']
    return max(smooth((t-a+.087)/.132)*(1-smooth((t-b)/.2)) for a,b in (two if isinstance(two[0],list) else [two]))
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
        lock=name in ('block','deflect','guard') or name=='tackle' and .15<t<.75 or name=='flourish' and .5<t<1.62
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
    total=np.array(cost[0],float);back=[]
    # A rotação do cabo na palma casa com a pose de onde o golpe parte e com a guarda onde ele termina.
    prev=plans[name]['after']
    want=np.interp(prev[1],*rolls[prev[0]]) if prev else 0 if cards[name][0][1:]==edges([(0,*guard)])[0][1:] else None
    if want is not None:total+=np.abs((grid-want+180)%360-180)*50
    if cards[name][-1][1:13]==guard[:12]:cost[-1]=list(np.array(cost[-1])+np.abs(grid)*50)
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
    v=interp(cards[name],t);end=cards[name][-1][0]
    if name!='guard':
        # Pelve e quadril saem alguns quadros antes do peito e das mãos.
        lead=interp(cards[name],min(end,t+.026*smooth(t/.12)*smooth((end-t)/.12)))
        v[6]+=(lead[6]-v[6])*.6;v[7]=lead[7]
    if name=='charge':
        tension=smooth(t/1.8)*smooth((1.88-t)/.12)
        v[1]+=tension*.62*sin(77*t);v[3]+=tension*1.17*sin(72*t);v[6]+=tension*.42*sin(67*t)
    if name=='special':
        tension=smooth((t-.36)/.2)*smooth((.74-t)/.06)
        v[1]+=tension*.6*sin(79*t);v[3]+=tension*1.1*sin(71*t);v[6]+=tension*.4*sin(66*t)
    if name=='guard':
        # Respiração de combate: o peso oscila entre os pés, a ponta da lâmina descreve um oito.
        a=2*pi*t/end
        v[6]+=1.1*sin(2*a);v[9]+=1.3*sin(2*a+.7);v[8]+=1.6*sin(a+.4);v[1]+=.75*sin(2*a-.5);v[3]+=2.1*sin(a-.3);v[4]+=1.5*sin(2*a-.9)
    m=cfg['moves'][name]
    if 'burst' in m and t>m['hit']:
        # O baque percorre o corpo e morre em três oscilações.
        dt=t-m['hit'];amp=math.exp(-7.5*dt)*smooth(dt/.03)
        v[6]+=2.6*amp*sin(2*pi*4.2*dt);v[9]+=3.6*amp*sin(2*pi*4.2*dt-.9);v[10]+=2.2*amp*sin(2*pi*5.6*dt)
    q,root=body(name,t,v);p,w=fk(q,root)
    g,rot=aim(name,t,v,p,w,root)
    rot=rot@X(float(np.interp(t,*rolls[name])))
    u=leftweight(name,t)
    g=balance(name,t,g,rot,p,u)
    # No impacto, a rotação compensa a pequena variação de altura do punho
    # quando o cotovelo chega ao limite. A ponta é a âncora da recuperação.
    if 'burst' in m and name!='counter':
        force=smooth((t-m['hit']+.026)/.026)*smooth((m['cancel']+.104-t)/.104)
        if force:
            for _ in range(3):
                axis=rot@V((1,0,0));flat=V((axis.x,0,axis.z)).normalized()
                # Compensar o recuo da coluna durante a frenagem do passo no jogo.
                sink={'slash1':.094,'iai':.112,'slash4':.145,'charged':.11,'special':.15}.get(name,0)
                dt=t-m['hit']
                depth=.016+sink*smooth((dt+.045)/.116)*smooth((m['cancel']+.06-t)/.255)
                if name in ('slash4','charged','special'):depth+=.05*smooth((.135-dt)/.09)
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
    free=plans[name]['mao']
    if free:
        i=max(0,min(len(free)-2,sum(a[0]<=t for a in free)-1));a,b=free[i:i+2]
        e=smooth((t-a[0])/(b[0]-a[0]))
        left=root+(V(a[1:4]).lerp(V(b[1:4]),e)+V((7,0,3))*sin(pi*e)*(a[1:4]!=b[1:4]))*.01
        lq=frame(a[4],a[5]).slerp(frame(b[4],b[5]),e)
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
    return carry3(*pose(name,t))
def export():
    j=dict(asset=dict(version='2.0',generator='Mirante / Maré de jade · Blender 5.3'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,accessors=[],bufferViews=[],animations=[])
    d=bytearray()
    for name,m in cfg['moves'].items():
        errors.clear()
        end=cards[name][-1][0];hz=240 if name=='iai' else 120
        times=np.unique(np.round(np.r_[np.linspace(0,end,1+round(hz*end)),[k[0] for k in cards[name]]],6).astype('f'))
        poses=[bake(name,float(t)) for t in times]
        anim=dict(name=name,samplers=[],channels=[]);j['animations'].append(anim)
        real=times.astype('f')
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
        print(name,'braço',max(errors,default=(0,0)),'perna',strain.get(name),'rotação',worst)
    save(OUT/'anims/espada.glb',j,d)
    publish()
def publish():
    """Troca só o bloco `moves`. Punho, fogo, bainha e o que mais houver ficam byte a byte como estão."""
    text=SRC.read_text(encoding='utf8')
    assert json.loads(text)['hold']==cfg['hold'],'hold mudou: rever punho.hold'
    a=text.index('\n  "moves": ')+len('\n  "moves": ');b=a+json.JSONDecoder().raw_decode(text[a:])[1]
    body=json.dumps(cfg['moves'],ensure_ascii=False,indent=2)
    body=re.sub(r'\[\s+([^\[\]{}]*?)\s+\]',lambda m:'['+re.sub(r'\s+',' ',m[1])+']',body).replace('\n','\n  ')
    SRC.write_text(text[:a]+body+text[b:],encoding='utf8',newline='\n')
errors=[]
for name in cards:
    solve(name)
if __name__=='__main__':export()
