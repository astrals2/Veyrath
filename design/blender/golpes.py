"""Clipes por poses-chave: humanoides, lobo e gosmas. Preparo até .45, golpe até .65, recuperação até 1."""
from vigilia import *
from sentinelas import sent_pose
from feras import beast_pose,slime_pose
def basis(d,n):
    d=V(d).normalized();n=V(n);n=n-d*n.dot(d)
    if n.length<1e-4:n=V((0,0,1)) if abs(d.z)<.9 else V((0,1,0));n=n-d*n.dot(d)
    n.normalize();return Matrix((d,n,d.cross(n))).transposed()
def track(keys,field,t,default):
    ks=[(a,k[field]) for a,k in keys if field in k]
    if not ks:return default
    return passa(ks,t)
def passa(ks,t):
    """Curva cúbica monótona: passa pelas poses com velocidade contínua (só para nos extremos) e nunca passa do ponto."""
    if t<=ks[0][0]:return ks[0][1]
    if t>=ks[-1][0]:return ks[-1][1]
    i=next(i for i in range(len(ks)-1) if t<=ks[i+1][0]);h=ks[i+1][0]-ks[i][0];u=(t-ks[i][0])/h
    def um(g):
        def slope(j):
            if j<=0 or j>=len(ks)-1:return 0
            a,b=ks[j][0]-ks[j-1][0],ks[j+1][0]-ks[j][0];p,q=(g(j)-g(j-1))/a,(g(j+1)-g(j))/b
            return 0 if p*q<=0 else 3*(a+b)/((2*b+a)/p+(b+2*a)/q)
        return g(i)*(1+2*u)*(1-u)**2+g(i+1)*u*u*(3-2*u)+h*(slope(i)*u*(1-u)**2+slope(i+1)*u*u*(u-1))
    if isinstance(ks[i][1],tuple):return tuple(um(lambda j,c=c:ks[j][1][c]) for c in range(len(ks[i][1])))
    return um(lambda j:ks[j][1])
def stepping(u,duty,amp,up):
    """Pé no chão com velocidade constante, depois volta pelo ar."""
    u%=1
    if u<duty:return (0,0,amp*(1-2*u/duty))
    k=(u-duty)/(1-duty);return (0,up*sin(pi*k)**.8,amp*(-1+2*ease(k)))
# Quem puxa e quem segue, em fração do clipe: quadril, tronco, cabeça, braço livre
SEGUE=dict(hip=-.014,tw=-.01,hy=-.014,lean=-.004,roll=.006,head=.03,L=.022,Ld=.022,Le=.022)
# hands: place from the shoulder in the chest frame (x outwards), blade direction, edge direction
BASE=dict(hip=(0,-.05,0),hy=0,tw=-12,lean=9,roll=0,head=(-6,10,0),turn=0,R=(.1,-.3,.3),Rd=(-.05,.86,.5),Re=(0,-.4,.9),L=(.14,-.36,.22),Ld=(0,1,0),Le=(0,0,1),FR=(.03,0,-.1),FL=(.03,0,.13),jaw=0)
SHIELD=dict(BASE,L=(-.12,-.3,.33),tw=-16,FL=(.05,0,.17),lean=8)
GUARD=dict(goblin=dict(BASE,hip=(0,-.09,0),lean=15,head=(-13,10,0),FR=(.07,0,-.12),FL=(.07,0,.13)),goblin_archer=dict(BASE,L=(.12,-.34,.3),R=(.14,-.36,.16),tw=0),
    goblin_armored=dict(SHIELD,hip=(0,-.08,0),FR=(.07,0,-.13),FL=(.07,0,.15)),skeleton=dict(SHIELD,hip=(0,-.03,0),lean=5,Rd=(.1,.7,.7)),
    golem=dict(BASE,hip=(0,-.06,0),lean=12,tw=0,head=(-8,0,0),R=(.2,-.44,.24),L=(.2,-.44,.24),FR=(.1,0,-.03),FL=(.1,0,.05)),goblin_chief=dict(BASE,hip=(0,-.07,0),lean=8,R=(.2,-.24,.3),Rd=(.2,.9,.35),FR=(.1,0,-.12),FL=(.1,0,.14)))
def swing(a,b,mid,**k):
    """wind-up pose, end pose and the pose the arc passes through."""
    return [(.0,{}),(.34,a),(.45,dict(a,tw=a.get('tw',0)*1.12)),(.525,mid),(.6,b),(.72,b),(1,{})]
CUT_R=dict(tw=-46,lean=-4,roll=-6,hip=(-.05,-.1,-.09),R=(.24,.27,-.08),Rd=(.35,.7,-.62),Re=(-.2,.55,.8),L=(.02,-.2,.4),head=(0,34,0),FR=(.05,0,-.2),FL=(.03,0,.1))
MID_R=dict(tw=2,lean=16,hip=(0,-.12,.12),R=(.04,.06,.52),Rd=(-.05,.35,.93),Re=(-.55,-.75,.3))
END_R=dict(tw=52,lean=27,roll=8,hip=(.05,-.17,.19),R=(-.42,-.26,.3),Rd=(-.68,-.3,.66),Re=(-.55,-.8,-.2),L=(.3,-.3,-.16),head=(-12,-34,0),FR=(.05,0,-.16),FL=(.05,0,.36))
BACK_A=dict(tw=54,lean=12,hip=(.05,-.12,.02),R=(-.44,-.08,.2),Rd=(-.85,.1,-.3),Re=(.2,-.1,.95),L=(.26,-.34,-.1),head=(-6,-36,0),FL=(.05,0,.2),FR=(.05,0,-.1))
BACK_M=dict(tw=0,lean=14,hip=(0,-.14,.12),R=(.05,-.06,.54),Rd=(-.3,.08,.95),Re=(.95,0,.3),FR=(.05,0,.1))
BACK_B=dict(tw=-52,lean=8,roll=-7,hip=(-.05,-.12,.16),R=(.44,.02,.24),Rd=(.86,.18,.3),Re=(.3,0,-.95),L=(.05,-.22,.3),head=(-4,40,0),FR=(.06,0,.26))
OVER_A=dict(tw=-18,lean=-17,hip=(0,.0,-.1),R=(-.1,.5,-.04),Rd=(-.05,.5,-.86),Re=(0,.86,.5),L=(-.02,.36,.14),head=(6,12,0),FL=(.03,.05,.08),FR=(.05,0,-.24))
OVER_M=dict(tw=0,lean=18,hip=(0,-.02,.12),R=(-.1,.24,.48),Rd=(0,.75,.66),Re=(0,-.6,.8),L=(-.02,.1,.42))
OVER_B=dict(tw=12,lean=42,hip=(0,-.25,.2),R=(-.14,-.3,.44),Rd=(0,.12,.99),Re=(0,-1,0),L=(.04,-.42,.26),head=(-34,-8,0),FL=(.06,0,.34),FR=(.06,0,-.2))
ROAR=dict(tw=0,lean=-22,hip=(0,-.02,-.02),R=(.44,.16,.06),Rd=(.75,.62,.1),Re=(0,0,1),L=(.46,.14,.06),head=(-26,0,0),FR=(.12,0,-.08),FL=(.12,0,.06))
SUCK=dict(tw=0,lean=26,hip=(0,-.16,0),R=(-.02,-.34,.26),L=(-.02,-.34,.26),head=(10,0,0),FR=(.08,0,-.08),FL=(.08,0,.08))
def shake(p,a,b,n=5,k=4):
    return [(a+(b-a)*i/n,dict(p,head=(p['head'][0],k*(-1)**i,k*.6*(-1)**i),tw=k*.5*(-1)**i)) for i in range(n+1)]
