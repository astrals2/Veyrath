"""Clipes dos habitantes: andar, conversar, saudar, fugir, esconder-se e um gesto de ofício para cada um."""
from vigilia import *
from golpes import ik,track,stepping
from romaria import idle
# hands: place from the shoulder (x outwards, y up, z forwards); Rr turns the tool, Lr the free hand
BROW=(-.1,.23,.2);CHEST=(-.15,-.16,.19);FACE=(-.13,.08,.23);NECK=(-.05,.2,-.07);OPEN=(.27,-.24,.29);FRONT=(.0,-.24,.4);HIGH=(.09,.44,.14);BELLY=(-.15,-.34,.21);HIP=(.09,-.41,.03);FAR=(.07,.02,.53);EAR=(-.03,.22,.06)
def hold(a,b,*mid,**end):
    """into a pose, small beats while holding it, and back."""
    n=len(mid)+1;ks=[(0,{}),(.24,a)]
    fora=dict(L=(.24,-.02,.17)) # a mão contorna o ombro: reto, o cotovelo trocaria de lado
    if a.get('L')==NECK:ks.insert(1,(.13,fora))
    for i,q in enumerate(mid):ks.append((.24+.48*(i+1)/n,dict(a,**q)))
    solta=[(.86,fora)] if a.get('L')==NECK and 'L' not in (mid[-1] if mid else {}) else []
    return ks+[(.74,dict(a,**b))]+solta+[(1,{})]
