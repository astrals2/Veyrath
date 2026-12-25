"""Dragões: placas sobre fendas de brasa, asas rasgadas de quatro dedos. Metros, +Z à frente, +X à esquerda."""
from vigilia import *
import random
from golpes import passa,stepping
X,Y,Z=V((1,0,0)),V((0,1,0)),V((0,0,1))
SIDES=(('E',1),('D',-1))
# stations of the spine, tail to head: bone, y, z, half width, half height
def spine(k):
    st=[]
    for i in range(10):
        r=i/9;r1=1-r
        st.append((f'Cauda{9-i}',.62+.3*r1**3+1.12*r**2.2,-6.1+4.55*r,(.035+.42*r**1.5)*k['corpo'],(.035+.45*r**1.5)*k['corpo']))
    st+=[('Quadril',1.8,-.95,.6*k['corpo'],.64*k['corpo']),('Peito',1.93,.4,.74*k['corpo'],.84*k['corpo'])]
    st+=[(f'Pesc{i}',y,z,w*k['pescoco'],h*k['pescoco']) for i,(y,z,w,h) in enumerate([(2.24,1.13,.5,.58),(2.72,1.6,.37,.43),(3.24,1.82,.31,.36),(3.7,2.04,.28,.31)])]
    st.append(('Crânio',3.95,2.42,.25*k['pescoco'],.25*k['pescoco']))
    return st
ELDER=dict(corpo=1,pescoco=1,cabeca=1,asa=1,chifre=1,fendas=26,rasgo=.34,colunas=9,espinho=1,
    base='32111b',pele='571a26',placa='6e1624',aresta='c23a2c',ventre='4a3540',ventreLuz='8d6a63',osso='d8b48c',ossoBase='2a1a24',couro='4c1022',couroLuz='a5301f',fenda='!ff5a14',olho='!5fc0ff')
YOUNG=dict(corpo=.76,pescoco=.78,cabeca=.86,asa=1.08,chifre=.62,fendas=13,rasgo=.12,colunas=7,espinho=.7,
    base='33201c',pele='6b3a22',placa='8c4320',aresta='e28a3c',ventre='7a5a4a',ventreLuz='c9a077',osso='ead0a4',ossoBase='3a2420',couro='6b2a1c',couroLuz='d0672c',fenda='!ff8a24',olho='!5fc0ff')
def cat(a,b,c,d,t):return ((b*2)+(c-a)*t+(a*2-b*5+c*4-d)*t*t+(b*3-a-c*3+d)*t**3)*.5
# directions of humerus, forearm, four fingers and the normal of the skin, left wing, chest space
WINGS=dict(
    aberta=[(.8,.32,-.35),(.86,.2,.46),(1,.05,-.08),(.84,0,-.55),(.48,-.03,-.88),(.1,-.05,-1),(0,1,0)],
    dobrada=[(.3,.66,-.68),(.2,.86,.46),(.26,-.12,-.95),(.2,-.34,-.92),(.16,-.55,-.82),(.12,-.76,-.64),(1,.15,.1)],
    ameaca=[(.55,.76,-.35),(.62,.77,.15),(.82,.5,-.25),(.95,.05,-.32),(.78,-.4,-.48),(.42,-.68,-.6),(-.1,.45,-.9)],
    alta=[(.55,.82,-.2),(.55,.78,.3),(.6,.78,-.12),(.58,.6,-.55),(.4,.32,-.86),(.1,.08,-1),(-.75,.65,0)],
    baixa=[(.82,-.1,-.35),(.86,-.36,.36),(.86,-.5,-.1),(.72,-.45,-.52),(.44,-.32,-.84),(.1,-.12,-1),(.45,.9,0)],
    flecha=[(.5,.26,-.83),(.78,.05,.35),(.46,-.02,-.88),(.36,-.06,-.93),(.26,-.1,-.96),(.12,-.14,-.98),(.1,1,0)],
    caida=[(.75,.3,-.6),(.85,-.45,.25),(.7,-.4,-.6),(.55,-.35,-.76),(.36,-.3,-.88),(.12,-.25,-.96),(.35,.93,.1)])
SEG=[1.15,1.5,3.1,2.75,2.35,1.9]
def basis(d,n):
    d=V(d).normalized();n=V(n);n=(n-d*n.dot(d)).normalized()
    return Matrix((d,n,d.cross(n))).transposed()