MOVES=dict(
    Corte1=swing(CUT_R,END_R,MID_R),Corte2=swing(BACK_A,BACK_B,BACK_M),Corte3=swing(OVER_A,OVER_B,OVER_M),
    Empurrao=[(0,{}),(.38,dict(tw=34,lean=-6,hip=(0,-.12,-.13),L=(.06,-.12,-.1),R=(.3,-.3,.02),head=(0,-24,0),FL=(.05,0,0))),(.45,dict(tw=38,hip=(0,-.13,-.15))),(.53,dict(tw=-34,lean=22,hip=(0,-.13,.26),L=(-.04,-.02,.56),Ld=(0,.9,-.4),R=(.32,-.2,-.16),head=(-14,24,0),FL=(.02,0,.42))),(.68,dict(tw=-30,lean=20,hip=(0,-.12,.24),L=(-.04,-.02,.54),FL=(.02,0,.42))),(1,{})],
    Recuo=[(0,{}),(.4,dict(lean=30,hip=(0,-.27,.06),R=(.2,-.34,.1),L=(.2,-.34,.1),head=(-24,0,0))),(.45,dict(hip=(0,-.29,.05))),(.54,dict(lean=-14,hip=(0,.05,-.12),FL=(.05,.16,.3),FR=(.05,.2,.22),R=(.34,.02,.22),L=(.36,.06,.2))),(.65,dict(lean=16,hip=(0,-.2,0),FL=(.06,0,.2),FR=(.08,0,-.16))),(1,{})],
    Grito=[(0,{}),(.38,SUCK),(.45,SUCK)]+shake(ROAR,.52,.74)+[(1,{})],
    InvestidaEscudo=[(0,{}),(.36,dict(tw=-36,lean=20,hip=(0,-.2,-.16),L=(-.2,-.1,.3),R=(.3,-.2,-.16),Rd=(.3,.5,-.8),head=(-14,30,0),FL=(.04,0,.1),FR=(.06,0,-.32))),(.45,dict(hip=(0,-.23,-.19))),(.49,dict(tw=-44,lean=33,hip=(0,-.17,.12),L=(-.22,-.02,.42),head=(-26,38,0),FL=(.02,.12,.3),FR=(.04,0,-.3))),(.545,dict(FL=(.02,0,-.2),FR=(.04,.14,.24))),(.6,dict(FL=(.02,.12,.3),FR=(.04,0,-.26))),(.66,dict(tw=-34,lean=25,hip=(0,-.17,.14),L=(-.2,.04,.48),FL=(.02,0,.38),FR=(.05,0,-.2))),(.76,dict(L=(-.2,.04,.45))),(1,{})],
    Varrida=swing(dict(CUT_R,R=(.36,.02,-.12),Rd=(.75,.15,-.62),Re=(.5,0,.86),tw=-52,L=(-.12,-.26,.33)),dict(END_R,R=(-.4,-.16,.3),Rd=(-.86,-.06,.5),Re=(-.5,0,-.86),lean=18,L=(.02,-.3,.3)),dict(MID_R,R=(.06,-.08,.54),Rd=(.05,.04,1),Re=(-1,0,0),L=(-.02,-.3,.3))),
    GolpePesado=[(0,{}),(.25,dict(OVER_A,L=(.0,-.12,.36),hip=(0,-.03,-.14))),(.4,dict(OVER_A,lean=-24,hip=(0,.02,-.16),R=(-.06,.53,-.1),Rd=(0,.25,-.97),L=(.05,.0,.34))),(.45,dict(lean=-27,hip=(0,.03,-.17))),(.52,dict(OVER_M,L=(.1,-.2,.2))),(.58,dict(OVER_B,L=(.2,-.3,-.05))),(.82,dict(OVER_B,L=(.2,-.3,-.05),lean=44)),(1,{})],
    Estocada=[(0,{}),(.36,dict(tw=-54,lean=4,hip=(-.03,-.14,-.18),R=(.18,-.12,-.16),Rd=(-.75,.12,.7),Re=(0,-1,0),L=(-.02,-.2,.42),head=(-4,46,0),FR=(.05,0,-.26),FL=(.02,0,.06))),(.45,dict(tw=-58,hip=(-.03,-.15,-.2))),(.51,dict(tw=34,lean=24,hip=(0,-.21,.3),R=(-.16,.02,.57),Rd=(-.5,.0,.87),Re=(0,-1,0),L=(.32,-.24,-.14),head=(-20,-22,0),FL=(.02,0,.52),FR=(.05,0,-.26))),(.68,dict(tw=34,lean=24,hip=(0,-.21,.3),R=(-.16,.02,.57),FL=(.02,0,.52))),(1,{})],
    Descendente=swing(dict(OVER_A,L=(-.1,-.22,.36)),dict(OVER_B,L=(.12,-.34,.2),lean=40),dict(OVER_M,L=(0,-.25,.34))),
    Duplo1=swing(dict(CUT_R,L=(.1,-.1,.36)),END_R,MID_R),Duplo2=swing(BACK_A,dict(BACK_B,lean=2),BACK_M),
    InvestidaChefe=[(0,{}),(.34,dict(tw=-20,lean=34,hip=(0,-.22,-.16),R=(.34,-.1,-.2),Rd=(.4,.3,-.85),L=(.3,-.3,.12),head=(-32,14,0),FL=(.08,0,.06),FR=(.1,0,-.36))),(.45,dict(lean=38,hip=(0,-.25,-.2))),(.49,dict(tw=-34,lean=44,hip=(0,-.2,.1),head=(-40,24,0),FL=(.05,.14,.36),FR=(.06,0,-.34))),(.545,dict(tw=-24,FL=(.05,0,-.24),FR=(.06,.16,.3))),(.6,dict(tw=-34,FL=(.05,.12,.34),FR=(.06,0,-.3),R=(.3,.1,-.08))),(.67,dict(tw=40,lean=34,hip=(0,-.2,.18),R=(-.34,-.12,.4),Rd=(-.6,-.1,.8),Re=(-.8,-.5,0),head=(-20,-20,0),FL=(.05,0,.4))),(.78,dict(tw=40,lean=30)),(1,{})],
    Giro=[(0,{}),(.36,dict(CUT_R,R=(.4,.0,-.14),Rd=(.8,.05,-.6),Re=(.5,0,.86),tw=-58,turn=-24,hip=(0,-.17,0))),(.45,dict(turn=-32)),(.5,dict(tw=-8,R=(.44,-.02,.28),Rd=(.86,.0,.5),Re=(-.5,0,.86),L=(.44,-.1,-.05),lean=10,FL=(.1,.05,.1),FR=(.12,.05,0),turn=70)),(.62,dict(turn=290)),(.72,dict(turn=360,tw=30,hip=(0,-.17,.06),FL=(.08,0,.2),FR=(.1,0,-.16))),(1,dict(turn=360))],
    Soco=[(0,{}),(.34,dict(tw=-30,lean=-22,roll=-8,hip=(0,.03,-.14),R=(.1,.5,-.06),L=(.0,.4,.16),head=(6,20,0),FL=(.1,.09,.04))),(.45,dict(lean=-27,R=(.08,.54,-.12),hip=(0,.04,-.16))),(.52,dict(tw=4,lean=26,hip=(0,-.1,.12),R=(-.02,.2,.5),L=(.1,.0,.4),FL=(.1,0,.26))),(.57,dict(tw=16,lean=62,hip=(0,-.3,.18),R=(-.06,-.34,.48),L=(.08,-.34,.4),head=(-44,-8,0),FL=(.12,0,.3),FR=(.1,0,-.2))),(.8,dict(tw=14,lean=58,hip=(0,-.28,.17),R=(-.06,-.34,.48),L=(.08,-.34,.4))),(1,{})],
    Pisao=[(0,{}),(.34,dict(lean=-10,roll=13,hip=(.13,.02,-.02),FR=(.12,.42,.26),R=(.4,-.12,.16),L=(.42,-.05,.1),head=(-4,0,-8))),(.45,dict(roll=15,hip=(.14,.03,-.02),FR=(.12,.47,.28))),(.52,dict(lean=30,roll=-5,hip=(-.04,-.22,.1),FR=(.1,0,.26),R=(.36,-.3,-.04),L=(.38,-.28,-.02),head=(-24,0,0))),(.72,dict(lean=26,roll=-4,hip=(-.04,-.2,.1),FR=(.1,0,.26))),(1,{})],
    Arremesso=[(0,{}),(.17,dict(lean=64,hip=(0,-.32,.05),R=(-.08,-.42,.42),L=(-.08,-.42,.42),head=(-36,0,0),pedra=.001)),(.2,dict(pedra=1)),(.34,dict(lean=-22,hip=(0,.0,-.12),R=(-.12,.52,.06),L=(-.12,.52,.06),head=(4,0,0),FL=(.1,0,.18))),(.395,dict(lean=-27,hip=(0,.02,-.16),R=(-.12,.52,-.04),L=(-.12,.52,-.04))),(.45,dict(lean=4,hip=(0,-.03,.02),R=(-.1,.43,.3),L=(-.1,.43,.3),pedra=1)),(.47,dict(pedra=.001)),(.54,dict(lean=30,hip=(0,-.1,.16),R=(-.06,.1,.52),L=(-.06,.1,.52),head=(-22,0,0),FL=(.1,0,.32))),(.64,dict(lean=40,hip=(0,-.15,.17),R=(.02,-.22,.46),L=(.02,-.22,.46))),(1,dict(pedra=.001))],
    # reactions
    Hit=[(0,{}),(.2,dict(tw=24,lean=-24,roll=10,hip=(0,-.08,-.17),R=(.36,-.16,.06),L=(.38,-.1,.08),head=(-28,24,12),FR=(.06,0,-.2))),(.55,dict(tw=16,lean=-14,roll=6,hip=(0,-.09,-.13),FR=(.06,0,-.2))),(1,{})],
    HitTras=[(0,{}),(.2,dict(tw=-14,lean=36,roll=-6,hip=(0,-.1,.16),R=(.34,-.2,-.06),L=(.36,-.14,-.08),head=(26,-10,-6),FL=(.05,0,.28))),(.55,dict(tw=-6,lean=24,hip=(0,-.1,.11),head=(-4,0,0),FL=(.05,0,.28))),(1,{})],
    HitEsq=[(0,{}),(.2,dict(tw=-34,lean=6,roll=-24,hip=(-.13,-.08,-.04),R=(.4,-.1,.1),L=(.1,-.2,.34),head=(4,-26,-18),FR=(.17,0,-.1))),(.55,dict(tw=-20,roll=-12,hip=(-.09,-.09,-.03),FR=(.17,0,-.1))),(1,{})],
    HitDir=[(0,{}),(.2,dict(tw=36,lean=6,roll=24,hip=(.13,-.08,-.04),R=(.06,-.16,.36),L=(.42,-.08,.1),head=(4,28,18),FL=(.17,0,.1))),(.55,dict(tw=20,roll=12,hip=(.09,-.09,-.03),FL=(.17,0,.1))),(1,{})],
    Block=[(0,dict(lean=16,hip=(0,-.13,-.06),L=(-.18,.02,.4),tw=-26,head=(-6,24,0))),(.3,dict(lean=2,hip=(0,-.15,-.17),L=(-.16,-.02,.27),tw=-30)),(1,{})],
    Stagger=[(0,{}),(.12,dict(tw=30,lean=-24,roll=12,hip=(.06,-.05,-.24),R=(.44,-.02,-.02),Rd=(.8,.2,.1),L=(.46,.08,.06),head=(-28,26,14),FR=(.1,.1,-.4),FL=(.05,0,-.06))),(.3,dict(tw=-10,lean=30,roll=-9,hip=(-.04,-.24,-.12),R=(.2,-.5,.16),Rd=(.2,-.5,.85),L=(.16,-.5,.22),head=(26,-14,-8),FR=(.12,0,-.36),FL=(.1,0,.12))),(.55,dict(tw=8,lean=36,roll=7,hip=(.04,-.26,-.1),R=(.18,-.52,.14),L=(.14,-.52,.2),head=(30,12,8))),(.8,dict(tw=-6,lean=28,roll=-4,hip=(0,-.2,-.08),R=(.18,-.5,.16),L=(.16,-.48,.2),head=(20,-6,0))),(1,{})])