G={
'mestra-ines':hold(dict(L=BROW,head=(-24,14,6),lean=-7,R=(.1,-.22,.3)),dict(head=(-27,-12,-4)),dict(head=(-26,20,8))), # measures the shadow of the sun
'feirante':hold(dict(L=(.3,-.2,.34),Lr=(0,-50,0),tw=22,head=(4,-14,8),lean=9,R=(.1,-.3,.3)),dict(L=(.0,-.22,.45),tw=-16),dict(L=(.34,-.16,.26),tw=28,head=(0,-22,10))),
'ferreira':[(0,{}),(.2,dict(R=(.05,.36,.02),Rr=(-62,0,0),tw=-16,lean=-7,L=BELLY)),(.32,dict(R=(-.02,-.22,.4),Rr=(38,0,0),tw=10,lean=17,L=BELLY,hip=(0,-.05,.02))),(.46,dict(R=(.05,.34,.02),Rr=(-58,0,0),tw=-15,lean=-6,L=BELLY)),(.58,dict(R=(-.02,-.24,.4),Rr=(42,0,0),tw=11,lean=19,L=BELLY,hip=(0,-.06,.02))),(.76,dict(L=BROW,lean=2,head=(8,0,6))),(1,{})],
'tomas':hold(dict(L=(-.12,.24,.17),head=(-10,0,8),lean=-6,Lr=(0,0,20)),dict(L=HIP,lean=-10,head=(-16,12,0)),dict(L=(-.02,.25,.15),head=(-8,-10,-8))),
'lia':[(0,{}),(.22,dict(L=FACE,R=(.12,-.1,.32),lean=8,head=(18,0,10))),(.4,dict(L=(-.1,.05,.25),R=(.05,-.08,.36),lean=10,head=(20,0,13))),(.55,dict(L=(.4,.04,.1),R=(.4,-.1,.1),tw=34,hy=20,head=(-12,20,-8),hip=(0,.0,0))),(.72,dict(L=(.38,.0,.12),R=(.38,-.12,.1),tw=-30,hy=-18,head=(-10,-20,8))),(1,{})],
'nilo':hold(dict(R=(.02,.12,.42),lean=13,head=(4,-26,0),L=BROW,FL=(0,0,.12)),dict(head=(2,28,0),tw=16),dict(head=(6,0,0),tw=-12)),
'guardia':[(0,{}),(.22,dict(R=(.08,-.12,.32),lean=-3,head=(-8,0,0),L=HIP)),(.31,dict(R=(.08,-.42,.3),lean=4,L=HIP,hip=(0,-.02,0))),(.48,dict(L=CHEST,head=(8,0,0),lean=5)),(.74,dict(L=CHEST,head=(-4,20,0))),(1,{})],
'arquivista':hold(dict(L=(-.24,-.18,.35),head=(27,-6,0),lean=9),dict(L=(-.13,.17,.23),head=(-6,8,0),lean=0),dict(L=(-.05,-.2,.36),Lr=(0,0,40),head=(27,8,0))),
'espectro':hold(dict(L=(-.08,.34,.13),lean=-4,head=(17,0,0)),dict(L=FAR,Lr=(-70,0,0),lean=9,tw=-16,head=(-6,6,0)),dict(L=(-.05,.33,.14),head=(21,0,8))),
'batedora':hold(dict(L=BROW,head=(-4,-34,0),lean=11,hip=(0,-.09,0),FL=(.04,0,.16),FR=(.04,0,-.1)),dict(L=FAR,Lr=(-65,0,0),head=(0,8,0),tw=-14),dict(head=(-4,36,0),tw=14)),
'barqueira':[(0,{}),(.2,dict(R=(.02,-.02,.42),Rr=(-24,0,12),L=(-.12,-.3,.4),lean=16,tw=12,FL=(0,0,.12))),(.42,dict(R=(.12,-.3,.08),Rr=(26,0,14),L=(-.05,-.4,.16),lean=-9,tw=-16,FL=(0,0,.12))),(.6,dict(R=(.02,-.02,.42),Rr=(-24,0,12),L=(-.12,-.3,.4),lean=16,tw=12,FL=(0,0,.12))),(.8,dict(R=(.12,-.3,.08),Rr=(24,0,12),L=(-.05,-.4,.16),lean=-8,tw=-14,FL=(0,0,.12))),(1,{})],
'sacerdote':hold(dict(R=(.1,.05,.36),L=(.2,.3,.22),Lr=(-30,0,0),lean=-9,head=(-26,0,0)),dict(R=(.06,-.05,.4),L=(.03,-.02,.44),Lr=(-60,0,0),lean=9,head=(12,0,0)),dict(R=(.1,.08,.35),L=(.22,.35,.2),Lr=(-30,0,0),lean=-11,head=(-30,0,0))),
'eremita':hold(dict(R=(.08,-.14,.36),Rr=(0,0,9),L=EAR,head=(6,-14,-14),lean=7),dict(Rr=(0,0,-8),head=(6,-16,-16)),dict(Rr=(0,0,-9)),dict(Rr=(0,0,9)),dict(Rr=(0,0,-8)),dict(Rr=(0,0,8))),
'romeira':hold(dict(L=CHEST,hip=(0,-.24,-.02),lean=24,head=(30,0,0),FR=(.01,0,-.16),FL=(.01,0,.05),R=(.05,.0,.32)),dict(head=(34,0,5)),dict(head=(28,0,-4),lean=21)),
'oleiro':hold(dict(R=(-.1,.08,.29),L=(-.1,.02,.31),head=(14,-22,-20),lean=4,tw=-8),dict(head=(12,-24,-24),tw=8),dict(head=(16,-20,-16),tw=-14)),
'faroleira':hold(dict(R=(.09,.36,.2),head=(-24,-10,0),lean=-6,L=HIP),dict(R=(-.14,.32,.26),tw=8),dict(R=(.27,.31,.17),tw=-10),dict(R=(-.12,.33,.25),tw=8),dict(R=(.27,.31,.17),tw=-10)),
'prisioneiro':[(0,{}),(.16,dict(R=(-.06,-.3,.42),L=(-.06,-.3,.42),lean=12,head=(8,0,0))),(.24,dict(R=(-.08,-.36,.2),L=(-.08,-.36,.2),lean=-7,hip=(0,-.03,-.05))),(.34,dict(R=(-.06,-.3,.42),L=(-.06,-.3,.42),lean=12)),(.42,dict(R=(-.08,-.36,.2),L=(-.08,-.36,.2),lean=-7,hip=(0,-.03,-.05))),(.6,dict(tw=26,head=(2,42,0),lean=12)),(.78,dict(tw=-22,head=(4,-40,0),lean=15)),(1,{})],
'mestre':hold(dict(L=(-.15,.05,.24),head=(10,8,0),lean=-3),dict(L=FAR,Lr=(-65,0,0),tw=-20,head=(-5,14,0),lean=6),dict(L=(-.15,-.04,.25),head=(13,-6,0))),
'aprendiz':[(0,{}),(.14,dict(L=(-.12,-.1,.5),R=(-.06,-.3,.26),lean=16,tw=-20,FL=(0,0,.16))),(.3,dict(L=(-.06,-.34,.14),R=(-.1,-.1,.5),lean=-7,tw=20,FL=(0,0,.16),hip=(0,-.04,-.07))),(.46,dict(L=(-.12,-.1,.5),R=(-.06,-.34,.14),lean=11,tw=-20,FL=(0,0,.16))),(.62,dict(L=(-.06,-.34,.14),R=(-.1,-.1,.5),lean=-8,tw=20,FL=(0,0,.16),hip=(0,-.04,-.07))),(.8,dict(L=BROW,head=(4,0,8))),(1,{})],
'peixeira':hold(dict(R=(.02,.12,.38),lean=-6,head=(4,-14,0),L=HIP),dict(L=(-.06,.11,.3),Lr=(-40,0,20),head=(-8,18,10),lean=-10),dict(L=(-.17,.11,.27),Lr=(-40,0,-20),head=(-8,18,12),lean=-10),dict(L=(-.02,.11,.3),Lr=(-40,0,20),head=(-8,18,10),lean=-10)),
'mercador':hold(dict(L=(-.08,-.18,.35),Lr=(-90,0,0),R=(-.09,-.1,.35),head=(24,4,0),lean=6),dict(L=(-.08,-.1,.35),R=(-.09,-.13,.35)),dict(L=(-.08,-.2,.35),R=(-.09,-.04,.35)),dict(L=(-.08,-.12,.35),R=(-.09,-.14,.35))),
'espirito':hold(dict(L=CHEST,R=(-.14,-.12,.21),head=(20,0,8),lean=5),dict(L=(.32,-.02,.3),R=(.32,-.04,.3),Lr=(-40,0,0),head=(-22,0,0),lean=-9),dict(L=(-.12,-.12,.24),head=(24,0,-6))),
'druida':hold(dict(hip=(0,-.25,.0),lean=36,L=(.04,-.52,.24),head=(12,8,0),FR=(.01,0,-.16),FL=(.01,0,.06),R=(.08,.04,.3)),dict(hip=(0,-.06,0),lean=-5,L=(.12,.26,.32),Lr=(-50,0,0),head=(-20,8,0),FR=(0,0,0),FL=(0,0,0)),dict(L=(.0,-.5,.28),lean=30)),
'juiza':hold(dict(R=(-.1,.07,.29),Rr=(0,0,10),head=(-3,16,0),L=(-.2,-.42,-.13)),dict(Rr=(0,0,-14),R=(.06,.1,.42),head=(-6,-8,0)),dict(Rr=(0,0,-8)),dict(Rr=(0,0,12)),dict(Rr=(0,0,-8))),
'moleiro':hold(dict(L=(-.27,-.34,.34),lean=8,head=(18,-20,0)),dict(L=(.13,-.26,.36),lean=-5,head=(4,0,0)),dict(L=(-.27,-.22,.35)),dict(L=(-.27,-.35,.34)),dict(L=(-.27,-.22,.35)),dict(L=(-.27,-.35,.34))),
'lavradora':[(0,{}),(.2,dict(L=(-.2,-.42,.17),tw=-16,lean=11,head=(14,0,0))),(.36,dict(L=(.42,-.12,.32),tw=32,lean=5,Lr=(-40,0,0),FL=(0,0,.12))),(.54,dict(L=(-.2,-.42,.17),tw=-16,lean=12,head=(14,0,0))),(.7,dict(L=(.42,-.12,.32),tw=32,lean=5,Lr=(-40,0,0),FL=(0,0,.12))),(1,{})],
'caseiro':hold(dict(L=NECK,head=(12,-12,12),lean=-3),dict(R=(-.08,-.1,.36),head=(20,8,0),L=HIP),dict(head=(14,-16,16))),
'barqueiro':hold(dict(L=(-.05,.25,.14),Lr=(0,0,-14),head=(-5,0,-5),lean=-4),dict(L=FAR,Lr=(-65,0,0),tw=-24,head=(-2,20,0),lean=6),dict(L=(.14,.34,.2),head=(-8,0,0))),
}
HANDS=[hold(dict(L=NECK,head=(9,-10,10),lean=-3),dict(L=(-.03,.22,-.05),head=(11,-14,14))), # scratches the neck
    hold(dict(L=(-.1,-.24,.33),Lr=(-70,40,0),head=(24,8,0),lean=4),dict(Lr=(-70,-40,0),head=(26,12,0)),dict(Lr=(-70,60,0))), # looks at the palm
    hold(dict(L=HIP,tw=13,roll=-3,head=(-3,-9,0),hip=(-.025,-.012,0)),dict(tw=-9,roll=3,hip=(.025,-.012,0)))] # hand on the hip