def dragon(m,k):
    m.k=k;m.free={'Fly','Glide','Takeoff','Land','Mergulho'};R=random.Random(7)
    st=spine(k);m.st=st;n=len(st);C=[V((0,s[1],s[2])) for s in st]
    m.bone('Peito',C[11]);m.bone('Quadril',C[10],'Peito')
    for i in range(10):m.bone(f'Cauda{i}',C[9-i],f'Cauda{i-1}' if i else 'Quadril')
    for i in range(4):m.bone(f'Pesc{i}',C[12+i],f'Pesc{i-1}' if i else 'Peito')
    H=m.bone('Crânio',C[16],'Pesc3')
    def at(u):
        u=min(n-1.001,max(0,u));i=int(u);t=u-i;q=[min(n-1,max(0,i+j)) for j in (-1,0,1,2)]
        c=cat(*[C[j] for j in q],t);w=cat(*[V((st[j][3],st[j][4],0)) for j in q],t);return c,w.x,w.y
    def surf(u,a,off=0):
        c,w,h=at(u);tg=(at(u+.04)[0]-at(u-.04)[0]).normalized();up=tg.cross(X).normalized()
        flat=1-.1*max(0,-cos(a))
        return c+X*sin(a)*(w+off)+up*cos(a)*(h*flat+off)
    def near(p):
        best=(9e9,0,0)
        for i in range(n-1):
            e=C[i+1]-C[i];q=V((0,p[1],p[2]))-C[i];t=clamp(q.dot(e)/e.dot(e));d=(q-e*t).length
            if d<best[0]:best=(d,i,t)
        return st[best[1]][0],st[best[1]+1][0],best[2]
    # hide
    rows=[];tone=[]
    N=22;L=78
    for i in range(L+1):
        u=(n-1.02)*i/L;rows.append([surf(u,tau*j/N) for j in range(N)])
        for j in range(N):
            c=cos(tau*j/N);tone.append(mix(col(k['base']),col(k['ventre']),ease((-c-.2)*2)))
    m.mesh(near,k['base'],*loft(rows,True),tone)
    # overlapping plates: ridge down the middle, tips lifted towards the tail
    def plate(b,f,length,width,lift,tones,ridge=.035,vein=0):
        out=[(length*.55,0,.0),(length*.3,width*.72,.012),(-length*.2,width,.018),(-length*.72,width*.45,lift*.7),(-length,0,lift),(-length*.72,-width*.45,lift*.7),(-length*.2,-width,.018),(length*.3,-width*.72,.012)]
        v=[f(x,y,o) for x,y,o in out]+[f(length*.2,0,ridge+lift*.2),f(-length*.55,0,ridge+lift)]
        F=[(0,1,8),(1,2,8),(2,3,9),(2,9,8),(3,4,9),(4,5,9),(5,6,9),(6,8,9),(6,7,8),(7,0,8)]
        a,p,e=tones
        if vein:
            e0=[(2,1.0,.0),(3,1.14,.05),(4,1.17,.0),(5,1.14,.05),(6,1.0,.0)];vv=[];ff=[]
            for q,(i,g,_) in enumerate(e0):
                x,y,o=out[i];vv+=[f(x*.86,y*.86,o*.3+.012),f(x*(1.05+vein*.3)-length*.1*vein,y*(1.05+vein*.2),o*.45+.02)]
                if q:z=q*2;ff+=[(z-2,z-1,z+1),(z-2,z+1,z)]
            m.mesh(b,k['fenda'],vv,ff)
        m.mesh(b,a,v,F,[col(a),col(p),mix(col(p),col(e),.35),col(e),col(e)*1.1,col(e),mix(col(p),col(e),.35),col(p),col(p),mix(col(p),col(e),.55)],True)
    def veins(u,a):
        # two families of wandering lines; strongest over breast and shoulders
        d=min(abs(sin(u*1.15+1.7*sin(a*1.9+u*.4))),abs(sin(a*2.1+1.3*sin(u*1.7)+.8)))
        w=(.2+.16*math.exp(-((u-12)/2.2)**2))*(1 if k['corpo']==1 else .62)*clamp((u-3.5)/2)
        return clamp((w-d)/w*1.6) if d<w else 0
    u=2.2;row=0
    while u<15.55:
        c,w,h=at(u);step=.36 if u<10 else .27 if u<12 else .31
        cols=k['colunas']+(2 if 9.5<u<12.5 else 0);span=radians(112 if u>8 else 96)
        for j in range(cols):
            a=span*(2*(j+.5*(row%2))/(cols-1)-1)
            if abs(a)>span:continue
            fade=1-.35*abs(a)/span;da=span/(cols-1)*1.02
            wob=R.uniform(.86,1.12);tn=R.uniform(.75,1.15)
            tones=[k['base'],k['placa'],k['aresta']]
            if tn<.86:tones[2]=k['placa']
            plate(near,lambda x,y,o,u=u,a=a:surf(u+x,a+y,o+.012),step*.86*wob,da*wob,(.05+.1*h)*fade,tones,.02+.05*h,veins(u,a))
        u+=step*.72;row+=1
    # belly scutes
    u=5
    while u<15.5:
        step=.3
        v=[];F=[];sh=[]
        for i,(du,o) in enumerate([(step*.6,.005),(0,.05),(-step*.45,.065),(-step*.55,.0)]):
            for j in range(9):
                a=pi+radians(50)*(j/4-1);v.append(surf(u+du,a,o*(1-.55*abs(j/4-1)**2)));sh.append(col([k['ventre'],k['ventre'],k['ventreLuz'],k['base']][i]))
                if i and j:x=i*9+j;F+=[(x-10,x-9,x),(x-10,x,x-1)]
        m.mesh(near,k['ventre'],v,F,sh);u+=step*.95
    # cracks full of ember on flanks, throat and breast
    def crack(f,b,a0,d,size,steps,w):
        p=[a0]
        for i in range(steps):
            d+=R.uniform(-.95,.95);p.append((p[-1][0]+cos(d)*size,p[-1][1]+sin(d)*size*1.15));d*=.7
        v=[];F=[]
        for i,(u,a) in enumerate(p):
            q=p[min(i+1,steps)];r=p[max(0,i-1)];t=V((q[0]-r[0],q[1]-r[1],0)).normalized();ww=w*(sin(pi*(i+.35)/(steps+.7))**.7)*R.uniform(.6,1.25)
            for s in (-1,1):v.append(f(u-t.y*ww*s,a+t.x*ww*s,.016))
            if i:x=i*2;F+=[(x-2,x-1,x+1),(x-2,x+1,x)]
        m.mesh(b,k['fenda'],v,F)
        return p
    for i in range(k['fendas']):
        s=1 if i%2 else -1;u=R.uniform(6.8,14.6) if i%3 else R.uniform(10.4,12.6);a=s*R.uniform(1.65,2.35)
        size=.12 if u>12.5 else .16
        p=crack(surf,near,(u,a),R.choice((0,pi))+R.uniform(-.5,.5),size,7,.075)
        for j in (2,4):crack(surf,near,p[j],R.uniform(0,tau),size*.7,3,.045)
    for i in range(11):# gaps between the plates of neck and back burn too
        u=9+i*.55;crack(surf,near,(u,R.uniform(-.9,.9)),R.uniform(0,tau),.17,6,.035)
    # crest
    u=1.2
    while u<15.4:
        c,w,h=at(u);big=(.16+.36*math.exp(-((u-12.4)/1.6)**2)+.24*math.exp(-((u-15)/1.0)**2)+.12*(u>4))*k['espinho']
        p=surf(u,0,-.03);q=surf(u,0,big*.6)+(at(u-.3)[0]-c).normalized()*big*.25;r=surf(u,0,big)+(at(u-.3)[0]-c).normalized()*big*.9
        m.path(near,k['ossoBase'],[p,q,r],[(.045+.03*big,.09+.16*big),(.03+.02*big,.07+.1*big),(.002,.003)],6,X,True,[k['base'],k['placa'],k['aresta']]);u+=.27+.25*(u<8)
    # tail blade
    tip=C[0]
    for s in (-1,1):
        m.path('Cauda9',k['osso'],[tip+V((0,0,.35)),tip+V((s*.22,.05,.05)),tip+V((s*.34,.12,-.45)),tip+V((s*.12,.2,-.95))],[(.05,.05),(.13,.035),(.09,.02),(.002,.002)],7,X,True,[k['ossoBase'],k['placa'],k['aresta'],k['osso']])
    m.path('Cauda9',k['osso'],[tip+V((0,0,.2)),tip+V((0,.05,-.5)),tip+V((0,.2,-1.25))],[.06,.07,.002],7,None,True,[k['ossoBase'],k['aresta'],k['osso']])
    head(m,k,C[16],R);limbs(m,k,plate,crack,R)
    for s,x in SIDES:wing(m,k,s,x,R)