for a,b in (('Attack','Corte1'),('Attack2','Corte2')):MOVES[a]=MOVES[b]
def ik(pp,pq,rest,a,b,c,goal,pole,f,names,last):
    hip=pp+pq@(a-rest);d=goal-hip;l1,l2=(b-a).length,(c-b).length
    D=min(l1+l2-.004,max(abs(l1-l2)+.02,d.length));d=d.normalized();pole=pole-d*pole.dot(d)
    pole=pole.normalized() if pole.length>1e-4 else V((0,0,1))
    ca=(l1*l1+D*D-l2*l2)/(2*l1*D);k=hip+d*(l1*ca)+pole*(l1*sqrt(max(0,1-ca*ca)));e=hip+d*D
    nr=(b-a).cross(c-b);nw=(k-hip).cross(e-k)
    q1=(basis(k-hip,nw)@basis(b-a,nr).transposed()).to_quaternion();q2=(basis(e-k,nw)@basis(c-b,nr).transposed()).to_quaternion()
    f[names[0],'rotation']=pq.inverted()@q1;f[names[1],'rotation']=q1.inverted()@q2;f[names[2],'rotation']=q2.inverted()@last
# passo (andar, correr): meia passada, fração do ciclo no chão, altura do pé
PASSO=dict(goblin=((.24,.58,.13),(.36,.38,.24)),goblin_archer=((.24,.56,.1),(.35,.4,.2)),goblin_armored=((.21,.64,.09),(.3,.46,.15)),skeleton=((.22,.62,.12),(.34,.42,.17)),golem=((.2,.68,.13),(.29,.56,.19)),goblin_chief=((.26,.62,.12),(.36,.44,.2)))
def human_pose(m,name,t):
    n=m.name;arch=n=='goblin_archer';stone=n=='golem';G=GUARD[n];w=t*tau;sk=n=='skeleton';chief=n=='goblin_chief'
    if arch and name=='Flecha':return sent_pose(m,'Attack',t/.45*.885 if t<.45 else .885+(t-.45)/.55*.115)
    f,R,P,S=posekit();p=dict(G);air={};chuta=(0,0);cranio=None
    get=lambda keys,seg=True:{k:track([(a,dict(G,**d) if not d else d) for a,d in keys],k,clamp(t-SEGUE.get(k,0)*seg),v) for k,v in dict(G,pedra=.001).items()}
    if name in MOVES:
        p=get(MOVES[name])
        if stone and name.startswith(('Stagger','Hit')): # heavy: sways less
            for k in('lean','tw','roll'):p[k]=G[k]+(p[k]-G[k])*.55
        if n in('goblin_armored','skeleton') and name.startswith('Hit'): # o escudo pesa: o braço dele vai menos, por fora do ombro
            q=ease(sin(pi*t**.7));p['L']=tuple(a+(b-a)*.45+c*q for a,b,c in zip(G['L'],p['L'],(.1,-.06,.05)))
    elif name=='Idle':
        s1=sin(w);p.update(hip=(.012*s1,G['hip'][1]+.012*sin(2*w)-.005,0),lean=G['lean']+2*sin(2*w-.6),tw=G['tw']+(9 if not stone else 4)*sin(w-.4),head=(G['head'][0]+3*sin(2*w-1),G['head'][1]+22*sin(w)*(.45 if stone else 1),4*sin(w-.8)))
        p['R']=tuple(a+b for a,b in zip(G['R'],(.012*s1,.02*sin(2*w-.8),0)));p['L']=tuple(a+b for a,b in zip(G['L'],(0,.02*sin(2*w-1.1),0)))
    elif name=='Vigia': # sem inimigo à vista: solta a arma, troca o peso de perna, olha em volta
        s1=sin(w);olha=track([(0,dict(v=0.)),(.16,dict(v=0.)),(.27,dict(v=1.)),(.44,dict(v=1.)),(.58,dict(v=-1.)),(.76,dict(v=-1.)),(.9,dict(v=0.)),(1,dict(v=0.))],'v',t,0)
        p.update(hip=(.035*s1,G['hip'][1]*.35-.008*abs(s1),0),tw=G['tw']*.3+8*olha,lean=(16 if stone else G['lean']*.55)+1.6*sin(2*w-.6),roll=-2.4*s1,head=((10 if stone else G['head'][0]*.4)+4*abs(olha)-3*sin(2*w),(16 if stone else 38)*olha,-4*olha),FL=(.03,0,.05),FR=(.03,0,-.05))
        if not stone:p.update(R=(.1,-.46+.012*sin(2*w-.8),.1),Rd=(.12,-.35,.93),Re=(0,-1,-.3))
        if not arch:p['L']=(.1,-.46+.012*sin(2*w-1.1),.1)
        if n in('goblin_armored','skeleton'):p['L']=(.0,-.4+.012*sin(2*w-1.1),.24)
    elif name in('Move','Run'):
        run=name=='Run';amp,duty,up=PASSO.get(n,PASSO['goblin'])[run];c=cos(w)
        def foot(q):
            x,y,z=stepping(q/tau,duty,amp,up);return (.02,y*(.45 if sk and q>=pi else 1),z)
        p.update(FL=foot(w),FR=foot(w+pi),hip=(.03*sin(w)*(2 if stone else 1),(-.1 if run else -.05)+(.05 if run else .02)*-cos(2*w),.03*run),lean=(26 if run else 11)+(5 if stone else 0),hy=-8*c,tw=G['tw']*.4+(16 if run else 9)*c,roll=(5 if stone else 2.5)*sin(w),head=(-(15 if run else 5)+2*sin(2*w),-(8 if run else 5)*c,0))
        if sk: # manca de uma perna, e o crânio chacoalha a cada passo
            p.update(roll=5*sin(w)+3,hip=(.03*sin(w),p['hip'][1]-.03*max(0,-c),p['hip'][2]),head=(p['head'][0]+3.5*sin(6*w)*max(0,cos(2*w)),p['head'][1],5*sin(w-1)))
        elif stone: # cada pisada afunda o corpo inteiro; a cabeça chega depois
            baque=max(0,cos(2*w-.7))**3;p.update(hip=(.075*sin(w),p['hip'][1]-.07*baque,p['hip'][2]),roll=7*sin(w),head=(p['head'][0]+7*max(0,cos(2*w-1.5))**3,-6*c,-5*sin(w)))
        elif chief:p.update(roll=5.5*sin(w),tw=p['tw']*1.35)
        elif not run and n=='goblin':p.update(hip=(p['hip'][0],p['hip'][1]-.05,0),head=(p['head'][0],10*sin(w*1),0))
        sw=.2 if run else .1
        p['R']=(G['R'][0],G['R'][1]+.02*sin(2*w)+(.04 if run else 0),G['R'][2]*(.6 if run else .8)+sw*c)
        p['L']=G['L'] if 'L' in SHIELD and n in('goblin_armored','skeleton') else (G['L'][0],G['L'][1]+(.08 if run else 0),G['L'][2]*.6-sw*c)
        if arch:p['L']=(G['L'][0],G['L'][1],G['L'][2]-sw*.6*c)
    elif name in('Knockdown','Death','Getup','DeathTras'):
        if sk and name=='Death': # golpe de frente: senta, a coluna tomba para trás e o crânio cai atrás dela
            p=get([(0,{}),(.1,dict(lean=-20,tw=18,hip=(0,-.03,-.08),R=(.4,.0,.04),L=(.4,-.06,.1),head=(-26,18,8))),(.26,dict(lean=-6,tw=4,hip=(0,-.2,-.12),R=(.34,-.24,.06),L=(.34,-.2,.08),head=(10,0,-6))),(.48,dict(lean=-62,tw=-8,roll=-6,hip=(-.02,-.56,-.2),R=(.42,-.14,-.02),Rd=(.9,.1,.3),L=(.42,-.1,.0),head=(20,0,10),FL=(.12,0,.34),FR=(.16,0,.26))),(.57,dict(lean=-54,hip=(-.02,-.53,-.2))),(.68,dict(lean=-68,tw=-10,roll=-9,hip=(-.02,-.58,-.2),R=(.44,-.16,-.04),L=(.44,-.12,-.02),FL=(.13,0,.36),FR=(.18,0,.28)))],False)
            fall=0;pitch=py=pz=0;q=ease((t-.26)/.24);salto=abs(sin(pi*clamp((t-.48)/.17)))*.07+abs(sin(pi*clamp((t-.65)/.12)))*.025
            cranio=(q,salto,ease((t-.48)/.45),-1)
        elif sk and name=='DeathTras': # golpe nas costas: a coluna dobra para a frente, a bacia desce reta e o crânio rola adiante
            p=get([(0,{}),(.1,dict(lean=-16,tw=14,hip=(0,-.02,-.05),R=(.36,-.1,.06),L=(.36,-.06,.06),head=(-20,14,8))),(.24,dict(lean=6,tw=-8,hip=(0,-.1,0),R=(.24,-.4,.1),L=(.24,-.4,.1),head=(16,0,-6))),(.46,dict(lean=74,tw=10,roll=8,hip=(.02,-.52,-.04),R=(.22,-.42,.26),Rd=(.7,-.1,.7),L=(.3,-.36,.2),head=(30,0,20),FL=(.16,0,.24),FR=(.2,0,.12))),(.56,dict(lean=66,hip=(.02,-.49,-.04))),(.66,dict(lean=78,tw=14,roll=10,hip=(.03,-.54,-.04),R=(.26,-.44,.26),L=(.34,-.38,.2),FL=(.16,0,.24),FR=(.2,0,.12)))],False)
            fall=0;pitch=py=pz=0;q=ease((t-.3)/.24);salto=abs(sin(pi*clamp((t-.5)/.17)))*.07+abs(sin(pi*clamp((t-.67)/.12)))*.025
            cranio=(q,salto,ease((t-.5)/.45),1)
        elif chief and name=='Death': # cambaleia, finca o joelho, ergue o rosto uma última vez e tomba
            p=get([(0,{}),(.1,dict(lean=-22,tw=26,hip=(0,-.05,-.14),R=(.44,.02,.0),L=(.46,.1,.0),head=(-28,20,10),FR=(.1,0,-.3))),(.24,dict(lean=26,tw=-12,hip=(0,-.16,-.06),R=(.2,-.44,.2),L=(.0,-.3,.34),head=(24,-8,0),FR=(.1,0,-.3))),(.4,dict(lean=20,tw=-4,hip=(0,-.4,-.04),R=(.12,-.34,.4),Rd=(0,-.9,.3),L=(.02,-.34,.36),head=(20,0,0),FL=(.08,0,.16),FR=(.08,0,-.32))),(.55,dict(lean=8,tw=4,hip=(0,-.39,-.04),R=(.12,-.3,.4),Rd=(0,-.9,.3),L=(.02,-.34,.36),head=(-26,8,0),FL=(.08,0,.16),FR=(.08,0,-.32))),(.64,dict(lean=14,head=(10,0,6)))],False)
            fall=ease((t-.62)/.22);fall=fall*fall;b=sin(pi*clamp((t-.84)/.13))*.022;pitch,py,pz=82*fall,-.12*fall+b,.3*fall;p['R']=tuple(a+(c-a)*fall for a,c in zip(p['R'],(.34,-.1,.12)))
        elif name=='Death' and not stone and not chief: # varrido para trás pelo golpe: sai do chão, bate de costas, quica e assenta
            f1=passa([(0,0.),(.1,.1),(.4,1.),(1,1.)],t);b=sin(pi*clamp((t-.4)/.2))*.07+sin(pi*clamp((t-.6)/.12))*.02;voa=sin(pi*clamp(t/.4))
            giro=(170 if arch else 0)*ease(t/.42);k2=ease((t-.4)/.3)
            p=get([(0,{}),(.12,dict(lean=-20,tw=26,R=(.42,.1,.1),Rd=(.7,.6,.2),L=(.44,.2,.12),head=(24,16,8))),(.4,dict(lean=8,tw=6,R=(.4,.24,.0),Rd=(.9,.3,.0),L=(.42,.3,.0),head=(30,0,0))),(.5,dict(lean=-6,tw=0,R=(.42,.0,-.06),L=(.42,.1,-.06),head=(-16,8,0))),(.75,dict(lean=-3,tw=-3,R=(.4,-.04,-.05),Rd=(.95,.1,.0),L=(.42,.06,-.05),head=(-4,26,6)))],False)
            p.update(hip=(0,G['hip'][1]*(1-f1)+.1*voa,0),turn=giro);fall=f1;pitch,py,pz=(84 if arch else -86)*f1,-.5*f1+b+.06*voa,(.1 if arch else -.12)*f1
            chuta=(.3*voa,.12*(1-k2))
        elif name in('Death','DeathTras') and not stone: # golpe nas costas: joelhos primeiro, depois o rosto
            keys=[(0,{}),(.14,dict(lean=-24,tw=24,hip=(0,-.06,-.12),R=(.42,.0,.0),L=(.44,.1,.0),head=(-30,20,10))),(.42,dict(lean=22,tw=-6,hip=(0,-.36,-.02),R=(.2,-.5,.12),L=(.2,-.5,.12),head=(28,0,0),FL=(.04,.0,-.16),FR=(.06,0,-.26)))]
            p=get(keys);fall=ease((t-.44)/.4);p.update(FL=(.04,.0,-.16-.2*fall),FR=(.06,0,-.26-.2*fall));bounce=sin(pi*clamp((t-.84)/.16))*.02
            pitch,py,pz=84*fall,-.17*fall+bounce,.3*fall
        elif name=='DeathTras': # a pedra tomba para a frente: finca as mãos, os braços cedem e a testa bate no chão
            p=get([(0,{}),(.16,dict(lean=34,hip=(0,-.12,.12),R=(.3,-.2,.3),L=(.3,-.2,.3),head=(16,-10,0),FL=(.1,0,.16))),(.36,dict(lean=66,hip=(0,-.36,.12),R=(.12,-.3,.52),L=(.12,-.3,.52),head=(-24,0,0),FL=(.1,0,.05),FR=(.12,0,-.2))),(.5,dict(lean=60,hip=(0,-.33,.11),head=(-14,0,0),FL=(.1,0,.05),FR=(.12,0,-.2))),(.62,dict(lean=62,hip=(0,-.34,.11),head=(-6,4,0),FL=(.1,0,.05),FR=(.12,0,-.2))),(.78,dict(lean=88,hip=(0,-.46,.1),R=(.34,-.12,.4),L=(.3,-.16,.44),head=(24,0,16),FL=(.1,0,.02),FR=(.12,0,-.24))),(1,dict(lean=90,hip=(0,-.47,.1),R=(.36,-.1,.38),L=(.32,-.14,.42),head=(28,0,20),FL=(.1,0,.02),FR=(.12,0,-.24)))]);fall=0;pitch=py=pz=0
        elif name.startswith('Death'): # stone breaks down in place
            keys=[(0,{}),(.2,dict(lean=-16,hip=(0,-.05,-.08),R=(.4,.05,0),L=(.4,.1,0),head=(-20,10,0))),(.5,dict(lean=30,hip=(0,-.34,0),R=(.14,-.5,.2),L=(.14,-.5,.2),head=(34,0,12))),(.75,dict(lean=52,hip=(0,-.42,.05),head=(44,0,18))),(1,dict(lean=56,hip=(0,-.44,.05),head=(48,0,20)))]
            p=get(keys);fall=0;pitch=py=pz=0
        else: # thrown on its back
            u=t if name=='Knockdown' else 1-passa([(0,0.),(.2,.06),(.62,.62),(.8,.9),(1,1.)],t)
            fall=ease(u/.55) if name=='Knockdown' else ease(u);p=dict(G);b=sin(pi*clamp((u-.55)/.22))+.3*sin(pi*clamp((u-.77)/.14)) if name=='Knockdown' else 0
            p.update(lean=G['lean']*(1-fall)-14*(1-abs(2*fall-1)),tw=0,hip=(0,G['hip'][1]*(1-fall),0),R=(.36,.1*fall-.2,.1-.1*fall),Rd=(.8,.5,.2),L=(.38,.16*fall-.2,.1-.1*fall),head=(18*fall,0,0));pitch,py,pz=-84*fall,-.5*fall+.07*b,-.1*fall
            if name=='Knockdown':p['lean']-=10*b;p['head']=(18*fall-22*b,0,0);chuta=(.26*b,.1*b)
            else: # encolhe as pernas, apoia a mão livre atrás e sobe com o tronco à frente
                q=clamp(t/.9);k=ease((t-.12)/.5);mix=lambda a,c:tuple(i+(j-i)*k for i,j in zip(a,c));sobe=sin(pi*ease(q))
                p.update(lean=G['lean']*(1-fall)+40*sobe,tw=G['tw']*(1-fall)+22*sobe,hip=(0,G['hip'][1]*(1-fall)-.2*sobe*(1-fall),0),R=mix((.36,-.1,.0),G['R']),Rd=mix((.8,.5,.2),G['Rd']),L=mix((.4,-.2,-.16),G['L']),head=(18*fall-14*sobe,G['head'][1]*(1-fall),0));chuta=(.34*sobe*fall,.1*sobe)
        air=dict(pitch=pitch,py=py,pz=pz,k=fall)
    turn=rot(0,p['turn'],0);R('Root',turn)
    # pelvis and torso
    hq=rot(0,p['hy'],0);P('Bacia',*p['hip'])
    if air:
        hq=rot(air['pitch'],0,0);x,y,z=p['hip'];P('Bacia',x,y+air['py'],z+air['pz'])
    f['Bacia','rotation']=hq
    cq=rot(0,p['tw'],0)@rot(p['lean'],0,p['roll']);f['Peito','rotation']=cq
    f['Cabeça','rotation']=(rot(0,p['tw'],0)@rot(p['lean']*.62,0,p['roll'])).inverted()@rot(p['head'][0]+p['lean']*.12,p['head'][1]*.4+p['tw']*.12,p['head'][2]) if not air else rot(*p['head'])
    bp=m.pos('Bacia')+f['Bacia','translation'];chest=bp+hq@(m.pos('Peito')-m.pos('Bacia'));wq=hq@cq
    for side,s in (('R',-1),('L',1)):
        k=str(s);sh=m.pos('Braço'+k);e=m.pos('Cotovelo'+k);h=m.pos('Mão'+k);flip=lambda v:V((v[0]*s,v[1],v[2]))
        goal=chest+wq@(sh+flip(p[side])*(1.08 if stone else 1)-m.pos('Peito'))
        rest=basis(m.aim if side=='R' and not arch else (0,1,0),(0,0,1))
        last=wq@(basis(flip(p[side+'d']),flip(p[side+'e']))@rest.transposed()).to_quaternion()
        if stone or (side=='L' and n not in('goblin_armored','skeleton')) or arch: # empty hand follows the forearm
            last=None
        pole=wq@V((s*.75,-.55,-.5))
        ik(chest,wq,m.pos('Peito'),sh,e,h,goal,pole,f,('Braço'+k,'Cotovelo'+k,'Mão'+k),last or wq)
        if last is None:f['Mão'+k,'rotation']=rot(-8,0,0) if not (arch and s==1) else (f['Braço'+k,'rotation']@f['Cotovelo'+k,'rotation']).inverted()@rot(18,0,-10)
        if stone and name in('Soco','Arremesso','Pisao'):f['Mão'+k,'rotation']=rot(0)
        hip=m.pos('Coxa'+k);kn=m.pos('Joelho'+k);ft=m.pos('Pé'+k);d=V(p['F'+side]);d.x*=s
        g=ft+d;loose=air.get('k',0)
        if air and loose:
            body=bp+hq@(ft-m.pos('Bacia')+V((s*.06,.1+chuta[1],(.14 if s>0 else .04)+chuta[0]*(1 if s>0 else .7))));g=g.lerp(body,loose)
        fq=rot(clamp(d.y*3)*32+(8 if d.z<-.2 else 0),s*8,0)
        if air:fq=fq.slerp(hq@rot(24,s*18,0),loose)
        ik(bp,hq,m.pos('Bacia'),hip,kn,ft,g,hq@V((s*.22,0,1)),f,('Coxa'+k,'Joelho'+k,'Pé'+k),fq)
    if cranio: # a cabeça sai do pescoço, quica no chão e rola para a frente
        q,salto,rola,vai=cranio;c0=m.pos('Cabeça')-m.pos('Peito');preso=chest+wq@c0;chao=V((.16*rola+.05,.10+salto,preso.z*.55+vai*(.24+.32*rola))).lerp(preso,1-q)
        P('Cabeça',*(wq.inverted()@(chao-chest)-c0));f['Cabeça','rotation']=f['Cabeça','rotation'].slerp(wq.inverted()@rot(vai*(70+250*rola),30*rola,55),q)
    if stone:S('Maos',*[max(.001,p.get('pedra',.001))]*3)
    if arch:S('Flecha',.001,.001,.001)
    return f