FULL=('jarro','livro','saco') # both hands on the load
BIG=('lança','cajado','sol','sinos','galhos','remo','âncora')
WORK={'aprendiz':('Mexer','Esfregar','Carregar'),'tomas':('Esfregar',),'oleiro':('Mexer',),'peixeira':('Esfregar',),'moleiro':('Carregar',),'lavradora':('Gesto',),'ferreira':('Gesto',)}
STRIKE=[(0,{}),(.3,dict(R=(.16,-.18,-.02),Rr=(82,0,0),L=(-.1,-.24,.4),tw=-34,lean=-3,hip=(0,-.07,-.1),head=(0,26,0),FR=(.03,0,-.24),FL=(.0,0,.06))),(.42,dict(R=(.17,-.17,-.07),Rr=(84,0,0),hip=(0,-.08,-.12))),(.52,dict(R=(-.06,-.12,.5),Rr=(86,0,0),L=(.1,-.34,.12),tw=30,lean=20,hip=(0,-.13,.2),head=(-10,-22,0),FL=(0,0,.36),FR=(.03,0,-.2))),(.66,dict(R=(-.06,-.13,.48),Rr=(86,0,0),tw=28,lean=19,hip=(0,-.13,.19),FL=(0,0,.36),FR=(.03,0,-.2))),(1,{})]
# conversa em laço: explica e abre a mão; põe a mão no peito e aponta; conta nos dedos e descarta. Começa e termina na mesma pose.
_f=dict(L=(.05,-.3,.3),Lr=(-45,0,0),tw=0,lean=2,head=(0,0,0),hip=(0,0,0),roll=0)
FALAS=[[(0,_f),(.12,dict(L=(.0,-.16,.36),Lr=(-60,20,0),lean=0,head=(-6,4,3))),(.2,dict(L=(.12,-.27,.4),Lr=(-75,-10,0),tw=7,lean=5,head=(7,-4,0))),(.33,dict(L=(.1,-.25,.38),Lr=(-70,0,0),tw=6)),(.46,dict(L=(.32,-.16,.24),Lr=(-55,-30,0),tw=13,lean=-2,head=(-4,-8,8),roll=2)),(.62,dict(L=(.3,-.18,.25),tw=11,head=(-2,-6,9))),(.76,dict(L=(.04,-.22,.36),Lr=(-50,15,0),tw=-4,lean=4,head=(8,2,-3),roll=-1)),(1,_f)],
    [(0,_f),(.14,dict(L=CHEST,Lr=(0,0,0),lean=-1,head=(5,0,-6),tw=-5)),(.32,dict(L=(-.14,-.17,.2),Lr=(0,0,0),lean=3,head=(10,0,-7),tw=-6)),(.46,dict(L=(.12,.0,.46),Lr=(-60,0,0),tw=-14,lean=5,head=(-5,10,0),hip=(0,0,.02))),(.6,dict(L=(.13,.02,.47),Lr=(-62,0,0),tw=-13,head=(-3,14,2))),(.78,dict(L=(.14,-.26,.34),Lr=(-50,-15,0),tw=4,lean=1,head=(3,-3,5))),(1,_f)],
    [(0,_f),(.12,dict(L=(-.08,-.1,.32),Lr=(-30,0,10),lean=4,head=(8,-6,0))),(.2,dict(L=(-.06,-.18,.34),Lr=(-30,0,10),head=(12,-6,0))),(.28,dict(L=(-.05,-.09,.33),Lr=(-35,0,5),head=(5,-3,2))),(.36,dict(L=(-.03,-.18,.35),Lr=(-35,0,5),head=(11,-2,2))),(.52,dict(L=(.34,-.1,.2),Lr=(-30,-40,0),tw=15,lean=-3,head=(-7,-12,-6),roll=3)),(.64,dict(L=(.34,-.2,.2),Lr=(-30,-30,0),tw=12,head=(-2,-10,-7))),(.8,dict(L=(.06,-.28,.32),tw=0,lean=4,head=(5,0,0))),(1,_f)]]