def head(m,k,o,R):
    H='Crânio';q=k['cabeca'];J=m.bone('Mandibula',o+V((0,-.1,.12))*q,H)
    P=lambda x,y,z:o+V((x,y,z))*q
    b,p,e=k['base'],k['placa'],k['aresta'];horn,h0=k['osso'],k['ossoBase']
    r=lambda a:[tuple(c*q for c in w) if isinstance(w,tuple) else w*q for w in a]
    # wedge skull and snout with a bridge
    m.path(H,p,[P(0,-.02,-.32),P(0,.06,-.08),P(0,.09,.2),P(0,.05,.48),P(0,.0,.8),P(0,-.03,1.08),P(0,-.06,1.2)],r([(.2,.22),(.33,.29),(.34,.26),(.25,.2),(.19,.145),(.165,.115),(.07,.05)]),14,X,dye=[b,p,p,p,p,b,b])
    m.path(H,p,[P(0,.3,-.12),P(0,.31,.22),P(0,.21,.5),P(0,.135,.82),P(0,.12,1.1)],r([(.14,.05),(.15,.07),(.085,.06),(.06,.05),(.02,.015)]),6,X,True,[p,e,e,p,p])
    for i in range(4):m.path(H,horn,[P(0,.19-.035*i,.55+.16*i),P(0,.29-.04*i,.52+.16*i),P(0,.36-.05*i,.43+.16*i)],r([(.03,.05),(.02,.035),(.001,.001)]),5,X,True,[h0,p,e])
    # jaw, throat full of light
    m.path(J,p,[P(0,-.17,-.06),P(0,-.22,.2),P(0,-.21,.55),P(0,-.18,.9),P(0,-.15,1.1)],r([(.26,.1),(.245,.085),(.17,.065),(.13,.055),(.05,.03)]),12,X,dye=[b,k['ventre'],k['ventre'],b,b])
    m.path(J,k['fenda'],[P(0,-.125,-.02),P(0,-.15,.25),P(0,-.155,.6),P(0,-.135,.88)],r([(.17,.025),(.16,.02),(.1,.018),(.05,.01)]),8,X)
    m.path(H,'!ffb04a',[P(0,-.1,-.12),P(0,-.09,.12),P(0,-.1,.34)],r([(.15,.07),(.14,.05),(.05,.02)]),8,X)
    for s in (1,-1):
        for i in range(9):
            z=.24+.1*i;w=.235-.0165*i-(.03 if i>6 else 0);L=.17 if i in (2,6,7) else .095
            m.path(H,'f0dcb4',[P(s*w,-.07,z),P(s*w*1.02,-.07-L*.6,z+.012),P(s*w*.95,-.07-L,z-.01)],r([.026,.016,.001]),5)
            if i<8:m.path(J,'f0dcb4',[P(s*w*.8,-.15,z+.03),P(s*w*.88,-.15+L*.55,z+.04),P(s*w*.86,-.15+L*.9,z+.03)],r([.021,.013,.001]),5)
        # brow ridge over a burning eye
        m.path(H,e,[P(s*.13,.2,.62),P(s*.25,.24,.4),P(s*.36,.27,.14),P(s*.45,.38,-.16),P(s*.47,.5,-.4)],r([(.03,.03),(.07,.055),(.1,.07),(.07,.05),(.002,.002)]),6,Y,True,[p,e,p,e,horn])
        m.o(H,ink,P(s*.265,.125,.3),(.05*q,.075*q,.125*q),10,6,(0,s*-14,s*-10))
        m.o(H,k['olho'],P(s*.292,.13,.315),(.035*q,.047*q,.098*q),10,6,(-9,s*-14,s*-10))
        m.o(H,ink,P(s*.322,.132,.33),(.008*q,.044*q,.016*q),6,4)
        m.path(H,k['fenda'],[P(s*.12,.05,1.075),P(s*.15,.065,1.04),P(s*.15,.05,.98)],r([.006,.02,.004]),5)
        m.path(H,p,[P(s*.08,.06,.94),P(s*.14,.12,1.0),P(s*.13,.14,1.1)],r([.05,.045,.004]),6,None,True,[p,e,e])
        # cheek plates and jaw spikes swept back
        for i,(y,z,l) in enumerate([(.04,.02,.5),(-.08,.02,.6),(-.19,.06,.42)]):
            hb=H if i<2 else J
            m.path(hb,p,[P(s*.26,y,z+.2),P(s*.36,y,z),P(s*(.44+.03*i),y-.03,z-l*.5),P(s*(.43+.05*i),y+.02-.1*i,z-l)],r([(.03,.09),(.05,.11),(.03,.07),(.002,.002)]),6,X,True,[b,p,e,horn])
        # crown: great horns with a double bend, two smaller pairs
        g=k['chifre']
        def horn_(pts,w,n=9):
            m.path(H,horn,[P(s*x,y,z) for x,y,z in pts],[a*q for a in w],n,None,True,[h0,h0,p,horn,'f3dcb0'][:len(pts)] if len(pts)<=5 else [h0,b,h0,p,horn,'f3dcb0'])
        horn_([(.18,.22,-.08),(.27,.42,-.3),(.36,.55,-.66*g-.05),(.43,.6+.05*g,-.75-.35*g),(.44,.76+.15*g,-.85-.66*g),(.36,1.0+.2*g,-.9-.85*g)],[.13,.12,.095,.07,.04,.002])
        for i in range(6 if g>.8 else 0):
            t=i/6;m.o(H,h0,P(s*(.25+.17*t),.38+.24*t,-.24-.8*t),(.125*q*(1-.55*t),.125*q*(1-.55*t),.022*q),9,3,(-35+30*t,s*-12,0),True)
        horn_([(.27,.16,-.1),(.42,.2,-.32),(.53,.2,-.3-.36*g),(.56,.27,-.4-.62*g)],[.075,.06,.038,.002],7)
        if g>.8:horn_([(.09,.29,-.02),(.12,.46,-.12),(.13,.62,-.32),(.1,.7,-.58)],[.06,.05,.03,.002],7)