# ---------------------------------------------------------------- wolf
WOLF=dict(y=0,z=0,pitch=0,roll=0,yaw=0,neck=(0,0),head=(0,0,0),jaw=2,tail=(0,0),FE=(0,0,0),FD=(0,0,0),TE=(0,0,0),TD=(0,0,0),root=0)
WM=dict(
    Uivo=[(0,{}),(.36,dict(y=-.03,pitch=-9,neck=(24,0),head=(22,0,0),jaw=4,z=-.04)),(.45,dict(neck=(26,0),head=(24,0,0),jaw=5)),(.53,dict(y=.02,pitch=-14,neck=(-34,0),head=(-52,0,0),jaw=26,tail=(16,0),z=-.06)),(.6,dict(neck=(-37,3),head=(-56,2,3),jaw=30)),(.76,dict(y=.02,pitch=-13,neck=(-35,-3),head=(-54,-3,-3),jaw=28,tail=(14,0),z=-.06)),(1,{})],
    Bote=[(0,{}),(.32,dict(y=-.2,pitch=8,z=-.16,neck=(-6,0),head=(-10,0,0),jaw=10,tail=(14,0),FE=(.03,0,.1),FD=(.03,0,.1))),(.45,dict(y=-.24,pitch=11,z=-.2,neck=(-10,0),head=(-12,0,0),jaw=14)),(.51,dict(y=.08,pitch=-20,z=.12,neck=(14,0),head=(6,0,0),jaw=36,FE=(.05,.5,.62),FD=(.05,.44,.56),TE=(0,.02,-.2),TD=(0,.02,-.26),tail=(-8,0))),(.6,dict(y=.05,pitch=6,z=.18,neck=(12,0),head=(-4,0,0),jaw=40,FE=(.04,.2,.56),FD=(.04,.16,.5),TE=(0,.3,-.3),TD=(0,.26,-.34))),(.68,dict(y=-.17,pitch=12,z=.1,neck=(4,0),head=(-10,0,0),jaw=6,FE=(.04,0,.2),FD=(.04,0,.12),TE=(0,0,.1),TD=(0,0,.06))),(1,{})],
    Mordida=[(0,{}),(.36,dict(y=-.07,z=-.13,pitch=-4,neck=(-16,10),head=(-4,8,0),jaw=24)),(.45,dict(z=-.15,neck=(-19,12),jaw=30)),(.52,dict(y=-.05,z=.22,pitch=5,neck=(24,-4),head=(-16,-4,10),jaw=42,FE=(.02,.05,.2))),(.56,dict(jaw=0,head=(-12,8,-16),neck=(22,6),FE=(.02,0,.24))),(.62,dict(head=(-12,-14,14),neck=(20,-8),jaw=0)),(.7,dict(z=.14,head=(-8,6,-6),neck=(14,3),jaw=3)),(1,{})],
    Rasgo=[(0,{}),(.36,dict(y=.1,pitch=-24,z=-.1,neck=(8,14),head=(6,8,0),jaw=16,FD=(.12,.52,.26),FE=(.02,.1,.1),yaw=-10,TE=(.03,0,.05),TD=(.03,0,-.05))),(.45,dict(y=.12,pitch=-27,FD=(.16,.6,.24),yaw=-14)),(.52,dict(y=-.04,pitch=2,z=.2,FD=(-.1,.24,.6),FE=(.03,0,.2),neck=(6,-6),head=(-8,-10,0),jaw=34,yaw=10)),(.6,dict(y=-.1,pitch=9,z=.2,FD=(-.26,0,.4),yaw=17,jaw=24)),(.74,dict(y=-.08,pitch=6,z=.14,FD=(-.2,0,.34),yaw=12)),(1,{})],
    Hit=[(0,{}),(.2,dict(y=-.09,z=-.18,pitch=-4,roll=8,neck=(-12,18),head=(-10,16,14),jaw=28,tail=(-14,0))),(1,{})],
    HitTras=[(0,{}),(.2,dict(y=-.12,z=.16,pitch=7,neck=(14,-10),head=(-20,-14,-10),jaw=30,tail=(-26,0),FE=(.03,0,.14))),(1,{})],
    HitEsq=[(0,{}),(.2,dict(y=-.08,z=-.05,roll=-13,yaw=-14,neck=(-6,26),head=(-8,24,18),jaw=28,tail=(-10,-14),FD=(.12,0,0),TD=(.12,0,0))),(1,{})],
    HitDir=[(0,{}),(.2,dict(y=-.08,z=-.05,roll=13,yaw=14,neck=(-6,-26),head=(-8,-24,-18),jaw=28,tail=(-10,14),FE=(.12,0,0),TE=(.12,0,0))),(1,{})],
    Stagger=[(0,{}),(.14,dict(y=-.1,z=-.2,roll=16,pitch=-6,neck=(-20,26),head=(-16,20,16),jaw=34,FE=(.12,.05,.05),TD=(.1,0,-.1),tail=(-18,20))),(.4,dict(y=-.26,z=-.12,roll=-7,pitch=8,neck=(26,-12),head=(10,-10,-8),jaw=10,FE=(.1,0,.1),FD=(.08,0,.06))),(.75,dict(y=-.22,roll=5,pitch=6,neck=(22,10),head=(8,8,6),jaw=12)),(1,{})])
