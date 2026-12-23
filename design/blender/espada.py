# Substituído por montante_golpes.py. Arquivo histórico.
"""Catorze tomadas de esgrima. Unidades em segundos, graus e centímetros nas cartas."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from gesto import *
import punho
GRIP=punho.setup()
HOLD=punho.hold(GRIP)
cfg=dict(model='assets/weapons/nichirin.glb',
    points=dict(grip=-.308,leftGrip=-.428,mouth=-.228,bladeBase=-.2,tip=.62697,tipSheathed=.34455,sayaHold=-.186),
    sheath=dict(position=[.171,.141,.079],direction=[.195,-.52,-.832],up=[.72,.75,0],
                biki=dict(position=[.214,.027,-.104],direction=[.195,-.52,-.832])),
    hold={k:[round(a,5)for a in v]for k,v in HOLD.items()},grip=GRIP,
    sheatheAfter=5.6,comboReset=.84,chargeTime=.42,deflectWindow=.2,recover=.3,hitStop=.04,
    trail=dict(color='#49b6ff',coreColor='#ffffff'),
    fire=dict(colors=['#ffffff','#bfeeff','#49b6ff','#1b4fd8'],glow=1.35,height=.36,under=.22,scale=6.5,speed=2.1,lag=.12,drift=.1,stretch=[.1,1.5],rise=.7,
        idle=.62,attack=1,charge=1,ignite=.22,extinguish=.35,opacity=.96,
        arc=dict(life=.42,reach=.3,inner=.4,core=.08,scale=2.6,opacity=.96,expand=.6,rise=.5,heat=-.06,taper=.9),
        light=dict(color='#6fc4ff',intensity=2.2,distance=5),
        # azul-gelo é a cor da lâmina; fogo e sol só entram nos golpes que os pedem
        palettes=dict(fogo=dict(colors=['#fff6cf','#ffb52e','#ff5a14','#a81203'],light='#ff8a3c',emissive='#ff7a35'),
            sol=dict(colors=['#fffbe0','#ffe07a','#ffb52e','#c9640c'],light='#ffd36a',emissive='#ffc04a')),
        emissive=dict(materials=['Aço negro • hamon','Fio polido'],color='#5fbcff',strength=.75,focus=.9,charge=1.6)),
    guard=dict(grip=[-.085,.105,.3],blade=[.13,.4,.9],edge=[.06,-.9,.4],left='hilt',twist=-14,lean=8,
        hips=[0,-.085,0],footL=[.045,.2],footR=[-.05,-.2]),
    carry=dict(grip=[-.292,.015,.094],blade=[-.271,-.532,-.802],edge=[.162,-.846,.509]),moves={})
# Carta: x y z do punho (cm), azimute e elevação da lâmina, giro do fio (None = na direção do corte), altura da
# pelve, giro dos quadris e do tórax, flexão, inclinação lateral, salto (0-1) e giro do corpo inteiro (graus).
# Azimute cresce para a esquerda dela. Giro do fio: 90 corta para a esquerda, -90 para a direita, 0 para baixo.
def k(x,y,z,az,el,roll=None,h=88,turn=0,tw=0,lean=10,bank=0,jump=0,spin=0):
    return (x,y,z,az,el,roll,h,turn,tw,lean,bank,jump,spin)
guard=k(-8.5,10.5,30,8,24,0,89,-12,-18,8)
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
    obj=dict(duration=r(dur),clip=dict(source=2,clip=name,speed=1,blendIn=.036,blendOut=.06))
    if hit is not None:obj.update(hit=[r(h)for h in hit]if isinstance(hit,list)else r(hit),cancel=r(cancel))
    if step:obj['lunge']=dict(t=r(step[1]),distance=step[2],duration=r(step[3]))
    if trail:obj['trail']=[r(v)for v in trail]
    if two:obj['twoHanded']=[r(v)for v in two]
    if attach:obj['attach']=r(attach)
    if 'extend' in extra:extra['extend']=[r(v)for v in extra['extend']]
    if 'safe' in extra:extra['safe']=r(extra['safe'])
    if 'cast' in extra:extra['cast']['until']=r(extra['cast']['until'])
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
    return ((2*u3-3*u2+1)*b+(u3-2*u2+u)*d*tangent(i)+(3*u2-2*u3)*c+(u3-u2)*d*tangent(i+1))[1:]
AMBAS=[-1,9]
# 1. Kesa: do ombro direito para a esquerda baixa, num salto rasante com o pé direito.
take('slash1',.68,[(0,guard),(.07,k(-21,47,9,-152,58,None,86,-28,-44,-2,-5)),(.12,k(-17,45,29,-50,64,None,81,-14,-22,10,-2)),
    (.165,k(-3,27,51,6,14,None,76,8,10,24,2)),(.205,k(9,9,46,42,-18,None,72,22,32,31,5)),(.27,k(16,1,36,76,-28,60,70,32,48,31,7)),
    (.36,k(16,0,35,81,-28,55,70,33,50,30,7)),(.68,k(13,3,35,70,-22,50,75,24,38,24,5))],
    .165,.31,[.08,.27],two=AMBAS,step=('R',.045,1.2,.21),feet=(-.2,.24,.44),knock=5,hitStop=.04,shake=.12,fire=.95,poise=12,box=dict(shape='cone',range=2.6,angle=130),swing='cut1')
# 2. Gyaku: sobe da esquerda e atravessa na horizontal, passo do esquerdo.
take('slash2',.66,[(0,follow('slash1',.31)),(.065,k(15,9,28,114,-16,None,73,36,60,25,7)),(.115,k(10,18,42,70,-2,None,75,20,32,20,4)),
    (.155,k(-3,25,52,0,8,None,76,0,0,18,0)),(.195,k(-17,28,45,-60,12,None,77,-20,-34,18,-4)),(.255,k(-24,28,32,-106,12,-95,76,-34,-58,16,-7)),
    (.35,k(-24,27,31,-112,10,-92,76,-36,-60,16,-7)),(.66,k(-21,23,33,-98,6,-84,80,-28,-46,13,-5))],
    .155,.3,[.075,.255],two=AMBAS,step=('L',.045,1.2,.21),feet=(.44,-.44,.44),knock=5,hitStop=.04,shake=.12,fire=1,poise=12,box=dict(shape='cone',range=2.6,angle=140),swing='cut2')
# 3. Corte ascendente: agacha à direita e explode para cima, o corpo inteiro sobe.
take('slash3',.74,[(0,follow('slash2',.3)),(.08,k(-21,5,16,-126,-34,None,68,-38,-62,30,-9)),(.13,k(-15,3,37,-66,-30,None,71,-20,-32,26,-4)),
    (.175,k(-2,21,52,0,2,None,83,4,6,12,0)),(.215,k(8,44,45,42,46,None,94,20,30,-3,4)),(.275,k(13,57,29,82,64,120,99,30,48,-10,8)),
    (.36,k(13,57,27,92,62,118,98,32,50,-10,8)),(.74,k(10,50,28,78,56,108,94,24,38,-4,6))],
    .175,.32,[.09,.285],two=AMBAS,step=('R',.05,1.25,.22),feet=(-.44,.44,.44),knock=6,hitStop=.06,shake=.2,fire=1.1,rate=1.14,poise=18,box=dict(shape='cone',range=2.7,angle=110),swing='cut3')
# 4. Volta inteira avançando, lâmina estendida: um anel de fogo.
take('slash4',.9,[(0,follow('slash3',.32)),(.085,k(15,33,27,108,16,-60,84,32,54,10,5,0,-32)),(.155,k(12,25,37,78,2,-90,77,22,34,16,3,.2,-122)),
    (.23,k(8,23,43,52,0,-90,76,12,18,18,0,.25,-248)),(.285,k(-2,23,53,4,0,-90,74,0,2,22,0,.05,-334)),(.33,k(-16,24,45,-62,-3,-90,73,-20,-32,22,-4,0,-360)),
    (.4,k(-23,21,31,-108,-8,-84,72,-34,-56,20,-7,0,-360)),(.5,k(-24,20,30,-114,-10,-80,72,-36,-58,20,-7,0,-360)),(.9,k(-20,18,33,-96,-8,-72,78,-26,-42,15,-5,0,-360))],
    .285,.44,[.09,.41],two=AMBAS,step=('L',.09,1.7,.26),feet=(.44,-.44,.44),knock=8,hitStop=.06,shake=.3,fire=1.25,poise=20,box=dict(shape='sphere',radius=2.8),swing='cut4')
# 5. Salto longo e corte vertical até o chão.
take('slash5',1.08,[(0,follow('slash4',.44)),(.09,k(-17,38,22,-80,76,-20,78,-18,-30,12,-3,.1,-360)),(.19,k(-4,62,12,-6,134,0,112,-4,-6,-16,0,1,-360)),
    (.27,k(-4,61,26,-2,106,0,114,0,0,-4,0,1,-360)),(.325,k(-3,29,53,0,18,0,86,4,6,28,0,.2,-360)),(.37,k(-3,4,48,0,-22,0,69,5,8,38,0,0,-360)),
    (.47,k(-3,1,46,1,-26,0,66,5,8,40,0,0,-360)),(.76,k(-3,3,45,2,-22,0,68,4,6,36,0,0,-360)),(1.08,k(-6,9,38,5,2,0,80,-4,-6,20,0,0,-360))],
    .34,.6,[.2,.39],two=AMBAS,step=('R',.09,2.3,.28),feet=(-.44,.44,.44),knock=14,hitStop=.08,shake=.6,fire=1.55,poise=45,heavy=True,box=dict(shape='cone',range=3.2,angle=100),burst='iceSlam',burstAt=1.6,swing='cut5',
    wave=dict(effect='ondaDaLamina',distance=6,speed=17,radius=1.3,lift=.9,power=.5))
waki=k(-24,9,4,-140,-14,60,71,-42,-72,22,-6)
take('charge',.42,[(0,guard),(.14,k(-22,28,20,-50,48,30,82,-26,-42,8,-4)),(.3,k(-25,13,6,-132,-6,60,73,-40,-68,20,-6)),(.42,waki)],
    two=AMBAS,feet=(-.42,.4,None),cast=dict(until=9,effects=['espiralCarga']))
# Carregado: passo longo e giro para a esquerda, duas mãos, explosão na frente.
take('charged',1.14,[(0,waki),(.07,k(-26,17,8,-134,-2,80,71,-44,-76,20,-6)),(.14,k(-25,24,24,-92,0,90,74,-28,-52,16,-4,.15,60)),
    (.21,k(-22,27,33,-72,2,90,77,-18,-36,14,-2,.35,200)),(.27,k(-17,27,42,-44,0,90,77,-8,-18,16,0,.15,318)),(.31,k(-4,24,53,2,-2,90,74,6,8,24,2,0,360)),
    (.35,k(12,21,46,62,-4,90,72,26,42,24,5,0,360)),(.43,k(20,18,33,110,-6,88,70,38,62,24,8,0,360)),(.54,k(21,17,32,117,-6,84,70,40,64,23,8,0,360)),
    (.8,k(20,17,33,112,-6,78,73,36,58,20,7,0,360)),(1.14,k(8,14,33,48,12,40,84,12,20,13,3,0,360))],
    .31,.66,[.08,.46],two=AMBAS,step=('R',.04,2.8,.3),feet=(-.42,.4,.44),knock=17,hitStop=.08,shake=.7,fire=1.9,poise=60,heavy=True,box=dict(shape='sphere',radius=3.4),burst='iceSlam',burstAt=.6,swing='cutCharged')
# Queda em espiral: prende no ar, gira com a lâmina à frente (o jogo repete o laço até o chão) e crava em brasa.
take('air',1.1,[(0,guard),(.1,k(-8,60,12,-6,120,0,102,-6,-10,-14,0,1)),(.16,k(-14,30,44,-40,-20,90,98,-10,-18,20,0,1,0)),
    (.26,k(-14,28,45,-40,-24,90,98,-10,-18,24,0,1,-120)),(.36,k(-14,28,45,-40,-24,90,98,-10,-18,24,0,1,-240)),(.46,k(-14,30,44,-40,-20,90,98,-10,-18,20,0,1,-360)),
    (.5,k(-6,50,30,-10,90,0,88,0,0,10,0,.4,-360)),(.55,k(-3,4,48,0,-24,0,66,5,8,40,0,0,-360)),(.7,k(-3,1,46,1,-28,0,62,5,8,42,0,0,-360)),(1.1,k(-6,8,38,4,0,0,80,-4,-6,22,0,0,-360))],
    .3,.82,[.13,.62],two=AMBAS,feet=(-.4,.42,None),knock=5,hitStop=.04,shake=.2,fire=1.5,palette='fogo',poise=14,kind='fire',box=dict(shape='sphere',radius=2.2),
    plunge=dict(hop=3.5,hang=.16,loop=[.16,.46],speed=19,effect='espiralQueda',box=dict(shape='sphere',radius=3.4),burst='airImpact',burstAt=.4,poise=60,heavy=True,kind='fire',knock=13,hitStop=.1,shake=.75))
take('dashcut',.72,[(0,k(-23,11,14,-122,-10,70,74,-36,-60,30,-6)),(.06,k(-23,16,24,-92,-4,90,71,-30,-50,34,-4)),(.1,k(-17,21,41,-52,0,90,72,-12,-22,32,0)),
    (.135,k(-3,23,53,2,2,90,73,8,12,30,2)),(.17,k(12,23,46,62,4,90,73,28,44,27,6)),(.24,k(20,22,33,108,6,90,72,40,64,24,9)),(.34,k(21,22,32,116,6,86,73,42,66,22,9)),
    (.72,k(17,18,34,94,4,74,80,32,50,16,6))],
    .135,.3,[.045,.26],two=AMBAS,step=('R',.0,2.3,.22),feet=(-.42,.36,.44),knock=8,hitStop=.05,shake=.28,fire=1.3,poise=20,box=dict(shape='line',length=3,width=2.2,back=1),swing='cut4')
# ---- Especiais. Lâmina Azul: 1,2 s recolhendo energia atrás do corpo, e um arco inteiro de baixo para cima que solta a onda.
take('azul',2.1,[(0,guard),(.22,k(-24,16,8,-128,-4,60,74,-36,-60,18,-6)),(.6,k(-26,8,2,-142,-16,60,68,-44,-74,24,-7)),(1.1,k(-27,6,0,-146,-20,60,65,-48,-80,27,-8)),
    (1.2,k(-26,9,8,-134,-22,60,66,-44,-72,27,-8)),(1.25,k(-18,14,36,-64,-10,None,71,-20,-34,24,-4)),(1.29,k(-2,24,54,0,8,None,78,4,8,18,2)),(1.33,k(14,38,44,62,26,None,85,28,46,8,6)),
    (1.42,k(20,48,28,108,38,96,88,38,62,2,8)),(1.6,k(20,49,27,112,40,94,88,39,63,2,8)),(2.1,k(8,24,32,50,26,60,85,14,22,8,3))],
    1.29,1.72,[1.18,1.46],two=AMBAS,step=('R',1.2,1.1,.2),feet=(-.42,.4,.44),knock=12,hitStop=.12,shake=.75,fire=2.6,poise=70,heavy=True,kind='energy',safe=1.1,
    box=dict(shape='cone',range=3,angle=170),burst='azulCut',burstAt=.8,swing='cutAzul',cast=dict(until=1.2,effects=['espiralAzul']),
    wave=dict(effect='laminaAzul',distance=12,speed=24,radius=2.4,lift=.95,power=1,stream='slashFrost'))
def dance(parts):
    """Encadeia trechos das tomadas do combo: (tomada, de, até, intervalo antes, giro somado)."""
    out=[];t=0
    for name,a,b,gap,spin in parts:
        t+=gap;keys=[c for c in cards[name] if a-1e-6<=c[0]<=b+1e-6]
        for c in keys:out.append((round(t+c[0]-a,4),(*c[1:13],c[13]+spin)))
        t+=b-a
    return out
# Dança de Fogo: talho, volta, subida, volta e o golpe que abre a nova.
passos=dance([('slash1',.0,.27,0,0),('slash4',.085,.4,.1,0),('slash3',.08,.275,.1,-360),('slash4',.085,.4,.1,-360),('slash5',.09,1.08,.12,-360)])
fim=passos[-1][0]
take('danca',fim,passos,[.165,.57,.88,1.275,1.8],2.08,[.06,1.86],two=AMBAS,feet=(-.3,.3,None),rate=.92,knock=[3,3,4,4,17],hitStop=[.04,.04,.05,.05,.12],shake=[.2,.25,.3,.35,1],
    fire=2,palette='fogo',poise=[14,16,18,20,70],heavy=True,kind='fire',safe=0,box=[dict(shape='sphere',radius=2.9)]*4+[dict(shape='sphere',radius=4.4)],
    burst=[None]*4+['fireNova'],burstAt=[1.2,1.5,1.2,1.5,.9],swing=['fireCut1','fireCut2','fireCut1','fireCut2',None],cast=dict(until=1.6,effects=['espiralFogo']))
# Investida Solar: seis metros rasantes, dois talhos em X e o pulso que nasce no chão.
take('solar',1.3,[(0,guard),(.16,k(-23,13,10,-126,-8,70,68,-40,-66,34,-6)),(.26,k(-24,14,8,-130,-6,70,68,-40,-68,38,-6,.25)),(.42,k(-21,44,12,-140,54,None,76,-26,-42,20,-5,.15)),
    (.46,k(-4,30,50,0,16,None,74,6,8,26,2)),(.5,k(15,5,36,72,-28,None,70,30,48,32,7)),(.56,k(17,44,14,136,54,None,76,28,46,16,6)),
    (.6,k(-2,28,51,0,14,None,73,-4,-6,26,0)),(.64,k(-19,3,38,-68,-28,None,67,-28,-46,34,-6)),(.82,k(-21,2,34,-80,-28,-60,65,-32,-52,34,-7)),(1.3,k(-14,9,34,-34,4,-40,80,-18,-28,18,-3))],
    [.46,.62],.92,[.38,.72],two=AMBAS,feet=(-.42,.42,None),lunge=dict(t=.2,distance=6,duration=.26),knock=[4,15],hitStop=[.05,.12],shake=[.35,.8],fire=2,palette='sol',
    poise=[25,60],heavy=True,kind='energy',safe=.16,box=[dict(shape='line',length=3,width=2.6,back=5),dict(shape='sphere',radius=4)],burst=['solarStep','solarPulse'],burstAt=[1,.6],cast=dict(until=.5,effects=['espiralSolar']))
cross=k(-17,32,33,66,30,-70,82,4,10,12,2)
take('block',.2,[(0,guard),(.08,k(-20,28,32,52,34,-40,83,2,4,10,2)),(.2,cross)],two=AMBAS,feet=(-.26,.28,None))
take('deflect',.36,[(0,cross),(.05,k(-18,26,28,60,24,-70,80,10,20,18,4)),(.11,k(-20,42,42,66,28,-95,86,-4,-8,6,0)),(.19,k(-30,48,28,30,60,-60,88,-14,-26,0,-3)),
    (.26,k(-28,44,26,10,66,-40,86,-10,-20,2,-2)),(.36,k(-17,34,32,56,36,-66,83,2,6,10,2))],trail=[.05,.2],two=AMBAS,feet=(-.26,.28,None),fire=.8)
# A mão chega primeiro. A janela inteira de troca de suporte fica no patamar.
seat=k(14,17,12,160,-31,-138,94,-15,35,12,1)
out=k(-25,41,51,140,-26,-135,86,-23,33,36,10)
pivot=k(-17,36,53,90,-15,-110,87,-12,27,26,6)
salute=k(-14,28,44,43,8,-60,90,1,21,17,3)
rest=k(-27,-4,8,153,-32,-145,96,-12,0,3)
def facing(x,y,z,blade,palm,**kw):
    """Carta a partir da direção da lâmina e da normal da palma (o plano em que a espada gira sobre a mão)."""
    n=V(palm).normalized();b=V(blade);b=(b-n*b.dot(n)).normalized();e=n.cross(b)
    az=degrees(math.atan2(b.x,b.z));el=degrees(math.asin(b.y))
    roll=min(range(-270,90),key=lambda a:((Y(az)@X(-el)@Z(90+a))@V((-1,0,0))-e).length)
    return k(x,y,z,az,el,roll,**kw)
PALMA=dict(blade=(.72,.7,0),palm=(.22,.2,.95))
gira=facing(-33,22,36,**PALMA,h=91,turn=-2,tw=-8,lean=3,bank=-2)
gira2=facing(-35,24,38,**PALMA,h=91,turn=-4,tw=-12,lean=3,bank=-2)
sacode=k(-39,5,30,-34,-30,-25,h=85,turn=-10,tw=-20,lean=14,bank=-4)
take('draw',.91,[(0,rest),(.22,seat),(.33,seat),(.565,out),(.65,pivot),(.751,salute),(.91,guard)],attach=.275,extend=[.565,.67],feet=(-.14,.12,None))
take('iai',.96,[(0,rest),(.16,seat),(.258,seat),(.343,out),(.376,k(0,33,50,78,-6,-100,84,-4,20,24,4)),(.41,k(-12,30,52,6,2,-90,82,0,2,20,2)),(.45,k(-36,32,40,-66,8,-90,76,-22,-42,20,-4)),
    (.53,k(-46,33,21,-98,10,-88,74,-34,-60,20,-7)),(.63,k(-47,33,18,-104,10,-84,74,-36,-63,20,-8)),(.96,k(-42,28,20,-92,6,-74,79,-30,-50,15,-6))],
    .41,.62,[.35,.54],attach=.217,extend=[.343,.385],step=('R',.27,2.0,.24),feet=(-.14,.16,.44),rate=.72,knock=9,hitStop=.07,shake=.35,fire=1.3,poise=22,box=dict(shape='cone',range=3,angle=160),swing='cut1')
# Guardar: duas voltas da espada sobre a palma, um golpe seco que sacode a brasa, e só então a bainha.
take('sheathe',2.85,[(0,guard),(.3,gira),(1.0,gira2),(1.17,sacode),(1.34,sacode),(1.52,salute),(1.66,pivot),(1.8,out),(1.9,out),(2.4,seat),(2.56,seat),(2.85,rest)],
    attach=2.48,extend=[1.8,1.66],trail=[.3,1.0],fire=.55,twirl=dict(t=[.3,1.0],turns=2,lift=.025),feet=(-.16,.14,None))
cfg['moves']['sheathe']['clip']['blendIn']=.16  # sem pressa: a mão esquerda larga o cabo e desce para a bainha
slides={'draw':(.22,.33,.565,.65),'iai':(.16,.258,.343,.376),'sheathe':(1.66,1.9,2.4,2.56)}
def handq(blade,edge):
    return frame(-edge,-blade.cross(edge))
def on_axis(u,biki=0):
    sh=cfg['sheath'];P=cfg['points']
    di=V(sh['direction']).normalized()
    basis=frame(di,-V(sh['up']))
    travel=(P['tipSheathed']-P['mouth'])*u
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
        u=1-u;weight=smooth((t-a)/(1.8-a))*smooth((2.85-t)/(2.85-d))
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
    def twirlkey(t,c):
        return move(t,[v*.01 for v in c[:3]],c[3],c[4],c[5],twist=-8,lean=3)
    cfg['moves']['sheathe']['keys']=[
        dict(t=0,**cfg['carry']),twirlkey(.3,gira),twirlkey(1.0,gira2),sidekey(1.2),upkey(1.45),pivotkey(1.64),
        slide(1.8,1),slide(1.9,1),slide(2.06,.83),slide(2.24,.29),
        slide(2.34,.055),seatkey(2.4,1),seatkey(2.56,1),seatkey(2.7,.54),seatkey(2.85,0)]
walking()
# Espada na mão: o referencial da lâmina (fio -X, ponta +Z) girado pela diagonal da palma.
hold_inv=frame(-V(HOLD['edge']),V(HOLD['blade']).cross(-V(HOLD['edge']))).inverted()
rolls={}
def swivel(q):
    """Torção da mão em volta do antebraço, em graus."""
    r=q['rightHand'];return (degrees(2*math.atan2(r.x,r.w))+180)%360-180
def solve(name):
    """Escolhe o giro do fio ao longo do clipe: fio na direção do corte, punho e antebraço dentro do possível."""
    t0=.376 if name=='iai' else 0
    ts=np.arange(t0,cards[name][-1][0]+.005,.01);grid=np.arange(-240,241,8)
    m=cfg['moves'][name];win=m.get('trail')
    cost=np.zeros((len(ts),len(grid)))
    for i,t in enumerate(ts):
        a=interp(cards[name],max(0,t-.008));b=interp(cards[name],t+.008);c=interp(cards[name],t)
        real=t*rates[name];cutting=win and win[0]<=real<=win[1]
        speed=math.hypot(cos(radians(c[4]))*(b[3]-a[3]),b[4]-a[4])
        want=degrees(math.atan2(cos(radians(c[4]))*(b[3]-a[3]),-(b[4]-a[4]))) if cutting and speed>6 else None
        for n in range(45):
            q,root=pose(name,float(t),float(grid[n]));p,w=fk(q,root)
            bend=degrees((p['rightHand']-p['rightLowerArm']).angle(w['rightHand']@V((-1,0,0))))
            e=max(0,bend-45)**2/60+max(0,abs(swivel(q)*2)-75)**2/160
            if m.get('twoHanded'):
                other=degrees((p['leftHand']-p['leftLowerArm']).angle(w['leftHand']@V((1,0,0))))
                e+=max(0,other-50)**2/110
            if want is not None:e+=(((grid[n]-want+180)%360-180)/22)**2*min(1,speed/14)
            cost[i,n]=e
            if n+45<len(grid):cost[i,n+45]=e
    total=cost[0].copy()
    first=None
    if name in start_from:
        prev,at=start_from[name];first=float(np.interp(at,*rolls[prev])) if prev else 0.
    if name=='iai':first=-100.
    if first is not None:total+=np.abs((grid-first))*40
    back=[]
    step=((grid[:,None]-grid[None,:])/11.)**2
    for i in range(1,len(ts)):
        all=total[None,:]+step;k=all.argmin(1);back.append(k);total=all[np.arange(len(grid)),k]+cost[i]
    k=int(total.argmin());path=[k]
    for b in reversed(back):path.append(int(b[path[-1]]))
    v=np.array([grid[k] for k in reversed(path)],float)
    if first is not None:v[0]=first
    for _ in range(3):v[1:-1]=(v[:-2]+2*v[1:-1]+v[2:])/4
    rolls[name]=(ts,v)
start_from=dict(slash1=(None,0),slash2=('slash1',.3),slash3=('slash2',.29),slash4=('slash3',.31),slash5=('slash4',.43),
    charge=(None,0),charged=('charge',.42),air=(None,0),block=(None,0),azul=(None,0),danca=(None,0),solar=(None,0),deflect=('block',.2))
def pose(name,t,force=None):
    x,y,z,az,el,roll,h,turn,tw,lean,bank,jump,spin=interp(cards[name],t)
    if force is not None:roll=force
    elif name in rolls and t>=rolls[name][0][0]:roll=float(np.interp(t,*rolls[name]))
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
    zr,zl,ur,ul=feet_at(name,t)
    for sign,side,z0,up in [(1,'left',zl,ul),(-1,'right',zr,ur)]:
        # O pé da frente aponta para o alvo; o de trás abre e levanta o calcanhar quando a base estica.
        back=smooth((-z0+.05)/.35);heel=smooth((-z0-.22)/.2)
        target=V((sign*(.125+.03*back),.144+up+.045*heel,z0))
        foot=Y(sign*(8+30*back))@X(26*heel)
        if jump>0:
            tuck=V((sign*.125,h*.01-(.58 if sign>0 else .7),.2 if sign>0 else -.26))
            target=target.lerp(tuck,smooth(jump));foot=foot.slerp(Y(sign*8)@X(24 if sign>0 else 48),smooth(jump))
        ik(q,root,side,leg,target,V((sign*(.3+.35*back),0,1)),foot)
    grip=V((x,y,z))*.01
    blade=Y(az)@X(-el)@Z(90+roll)
    hand=blade@hold_inv
    guide=0
    if name in slides:
        guide,g,rot=rail(name,t,hip)
        grip=grip.lerp(g,guide);hand=hand.slerp(rot@hold_inv,guide)
        if name=='sheathe' and t>slides[name][3] or name!='sheathe' and t<slides[name][0]:
            grip.z+=.155*sin(pi*guide)
            hand=Z(66).slerp(rot,guide)
        elif 0<guide<1:
            grip.z+=.025*sin(pi*guide)**2
    wrist=root+grip-hand@V(cfg['hold']['offset'])
    # O braço nunca trava esticado.
    if not guide:
        o=fk(q,root)[0]['rightUpperArm'];far=off['rightLowerArm'].length+off['rightHand'].length
        d=wrist-o;wrist=o+d*min(1,(.8*far+.17*far*math.tanh(max(0,d.length-.8*far)/(.17*far)))/max(1e-6,d.length)) if d.length>.8*far else wrist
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
    elif not guide:
        # Metade da torção do punho vai para o antebraço.
        half=X(swivel(q)*.5);q['rightLowerArm']=q['rightLowerArm']@half;q['rightHand']=half.inverted()@q['rightHand']
    if guide>.999:errors.append((err,t))
    # A mão livre estabiliza a bainha ou acompanha o cabo no golpe a duas mãos.
    left=V((.36+.0012*max(0,-tw),.1+.0032*abs(tw),.13+.0034*min(0,tw)-.0022*max(0,tw)))
    lq=Z(-64)@Y(-19)@X(-16)
    if name in slides:
        reach=max(guide,smooth((t-.12)/.4)*smooth((2.6-t)/.2)) if name=='sheathe' else max(guide,smooth(t/.14)*smooth((cfg['moves'][name]['duration']-t)/.22))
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
        axis=hand@V(HOLD['blade'])
        target=grip-axis*(cfg['points']['grip']-cfg['points']['leftGrip'])
        shoulder=fk(q,root)[0]['leftUpperArm']-root
        orient,offset=punho.hand_frame(GRIP,'left',shoulder,target,axis)
        left=left.lerp(target-offset,u)
        left.z+=.1*sin(pi*u)
        lq=lq.slerp(orient,u)
    ik(q,root,'left',arm,root+left,V((.85,-1,-.95)),lq)
    q['hips']=Y(spin)@q['hips']
    return q,root
def bake(name,t):
    return encode(*pose(name,t))
def export():
    j=dict(asset=dict(version='2.0',generator='Mirante / Espada · Blender 5.3'),scene=0,scenes=[dict(nodes=[0])],nodes=nodes,accessors=[],bufferViews=[],animations=[])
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
    if name not in('draw','sheathe'):solve(name)
if __name__=='__main__':export()