def limbs(m,k,plate,crack,R):
    c=k['corpo'];thin=.72 if c<1 else 1
    for s,x in SIDES:
        for front in (True,False):
            key=('F' if front else 'T')+s;w=.6*c if front else .56*c
            j=[V((x*w,1.72,.62)),V((x*(w+.14),1.08,.24)),V((x*(w+.1),.4,.64))] if front else [V((x*w,1.72,-1.02)),V((x*(w+.2),1.05,-.5)),V((x*(w+.14),.52,-1.22))]
            a=m.bone('Coxa'+key,j[0],'Peito' if front else 'Quadril');b=m.bone('Canela'+key,j[1],a);f=m.bone('Garra'+key,j[2],b)
            toe=V((j[2].x,.07,j[2].z+(.16 if front else .3)))
            def skin(p,j=j,a=a,b=b,f=f):
                y=p.y
                if y>j[1].y:return (b,a,ease((y-j[1].y+.16)/.32))
                if y>j[2].y+.18:return (b,a,ease((y-j[1].y+.16)/.32))
                return (f,b,ease((y-j[2].y+.1)/.24))
            T=(lambda *q:[tuple(v*thin for v in r) for r in q])
            top=j[0]+V((-x*.16,.28,0))
            if front:pts=[top,j[0],j[0].lerp(j[1],.5)+V((x*.04,0,.02)),j[1],j[1].lerp(j[2],.4)+V((0,0,-.02)),j[2],toe];rr=T((.2,.3),(.27,.36),(.22,.29),(.17,.2),(.165,.185),(.12,.13),(.15,.12))
            else:pts=[top,j[0],j[0].lerp(j[1],.5)+V((x*.05,0,-.06)),j[1],j[1].lerp(j[2],.45),j[2],j[2].lerp(toe,.5),toe];rr=T((.2,.36),(.31,.47),(.29,.38),(.19,.22),(.13,.17),(.105,.12),(.1,.1),(.14,.11))
            m.path(skin,k['base'],pts,rr,13,X,dye=[k['pele'],k['pele'],k['pele'],k['placa'],k['pele'],k['pele'],k['base'],k['base']][:len(pts)])
            # guards: shield plates on the outside of each segment
            def side(p0,p1,r0,r1):
                d=(p1-p0);L=d.length;t=d/L;out=V((x,0,0));out=(out-t*out.dot(t)).normalized();n2=t.cross(out)
                def g(u,an,o):
                    q=clamp(u/L);rr=r0+(r1-r0)*q
                    return p0+t*u+(out*cos(an)*rr[0]+n2*sin(an)*rr[1])+(out*cos(an)+n2*sin(an))*o
                return g,L
            for (p0,p1,r0,r1,cnt,b0) in ((j[0]+Y*.14,j[1],V((.3,.42,0))*thin,V((.19,.22,0))*thin,4,skin),(j[1],j[2],V((.18,.21,0))*thin,V((.125,.135,0))*thin,4,skin)):
                g,L=side(p0,p1,r0,r1)
                for i in range(cnt):
                    for an in (-.95,0,.95) if i<2 or c==1 else (0,):
                        u=L*(i+.35)/cnt;tn=[k['base'],k['placa'],k['aresta']]
                        plate(b0,lambda a1,y,o,u=u,an=an,g=g:g(u-a1,an+y,o+.01),L*.27,.62 if an==0 else .5,.07*thin,tn,.05*thin)
                for i in range(2 if c==1 else 1):crack(lambda a1,y,o,g=g:g(a1,y,o+.004),b0,(L*R.uniform(.2,.4),R.uniform(1.3,1.9)*R.choice((-1,1))),R.uniform(-.4,.4),.13,5,.05)
            spur=j[1] if front else j[2]
            m.path(b if front else f,k['osso'],[spur+V((0,.02,-.1)),spur+V((x*.02,.1,-.3))*1,spur+V((x*.03,.24,-.5*thin))],[.07*thin,.05*thin,.002],6,None,True,[k['ossoBase'],k['placa'],k['osso']])
            for i,an in enumerate((-32,0,32)):
                d=rot(0,an+x*6,0)@Z;p0=toe+V((0,.02,-.02))
                m.path(f,k['base'],[p0,p0+d*.16+Y*.05,p0+d*.32+Y*.0,p0+d*.4-Y*.02],[.085*thin,.085*thin,.065*thin,.04*thin],7,Y,dye=[k['base'],k['placa'],k['placa'],k['ossoBase']])
                m.path(f,k['osso'],[p0+d*.36+Y*.03,p0+d*.5+Y*.045,p0+d*.61-Y*.02,p0+d*.645-Y*.085],[.05*thin,.045*thin,.024*thin,.001],7,None,True,[k['ossoBase'],k['ossoBase'],k['osso'],'fff0cc'])
            m.path(f,k['osso'],[toe+V((0,.03,-.08)),toe+V((0,.05,-.22)),toe+V((0,-.06,-.32))],[.06*thin,.04*thin,.001],6,None,True,[k['base'],k['ossoBase'],k['osso']])