def wolf_pose(m,name,t):
    if name=='Idle':return beast_pose(m,name,t)
    f,R,P,S=posekit();G=WOLF;w=t*tau
    if name=='Attack':name='Mordida'
    if name in('Move','Run','Vigia'):
        p=dict(G);fall=0
        if name=='Move': # passo de quatro tempos: traseira, dianteira do mesmo lado, e o outro par
            for k,o in (('TE',0),('FE',.25),('TD',.5),('FD',.75)):p[k]=stepping(t-o,.64,.2,.1)
            p.update(y=-.035+.014*cos(2*w),pitch=1.8*sin(2*w+.6),roll=3*sin(w),yaw=3*cos(w),neck=(4-4*cos(2*w-.6),-4*cos(w)),head=(-3+3*cos(2*w-1.2),0,0),tail=(-4,11*sin(w-.6)))
        elif name=='Run': # galope: a traseira empurra juntinha, o corpo estica no ar e as dianteiras recebem o peso
            for k,o in (('TE',0),('TD',.09),('FE',.44),('FD',.55)):p[k]=stepping(t-o,.3,.44,.22)
            for k in('TE','TD'):x,y,z=p[k];p[k]=(x,y,z+.1)
            p.update(y=-.07+.085*cos(tau*(t-.36)),pitch=-1+10*sin(tau*(t-.45)),z=.03*sin(w),neck=(10-9*sin(tau*(t-.5)),0),head=(-10-5*sin(tau*(t-.56)),0,0),jaw=14+6*sin(w),tail=(6+16*sin(tau*(t-.6)),0))
        else: # fareja o chão, levanta as orelhas, escuta
            q=passa([(0,0.),(.14,1.),(.46,1.),(.56,-.35),(.86,-.35),(1,0.)],t);lado=passa([(0,0.),(.2,.6),(.4,-.7),(.6,1.),(.76,-.8),(.88,-.8),(1,0.)],t)
            p.update(y=-.05*max(q,0)-.004*sin(3*w),pitch=5*q,neck=(34*q+2*sin(2*w),20*lado),head=(16*q+(3*sin(9*w) if q>.8 else 0),12*lado,4*lado),jaw=2,tail=(-6*q,7*sin(2*w)))
    elif name in WM:p={k:track([(a,dict(G) if not d else d) for a,d in WM[name]],k,t,v) for k,v in G.items()};fall=0
    else:
        u=1-passa([(0,0.),(.25,.2),(1,1.)],t) if name=='Getup' else t;p=dict(G);fall=ease((u-(.18 if name.startswith('Death') else 0))/.42) if name!='Getup' else 1-ease((t-.12)/.72);b=sin(pi*clamp((u-.6)/.2))+.3*sin(pi*clamp((u-.8)/.14)) if name!='Getup' else 0
        a=sin(pi*clamp(u/.3)) if name.startswith('Death') else 0;lado=-1 if name=='DeathTras' else 1;esperneia=sin(u*34)*(1-u)*fall
        p.update(y=.05*a-.33*fall+.05*b,z=-.08*a,pitch=-12*a+3*fall,roll=lado*(88*fall-9*b),neck=(-14*a+8*fall-16*b,lado*10*fall),head=(-16*a+16*fall-14*b,0,lado*12*fall),jaw=30*a+8+6*fall,tail=(-6*fall,8*fall))
    q=rot(0,p['yaw'],0)@rot(p['pitch'],0,p['roll']);f['Peito','rotation']=q;P('Peito',-.12*fall*(1 if p['roll']>=0 else -1),p['y'],p['z'])
    R('Nuca',p['neck'][0],p['neck'][1],0);R('Crânio',*p['head']);R('Presa',p['jaw'])
    if not fall:esperneia=0
    for i in range(8):R('Cauda'+str(i),p['tail'][0]*.35+1.5*sin(t*tau+i),p['tail'][1]*.3+3*sin(t*tau-.5*i),0)
    b0=m.pos('Peito');bp=b0+f['Peito','translation']
    for key,s,front in (('FE',1,True),('FD',-1,True),('TE',1,False),('TD',-1,False)):
        k=key[0]+str(s);a,b,c=(m.pos(x+k) for x in ('Braço','Canela','Garra'));d=V(p[key]);d.x*=s;g=c+d
        if fall:g=g.lerp(bp+q@(c+V((0,.12+.05*esperneia*s,(.1 if front else -.12)+.16*esperneia*(s if front else -s)))-b0),fall)
        fq=rot(clamp(d.y*2.5)*46,0,0);fq=fq.slerp(q@rot(38,0,0),fall)
        ik(bp,q,b0,a,b,c,g,q@V((0,0,-1 if front else 1)),f,('Braço'+k,'Canela'+k,'Garra'+k),fq)
    return f