def gait(m):
    robe=m.outfit in ('talar','inverno','fantasma','saia','casaco')
    return dict(Walk=(.17 if robe else .22,.6,1.02 if robe else .98),Flee=(.27 if robe else .36,.36,.6))
def pose(m,name,t):
    if name=='Idle':
        f=idle(m,'',t)
        f['Tronco','rotation']=f['Tronco','rotation']@rot(1.3*sin(2*tau*t),0,0) # respira
        if m.ghost:f['Root','translation']=V((0,.075+.028*sin(tau*t-.4),0))
        return f
    f,R,P,S=posekit();w=t*tau;side=1 if m.seed%2 else -1;tool=m.prop;full=tool in FULL;chain=tool=='grilhões';slow=.55 if m.ghost or m.outfit=='guarda' else 1
    rest={s:m.pos('Dedos'+str(s))-m.pos('Ombro'+str(s)) for s in sides}
    D=dict(hip=(0,0,0),hy=0,tw=0,lean=0,roll=0,head=(0,0,0),R=(-rest[-1].x,rest[-1].y,rest[-1].z),L=tuple(rest[1]),Rr=(0,0,0),Lr=(0,0,0),FR=(0,0,0),FL=(0,0,0),cape=0,mouth=1)
    p=dict(D);lift=.075+.02*sin(w) if m.ghost else 0
    get=lambda ks:{k:track(ks,k,t,v) if any(k in d for _,d in ks) else v for k,v in D.items()}
    fill=lambda ks:[(a,{**{k:D[k] for _,o in ks for k in o},**d}) for a,d in ks]
    if name=='Gesto':p=get(fill(G[m.name]))
    elif name=='Estocada':p=get(fill(STRIKE))
    elif name=='Maos':
        ks=HANDS[m.seed%3] if not (full or chain) else hold(dict(tw=8,roll=2,hip=(.02,-.015,0),head=(16,0,0)),dict(tw=-7,roll=-2,hip=(-.02,-.015,0),head=(12,10,0)))
        p=get(fill(ks))
    elif name=='Olhar':
        a=motion(t,(0,0),(.2,1),(.4,1),(.62,-1),(.8,-1),(1,0))*side
        p.update(head=(-4*abs(a)+2*sin(2*w),36*a,3*a),tw=11*a,hy=4*a,roll=1.6*a,hip=(-.018*a,-.006*abs(a),0))
    elif name in('Walk','Flee'):
        amp,duty,_=gait(m)[name];run=name=='Flee';c=cos(w)
        if m.ghost:
            p.update(lean=20 if run else 8,head=(-9 if run else -3,3*c,0),tw=3*c,FL=(0,.02,-.1),FR=(0,.02,-.17),cape=-15);lift+=.03
        else:
            up=(.2 if run else .085);p.update(FL=stepping(t,duty,amp,up),FR=stepping(t+.5,duty,amp,up))
            p.update(hip=(.016*sin(w),-.02-.018*cos(2*w)*(-1 if run else 1)-(.05 if run else 0),0),hy=-7*c,tw=8*c,lean=17 if run else 4,roll=1.5*sin(w),head=(-9 if run else -2,-3*c,0),cape=-32+7*sin(2*w) if run else -9+4*sin(2*w))
        sw=.13 if run else .11;x,y,z=D['L'];rx,ry,rz=D['R']
        if not(full or chain):p['L']=(x,y+(.2 if run else .02),z*.4-sw*c+(.12 if run else 0))
        if run and not(full or chain) and not m.ghost and m.seed%2:p['L']=(.06,.3+.03*sin(2*w),.12-.04*c)
        if m.pos('Dedos-1').y>.85 and not chain: # a tool in the hand goes along, upright
            p['R']=(rx,ry+(.06 if tool in BIG else .02)+.015*sin(2*w),rz+.05*c);p['Rr']=((13 if run else 4)*c,0,0)
        elif not chain:p['R']=(rx,ry+(.2 if run else .02),rz*.4+sw*c+(.12 if run else 0))
    elif name=='Talk':
        p.update({k:v for k,v in get(fill(FALAS[m.seed%3])).items() if k in('L','Lr','tw','lean','head','hip','roll')} if not(full or chain) else {})
        x,y,z=p['head'];p.update(lean=p['lean']+1.4*sin(w-.6),tw=p['tw']*slow+2*sin(w+.5),head=(x+2.5*sin(4*w),y+4*sin(w-.8),z+2*sin(2*w)))
        p['hip']=(p['hip'][0]+.014*sin(w),p['hip'][1]-.004*abs(sin(w)),p['hip'][2])
        p['mouth']=1+5.5*max(0,sin(7*w))*(.6+.4*sin(3*w))
        if full or chain:p.update(tw=6*sin(w+.5)*slow,lean=3+3*sin(w-.6),head=(6*sin(2*w),9*sin(w-.8),5*sin(w)))
    elif name=='Greet':
        formal=m.outfit in('guarda',) ;bow=m.ghost or full or chain or m.outfit in('talar','inverno')
        if bow:p=get(fill([(0,{}),(.32,dict(lean=21,head=(17,0,0),hip=(0,-.02,-.05),**({} if full or chain else dict(L=CHEST)))),(.62,dict(lean=22,head=(18,0,0),hip=(0,-.02,-.05),**({} if full or chain else dict(L=CHEST)))),(1,{})]))
        elif formal:p=get(fill([(0,{}),(.25,dict(L=CHEST,lean=-2,head=(-5,0,0))),(.45,dict(L=CHEST,lean=5,head=(11,0,0))),(.75,dict(L=CHEST,head=(-3,0,0))),(1,{})]))
        else:
            wave=[(.22+.1*i,dict(L=(.19,.27,.15),Lr=(-14,0,(-1)**i*26),lean=-2,head=(-6,0,7),roll=-2,mouth=4)) for i in range(6)]
            p=get(fill([(0,{})]+wave+[(1,{})]))
    elif name=='Hide': # crouched, trembling, arms over the head
        q=sin(9*w)*.004;p.update(hip=(q,-.39,-.05),lean=37+sin(2*w),head=(23,9*sin(w),0),FL=(.03,0,.13),FR=(.03,0,-.13),cape=12)
        if not(full or chain):p['L']=(-.09+q,.22,.13)
        if not(full or chain or tool in BIG):p['R']=(-.09-q,.2,.16)
        if m.outfit in('talar','inverno','saia','casaco'):p.update(hip=(q,-.2,-.05),lean=44+sin(2*w),FL=(.01,0,.06),FR=(.01,0,-.06)) # a long skirt does not fold
        if m.ghost:p.update(hip=(0,-.02,0),lean=17,FL=(0,0,0),FR=(0,0,0))
    elif name=='Mexer': # stirs a pot in front
        x,z=.09*sin(w),.08*cos(w);p.update(lean=19,head=(15,4*sin(w),0),tw=4*sin(w),L=(-.13+x,-.33,.36+z),R=(-.1-x,-.27,.36+z),Rr=(8*cos(w),0,8*sin(w)),FL=(.02,0,.07))
    elif name=='Esfregar':
        c=cos(2*w);p.update(lean=33+4*c,hip=(0,-.13,-.07),head=(6,8*sin(w),0),tw=9*c,L=(-.12,-.4,.33+.1*c),Lr=(-50,0,0),R=(.06,-.36,.3-.04*c),FL=(.03,0,.17),FR=(.03,0,-.1))
    elif name=='Carregar': # bends, lifts the load to the chest, puts it down
        lo=dict(lean=46,hip=(0,-.3,-.08),L=(-.08,-.46,.36),R=(-.08,-.46,.36),head=(-12,0,0),FL=(.04,0,.09),FR=(.04,0,-.05));hi=dict(lean=-7,L=(-.1,-.27,.33),R=(-.1,-.27,.33),head=(2,0,0),FL=(.04,0,.09),FR=(.04,0,-.05))
        p=get(fill([(0,{}),(.2,lo),(.42,hi),(.52,dict(hi,tw=22)),(.62,dict(hi,tw=-12)),(.82,lo),(1,{})]))
    hq=rot(0,p['hy'],0);P('Quadril',*p['hip']);f['Quadril','rotation']=hq
    if lift:P('Root',0,lift,0)
    cq=rot(0,p['tw'],0)@rot(p['lean']+1.2*sin(w-.3),0,p['roll']);f['Tronco','rotation']=cq
    x,y,z=p['head'];f['Rosto','rotation']=(rot(0,p['tw'],0)@rot(p['lean']*.6,0,p['roll'])).inverted()@rot(x+p['lean']*.1,y*.75+p['tw']*.3,z)
    R('Manto',min(8,-p['lean']*.45+p['cape']),0,0)
    if p['mouth']>1.05:S('Boca',1-.05*(p['mouth']-1),p['mouth'],1)
    if not m.ghost:
        k=motion((t+.113*m.seed)%1,(0,0),(.241,0),(.262,1),(.285,1),(.32,0),(1,0));S('Olhos',1,1-.958*k,1);P('Olhos',0,-.004*k,0)
    bp=m.pos('Quadril')+V(p['hip']);chest=bp+hq@(m.pos('Tronco')-m.pos('Quadril'));wq=hq@cq
    for key,s in (('R',-1),('L',1)):
        k=str(s);a,e,h=(m.pos(n+k) for n in ('Ombro','Pulso','Dedos'));v=p[key]
        goal=chest+wq@(a+V((v[0]*s,v[1],v[2]))-m.pos('Tronco'))
        tr=p[key+'r'];spin=rot(tr[0],tr[1]*s,tr[2]*s)
        grip=s<0 and h.y>.85 and not chain
        ik(chest,wq,m.pos('Tronco'),a,e,h,goal,wq@V((s*.6,-.62,-.5)),f,('Ombro'+k,'Pulso'+k,'Dedos'+k),spin)
        if not grip:f['Dedos'+k,'rotation']=spin
        hip,kn,ft=(m.pos(n+k) for n in ('Perna','Canela','Sola'));d=V(p['F'+key]);d.x*=s
        fq=rot(clamp(d.y*4)*30+(12 if d.z<-.12 and name in('Walk','Flee') else 0),0,0) if not m.ghost else rot(28,0,0)
        ik(bp,hq,m.pos('Quadril'),hip,kn,ft,ft+d,hq@V((0,0,1)),f,('Perna'+k,'Canela'+k,'Sola'+k),fq)
    return f
def body(m,height):
    """model, clips and the speed (m/s) at which the feet do not slide."""
    ga=gait(m);clips=dict(Idle=4.2+.19*(m.seed%8),Olhar=4.4,Maos=3.2,Gesto=3.4,Talk=3.6,Greet=2,Hide=1.6,Walk=ga['Walk'][2],Flee=ga['Flee'][2])
    for w in WORK.get(m.name,()):
        clips.setdefault(w,{'Mexer':1.6,'Esfregar':1.8,'Carregar':3.6}.get(w,3.4))
    if m.prop=='lança':clips['Estocada']=1.1
    data=m.export('npcs',height,clips,pose)
    data['animations']=dict(idle='Idle',look='Olhar',hands='Maos',gesture='Gesto',talk='Talk',greet='Greet',hide='Hide',walk='Walk',flee='Flee')
    if m.prop=='lança':data['animations']['strike']='Estocada'
    k=height/1.8
    data['gait']={r:round(2*ga[c][0]/(ga[c][1]*ga[c][2])*k,2) for r,c in (('walk','Walk'),('flee','Flee'))}
    if m.name in WORK:data['work']=list(WORK[m.name])
    return data