def wing(m,k,s,x,R):
    g=k['asa'];D=[V((a*x,b,c)).normalized() for a,b,c in WINGS['aberta'][:6]];c=k['corpo']
    o=V((x*.42*c,1.93+.52*c,.5));el=o+D[0]*SEG[0]*g;wr=el+D[1]*SEG[1]*g
    A=[m.bone('Asa'+s+'1',o,'Peito')];A.append(m.bone('Asa'+s+'2',el,A[0]));A.append(m.bone('Asa'+s+'3',wr,A[1]))
    F_=F=[m.bone(f'Dedo{s}{i}',wr,A[2]) for i in range(1,5)]
    tips=[wr+D[2+i]*SEG[2+i]*g for i in range(4)];m.bone('Ponta'+s,tips[0],F[0])
    hip=V((x*.44*c,1.93+.18*c,-1.0));sh=V((x*.42*c,1.93+.42*c,.25))
    # arm
    def arm(p):
        a=(p-el).dot(D[1]);return (A[0],A[1],ease((a+.15)/.3))
    m.path(arm,k['placa'],[o-D[0]*.25,o+D[0]*.25,o.lerp(el,.6),el,el.lerp(wr,.45),wr],[(.2*g,.2),(.19*g,.17),(.13*g,.12),(.12,.12),(.1*g,.09),(.1,.1)],10,Y,dye=[k['base'],k['placa'],k['placa'],k['aresta'],k['placa'],k['aresta']])
    for i in range(5):
        p=o.lerp(el,.2+.17*i);m.path(A[0],k['placa'],[p+Y*.06,p+Y*.17+V((0,0,-.05)),p+Y*.2+D[0]*-.2],[(.1,.09),(.07,.05),(.002,.002)],6,X,True,[k['base'],k['placa'],k['aresta']])
    m.path(A[2],k['osso'],[wr,wr+V((x*.06,.14,.2)),wr+V((x*.12,.18,.42)),wr+V((x*.16,.06,.58))],[.08,.06,.035,.001],7,None,True,[k['ossoBase'],k['ossoBase'],k['osso'],'fff0cc'])
    m.path(A[1],k['osso'],[el,el+V((0,.08,-.16)),el+V((0,.2,-.4))],[.08,.05,.001],6,None,True,[k['ossoBase'],k['placa'],k['osso']])
    def sag(i,t):return wr.lerp(tips[i],t)+Y*(.16*sin(pi*t)*g)
    for i in range(4):
        w=.075-.009*i
        m.path(F[i],k['placa'],[sag(i,t/6) for t in range(7)],[w*g*(1-.8*t/6)+.004 for t in range(7)],7,Y,dye=[k['aresta'],k['placa'],k['placa'],k['base'],k['ossoBase'],k['ossoBase'],k['osso']])
        d=(tips[i]-sag(i,.93)).normalized();m.path(F[i],k['osso'],[tips[i]-d*.05,tips[i]+d*.12,tips[i]+d*.26-Y*.05],[.028,.022,.001],5)
    # torn skin: rows go from the wrist to a ragged hem
    nt,nr=12,10
    def skinpanel(ray0,ray1,weights,rag,holes,seed):
        r=random.Random(seed);pts=[];sh=[];wt={};F=[]
        hem=[]
        for j in range(nr+1):
            q=j/nr;h=1-.27*sin(pi*q)**.8
            if 0<j<nr:h-=rag*r.random()**1.6
            hem.append(max(.35,h))
        for i in range(nt+1):
            for j in range(nr+1):
                t=i/nt*hem[j];q=j/nr;a=ray0(t).lerp(ray1(t),q)+Y*(-.13*sin(pi*q)*t*g)
                pts.append(a);wt[tuple(round(v,6) for v in a)]=weights(t,q)
                vein=.75+.25*abs(sin(q*pi*3+t*2));glow=ease((t-.5)*2)
                sh.append(mix(col(k['couro']),col(k['couroLuz']),clamp(.15+.75*sin(pi*q)**.7*(.35+.65*t)))*vein*(1-.45*(i==nt)))
        dead=set()
        for h in range(holes):
            ci,cj=r.randint(5,nt-2),r.randint(2,nr-2)
            dead|={(ci,cj),(ci+1,cj),(ci+1,cj+(1 if r.random()>.5 else -1))}
            if r.random()>.4:dead|={(q,cj) for q in range(ci,nt+1)}
        for i in range(1,nt+1):
            for j in range(1,nr+1):
                if (i,j) in dead:continue
                y=i*(nr+1)+j;F+=[(y-nr-2,y-nr-1,y),(y-nr-2,y,y-1)]
        m.mesh(lambda p:wt[tuple(round(v,6) for v in p)],k['couro'],pts,F,sh)
    rag=k['rasgo'];hl=2 if rag>.2 else 0
    for i in range(3):
        skinpanel(lambda t,i=i:sag(i,t),lambda t,i=i:sag(i+1,t),lambda t,q,i=i:[(F_[i],1-q),(F_[i+1],q)],rag,hl if i else 1*(rag>.2),i*7+3+(x>0))
    skinpanel(lambda t:sag(3,t),lambda t:el.lerp(hip,t),lambda t,q:[(F_[3],1-q),(A[0],q*(1-t)),('Peito',q*t)],rag,hl,31+(x>0))
    skinpanel(lambda t:el.lerp(hip,t),lambda t:sh.lerp(hip,t),lambda t,q:[(A[0],(1-q)*(1-t)),('Peito',1-(1-q)*(1-t))],0,0,5)
    # skin in front of the elbow
    pts=[];F2=[];wt={};mid=o.lerp(wr,.5)
    for i in range(9):
        t=i/8;back=o.lerp(el,t*2) if t<.5 else el.lerp(wr,t*2-1);front=o.lerp(wr,t)+V((0,0,.1*sin(pi*t)))
        for j in range(4):
            p=back.lerp(front,j/3);pts.append(p);e=ease((t-.25)*2);wt[tuple(round(v,6) for v in p)]=[(A[0],1-e),(A[1],e)]
            if i and j:y=i*4+j;F2+=[(y-5,y-4,y),(y-5,y,y-1)]
    m.mesh(lambda p:wt[tuple(round(v,6) for v in p)],k['couro'],pts,F2,[col(k['couro'])]*len(pts))

# ---------------------------------------------------------------- poses
def curve(t,*pts):return passa(pts,t)
def giros(W):
    """Giro de cada osso da asa (lado +x) da pose do modelo, de asa aberta, até a forma pedida."""
    O=WINGS['aberta'];return [(basis(d,W[6])@basis(o,O[6]).transposed()).to_quaternion() for d,o in zip(W[:6],O[:6])]
ASAS={k:giros(W) for k,W in WINGS.items()}
def perto(a,b):return b if a.dot(b)>=0 else -b
def blend(a,b,t):
    """Entre duas formas de asa pelo giro mais curto. (Misturar as direções passava perto de zero e virava a asa inteira num quadro.)"""
    return [(p*(1-t)+perto(p,q)*t).normalized() for p,q in zip(a,b)]
def asa(t,*pts):
    """A mesma curva entre formas de asa com nome."""
    out=[]
    for i in range(6):
        ks=[];antes=None
        for a,u in pts:q=ASAS[u][i];q=q if antes is None else perto(antes,q);antes=q;ks.append((a,tuple(q)))
        out.append(Q(passa(ks,t)).normalized())
    return out
# deitado: quanto o peito desce, giro de cada osso do pescoço, do crânio e da cauda (a cauda inteira assenta no chão), e quanto as patas da frente e de trás avançam
DEITA=dict(dragon_young=(-1.25,(59,28,-6,-45),-36,(10.2,9,-1.9,-3,-5.1,-3.1,.5,-1.5,-.9,-.5),.72,.55),dragon=(-1.09,(59,28,-6,-45),-36,(2,15.7,-1.9,-3.4,-5.1,-3.1,.3,-1.9,-1.2,-.6),.85,.55))
LACOS=('Idle','Vigia','Move','Run','Fly','Glide')
LEGS=[('FE',1,True),('FD',-1,True),('TE',1,False),('TD',-1,False)]
# segundos de atraso: a cabeça segue o pescoço, a ponta da cauda e os dedos da asa chegam por último
ATRASO={**{f'Pesc{i}':.014*i for i in range(1,4)},'Crânio':.055,**{f'Cauda{i}':.03*(i+1) for i in range(10)},**{f'Asa{s}2':.03 for s in 'ED'},**{f'Dedo{s}{i}':.05+.008*i for s in 'ED' for i in range(1,5)}}
def dragon_pose(m,name,t):
    f=corpo_pose(m,name,t);D=CLIPS[name];feito={}
    for b,d in ATRASO.items():
        u=t-d/D;u=u%1 if name in LACOS else max(0,u)
        q=round(u,5)
        if q not in feito:feito[q]=corpo_pose(m,name,u)
        if (b,'rotation') in feito[q]:f[b,'rotation']=feito[q][b,'rotation']
    return f