# ---------------------------------------------------------------- slimes: squash, lean, tilt, spin, lift, crown lag
SM=dict(
    Vigia=[(0,(0,0,0,0,0)),(.09,(-.07,2,0,0,0)),(.18,(.04,-1,0,0,0)),(.27,(-.05,3,-3,30,0)),(.36,(.05,-2,2,34,0)),(.45,(-.06,3,0,32,0)),(.56,(-.09,5,0,-10,0)),(.66,(.05,-3,-3,-36,0)),(.76,(-.05,2,2,-33,0)),(.88,(.04,0,0,-4,0)),(1,(0,0,0,0,0))],
    Respingo=[(0,(0,0,0,0,0)),(.2,(-.18,4,0,0,0)),(.38,(.36,-10,0,0,0)),(.45,(.44,-14,0,0,0)),(.52,(-.42,16,0,0,0)),(.62,(.12,8,0,0,0)),(.75,(-.1,0,0,0,0)),(1,(0,0,0,0,0))],
    Salto=[(0,(0,0,0,0,0)),(.34,(-.4,8,0,0,0)),(.45,(-.48,10,0,0,0)),(.5,(.5,16,0,0,0)),(.57,(.24,0,0,0,0)),(.64,(.4,-14,0,0,0)),(.69,(-.52,0,0,0,0)),(.8,(.18,0,0,0,0)),(.9,(-.07,0,0,0,0)),(1,(0,0,0,0,0))],
    Rodopio=[(0,(0,0,0,0,0)),(.36,(-.2,0,14,-70,0)),(.45,(-.26,0,17,-85,0)),(.65,(-.34,0,0,560,0)),(.78,(.14,0,-8,715,0)),(1,(0,0,0,720,0))],
    Investida=[(0,(0,0,0,0,0)),(.34,(.26,-24,0,0,0)),(.45,(.18,-31,0,0,0)),(.5,(-.2,30,0,0,0)),(.65,(-.16,34,0,0,0)),(.72,(-.34,-14,0,0,0)),(.85,(.12,5,0,0,0)),(1,(0,0,0,0,0))],
    Attack=[(0,(0,0,0,0,0)),(.35,(-.3,-12,0,0,0)),(.45,(-.36,-16,0,0,0)),(.53,(.24,30,0,0,0)),(.65,(-.2,18,0,0,0)),(.8,(.08,0,0,0,0)),(1,(0,0,0,0,0))],
    Hit=[(0,(0,0,0,0,0)),(.3,(-.3,-18,12,0,0)),(.7,(.12,6,-4,0,0)),(1,(0,0,0,0,0))],
    HitTras=[(0,(0,0,0,0,0)),(.3,(-.3,22,-8,0,0)),(.7,(.12,-8,3,0,0)),(1,(0,0,0,0,0))],
    HitEsq=[(0,(0,0,0,0,0)),(.3,(-.28,-4,-26,-14,0)),(.7,(.12,0,9,5,0)),(1,(0,0,0,0,0))],
    HitDir=[(0,(0,0,0,0,0)),(.3,(-.28,-4,26,14,0)),(.7,(.12,0,-9,-5,0)),(1,(0,0,0,0,0))],
    Stagger=[(0,(0,0,0,0,0)),(.1,(-.4,-22,18,0,0)),(.25,(.16,8,-14,20,0)),(.45,(-.24,4,12,-14,0)),(.65,(.06,-4,-9,8,0)),(.85,(-.12,0,5,0,0)),(1,(0,0,0,0,0))],
    Knockdown=[(0,(0,0,0,0,0)),(.3,(.3,-60,20,0,0)),(.7,(-.3,-104,10,0,0)),(1,(-.2,-96,6,0,0))],
    Getup=[(0,(-.2,-96,6,0,0)),(.45,(.24,-40,0,0,0)),(.7,(-.24,8,0,0,0)),(1,(0,0,0,0,0))],
    Death=[(0,(0,0,0,0,0)),(.18,(-.25,-8,8,0,0)),(.4,(.34,0,-6,0,0)),(.62,(-.75,0,0,0,0)),(.75,(-.66,0,0,0,0)),(1,(-.93,0,0,0,0))])