def corpo_pose(m,name,t):
    f,R,P,S=posekit();w=t*tau;loop=name in LACOS
    p=dict(nuca=(0,0,0,0),rabo=[0]*10,chest=(0,0,0),rot=(0,0,0),hip=0,neck=(0,0,0),head=(0,0,0),jaw=0,tail=(0,0,0),wave=5,turn=0,root=(0,0,0))
    foot={k:V() for k,*_ in LEGS};tuck=0;wl=wr=ASAS['dobrada'];breath=sin(w)
    fold='dobrada'
    if name=='Idle':
        p.update(chest=(0,.025*breath-.03,0),rot=(1.2*breath,0,0),neck=(3*sin(w-.6),7*sin(w),0),head=(-3*sin(w-1),5*sin(w-.7),2*sin(w)),jaw=4+3*max(0,breath),wave=7)
        wl=wr=blend(ASAS['dobrada'],ASAS['ameaca'],.05+.05*sin(w-.4))
    elif name=='Vigia': # deitado, respira fundo; de tempos em tempos ergue a cabeça e escuta
        fundo=sin(3*w);ergue=curve(t,(0,0),(.3,0),(.42,1),(.68,1),(.84,0),(1,0));lado=curve(t,(0,0),(.4,0),(.49,-1),(.61,1),(.72,0),(1,0))
        desce,nuca,cranio,rabo,zf,zt=DEITA[m.name];baixa=1-.8*ergue
        p.update(chest=(0,desce+.03+.025*fundo+.1*ergue,0),rot=(.8*fundo-3*ergue,0,0),neck=(.4*fundo,7+8*lado-4*ergue,0),nuca=[v*baixa for v in nuca],head=(cranio*baixa,6+14*lado-6*ergue,5*(1-ergue)),jaw=2+1.5*max(0,fundo),tail=(0,9,0),rabo=rabo,wave=2)
        for k,x,front in LEGS:foot[k]=V((x*.14,0,zf if front else zt))
        wl=wr=blend(ASAS['dobrada'],ASAS['caida'],.1+.012*fundo)
    elif name in('Move','Run'):
        run=name=='Run';amp=.74 if run else .42;up=.42 if run else .26
        for k,x,front in LEGS:
            q=t+((0 if front else .5)+(.09 if x>0 else 0) if run else {'FE':0,'TD':.25,'FD':.5,'TE':.75}[k])
            foot[k]=V(stepping(q,.36 if run else .66,amp,up))
        p.update(chest=(0,(.1 if run else .035)*sin(2*w if not run else w)-(.12 if run else .06),0),rot=((6 if run else 1.5)*cos(w),(0 if run else 3)*sin(w),(0 if run else 2.5)*sin(w)),neck=(-3*cos(w)+(16 if run else 5),(0 if run else -4)*sin(w),0),head=(-10 if run else -3+2*sin(2*w),0,0),jaw=16 if run else 3,wave=4 if run else 8)
        wl=wr=blend(ASAS['dobrada'],ASAS['flecha' if run else 'ameaca'],(.45+.12*sin(w)) if run else .06+.04*sin(2*w))
    elif name in('Fly','Glide'):
        tuck=1
        if name=='Fly':
            q=.5-.5*cos(w) if t<.55 else .5-.5*cos(w)
            wl=wr=blend(ASAS['alta'],ASAS['baixa'],q) if sin(w)>0 else blend(blend(ASAS['alta'],ASAS['baixa'],q),ASAS['dobrada'],.24*-sin(w))
            p.update(chest=(0,.28*sin(w-1.1),0),rot=(-14+4*sin(w),0,0),neck=(8-4*sin(w-.5),0,0),head=(6,0,0),jaw=5,tail=(8,0,0),wave=6)
        else:
            wl=wr=blend(ASAS['aberta'],ASAS['alta'],.12+.05*sin(w));p.update(chest=(0,.06*sin(w),0),rot=(2,0,4*sin(w)),neck=(12,4*sin(w),0),head=(-6,0,0),jaw=3,tail=(3,0,0),wave=6)
    elif name.startswith('Hit'):
        q=sin(pi*t**.7);l={'HitEsq':-1.6,'HitDir':1.6}.get(name,.6);z=-1 if name!='HitTras' else 1;p.update(chest=(.06*l*q,-.08*q,.18*z*q),rot=(4*z*q,6*l*q,6*l*q),neck=(4*z*q,-12*l*q,0),head=(6*z*q,-14*l*q,-9*l*q),jaw=26*q,tail=(0,5*l*q,0));wl=wr=blend(ASAS['dobrada'],ASAS['ameaca'],.35*q)
    elif name=='Stagger':
        q=curve(t,(0,0),(.12,1),(.72,.85),(1,0));shake=sin(t*26)*(1-t)
        p.update(chest=(-.12*q,-.62*q,-.12*q),rot=(12*q,0,9*q+2*shake),neck=(15*q,15*q*sin(t*5+1),0),head=(2*q,10*shake,14*q),jaw=22*q,tail=(-5*q,0,0));wl=blend(ASAS['dobrada'],ASAS['caida'],.8*q);wr=blend(ASAS['dobrada'],ASAS['caida'],.55*q)
    elif name=='Garra':
        a=curve(t,(0,0),(.36,1),(.45,1.06),(.6,-.75),(.72,-.8),(1,0));up=curve(t,(0,0),(.4,1),(.45,1),(.56,0),(1,0))
        p.update(chest=(-.12*a,.5*up-.12*(1-up)*abs(a),.1*-up+curve(t,(.45,0),(.6,.55),(.75,.5),(1,0))),rot=(-19*up+curve(t,(.45,0),(.58,9),(1,0)),-15*a,-7*a),neck=(16*up+curve(t,(.45,0),(.6,16),(1,0)),10*a,0),head=(6*up,6*a,-5*a),jaw=curve(t,(0,4),(.4,22),(.56,34),(1,3)),tail=(4*up,16*a,0))
        foot['FD']=V(curve(t,(0,(0,0,0)),(.36,(-.75,1.75,.75)),(.45,(-.95,1.95,.55)),(.53,(-.35,1.35,1.75)),(.6,(.75,.5,1.7)),(.72,(.95,.25,1.25)),(.86,(.4,.4,.5)),(1,(0,0,0))))
        wl=asa(t,(0,fold),(.4,'ameaca'),(.6,'baixa'),(1,fold));wr=asa(t,(0,fold),(.42,'alta'),(.62,'flecha'),(1,fold))
    elif name=='Sopro':
        a=curve(t,(0,0),(.36,1),(.41,1),(.457,-1),(.65,-1),(1,0));q=sin(t*95)*(.45<t<.67)
        p.update(chest=(0,.12*max(a,0)-.28*max(-a,0),-.4*max(a,0)+.35*max(-a,0)),rot=(-13*max(a,0)+7*max(-a,0),0,0),neck=curve(t,(0,(0,0,0)),(.36,(-20,0,0)),(.41,(-21,0,0)),(.457,(23,0,0)),(.65,(21,0,0)),(1,(0,0,0))),head=(curve(t,(0,0),(.36,30),(.41,30),(.457,-24),(.65,-24),(1,0)),0,q),jaw=curve(t,(0,3),(.36,12),(.42,14),(.457,46),(.65,44),(.75,14),(1,3)),tail=(6*a,0,0),wave=3)
        wl=wr=asa(t,(0,fold),(.38,'ameaca'),(.47,'aberta'),(.65,'aberta'),(1,fold))
    elif name=='Investida':
        c=curve(t,(0,0),(.35,1),(.45,1.1),(.52,-.4),(.65,-.4),(.76,.6),(1,0))
        p.update(chest=(0,-.42*max(0,c)+.3*(.46<t<.66),-.42*c),rot=(curve(t,(0,0),(.4,7),(.5,10),(.65,8),(.76,-12),(1,0)),0,0),neck=(curve(t,(0,0),(.4,18),(.5,27),(.65,25),(.78,-8),(1,0)),0,0),head=(curve(t,(0,0),(.4,-26),(.5,-34),(.65,-32),(.78,4),(1,0)),0,0),jaw=curve(t,(0,3),(.4,14),(.5,38),(.66,34),(1,3)),tail=(curve(t,(0,0),(.4,9),(.5,-3),(1,0)),0,0),wave=3)
        if .45<t<.68:
            q=(t-.45)/.2*tau*1.5
            for k,x,front in LEGS:foot[k]=V((0,.16+.3*max(0,sin(q+(0 if front else pi))),(.62*cos(q+(0 if front else pi)+.4*x))))
        elif t<.45:foot['FD']=V((0,.24*max(0,sin(t*28))*(t>.1),-.35*max(0,sin(t*28-.7))*(t>.1)))
        wl=wr=asa(t,(0,fold),(.38,'alta'),(.45,'alta'),(.53,'flecha'),(.65,'flecha'),(.76,'ameaca'),(1,fold))
    elif name=='Mergulho':
        tuck=curve(t,(0,1),(.45,1),(.62,.25),(.66,0),(1,0));q=sin(t/.45*tau*2)
        p.update(chest=(0,(.16*q if t<.45 else 0)+curve(t,(.62,0),(.7,-.85),(.82,-.6),(1,0)),0),rot=(curve(t,(0,-16),(.36,-30),(.45,-26),(.53,36),(.6,24),(.68,-2),(1,0)),0,0),neck=(curve(t,(0,10),(.4,26),(.53,-6),(.68,16),(1,0)),0,0),head=(curve(t,(0,8),(.4,14),(.53,-22),(.7,-14),(1,0)),0,0),jaw=curve(t,(0,4),(.4,24),(.55,38),(.7,30),(1,3)),tail=(curve(t,(0,9),(.45,14),(.55,-4),(.7,8),(1,0)),0,0),wave=4)
        base=blend(ASAS['alta'],ASAS['baixa'],.5-.5*cos(t/.45*tau*2))
        wl=wr=base if t<.38 else blend(base,ASAS['flecha'],ease((t-.38)/.12)) if t<.52 else asa(t,(.52,'flecha'),(.6,'ameaca'),(.7,'baixa'),(.8,'ameaca'),(1,fold))
    elif name=='Nova':
        a=curve(t,(0,0),(.36,1),(.45,1.08),(.5,0),(1,0));s2=curve(t,(.45,0),(.51,1),(.65,.9),(1,0));q=sin(t*120)*.8*(.12<t<.45)
        p.update(chest=(0,.62*a-.5*s2,-.3*a+.2*s2),rot=(-34*a+7*s2+q*.5,q*.4,0),neck=(curve(t,(0,0),(.4,30),(.45,32),(.52,-15),(.65,-13),(1,0)),0,0),head=(curve(t,(0,0),(.4,26),(.45,26),(.52,-22),(.65,-20),(1,0)),q,0),jaw=curve(t,(0,3),(.4,8),(.45,10),(.51,48),(.65,46),(1,3)),tail=(5*a,0,0),wave=3)
        for k,x,front in LEGS:
            if front:foot[k]=V((x*.2*a,1.15*a,.5*a))
        wl=wr=asa(t,(0,fold),(.3,'ameaca'),(.45,'alta'),(.52,'aberta'),(.66,'aberta'),(1,fold))
    elif name=='Cauda':
        y=curve(t,(0,0),(.4,-38),(.45,-40));y=y if t<.45 else -40+400*ease((t-.45)/.27)
        a=curve(t,(0,0),(.42,1),(.5,-1),(.68,-.8),(1,0))
        p.update(turn=y,chest=(0,-.32*max(a,0)-.12*max(-a,0),0),rot=(5*a,0,-9*a),neck=(9,-13*a,0),head=(0,-12*a,0),jaw=curve(t,(0,3),(.45,20),(.55,32),(1,3)),tail=(3,-11*a,0),wave=1)
        if .45<t<.72:
            q=sin(pi*(t-.45)/.27)
            for k,x,front in LEGS:foot[k]=V((x*.12*q,.22*q,0))
        wl=asa(t,(0,fold),(.42,'ameaca'),(.6,'aberta'),(1,fold));wr=asa(t,(0,fold),(.42,'flecha'),(.6,'aberta'),(1,fold))
    elif name=='Rugido':
        a=curve(t,(0,0),(.36,1),(.42,1),(.5,-1),(.68,-1),(1,0));q=sin(t*110)*(.46<t<.68)
        p.update(chest=(0,-.26*max(a,0)+.2*max(-a,0),-.25*a),rot=(6*max(a,0)-12*max(-a,0),0,0),neck=(18*max(a,0)-7*max(-a,0),2*q,0),head=(12*max(a,0)-13*max(-a,0)+q,2.4*q,0),jaw=curve(t,(0,3),(.36,5),(.48,50),(.66,48),(1,3)),tail=(-5*a,0,0),wave=6)
        wl=wr=asa(t,(0,fold),(.36,fold),(.5,'ameaca'),(.68,'ameaca'),(1,fold))
    elif name in('Takeoff','Land'):
        u=t if name=='Takeoff' else 1-t
        c=curve(t,(0,0),(.3,1),(.5,-.2),(1,0)) if name=='Takeoff' else curve(t,(0,0),(.6,0),(.8,1),(1,0))
        tuck=ease((u-.35)/.4)
        p.update(chest=(0,-.62*c,0),rot=(5*c-14*tuck,0,0),neck=(8*tuck-6*c,0,0),head=(6*tuck,0,0),jaw=8+14*c,tail=(8*tuck,0,0))
        wl=wr=asa(t,(0,fold),(.3,'alta'),(.52,'baixa'),(.75,'ameaca'),(1,'alta')) if name=='Takeoff' else asa(t,(0,'alta'),(.3,'baixa'),(.55,'alta'),(.78,'baixa'),(1,fold))
    elif name=='Death':
        a=curve(t,(0,0),(.22,1),(.34,.9),(.62,0));d=ease((t-.32)/.4);s2=ease((t-.45)/.45)
        p.update(chest=(-.25*d,.38*a-1.02*d,-.25*a),rot=(-22*a+4*d,-6*d,-24*d),neck=(curve(t,(0,0),(.22,-14),(.4,-6),(.78,17),(.86,14),(1,15)),20*s2,0),head=(curve(t,(0,0),(.22,-22),(.45,0),(.8,-22),(1,-24)),14*s2,30*s2),jaw=curve(t,(0,4),(.2,46),(.5,34),(.85,14),(1,12)),tail=(-1.5*d,7*s2,0),wave=5*(1-s2))
        for k,x,front in LEGS:
            foot[k]=V((x*(.5 if x>0 else .25)*d,(.8*a if front else 0)+.05*d,(.65 if front else -.35)*d))
        wl=asa(t,(0,fold),(.22,'alta'),(.45,'ameaca'),(.8,'caida'),(1,'caida'));wr=asa(t,(0,fold),(.24,'ameaca'),(.5,'alta'),(.85,'caida'),(1,'caida'))
    R('Root',0,p['turn'],0)
    P('Peito',*p['chest']);R('Peito',*p['rot']);R('Quadril',-p['rot'][0]*.55,-p['rot'][1]*.5,-p['rot'][2]*.3)
    nx,ny,nz=p['neck']
    for i in range(4):R(f'Pesc{i}',nx*(1.15-.1*i)+p['nuca'][i],ny*.8,nz)
    hx,hy,hz=p['head'];R('Crânio',hx,hy,hz);R('Mandibula',p['jaw'])
    tx,ty,_=p['tail'];amp=p['wave']
    for i in range(10):R(f'Cauda{i}',p['rabo'][i]+tx*(.42 if i<5 else .16)+(1.2*sin(w-.5*i) if loop else 0),ty+amp*sin((w if loop else t*tau*1.0*(0 if not loop else 1)) -.55*i+(0 if loop else .0))*(.45+.09*i),0)
    # wings
    for (s,x),W in zip(SIDES,(wl,wr)):
        q=[v if x>0 else Q((v.w,v.x,-v.y,-v.z)) for v in W] # o outro lado é o espelho
        if name=='Death':back=Q().slerp(f['Peito','rotation'].inverted(),d);q=[back@v for v in q]
        f[f'Asa{s}1','rotation']=q[0];f[f'Asa{s}2','rotation']=q[0].inverted()@q[1]
        for i in range(4):f[f'Dedo{s}{i+1}','rotation']=q[1].inverted()@q[2+i]
    # legs reach their marks whatever the body does
    def world(b):
        pos,parent=m.bones[b];tr=f.get((b,'translation'),V());r=f.get((b,'rotation'),Q())
        if not parent:return pos+tr,r
        pp,pq=world(parent);return pp+pq@(pos-m.pos(parent)+tr),pq@r
    turn=f['Root','rotation']
    for k,x,front in LEGS:
        a,b,c=(m.pos(n+k) for n in ('Coxa','Canela','Garra'));par=m.bones['Coxa'+k][1];pp,pq=world(par)
        hip=pp+pq@(a-m.pos(par))
        ground=turn@(c+foot[k]);hang=hip+pq@(V((0,-.95,-.05)) if front else V((x*.05,-.8,-.72)))
        goal=ground.lerp(hang,tuck);d=goal-hip;l1,l2=(b-a).length,(c-b).length
        D=min(l1+l2-.012,max(abs(l1-l2)+.05,d.length));d=d.normalized()
        pole=turn@V((x*.18,0,-1 if front else 1));pole=(pole-d*pole.dot(d)).normalized()
        ca=(l1*l1+D*D-l2*l2)/(2*l1*D);knee=hip+d*(l1*ca)+pole*(l1*sqrt(max(0,1-ca*ca)));end=hip+d*D
        nr=(b-a).cross(c-b);nw=(knee-hip).cross(end-knee)
        q1=(basis(knee-hip,nw)@basis(b-a,nr).transposed()).to_quaternion();q2=(basis(end-knee,nw)@basis(c-b,nr).transposed()).to_quaternion()
        lift=clamp(foot[k].y*2.2);q3=turn@rot((38 if front else 30)*max(lift*.8,tuck),0,0)
        if name=='Garra' and k=='FD':q3=turn@rot(curve(t,(0,0),(.4,-30),(.5,-10),(.62,35),(1,0)),0,0)
        f['Coxa'+k,'rotation']=pq.inverted()@q1;f['Canela'+k,'rotation']=q1.inverted()@q2;f['Garra'+k,'rotation']=q2.inverted()@q3
    return f
CLIPS=dict(Idle=4,Vigia=9,Move=1.5,Run=.8,Fly=1.15,Glide=3,Takeoff=.9,Land=.9,Hit=.36,HitTras=.36,HitEsq=.36,HitDir=.36,Stagger=1.6,Death=2.2,Garra=1.6,Sopro=2.6,Investida=2.2,Mergulho=2.4,Nova=2.8,Cauda=1.8,Rugido=2)
ROLES=dict(idle='Idle',rest='Vigia',move='Move',run='Run',fly='Fly',glide='Glide',takeoff='Takeoff',land='Land',hit='Hit',hitBack='HitTras',hitLeft='HitEsq',hitRight='HitDir',stagger='Stagger',death='Death',attack='Garra',roar='Rugido',attack_claw='Garra',attack_breath='Sopro',attack_dive='Mergulho',attack_nova='Nova')