def slime_moves(m,name,t):
    if name in('Idle','Move','Run'):return slime_pose(m,name,t)
    f,R,P,S=posekit();a,lean,tilt,spin,lift=track([(k,dict(v=v)) for k,v in SM[name]],'v',t,None)
    b,l2,t2,_,_=track([(k,dict(v=v)) for k,v in SM[name]],'v',max(0,t-.05),None)
    w=1/sqrt(max(.12,1+a)) if a>-.7 else 1.83+(-a-.7)*.8
    S('Gota',w,1+a,w);P('Gota',0,lift+abs(sin(radians(lean)))*.25,0);f['Gota','rotation']=rot(0,spin,0)@rot(lean,0,tilt)
    R('Coroa',(l2-lean)*1.1-(b-a)*26,0,(t2-tilt)*1.2)
    return f
HUMAN=dict(goblin='Corte1 Corte2 Corte3 Empurrao Recuo Grito',goblin_archer='Flecha Recuo Empurrao Grito',goblin_armored='InvestidaEscudo GolpePesado Varrida Grito Block',skeleton='Estocada Arco Descendente Block',golem='Soco Pisao Arremesso',goblin_chief='Duplo1 Duplo2 InvestidaChefe Grito Giro')
MOVES['Arco']=MOVES['Varrida']
SLIME=dict(slime_green='Respingo Salto',slime_blue='Respingo Salto Rodopio',slime_red='Respingo Salto Investida Rodopio')
LEN=dict(Hit=.3,HitTras=.3,HitEsq=.3,HitDir=.3,DeathTras=1.2,Stagger=1.2,Knockdown=.7,Getup=.8,Death=1.2,Block=.35,Attack=1.2,Grito=1.6,GolpePesado=2,Soco=2.2,Pisao=2,Arremesso=2.6,Uivo=2,Salto=1.6,Respingo=1.5,InvestidaEscudo=1.8,InvestidaChefe=2,Giro=1.8)
def clips(name,step):
    out=dict(Idle=step*3.5,Move=step,Run=step*.694)
    extra=(HUMAN.get(name) or SLIME.get(name) or 'Uivo Bote Mordida Rasgo').split()
    slime=name.startswith('slime')
    out['Vigia']=6.4 if name=='golem' else 6 if slime else 5.2
    for k in ['Attack']+extra+['Hit','HitTras','HitEsq','HitDir','Stagger','Knockdown','Getup','Death']+(['DeathTras'] if not slime else []):out[k]=LEN.get(k,1.3)
    return out
def roles(c):
    r={k.lower():k for k in ('Idle','Move','Run','Attack','Hit','Stagger','Knockdown','Getup','Death') if k in c}
    r.update({a:b for a,b in dict(rest='Vigia',hitBack='HitTras',hitLeft='HitEsq',hitRight='HitDir',deathBack='DeathTras').items() if b in c})
    if 'Block' in c:r['block']='Block'
    if 'Grito' in c or 'Uivo' in c:r['roar']='Grito' if 'Grito' in c else 'Uivo'
    return r
