"""Os Portadores de Maré | Blender 5.3 -b -P design/blender/bestiario_v7.py
Sem argumentos regenera o bestiário. -- prova [ids] gera cópias de trabalho.
-- prancha id ... importa GLBs e renderiza turnarounds e poses, sem tocar na cena aberta.
Coordenadas de autoria glTF. Pigmento linear nos vértices, sem texturas externas.
"""
import sys, os, random, re, shutil
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from vigilia import *
import vigilia, sentinelas as sent
from atelier import load,arr,compact,block
from math import acos,hypot,degrees
PROOF=HERE/'provas_v7_feras'
PROOF.mkdir(exist_ok=True)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
# altura, raio, velocidade, preparo, velocidade de investida
stats={
 'antler_stag':(2.2,.8,3.4,.9,13),'bone_lion':(1.9,1,4.2,.8),'antler_shaman':(2.3,.55,2.6,1.1),
 'spine_drake':(2.4,1.6,3.6,1.1,16),'wolf':(1.18,.5,5,.6),'ember_fox':(.8,.4,5.2,.45),
 'ghost_owl':(.9,.5,4.6,.8),'dragon_young':(2.25,1.3,4.5,1),'dragon':(4.12,2.4,5,1.3),
 'slime_green':(.69,.45,2,.6),'slime_blue':(.83,.49,2.4,.6),'slime_red':(1.01,.55,2.9,.6),
 'goblin':(1.36,.45,3.6,.6),'goblin_archer':(1.34,.45,3,.9),'goblin_armored':(1.57,.55,2.8,.6),
 'goblin_chief':(2.21,.8,3.2,.6),'skeleton':(1.75,.45,2.8,.6),'golem':(2.91,1.1,1.8,1.2)}
boss={'golem','spine_drake','dragon','dragon_young','goblin_chief'}
flyers={'ghost_owl','dragon','dragon_young'}
snow='f8f4e6'; pearl='c8d6e3'; ash='798ca9'; night='101126'; slate='303965'; dusk='515d86'; copper='bc6544'; sun='ffbc65'
def tint(c,f):
    return ''.join('%02x'%min(255,round(int(c[i:i+2],16)*f)) for i in (0,2,4))
def leaf(m,b,c,p,q,width,out=(0,0,1),arch=.04,depth=.38,tip=None):
    """Lâmina torcida, nervura, duas facetas laterais e reverso fechado."""
    p=V(p);q=V(q);a=(q-p).normalized();u=a.cross(V(out)).normalized()
    if u.length<.2:u=a.orthogonal().normalized()
    n=u.cross(a).normalized()
    pts=[p]
    for t,w,r in [(.32,1,.75),(.67,.69,1)]:
        mid=p.lerp(q,t)+n*(arch*r)
        pts.extend([mid-u*width*w,mid+n*width*depth*w,mid+u*width*w,mid-n*width*.34*w])
    pts.append(q)
    faces=[]
    for i in range(4):
        j=(i+1)%4
        faces.extend([(0,1+j,1+i),(1+i,1+j,5+i),(5+i,1+j,5+j),(5+i,5+j,9)])
    if (pts[2]-p).cross(pts[1]-p).dot(n)<0:faces=[(k,j,i) for i,j,k in faces]
    base=col(mat(c))*m.rand.uniform(.86,1.09)
    fin=col(tip) if tip else base*1.15
    m.mesh(b,c,pts,faces,[base*.43,base*.76,base*1.17,base*.68,base*.52,base*.86,mix(base,fin,.48)*1.13,base*.84,base*.6,fin],True)
def fang(m,b,c,p,q,r,bend=(0,0,0),end=snow,n=7):
    p=V(p);q=V(q)
    m.path(b,c,[p,p.lerp(q,.27)+V(bend)*.71,p.lerp(q,.63)+V(bend),q],[r,r*.83,r*.44,.001],n,flat=True,dye=[tint(mat(c),.62),mat(c),mat(c),end])
def ruff(m,b,at,w,d,length,num,colors,flare=.11,tilt=0,start=0,end=tau,lean=0):
    x,y,z=at
    for i in range(num):
        a=start+(i+.5)*(end-start)/num
        u,v=sin(a),cos(a)
        l=length*m.rand.uniform(.79,1.18)*(1+.11*cos(3*a))
        p=(x+w*u,y+tilt*v,z+d*v)
        q=(x+(w+flare)*sin(a+.072),p[1]-l,z+(d+flare)*cos(a+.072)-lean)
        leaf(m,b,m.rand.choice(colors),p,q,(w+d)*2.58/num*(end-start)/tau,(u,0,v),.17*length)
def sigil(m,b,x,y,z,w,c,metal=gold):
    m.gem(b,x,y,z,w,w*1.54,c,metal)
    for s in sides:
        m.path(b,'*'+metal,[(x+s*w*.57,y+w*1.8,z),(x+s*w*1.59,y,z),(x+s*w*.57,y-w*1.8,z)],[.001,w*.18,.001],5)
def eyes(m,b,p,w,c,angle=32,slit=True):
    x,y,z=p
    for s in sides:
        for co,r,deep in [(night,1.37,0),(c,.84,.19)]:
            m.o(b,co,(s*(x+deep*w*.6),y,z+deep*w),(w*r,w*.44*r,w*.23*r),9,4,(0,s*angle,s*22),True)
        if slit:m.o(b,night,(s*(x+.18*w),y,z+w*.38),(w*.09,w*.33,w*.06),6,3,(0,s*angle,0))
def antlers(m,h,origin,scale,kind,glow):
    # Galhos crescem em dois planos. Cobre batido, pontas de sal, fios nas forquilhas.
    ox,oy,oz=origin
    stag=kind=='stag';mage=kind=='mage'
    base,mid,hi=(('603347',copper,'ffc07d') if stag else ('16182c','36416a','98b5de') if mage else ('111225','22264b','747cab'))
    for s in sides:
        def p(x,y,z):return V((ox+s*x*scale,oy+y*scale,oz+z*scale))
        def branch(nodes,r):
            pts=[p(*v) for v in nodes]
            m.path(h,'*'+mid,pts,[scale*i for i in r],9,(0,0,1),True,[base]+[mid]*(len(r)-2)+[hi])
            m.path(h,hi,[v+V((0,.1,1))*a*scale*.92 for v,a in zip(pts,r)],[i*scale*.14 for i in r],5)
        if stag:
            branch([(.09,0,0),(.19,.133,-.08),(.375,.207,-.19),(.608,.192,-.22),(.796,.26,-.164),(.87,.438,-.118),(.805,.645,-.155),(.846,.825,-.207)],[.075,.089,.074,.072,.057,.042,.019,.001])
            branch([(.293,.17,-.156),(.36,.31,-.149),(.311,.466,-.092),(.364,.635,-.059)],[.055,.039,.024,.001])
            branch([(.57,.19,-.23),(.68,.322,-.34),(.683,.455,-.357),(.738,.515,-.33)],[.046,.035,.021,.001])
            branch([(.745,.232,-.167),(.92,.229,-.08),(1.061,.319,.012)],[.039,.028,.001])
            branch([(.18,.117,-.07),(.153,.266,.045),(.198,.378,.07)],[.042,.026,.001])
        else:
            branch([(.091,0,0),(.213,.156,-.08),(.46,.234,-.18),(.64,.402,-.158),(.71,.622,-.18),(.62,.8,-.22)],[.079,.074,.055,.046,.023,.001])
            branch([(.302,.19,-.107),(.38,.373,-.09),(.35,.496,-.11),(.437,.69,-.143)],[.051,.039,.026,.001])
            branch([(.518,.294,-.17),(.809,.338,-.17),(.95,.48,-.12)],[.048,.027,.001])
            branch([(.2,.13,-.054),(.189,.29,.05),(.123,.397,.039)],[.043,.027,.001])
            if not mage:
                for i in range(3):
                    a=p(.69+i*.072,.329+.024*i,-.17)
                    fang(m,h,pearl,a,a+V((0,-scale*(.25-.05*i),0)),.029*scale,end=mat(glow))
        for j in range(3):
            a=p(.153+j*.032,.087+.028*j,-.05-j*.018)
            m.path(h,'*'+gold,[a,a+V((s,.9,-.55))*.013*scale],(.088 if stag else .079)*scale,9)
def masklet(m,b,p,r):
    x,y,z=p
    m.rings(b,bone,[(y+r*a,r*w,r*d) for a,w,d in [(-1,.44,.49),(-.48,.57,.65),(-.21,.91,.79),(.49,.89,.74),(.84,.48,.44)]],8,x,z,.78,flat=True)
    for s in sides:m.o(b,night,(x+s*r*.4,y,z+r*.67),(r*.29,r*.32,r*.15),7,3)
    for i in (-1,0,1):fang(m,b,snow,(x+i*r*.3,y-.57*r,z+.51*r),(x+i*r*.31,y-1.22*r,z+.5*r),r*.145,n=4)


def beast(m):
    name=m.name
    stag=name=='antler_stag';lion=name=='bone_lion';fox=name=='ember_fox';drake=name=='spine_drake'
    dragon=name.startswith('dragon');elder=name=='dragon';reptile=drake or dragon
    hide,fur,high,mask,glint={
        'antler_stag':('91b7c8','deeafa','fff9ef','e9f5fd','38faff'),
        'wolf':('182039','405477','839bbb','d8e2ec','96fbff'),
        'ember_fox':('421929','c23526','ff792e','ffe2a4','ffc130'),
        'bone_lion':('12132b','27356a','738fc0','eee6d5','37eaff'),
        'spine_drake':('241b2e','493849','9a8691','eee2cd','ff391d'),
        'dragon_young':('14213b','196470','4ab2af','d3ead4','64fff1'),
        'dragon':('25142d','762039','c53a38','f3b774','ff6715')}[name]
    g=m.glow='!'+glint
    # Cernelha, focinho, massas e apoios
    Y,Z,H,L,W=m.dim={
       'antler_stag':(1.475,.656,.846,.488,.225),'wolf':(.922,.675,.712,.462,.245),
       'bone_lion':(1.08,.767,.799,.535,.314),'ember_fox':(.875,.614,.63,.415,.207),
       'spine_drake':(.515,1.04,.56,.595,.393),'dragon_young':(1.21,.97,.726,.519,.29),
       'dragon':(1.45,1.08,.78,.62,.356)}[name]
    b=m.bone('Dorso',(0,H,0));neck=m.bone('Garganta',(0,H+.043,L*.7),b)
    h=m.bone('Testa',(0,Y,Z-.087),neck);jaw=m.bone('Mandibula',(0,Y-.066,Z+.021),h)
    m.path(b,hide,[(0,H+dy,L*t) for t,dy in [(-1.55,0),(-1.25,.024),(-.9,.022),(-.53,.012),(-.22,.036),(.27,.018),(.78,.03),(1.02,.058),(1.41,.078)]],
        [(W*r,W*d) for r,d in [(.26,.37),(.87,.91),(.99,1.06),(.81,.818),(.84,.9),(.99,1.13),(1.17,1.255),(1,1.188),(.39,.62)]],14,(1,0,0),True,[hide,fur,fur,hide,hide,fur,fur,fur,hide])
    m.path(lambda p:(b,neck,ease((p.z-L*.56)*4+(p.y-H)*1.9)),fur,[(0,H,L*.54),(0,H+.09,L*.97),(0,H+(Y-H)*.6+.075,(L+Z)*.51),(0,Y+.015,Z-.065),(0,Y,Z+.084)],
          [(W*.91,W),(W*1.03,W*1.11),(W*.77,W*.86),(.141,.16),(.115,.113)],14,(1,0,0),True,[hide,fur,fur,hide,fur])
    # Rostro em cunha, órbita funda, plano nasal e dentição encaixada
    w=.154 if stag else .235 if lion or reptile else .184
    sn=.312 if stag else .448 if lion else .526 if drake else .47 if reptile else .289 if fox else .339
    face=mask if stag or lion or drake else fur
    m.path(h,face,[(0,Y+a,Z+sn*t) for t,a in [(-.62,.034),(-.38,.045),(-.02,.022),(.32,0),(.62,-.041),(.9,-.062),(1,-.07)]],
           [(w*r,d) for r,d in [(.31,.089),(.85,.17),(1,.189),(.839,.125),(.569,.085),(.441,.064),(.338,.039)]],12,(1,0,0),True,[hide,face,face,face,face,face,hide])
    m.path(jaw,mask,[(0,Y-.071,Z+.012),(0,Y-.118,Z+.132),(0,Y-.154,Z+sn*.81),(0,Y-.142,Z+sn*.962)],[(w*.68,.043),(w*.694,.063),(w*.406,.035),(w*.341,.019)],9,(1,0,0),True,[hide,mask,mask,mask])
    m.path(jaw,night,[(0,Y-.068,Z+.048),(0,Y-.089,Z+sn*.52),(0,Y-.117,Z+sn*.936)],[(w*.781,.052),(w*.623,.038),(w*.396,.018)],9,(1,0,0))
    m.o(h,night,(0,Y-.064,Z+sn*.976),(w*(.31 if lion or drake else .403),.041,.036),9,4,(12,0,0),True)
    eyes(m,h,(w*.764,Y+.027,Z+sn*.349),.05 if stag or fox else .061 if lion else .075,g,40,not stag)
    for s in sides:
        def pt(x,y,z):return (s*x,Y+y,Z+z)
        m.path(h,night if stag else hide,[pt(w*.425,.011,.153),pt(w*.79,.078,.104),pt(w*1.011,.124,-.012),pt(w*1.15,.143,-.097)],[.004,.032,.025,.001],6,flat=True)
        leaf(m,h,face,pt(.035,.081,.114),pt(w*1.32,.175,-.132),.055,(s,.5,.55),.054)
        for i in range(3):
            leaf(m,h,mask if i==0 else high,pt(w*.654,-.044+.046*i,.102),pt(w*(1.13+.15*i),-.184+.093*i,-.146-.047*i),.069,(s,0,.44),.038)
        if not stag:
            for i in range(8 if lion or reptile else 5):
                t=.38+.066*i;x=w*(.758-.68*(t-.38))
                fang(m,h,snow,pt(x,-.078-t*.041,sn*t),pt(x*.94,-.129-.044*t-.079*(i==1),sn*t-.014),.022 if i==1 else .014,n=5)
        if not reptile:
            top=.421 if fox else .267 if not stag else .176
            for c,off,width in [(hide,0,.099),('e28969' if fox or stag else dusk,.033,.063)]:
                leaf(m,h,c,pt(.069,.065,off-.048),pt(.309 if not stag else .385,top,-.133+off),width,(s*.24,.11,1),.027+off*.3)
        if reptile:
            for i in range(3 if elder or drake else 2):
                fang(m,h,mask,pt(.123,.104-i*.061,.012),pt(.305+i*.106,.434-i*.128,-.431+.04*i),.082,(s*.036,.006,-.088),sun if elder else snow)
            for i in range(4):
                leaf(m,h,mask,pt(.121,.131-i*.027,-.013),pt(.369+i*.026,.089-i*.081,-.25+.026*i),.068,(s,0,.5),.04)
    if lion or drake:
        for s in sides:
            fang(m,h,mask,(s*.112,Y-.05,Z+.234),(s*.082,Y-.312,Z+.224),.041,(s*.014,-.01,.038))
            leaf(m,h,mask,(s*.038,Y+.146,Z+.087),(s*.083,Y-.091,Z+sn*1.054),.062,(s,.7,.3),.04)
    leaf(m,h,mask,(0,Y+.209,Z-.104),(0,Y-.019,Z+sn*.912),.081,(0,.94,.47),.059)
    leaf(m,h,g,(0,Y+.195,Z+.004),(0,Y+.07,Z+sn*.55),.021,(0,1,.7),.031)
    if dragon:
        for s in sides:
            fang(m,h,'*'+mask,(s*.104,Y+.146,Z-.076),(s*(.303 if elder else .191),Y+(.523 if elder else .401),Z-.524),.086,(s*.051,.031,.009),high)
            leaf(m,h,'*'+mask,(s*.018,Y+.157,Z+.031),(s*.067,Y-.08,Z+sn*1.072),.058,(s,.91,.045),.062)
            fang(m,h,mask,(s*.102,Y-.086,Z+.259),(s*.069,Y-.254,Z+.281),.028,(s*.015,0,.024))
            if elder:
                for i in range(3):
                    leaf(m,h,'*'+mask,(s*.094,Y+.164-i*.051,Z-.014),(s*(.412+i*.082),Y+.275-i*.116,Z-.29),.082,(s,.29,.64),.089)
                m.path(h,g,[(s*.039,Y+.149,Z+.106),(s*.093,Y+.187,Z-.05),(s*.147,Y+.331,Z-.21)],[.003,.017,.001],6)
    if stag or lion:
        antlers(m,h,(0,Y+.111,Z-.04),1 if stag else .816,'stag' if stag else 'lion',g)
    if stag:
        sigil(m,h,0,Y+.414,Z+.008,.049,g,copper)
    bib=m.bone('Gola',(0,Y-.043,Z-.12),neck)
    if not drake:
        fringe=m.bone('Peitilho',(0,H+.066,L*.91),neck)
        # As mechas da nuca acompanham o pescoço. Só a frente abre em leque.
        tuft=lambda p:(neck,fringe,ease((p.z-L*.72)/(W*1.22)))
        for i in range(4 if stag or lion else 3):
            f=i/4
            center=(0,Y-.022-(Y-H+.06)*f,Z-.122-(Z-L)*f)
            rad=W*(.76+.63*f)+(.09 if lion else 0)
            ruff(m,bib if i<2 else tuft,center,rad,rad*1.08,(.473 if lion and i<2 else .358 if lion else .242 if stag else .278)+f*.126,21,
                 [mask,pearl,mask] if lion and i<2 else [high,fur,high] if i<2 else [fur,fur,high,hide],.066+.067*lion,-.069,.01,tau,.043+.063*lion)
        for i in range(5):
            f=i*.2
            leaf(m,bib if i<2 else fringe,mask if i%2==0 else high,(0,Y-.078-f*(Y-H),Z+.043),(0,Y-.374-f*(Y-H),Z+.194-f*.106),.113,(0,-.1,1),.064)
    for s in sides:
        # Tórax e flancos. A marca de onda reaparece nas cristas da cauda.
        for j in range(8):
            z=L*(.85-.274*j);r=.91+.111*cos(j*.76)
            x=s*W*r
            leaf(m,b,mask if reptile or lion else high,(x*.59,H+W*.796,z+.103),(x*1.14,H-W*.669,z-.14),.094,(s,0,0),W*.335)
            if j%3==1:leaf(m,b,g,(x*1.02,H+W*.44,z+.042),(x*1.182,H-W*.17,z-.071),.019,(s,0,0),W*.131)
            if stag and j in (2,4,5,6):
                # Nervura de turquesa sobre a face externa da placa de inverno.
                mid=V((x*.59,H+W*.796,z+.103)).lerp(V((x*1.14,H-W*.669,z-.14)),.67)
                peak=mid+V((s*.113,.02,-.029))
                tip=V((x*1.14,H-W*.669,z-.14))
                m.path(b,'308daa',[peak+V((-s*.068,.095,.067)),peak,tip],[.003,.022,.001],6,flat=True)
                m.path(b,g,[peak+V((-s*.036,.074,.055)),peak+V((s*.018,0,0)),tip.lerp(peak,.31)],[.001,.011,.002],5)
        if stag or fox or lion:
            for j in range(2):
                a0=V((s*W*(.76+.09*j),Y-.052,Z+.037))
                m.path(bib,g,[a0,a0+V((s*.011,-.097,.054)),a0+V((-s*.074,-.228,.085)),a0+V((-s*.104,-.344,.096))],[.002,.014,.009,.001],5)
    if reptile or name=='wolf':
        for j in range(10):
            t=j/9;z=L*(1.036-t*2.33);y=H+W*(1.121+.189*cos(t*tau))
            m.path(b,mask if drake else fur,[(0,y-.156,z+.151),(0,y-.037,z+.058),(0,y+.033,z-.087)],[(W*.69,.104),(W*.72,.088),(W*.61,.038)],8,(1,0,0),True,[hide,mask if drake else fur,high])
            if j%2==0 or not drake:
                length=(.86+.306*cos((t-.18)*5)) if drake else (.388 if elder else .198 if dragon else .136)*(1.22-t*.59)
                for s in (sides if drake else [0]):
                    p=V((s*W*.34,y-.055,z))
                    fang(m,b,mask if reptile else high,p,p+V((s*(.21+.15*t),length,-.175-.19*t)),length*.103+.031,(0,.047,.012))
                    if drake:
                        fang(m,b,mask,(s*.249,y-.141,z),(s*(.701-.194*t),y+.243,z-.245),.109)
                        leaf(m,b,g,p+V((0,.003,.115)),p+V((.162*s,length*.664,-.031)),.023,(0,0,1),.017)
    limbs(m,hide,fur,high,mask)
    tails(m,hide,fur,high,mask)
    if dragon:wings(m,hide,fur,high,mask)


def limbs(m,hide,fur,high,mask):
    Y,Z,H,L,W=m.dim
    stag=m.name=='antler_stag';bulk=m.name in ('bone_lion','spine_drake','dragon');wide=m.name=='spine_drake'
    m.legs=[]
    for front in (1,-1):
        for side in sides:
            suffix=('A' if front>0 else 'P')+str(side)
            x=side*W*.724;z=front*L*.911
            r=.075 if stag else .146 if bulk else .098
            step=.036 if front>0 else -.079
            knee=(-.066 if stag else -.114) if front>0 else (.126 if stag else .177)
            paw=.104 if bulk else .076
            points=[(x,H,z),(x*1.176+side*.295*wide,H*.632,z+knee),(x*1.223+side*.356*wide,H*.308,z+step-.117),(x*1.219+side*.409*wide,paw,z+step)]
            bones=[];parent='Dorso'
            for k,at in zip(['Coxa','Canela','Jarrete','Pata'],points):
                parent=m.bone(k+suffix,at,parent);bones.append(parent)
            m.legs.append((front,side,bones))
            a,j,d,f=bones
            for i,(u,v) in enumerate(zip(bones,bones[1:])):
                p=m.pos(u);q=m.pos(v)
                radii=[(1.34,1.62,1.32,.812,.73),(.75,.73,.571,.459,.535),(.549,.442,.424,.535,.626)][i]
                if stag and i>0:radii=[t*.729 for t in radii]
                m.path(lambda pt:(u,v,ease(((pt-p).dot(q-p)/(q-p).length_squared-.738)*2.6)),fur,[p.lerp(q,t) for t in (-.18,.09,.457,.841,1.131)],
                    [(r*t*(.86 if i==0 else .96),r*t*(1.28 if i==0 else 1)) for t in radii],10,(1,0,0),True,[hide,fur,fur if i==0 else hide,hide,hide])
                if i==2:continue
                for k in range(4 if i==0 else 2):
                    t=k*.179
                    root=p.lerp(q,t)+V((side*r*(1.04 if i==0 else .55),.03,.063))
                    span=.54 if wide and i==1 else 1
                    leaf(m,u,mask if wide or k==0 else high,root,root+V((side*r*.564,-r*(1.796+.31*sin(k))*span,-r*(1.27+.241*k)*span)),r*.674,(side,0,.295),.038)
                if wide:fang(m,u,mask,q,q+V((side*.225,.261,-.19)),.085)
            x,y,z=points[-1]
            color=night if stag or m.name=='ember_fox' else mask if m.name=='bone_lion' else fur
            m.rings(f,color,[(0,r*.691,r*.814,.024),(.024,r*.898,r*.906,.034),(paw*.782,r*.916,r*.931,.039),(paw*1.36,r*.596,r*.561,.014)],10,x,z,.803,flat=True)
            for u in ([-.5,.5] if stag else [-1,0,1]):
                tx=x+r*u*.551;tz=z+r*(1.36-.18*abs(u))
                m.rings(f,color,[(0,r*.314,r*.423),(.026,r*.393,r*.649),(paw*.746,r*.346,r*.564),(paw*.911,r*.221,r*.326)],8,tx,tz,.819,flat=True)
                if not stag:fang(m,f,snow if bulk else night,(tx,paw*.596,tz+.023),(tx+u*r*.116,.005,tz+r*.98),r*.17,(0,.009,.009),n=5)
            if stag:
                m.path(d,'*'+copper,[(x,.122,z-.029),(x,.149,z-.05)],[.046,.044])
                fang(m,d,m.glow,(x,.154,z-.048),(x+side*.016,.231,z-.168),.02)
def tails(m,hide,fur,high,mask):
    Y,Z,H,L,W=m.dim
    fox=m.name=='ember_fox';stag=m.name=='antler_stag';lion=m.name=='bone_lion';reptile='dra' in m.name
    drake=m.name=='spine_drake'
    m.tails=[]
    for k in ([-1,0,1] if fox else [0]):
        base=V((0,H+.063,-L*1.219))
        path=([(0,0,0),(0,.109,-.143),(0,.271,-.233),(0,.309,-.32)] if stag else
              [(0,0,0),(.042,.248,-.452),(.125,.593,-.739),(.183,1.044,-.799),(.193,1.366,-.49),(.179,1.456,.038),(.206,1.277,.408)] if drake else
              [(0,0,0),(.038,-.084,-.358),(.094,-.035,-.92),(.241,.135,-1.365),(.426,.51,-1.84),(.561,.5,-2.14)] if reptile else
              [(0,0,0),(.028,-.14,-.253),(.084,-.422,-.453),(.221,-.484,-.776),(.376,-.271,-.981),(.445,.138,-1.048),(.423,.316,-.924)] if lion else
              [(0,0,0),(k*.112,.012,-.232),(k*.275,.136-.061*abs(k),-.486),(k*.421,.383-.171*abs(k),-.665),(k*.523,.575-.199*abs(k),-.612),(k*.602,.76-.218*abs(k),-.749)] if fox else
              [(0,0,0),(0,-.01,-.271),(.097,-.142,-.498),(.147,-.274,-.71),(.214,-.226,-.991),(.267,-.133,-1.163)])
        pts=[base+V(p) for p in path];parent='Dorso';chain=[]
        for i,(p,q) in enumerate(zip(pts,pts[1:])):
            u=i/(len(pts)-1);parent=m.bone('Cauda%d_%d'%(k,i),p,parent);chain.append(parent)
            r=.182*(1-u)+.026 if reptile else .048 if lion else .086+.051*sin(pi*u)
            dye=(mask if u>.58 else high if u>.25 else fur)
            m.path(parent,hide if reptile else dye,[p.lerp(q,t) for t in (-.124,.136,.73,1.071)],[r*.97,r*1.167,r*.87,.001 if i==len(pts)-2 else r*.826],9,flat=True,dye=[hide,fur,high,hide] if reptile else [hide,fur,dye,dye])
            if reptile:
                ax=(q-p).normalized().cross(V((1,0,0))).normalized()
                for s in sides:
                    for a in (.174,.694):
                        t=p.lerp(q,a)+V((s*r*.67,0,0))
                        fang(m,parent,mask,t,t+V((s*r*1.44,0,0))+(q-p)*.37,r*.41,n=6)
                m.path(parent,m.glow,[p.lerp(q,.184),p.lerp(q,.23)],r*1.164,9)
            elif not lion or i>=4:
                for j in range(7):
                    a=j*tau/7;v=(q-p).normalized()
                    normal=V((1,0,0))*sin(a)+v.cross(V((1,0,0)))*cos(a)
                    leaf(m,parent,m.glow if fox and j%3==0 and i>=3 else dye,p+normal*r*.606,q+normal*r*(.625 if u>.68 else 1.39)+v*.124,r*.62,normal,.057)
        m.tails.append(chain)
def wings(m,hide,fur,high,mask,owl=False):
    # Carpo articulado, dedos em leque e membrana com borda côncava
    for s in sides:
        origin=V((.182*s,.527,-.041)) if owl else V((s*.207,m.dim[2]+.131,.206))
        span=.583 if owl else 1.45 if m.name=='dragon_young' else 1.809
        def p(x,y,z):return origin+V((s*x,y,z))*span
        u=m.bone('Asa'+str(s),origin,'Dorso')
        v=m.bone('Leque'+str(s),p(.58,.346,.038),u)
        weight=lambda a:(u,v,ease((s*(a.x-origin.x)/span-.407)/.313))
        m.path(weight,hide,[origin,p(.278,.157,-.118),p(.58,.346,.038),p(.85,.383,.058),p(1.16,.32,0),p(1.72,.122,-.254)],np.array([.092,.084,.057,.049,.042,.003])*span,9,flat=True,dye=[hide,fur,high,fur,fur,mask])
        if owl:
            for j in range(3):
                for i in range(16-j):
                    a=i/(15-j)
                    leaf(m,weight,[mask,pearl,high,fur][(i+2*j)%4] if j else [hide,fur,high][i%3],
                        p(.097+a*1.017,.069+.304*sin(a*1.86)+j*.042,-.03),
                        p(.15+a*(1.693-j*.268),-.263+.423*a+j*.096,-.935+.633*a+j*.188),span*.112,(0,1,.14),span*.07,tip=pearl if not j else None)
            for i in range(7):
                leaf(m,weight,m.glow,p(.59+i*.091,.395,-.094),p(.76+i*.103,.229-i*.027,-.344),.014,(0,1,0),.06)
        else:
            joint=p(.58,.346,.038)
            # A falange de ataque curva para cima, o bordo da vela segue a mesma curva.
            rib=[joint,p(.85,.383,.058),p(1.16,.32,0),p(1.72,.122,-.254)]
            bridge=[joint]
            for pt,t in zip(rib[1:3],(.245,.524)):
                bridge.extend([pt,joint.lerp(rib[-1],t)+V((0,-.048,-.086))*sin(pi*t)])
            m.mesh(weight,fur,bridge+[rib[-1]],[(0,1,2),(1,3,4),(1,4,2),(3,5,4)],[.46,.94,.5,.77,.51,.84],True)
            tips=[p(1.72,.122,-.254),p(1.55,-.007,-.71),p(1.171,-.139,-1.044),p(.719,-.177,-1.071),p(.32,-.163,-.821),p(.043,-.068,-.426),origin]
            for i,(a,b) in enumerate(zip(tips,tips[1:])):
                m.path(weight,hide,[joint,joint.lerp(a,.521)+V((0,.064,0)),a],[span*.039,span*.021,.006],7,flat=True,dye=[high,hide,mask])
                vv=[];ff=[];cc=[]
                for j in range(7):
                    t=j/6
                    for k in range(6):
                        f=.024+.976*k/5;pt=joint.lerp(a.lerp(b,t),f*(1-.19*sin(t*pi)*f))
                        pt.y+=span*(.064*sin(pi*f)-.032*sin(t*pi)*f)
                        vv.append(pt);cc.append(mix(col(hide),col(fur),.26+.99*sin(pi*t)*sin(f*2.52)))
                        n=len(vv)-1
                        if j*k:ff.extend([(n-7,n-6,n),(n-7,n,n-1)])
                m.mesh(weight,fur,vv,ff,cc,True)
                if i<5:
                    fang(m,weight,mask,a.lerp(joint,.174),a+(a-joint)*.085,span*.027)
                    m.path(weight,m.glow,[joint.lerp(a,t)+V((0,.064*sin(t*pi),0)) for t in (.142,.47,.716)],[.003,.011,.001],5)
            fang(m,v,mask,joint,p(.689,.631,.128),.072)
            for j in range(3):
                for i in range(9-j):
                    a=.088+i*.074
                    leaf(m,weight,high if j==2 else fur if j else hide,p(a,a*.497+.053+j*.028,-.043),p(a+.171,a*.51-.305+j*.131,-.368+j*.074),.138,(0,.72,.61),.067)


def owl(m):
    b=m.bone('Dorso',(0,.32,0));h=m.bone('Testa',(0,.551,0),b)
    g=m.glow='!7effec'
    m.rings(b,slate,[(.109,.079,.106,-.085),(.225,.19,.221,-.069),(.425,.24,.209),(.563,.186,.183)],13,flat=True)
    m.rings(h,night,[(.463,.132,.121),(.561,.245,.181),(.745,.253,.172),(.839,.167,.119),(.851,.078,.067)],14,flat=True)
    bib=m.bone('Gola',(0,.49,.013),b)
    for i in range(3):
        ruff(m,bib,(0,.576-.09*i,0),.218-.012*i,.188-.018*i,.222,18,[(slate,dusk,ash),(ash,pearl,dusk),(snow,pearl,ash)][i],.049,-.051,lean=.047)
    for s in sides:
        k=str(s);f=m.bone('Garra'+k,(s*.093,.207,.021),b)
        m.path(f,slate,[(s*.093,.207,0),(s*.092,.049,.043)],[.05,.029])
        for j in range(-1,2):
            m.path(f,night,[(s*.092,.052,.042),(s*.092+.033*j,.042,.129),(s*.092+.044*j,.017,.168-abs(j)*.018),(s*.092+.045*j,0,.161-abs(j)*.018)],[.023,.021,.011,.001],7,flat=True,dye=[ash,pearl,slate,night])
        for j in range(12):
            a=tau*j/12;u,v=cos(a),sin(a)
            leaf(m,h,[ash,pearl,snow][j%3],(s*(.112+.05*u),.664+.044*v,.134),(s*(.139+.181*u),.677+.176*v,.127-.059*u),.051,(s*.33,0,1),.058)
        for j in range(4):
            leaf(m,h,[pearl,ash,slate,night][j],(s*.044,.743-.015*j,.162),(s*(.341+.041*j),1.006-.059*j,-.064),.067,(s*.29,.1,1),.064)
        m.o(h,night,(s*.119,.67,.202),(.097,.102,.04),12,6,(0,13*s,0),True)
        m.hoop(h,'*'+ash,(s*.119,.67,.215),.098,.097,.009,20,(0,13*s,0))
        m.o(h,g,(s*.124,.67,.242),(.052,.052,.024),10,5)
        m.o(h,night,(s*.126,.673,.264),(.013,.041,.007),8,4)
        leaf(m,h,snow,(s*.017,.673,.249),(s*.316,.871,.108),.047,(s*.3,.22,1),.038)
    fang(m,h,'*'+gold,(0,.642,.213),(0,.472,.233),.066,(0,.006,.082),night)
    sigil(m,h,0,.781,.211,.028,g,ash)
    for j in range(3):
        ruff(m,h,(0,.823-j*.075,-.036),.166+.019*j,.111+j*.024,.182+.025*j,14,[slate,dusk,ash] if j else [pearl,ash,dusk],.097,.014,1.21,5.073,.054)
    for s in sides:
        leaf(m,h,pearl,(s*.02,.689,.262),(s*.269,.782,.119),.042,(s*.31,.1,1),.037)
    tail=m.bone('Leme',(0,.32,-.152),b)
    for j in range(-5,6):
        leaf(m,tail,slate if j%2 else dusk,(j*.027,.356,-.122),(j*.075,.053+.015*abs(j),-.603+.053*abs(j)),.061,(0,1,0),.063,tip=pearl)
    wings(m,night,slate,ash,snow,True)
def jelly(m):
    i=['slime_green','slime_blue','slime_red'].index(m.name)
    deep,mid,hi,g=[('083d37','11ae61','95f992','d3ff65'),('161757','1659d5','52ccff','68fff7'),('540d31','da1b35','ff6643','ffbc25')][i]
    g=m.glow='!'+g
    b=m.bone('Gota',(0,0,0));h=m.bone('Coroa',(0,.512,0),b);heart=m.bone('Farol',(0,.369,.324),b)
    def ripple(k,a,p):
        x,y,z=p;f=1+(.082*cos(7*a+.55)+.058*sin(3*a))*(1-y)
        return (x*f,y+.027*sin(5*a+k*.64)*sin(y*pi/.81),z*f),.86+.19*sin(4*a+k*.72)
    m.rings(bind(b,h,.531,.247),mid,rows((0,.407,.381,deep),(.03,.521,.453,mid),(.091,.574,.501,hi),(.164,.521,.46,mid),(.281,.482,.417,deep),(.461,.44,.366,mid),(.57,.393,.32,mid),(.682,.272,.217,hi),(.748,.106,.101,hi),(.756,.029,.024,mid)),19,warp=ripple,flat=True)
    for j in range(13):
        a=(j+.5)*tau/13;x,z=sin(a),cos(a)
        m.path(b,mid,[(.369*x,.26,.328*z),(.509*x,.133,.444*z),(.601*x,.053,.535*z),(.658*x,.026,.571*z)],[(.103,.096),(.144,.114),(.091,.047),(.017,.006)],9,(z,0,-x),True,[deep,mid,mid,hi])
        if abs(a-pi)<2.56:
            for l in range(2):
                leaf(m,h,[deep,mid,hi][(j+l)%3],(.236*x,.677-l*.15,.19*z),(.562*x,.295-l*.127,.452*z),.124,(x,0,z),.076)
    # Olho de farol encaixado em anéis de obsidiana, filamentos de gel e costelas
    for n,c in enumerate((deep,night,hi,deep)):
        m.hoop(heart,c,(0,.369,.402+.016*n),.229-.02*n,.231-.018*n,.036-.004*n,13)
    m.o(heart,night,(0,.369,.436),(.165,.17,.047),11,5,flat=True)
    sigil(m,heart,0,.369,.48,.067,g,hi)
    for s in sides:
        for j in range(3):
            m.path(b,pearl if j==0 else hi,[(s*.121,.281+j*.091,.467),(s*.228,.257+j*.099,.392),(s*.38,.289+j*.083,.316),(s*.484,.399+j*.058,.221)],[.009,.031,.034,.001],6,flat=True,dye=[deep,hi,hi,mid])
        for j in range(2+i):
            a=1.01+j*.557
            root=V((s*.294*sin(a),.534,.253*cos(a)))
            tip=root+V((s*(.149+.047*j+.042*i),.179+.127*sin(a*2)+.073*i,-.142))
            leaf(m,h,deep,root,tip,.119,(s*.33,0,1),.073,tip=hi)
            leaf(m,h,g,root+V((0,.034,.075)),tip,.019,(0,0,1),.058)
        for j in range(5):
            a=.341+.32*j
            m.o(h,hi,(s*.369*sin(a),.603+.023*sin(j*3),.314*cos(a)),(.021,.031,.018),7,4,flat=True)
    for j in range(3+i*2):
        a=j*2.399
        root=V((.143*cos(a),.628,.089*sin(a)))
        fang(m,h,mid,root,root+V(((.183+.039*i)*cos(a),.183+i*.094+.071*cos(j*4),-.191)),.091,(0,.022,.008),hi)
    m.path(h,g,[(0,.534,.347),(0,.703,.229),(0,.793,.07)],[.003,.018,.001],5)


def shaman(m):
    sent.armature(m)
    h='Cabeça';b='Peito';a='Bacia';g=m.glow='!69faff'
    m.rings(b,night,[(.598,.218,.158),(.928,.191,.158),(1.174,.307,.195),(1.315,.104,.092)],12,flat=True)
    m.rings(h,night,[(1.131,.047,.062,.195),(1.238,.107,.133,.167),(1.423,.168,.183,.127),(1.534,.133,.151,.101),(1.579,.062,.065,.071)],11,flat=True)
    for s in sides:
        for i in range(4):
            leaf(m,h,[snow,pearl,ash,dusk][i],(s*.027,1.582,.103),(s*(.109+i*.044),1.168+.039*i,.254-i*.084),.086,(s*.621,0,1),.077)
        leaf(m,h,pearl,(s*.016,1.578,.132),(s*.166,1.392,.308),.069,(s*.112,.313,1),.061)
        m.path(h,g,[(s*.022,1.333,.317),(s*.061,1.352,.316),(s*.118,1.386,.278)],[.004,.013,.002],6)
        m.path(h,'*'+gold,[(s*.004,1.328,.319),(s*.067,1.258,.293),(s*.086,1.18,.285)],[.001,.011,.001],6)
    sigil(m,h,0,1.492,.297,.026,g,ash)
    antlers(m,h,(0,1.491,.087),.773,'mage',g)
    # Manto em painéis independentes, fenda à frente para dar leitura ao recuo.
    m.rings(a,night,[(.141,.224,.159,-.074),(.247,.286,.218,-.057),(.696,.198,.171),(.847,.173,.143)],14,flat=True)
    for j in range(18):
        t=(j+.5)*tau/18;x,z=sin(t),cos(t)
        c=m.bone('Barra'+str(j),(.161*x,.738,.123*z),a)
        for i in range(3):
            end=.017+.165*i+.039*max(0,z)**4+.049*cos(5*t+i)
            leaf(m,c,[night,slate,dusk,ash][(i+(j%3==1))],(.185*x,.841,.146*z),((.484-i*.024)*x,max(.009,end),(.424-i*.041)*z-.086),.143-i*.009,(x,0,z),.069+.019*i,tip=ash if i>0 else slate)
        if j%3==0:leaf(m,c,'*'+gold,(.214*x,.674,.186*z),(.51*x,.106,.45*z-.05),.014,(x,0,z),.109)
    sent.belt(m,a,.79,.25,.204)
    for j in range(2):
        m.path(a,'*'+gold if j else boot,[(-.217,.843-j*.06,.169),(-.029,.729-j*.06,.246),(.196,.612-j*.06,.221),(.287,.437-j*.06,.219)],[.018,.016,.019,.006] if j else [.034,.034,.031,.026],6)
    for i in range(3):masklet(m,a,(-.142+i*.146,.739-.07*i,.272),.062-.008*i)
    for s in sides:
        k=str(s);u='Braço'+k;v='Cotovelo'+k;hand='Mão'+k
        for joint,nextjoint in [(u,v),(v,hand)]:
            p=m.pos(joint);q=m.pos(nextjoint)
            m.path(joint,night,[p.lerp(q,t) for t in (-.16,.19,.89,1.1)],[.082,.093,.066,.05],9,flat=True)
            for i in range(3):
                m.path(joint,'*'+(gold if i==2 else dusk),[p.lerp(q,t+i*.296) for t in (.092,.179)],.096-.009*i,10)
        sent.claws(m,hand,s*.414,.685,.283,s,'423747',.76)
    x=.414;hand='Mão1';z=.283
    m.path(hand,night,[(x,.057,z),(x,.215,z),(x,1.281,z),(x,1.394,z)],[.038,.024,.024,.058],9,flat=True,dye=[gold,night,iron,gold])
    for i in range(6):
        y=1.153+i*.043
        m.path(hand,'*'+gold,[(x,y,z),(x,y+.015,z)],.029+i*.005,8)
    for s in sides:
        m.path(hand,'*'+iron,[(x,1.336,z),(x+s*.11,1.478,z),(x+s*.134,1.648,z),(x+s*.061,1.794,z),(x+s*.021,1.872,z)],[.039,.045,.031,.018,.002],7,flat=True,dye=[iron,dusk,iron,pearl,gold])
    m.hoop(hand,'*'+gold,(x,1.606,z),.116,.158,.008,20)
    m.o(hand,g,(x,1.606,z),(.068,.113,.07),7,4,flat=True)
    sigil(m,hand,x,1.606,z+.086,.029,g)
    cape=m.bone('Capa',(0,1.18,-.079),b)
    for j in range(3):
        ruff(m,cape,(0,1.318-.059*j,0),.157+j*.074,.143+j*.028,.269+j*.033,18,
              [[snow,pearl,'cfedfa'],[ash,pearl,'aad2e8'],[dusk,ash,slate]][j],.157,-.066,lean=.024)
    for s in sides:
        for j in range(7):
            leaf(m,cape,[dusk,slate,night][j%3],(s*.146,1.202,-.044),(s*(.593-.049*j),.651-.083*j,-.296-.045*j),.125,(s,.1,-.61),.099)
def sentinel(m):
    # Retém o esqueleto de sentinela, os dedos, o arco com encaixe e a forja das armas.
    sent.armature(m);b='Peito';h='Cabeça';a='Bacia';name=m.name
    sk=name=='skeleton';golem=name=='golem';chief=name=='goblin_chief';arch=name=='goblin_archer';armor=name=='goblin_armored'
    low,mid,hi,trim,glow={
      'goblin':('242234','6b3036','c0573b','efa960','ffb72a'),
      'goblin_archer':('13253a','1d544f','419d87','b9d5a4','83ffcb'),
      'goblin_armored':('202239','424863','7f88a1','e1b883','ff6b2c'),
      'goblin_chief':('281428','801b38','c5383b','ffc477','ff9b2e'),
      'skeleton':('18182c','2f395e','607198','e2ddc9','35f7fd'),
      'golem':('1e1c35','433a64','766599','caadeb','dc78ff')}[name]
    g=m.glow='!'+glow
    if sk:sent.ossuary(m)
    elif golem:
        sent.basalt(m);sent.runes(m)
    else:
        skin='73804e' if not arch else '437669'
        m.skin,m.hi,m.dark=skin,'a1ae77','273439'
        sent.gobface(m,False,False,arch)
        m.rings(bind(a,b,.823,.111),low,[(.617,.184,.154),(.711,.244,.174),(.862,.185,.151),(.982,.283,.195,.031),(1.115,.343,.203,.025),(1.191,.221,.166,.039),(1.269,.136,.129,.105)],14,flat=True)
        # Máscara do clã, lâminas presas à mandíbula e testeira
        for s in sides:
            for j in range(4):
                leaf(m,h,mid if j%2 else low,(s*.156,1.453-.034*j,.216),(s*(.299+j*.016),1.298-.069*j,.146-.043*j),.084,(s,.004,.56),.057)
            m.path(h,'*'+trim,[(s*.031,1.441,.368),(s*.144,1.484,.329),(s*.254,1.524,.209),(s*.37,1.622,.054)],[.009,.021,.025,.001],7,flat=True)
            if chief or armor:
                fang(m,h,'*'+trim,(s*.179,1.546,.207),(s*(.489 if chief else .355),1.917 if chief else 1.78,-.146),.085,(s*.074,0,.006),bone)
                leaf(m,h,'*'+mid,(s*.185,1.574,.222),(s*.203,1.149,.298),.071,(s,0,.56),.066)
        m.rings(h,'*'+low,[(1.444,.181,.171,.131),(1.489,.264,.232,.113),(1.548,.25,.237,.097),(1.645,.174,.191,.071),(1.681,.097,.109,.03)],13,flat=True)
        sigil(m,h,0,1.527,.357,.039,g,trim)
    if not golem:
        sent.belt(m,a,.745,.239,.177)
        for s in sides:
            k=str(s);u='Braço'+k;v='Cotovelo'+k;hand='Mão'+k;leg='Coxa'+k;knee='Joelho'+k;ft='Pé'+k
            for joint,nextjoint,r in [(u,v,.104),(v,hand,.092),(leg,knee,.119),(knee,ft,.089)]:
                p=m.pos(joint);q=m.pos(nextjoint)
                if sk:
                    for side in [-1,1] if joint in (knee,v) else [0]:
                        m.path(joint,bone,[p,p.lerp(q,.24)+V((side*.021,0,0)),p.lerp(q,.79)+V((side*.021,0,0)),q],[.043,.021,.022,.046],8,flat=True)
                else:
                    m.path(lambda pt:(joint,nextjoint,ease(((pt-p).dot(q-p)/(q-p).length_squared-.761)*2.6)),low if joint in (leg,knee) or armor else skin,[p.lerp(q,t) for t in (-.11,.19,.424,.771,1.12)],[r,r*1.23,r*1.14,r*.828,r*.654],10,flat=True)
                if joint in (knee,v):
                    for i in range(3):
                        m.path(joint,'*'+mid,[p.lerp(q,t+.211*i) for t in (.215,.261,.478)],np.array([1.35,1.39,1.19])*r*(1-.096*i),9,flat=True,dye=[trim,mid,low])
            sent.shin(m,ft,s*.234,-.019,low,armor or sk or chief)
            sent.claws(m,hand,s*.414,.68,.283,s,bone if sk else low,.78 if sk else 1)
        sent.weapon(m,name)
    cape=m.bone('Capa',(0,1.176,-.103),b)
    if not sk and not golem:
        for j in range(4):
            y=.794+j*.084
            m.rings(b,'*'+mid,rows((y,.214+j*.034,.186+j*.018,trim),(y+.027,.228+j*.034,.189+j*.018,mid),(y+.113,.213+j*.034,.178+j*.018,low)),12,z=.015,p=.807,warp=lambda i,t,p:((p[0],p[1]-.058*cos(2*t),p[2]),1),flat=True)
        sigil(m,b,0,1.033,.268,.049,g,trim)
    if not golem:
        for j in range(2):
            ruff(m,a,(0,.745+j*.018,0),.239,.177,.393-j*.086,16,[low,mid,hi if j else low],.104,0)
        for j in range(2):
            ruff(m,cape,(0,1.236-j*.052,-.045),.254+j*.05,.207,.206+.075*j,17,[mid,hi,trim if sk or chief else mid],.129,-.04,lean=.054)
        if sk or chief or arch:
            for j in range(-7,8):
                leaf(m,cape,[low,mid,hi][(j+7)%3],(j*.027,1.196,-.163),(j*.072,.142+.047*abs(j)+.133*sin(4*j)**2,-.499+.094*cos(j)),.096,(0,0,-1),.089)
    for s in sides:
        u='Braço'+str(s)
        for j in range(3 if not golem else 4):
            for i in range(6):
                a=-.407+i*.771
                r=.151 if not golem else .234
                root=(s*(.307+r*.696*sin(a)),1.237-.063*j,.031+r*.703*cos(a))
                tip=(s*(.381+r*1.27*sin(a)),1.066-.078*j+.052*sin(i),.009+r*1.42*cos(a))
                leaf(m,u,'*'+([hi,mid,low,mid][j]),root,tip,r*.724,(s*sin(a),.25,cos(a)),.065,tip=trim if j==0 else hi)
        if armor or chief or golem:
            for i in range(4):
                fang(m,u,'*'+(trim if chief else hi),(s*(.299+.043*i),1.173,.087-i*.061),(s*(.443+.097*i),1.514-i*.061,-.057-i*.057),.066,end=trim)
        if golem:
            for i in range(6):
                fang(m,b,'*'+hi,(s*(.135+.041*i),1.159,-.145),(s*(.296+.092*i),1.901-.098*i,-.396),.094,end=mat(g))
            for j in range(4):
                leaf(m,'Cotovelo'+str(s),'*'+mid,(s*.418,.973,.089),(s*(.471+j*.07),.466,.37-j*.086),.116,(s,.15,1),.056,tip=trim)
            m.path(h,g,[(s*.012,1.367,.286),(s*.105,1.395,.278),(s*.209,1.464,.214)],[.011,.027,.001],6)
    crest=m.bone('Penacho',(0,1.511,.082),h)
    for j in range(-5,6):
        t=j/5
        if golem:
            leaf(m,cape,mid,(t*.341,1.244,-.159),(t*.636,.524+.26*abs(t),-.461),.146,(0,0,-1),.115,tip=hi)
        elif sk or armor or chief:
            fang(m,crest,'*'+(trim if chief else hi),(t*.184,1.524,.167-.081*t*t),(t*.339,1.962-.233*abs(t),-.178+.193*t*t),.058,end=trim)
        else:
            leaf(m,crest,[mid,hi,trim][j%3],(t*.144,1.535,.091),(t*.246,1.834-.211*t*t,-.347 if arch else -.169),.078,(0,.53,1),.115)
    if chief or sk:
        for j in range(-1,2):masklet(m,'Bacia',(j*.134,.74-.057*abs(j),.228-.024*abs(j)),.062)
    if armor or sk:
        for j in range(12):
            t=tau*j/12;x,z=sin(t),cos(t)
            leaf(m,'Mão1','*'+mid,(.415+x*.062,.757+z*.084,.532),(.415+.376*x,.757+.469*z,.417),.093,(0,0,1),.068,tip=trim)
    # Harmoniza ligas e olhos das peças herdadas.
    for key in list(m.groups):
        if key.startswith('!') and key!=g:
            group=m.groups.pop(key);group[2][:]=[col(glow)]*len(group[2])
            for dst,src in zip(m.groups.setdefault(g,([],[],[],[],[])),group):
                if dst is m.groups[g][1]:
                    offset=len(m.groups[g][0])-len(group[0]);dst.extend(tuple(v+offset for v in face) for face in src)
                else:dst.extend(src)


def phases(role,t):
    wind=motion(t,(0,0),(.46,.91),(.682,1),(.96,0),(1,0)) if role=='Attack' else 0
    strike=ease((t-.672)/.282) if role=='Attack' else 0
    hit=motion(t,(0,0),(.306,1),(.708,.35),(1,0)) if role=='Hit' else 0
    broken=motion(t,(0,0),(.103,.94),(.243,1),(.576,.89),(.682,.95),(.933,.054),(1,0)) if role=='Stagger' else 0
    fall=motion(t,(0,0),(.175,.09),(.483,.471),(.736,1),(.836,.935),(1,1)) if role=='Death' else 0
    return wind,strike,hit,broken,fall
def pace(m,role):
    speed=stats[m.name][2]
    if role=='Rush':return stats[m.name][4]
    if role=='Move' and speed>3:return speed*.35
    return speed
def footfall(t,contact,stride,lift):
    t=t%1
    if t<=contact:return 0,stride*(.5*contact-t),0
    u=(t-contact)/(1-contact)
    # Hermite: mantém a velocidade da passada até a ponta sair do chão.
    return lift*sin(pi*u)**1.55,stride*(ease(u)-t+.5*contact),sin(tau*u)*sin(pi*u)
def solve(m,R,names,target,pole,parentQ=Q(),endQ=Q()):
    a,b,c=names
    p=m.pos(b)-m.pos(a);q=m.pos(c)-m.pos(b)
    direction=target.normalized()
    d=min(p.length+q.length-.00001,max(abs(p.length-q.length)+.00001,target.length))
    k=(p.length_squared-q.length_squared+d*d)/(2*d)
    elbow=direction*k+(pole-direction*direction.dot(pole)).normalized()*sqrt(max(0,p.length_squared-k*k))
    u=p.rotation_difference(elbow);v=q.rotation_difference(direction*d-elbow)
    R(a,parentQ.inverted()@u);R(b,u.inverted()@v);R(c,v.inverted()@endQ)
def stride_pose(m,role,t):
    f,R,P,S=posekit();w=t*tau
    wind,strike,hit,broken,fall=phases(role,t)
    owl=m.name=='ghost_owl';stag=m.name=='antler_stag';lion=m.name=='bone_lion';drake=m.name=='spine_drake'
    run=role in ('Rush','Run');rush=role=='Rush';walk=run or role=='Move';fly=role=='Fly';air=m.name in flyers
    charge=stag or drake
    phase=sin(w);down=sin(2*w);nod=sin(w-.617)
    squat=wind*.081+strike*.036+hit*.052+broken*(.195+.019*sin(3*w))
    surge=.093*strike-.063*wind-.079*hit
    tilt=1.41*nod-6*wind+8*strike-9*hit+12*broken
    y=.007*phase-squat
    if walk:
        y=(-.069 if run else -.037)+(.047 if run else .016)*sin((w if run else w*2)-1.32)
        tilt=(3.1 if run else 1.5)*sin(w-.82)
    if fly:y=.077*sin(w-1.3);tilt=-6+4.9*nod
    if owl:
        if walk:
            travel=pace(m,role)*m.clips[role]/m.scale
            contact=.068 if run else .158
            dy,dz,flick=footfall(t,contact,travel,.13 if run else .09)
            dz=max(-.133,min(.133,dz))
            P('Dorso',0,dy,0)
        else:P('Dorso',0,(y if fly else .014*phase-.072*broken-.062*wind+.053*strike)-.237*fall,.04*strike)
        R('Dorso',tilt+14*strike+68*fall,4*phase,22*fall+broken*6*down)
        R('Testa',-tilt*.47+broken*21+wind*11-9*strike,15*nod*(1-broken),8*hit)
        R('Leme',6*phase-14*wind+21*strike,5*nod,0)
        for s in sides:
            R('Garra'+str(s),35*fly+27*fall,0,3*s)
            if walk:
                P('Garra'+str(s),0,dy*.36,dz);R('Garra'+str(s),17*flick)
    else:
        Y,Z,H,L,W=m.dim
        if charge:
            tilt-=6*strike
            if drake:tilt*=.43
        if not walk and not fly:y-=.022
        if walk:y-=.015*H
        if drake:y+=(.17+.013*sin(3*w))*broken+.03*wind+.017*strike+.025*walk
        if lion:y+=.079*broken
        if m.name=='ember_fox':y+=.072*broken
        zroll=(1.62*phase if walk else 0)+8*hit+broken*(6+3*sin(w*3))+fall*79
        turn=2.4*phase if walk else 2.1*nod+7*wind-4*strike
        bodyQ=rot(tilt,turn,zroll)
        shift=V((.018*phase if walk else 0,y-.497*H*fall,surge))
        P('Dorso',*shift);R('Dorso',bodyQ)
        dip=(35 if stag else 6 if drake else 12)
        # A cabeça baixa até a presa ficar rente ao chão. O espinhaço dobra os
        # cotovelos e desvia o focinho para o lado ao perder a postura.
        R('Garganta',-tilt*.59+2*nod+wind*(dip if charge else -18)+(strike+rush)*(dip if charge else 12)+broken*(-3 if drake else 7 if lion else 13)+fall*12,4*phase-6*wind+drake*broken*19,0)
        R('Testa',-1.6*phase+wind*(7 if charge else -15)+strike*(9 if charge else 6)+rush*8+hit*-17+broken*18+fall*16-drake*(14*wind+9*strike+9*rush+15*broken),-turn-3*nod+hit*9+fall*18,3*nod+9*hit)
        if not drake:
            R('Peitilho',-broken*(33 if lion else 25)-strike*13-2.8*sin(w-1.7),0,3*nod)
        R('Mandibula',(1.23 if stag else 10 if lion or drake else 5)+1.5*phase+(0 if stag else wind*23+strike*(28 if air else 5)+hit*18+broken*8+8*fall))
        for front,s,(u,v,hock,paw) in m.legs:
            phase0=(t+(.13 if s<0 else 0)+(.494 if front<0 else 0)) if run else t+.5*(s<0)+.572*(front<0)
            dy=dz=flick=0
            if walk:
                contact=m.contact[role]
                dy,dz,flick=footfall(phase0,contact,m.clips[role]*pace(m,role)/m.scale,H*(.269 if run else .141))
            if fly or fall>.02:
                fac=1 if fly else fall
                R(u,fac*((24 if front>0 else 37)+6*phase),s*fac*14,s*fac*11)
                R(v,fac*(-38 if front>0 else 29));R(hock,-21*fac*front);R(paw,(28+7*nod)*fac)
                continue
            pivot=m.pos('Dorso')
            shoulder=pivot+shift+bodyQ@(m.pos(u)-pivot)
            # O jarrete recua antes do punho. Em apoio a pata está horizontal.
            hoof=rot(flick*(9 if drake else 14 if not run else 23))
            ankle=rot(14*flick-(dz*49 if walk else 0)-19*broken)
            toe=m.pos(paw)+V((0,dy,dz));last=m.pos(paw)-m.pos(hock)
            reach=(m.pos(v)-m.pos(u)).length+(m.pos(hock)-m.pos(v)).length-.001
            dest=toe-ankle@last
            if (dest-shoulder).length>reach:
                # Estende primeiro o jarrete. Só depois desliza a escápula sob a pelagem.
                align=last.rotation_difference(toe-shoulder)
                lo,hi=0.,1.
                for _ in range(10):
                    mid=(lo+hi)/2
                    if (toe-ankle.slerp(align,mid)@last-shoulder).length>reach:lo=mid
                    else:hi=mid
                ankle=ankle.slerp(align,hi)
                dest=toe-ankle@last
                diff=dest-shoulder
                if diff.length>reach:
                    glide=diff.normalized()*(diff.length-reach)
                    P(u,*(bodyQ.inverted()@glide));shoulder+=glide
            solve(m,R,(u,v,hock),dest-shoulder,V((s*.49 if drake else s*.08,0,-front)),bodyQ,ankle)
            R(paw,ankle.inverted()@hoof)
        for chain in m.tails:
            for i,b in enumerate(chain):
                R(b,(4 if walk else 2.3)*sin(w-.714*i)+wind*4-6*hit-4*fall+3*(i==0 and m.name=='wolf'),(4.9 if not drake else 2.8)*cos(w-i*.712)+fall*3,1.55*sin(w-i*.9))
    if 'Gola' in m.bones:R('Gola',(4.7 if walk else 2.4)*sin(w-1.1)+12*wind-13*strike-8*hit-18*broken,3*nod,1.9*phase)
    if air:
        for s in sides:
            flap=(34 if owl else 31)*phase if fly or owl and walk else (6 if walk else 3)*phase
            sweep=(0 if fly else 29 if owl else 38)+wind*-22+strike*11+fall*13
            R('Asa'+str(s),-8*nod if fly else 2*phase+10*wind*(not owl),s*sweep,s*(flap+22*wind-(16 if owl else 9)*strike-9*broken+5*fall))
            R('Leque'+str(s),8*phase,s*(12+9*nod if fly else 22+12*broken),s*((19 if fly else 4)*sin(w-1.19)+12*wind-9*strike))
    return f
def biped_pose(m,role,t):
    w=t*tau;run=role=='Run';walk=run or role=='Move'
    wind,strike,hit,broken,fall=phases(role,t)
    mage=m.name=='antler_shaman';stone=m.name=='golem';arch=m.name=='goblin_archer'
    # A IA do golem pode liberar o movimento aos 1,4 s. Antes disso ele
    # já retomou o apoio. No restante do clipe assenta os punhos e respira.
    if stone and role=='Stagger':
        broken=phases(role,min(1,t*2.4/1.4))[3]
    f=sent.sent_pose(m,role,t)
    def R(b,x=0,y=0,z=0):f[b,'rotation']=x if isinstance(x,Q) else rot(x,y,z)
    def P(b,*p):f[b,'translation']=V(p)
    if mage:
        # O xamã paira sobre a orla do manto. Não exportar passadas invisíveis.
        for key in list(f):
            if key[0].startswith(('Coxa','Joelho','Pé')):del f[key]
        P('Bacia',.018*sin(w),.036*sin(w)+.073*wind-.054*strike-.056*broken-.497*fall,.025*sin(w))
        R('Bacia',-66*fall,3*sin(w),fall*16)
        R('Peito',2*sin(w)+6*walk-16*wind+12*strike+18*broken-14*hit,11*wind-14*strike+4*sin(w),broken*6*sin(3*w))
        R('Cabeça',2*sin(w-.53)+7*wind-9*strike+broken*18-12*hit,-9*wind+12*strike-5*cos(w),-8*fall)
        R('Braço1',-14-64*wind-36*strike-9*hit+18*broken,0,16+17*wind+28*fall)
        R('Cotovelo1',-16*wind+11*strike-2*sin(w))
        R('Mão1',14+58*wind+61*strike-28*broken,-8*wind,-16-11*wind-41*fall)
        R('Braço-1',-4-22*wind-73*strike+6*sin(w),0,-11-21*wind-26*fall)
        R('Cotovelo-1',-32*wind-4*sin(w),-9,0)
        for i in range(18):
            a=tau*(i+.5)/18
            R('Barra'+str(i),3.3*sin(w-a)+10*walk+7*strike,4*sin(w-a),sin(a)*(4+6*wind+2.4*cos(w-a)))
    elif role!='Death':
        if walk:
            P('Bacia',.018*sin(w),(-.062 if run else -.041)-(.031 if run else .021)*cos(2*w),0)
            R('Bacia',0,-(6 if run else 4)*cos(w),0)
        if broken:
            P('Bacia',.056*sin(2*w)*broken,-broken*(.157+.016*sin(3*w)),-.041*broken)
            R('Peito',(33+5*sin(3*w))*broken,broken*13,broken*(6+7*sin(2*w)))
            R('Cabeça',broken*(19+6*sin(2*w)),broken*-9,8*broken)
            for s in sides:
                R('Braço'+str(s),(-18+12*sin(w+s))*broken,0,s*(4+19*broken))
                R('Cotovelo'+str(s),(-24 if arch and s>0 else -13)*broken)
        hips=f.get(('Bacia','rotation'),Q());origin=m.pos('Bacia')
        for s in sides:
            k=str(s);u='Coxa'+k;v='Joelho'+k;foot='Pé'+k
            dy=dz=flick=0
            if walk:
                dy,dz,flick=footfall(t+.5*(s<0),m.contact[role],m.clips[role]*pace(m,role)/m.scale,.181 if run else .103)
            goal=m.pos(foot)+V((0,dy,dz))
            hip=origin+hips@(m.pos(u)-origin)+f['Bacia','translation']
            solve(m,R,(u,v,foot),goal-hip,V((s*.144,0,1)),hips,rot(flick*18))
            if not arch and role=='Attack' and (stone or s<0):
                power=1.16 if m.name=='goblin_chief' else .93 if m.name=='skeleton' else 1
                R('Braço'+k,-(119 if stone else 96)*wind-53*strike,12*s*wind,s*(6+24*wind+8*strike))
                R('Cotovelo'+k,-25*wind+21*strike)
                R('Mão'+k,53*wind+(18 if stone else 110)*strike,-55*(1-wind-strike) if not stone else 0,s*(6+power*12*wind))
    R('Capa',(7 if walk else 2)*sin(w-.88)+11*walk+13*wind-4*strike-11*broken+19*fall,4*cos(w-1),3*sin(w))
    if not mage:R('Penacho',3*sin(w-.947)+7*wind-9*strike-9*hit+6*broken,3*sin(w),3*cos(w))
    return f
def jelly_pose(m,role,t):
    from feras import slime_pose
    f=slime_pose(m,role,t);w=t*tau
    wind,strike,hit,broken,fall=phases(role,t)
    if role in ('Move','Run'):
        # Avança durante o salto, compensa o deslocamento nos instantes em contato.
        phase=t%1;air=clamp((phase-.1)/.8)
        stride=m.clips[role]*pace(m,role)/m.scale
        f['Gota','translation']=V((0,.297*sin(pi*air),stride*(ease(air)-phase)))
        f['Gota','rotation']=rot(8*sin(w),0,0)
    if role=='Stagger':
        a=broken*(.42+.09*sin(3*w))
        f['Gota','scale']=V((1+.38*a,1-a,1+.38*a))
        f['Coroa','rotation']=rot(12*broken,9*sin(3*w)*broken,broken*16*sin(2*w))
    f['Farol','rotation']=rot(0,0,6*sin(w)+34*wind-23*strike+17*broken*sin(3*w))
    return f


shots={
 'goblin_archer':('flecha_canico',1,5,'ffd175','penaDeCobre'),
 'antler_shaman':('oraculo',.31,5.6,'44faff','fioOracular'),
 'ghost_owl':('remige',.246,-8,'8bffde','nevoaDaCoruja'),
 'dragon_young':('granizo',.395,7.7,'5bfffc','salGelado'),
 'dragon':('eclipse',.462,4.6,'ff721a','cinzaSolar')}
def projectile(name):
    label,size,spin,c,trail=shots[name]
    m=Model(label);m.rand=random.Random(name);b='Root';g='!'+c
    if name=='goblin_archer':
        m.path(b,cord,[(0,0,-.436),(0,0,.239),(0,0,.298)],[.012,.013,.022],8,flat=True,dye=[bone,cord,gold])
        m.path(b,'*'+steel,[(0,0,.248),(0,0,.304),(0,0,.476)],[(.034,.015),(.071,.023),(.001,.001)],6,(1,0,0),True,[iron,edge,snow])
        for s in sides:
            leaf(m,b,g,(s*.061,0,.286),(0,0,.476),.009,(0,1,0),.012)
            leaf(m,b,red,(0,0,-.214),(s*.068,0,-.433),.026,(0,1,0),.023)
            leaf(m,b,g,(0,0,-.219),(0,s*.06,-.44),.024,(1,0,0),.019)
    else:
        mage=name=='antler_shaman';bird=name=='ghost_owl';fire=name=='dragon'
        m.path(b,g,[(0,0,-.896),(0,0,-.306),(0,0,.179),(0,0,.878)],[.018,.317,.413,.004],7,flat=True)
        for j in range(6):
            a=tau*j/6;x,y=sin(a),cos(a)
            def p(r,z,da=0):return (r*sin(a+da),r*cos(a+da),z)
            leaf(m,b,'*'+(gold if fire else pearl),p(.066,.736),p(.48 if bird else .676,-.94,.783),.172,(x,y,0),.284,tip=c)
            leaf(m,b,g,p(.276,.42),p(.32,-1.415,.63),.076,(x,y,0),.259)
            if bird:
                for k in range(3):leaf(m,b,pearl,p(.281,.141-k*.24),p(.881-k*.081,-.426-k*.32),.106,(x,y,0),.113)
        if mage or fire:
            for s in sides:m.hoop(b,g if s==1 else '*'+gold,(0,0,-.025),.844,.845,.031,24,(32*s,0,0))
    j=dict(asset=dict(version='2.0',generator='Portadores de Maré'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(name=label,mesh=0)],meshes=[dict(primitives=[])],materials=[],accessors=[],bufferViews=[])
    data=bytearray()
    for key,(v,f,colors,_,_) in m.groups.items():
        material=dict(name=label+str(len(j['materials'])),doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=.23,roughnessFactor=.56))
        if key==g:material.update(emissiveFactor=rgb(c),extensions={'KHR_materials_emissive_strength':{'emissiveStrength':2.7}})
        attr=dict(POSITION=acc(j,data,v),NORMAL=acc(j,data,norms(v,f)),COLOR_0=acc(j,data,np.clip(colors,0,1)))
        j['meshes'][0]['primitives'].append(dict(material=len(j['materials']),attributes=attr,indices=acc(j,data,np.ravel(f),'SCALAR',5123)))
        j['materials'].append(material)
    j['extensionsUsed']=['KHR_materials_emissive_strength']
    save(PROOF/'enemies'/(label+'.glb'),j,data)
    return dict(model='assets/enemies/'+label+'.glb',size=size,spin=spin,glow=2.7,color='#'+c,trail=trail)
def pack(name,durations):
    path=PROOF/'enemies'/(name+'.glb')
    j,data=load(path)
    j['asset']['generator']='Portadores de Maré | Blender 5.3'
    j['skins'][0]['name']='Maré'
    j['extensionsUsed']=['KHR_materials_emissive_strength']
    for matl in j['materials']:
        if 'emissiveFactor' in matl:
            matl['extensions']={'KHR_materials_emissive_strength':{'emissiveStrength':1.64}}
    # Amostra o apoio a 90 Hz. Mantém a fase aérea em vez de puxar as patas para o solo.
    for anim in j['animations']:
        role=anim['name'];dur=durations[role]
        idx=anim['samplers'][0]['input']
        times=arr(j,data,idx)
        times[:,0]=np.linspace(0,dur,len(times))
        j['accessors'][idx]['max']=[float(times[-1,0])]
        if role in ('Move','Run','Rush') and not name.startswith('slime'):
            for channel in anim['channels']:
                if channel['target']==dict(node=1,path='translation'):
                    offsets=arr(j,data,anim['samplers'][channel['sampler']]['output'])
                    offsets[:,1]=np.maximum(0,offsets[:,1])
    del times
    if 'offsets' in locals():del offsets
    # 4 componentes por vértice, alinhados para a GPU. Dois pesos complementares.
    for p in j['meshes'][0]['primitives']:
        attr=p['attributes']
        for k in ['COLOR_0','JOINTS_0','WEIGHTS_0']:
            ind=attr[k];a=j['accessors'][ind];values=arr(j,data,ind).copy()
            if k=='COLOR_0':values=np.column_stack((values,np.ones(len(values))))
            if k!='JOINTS_0':
                a['normalized']=True;values=np.round(values*255)
                if k=='WEIGHTS_0':values[:,0]=255-values[:,1]
            assert values.min()>=0 and values.max()<=255
            a.pop('min',None);a.pop('max',None)
            a.update(bufferView=block(j,data,values.astype('u1').tobytes()),componentType=5121,type='VEC4')
    save(path,j,compact(j,data))
def generate(name):
    height,radius,speed,windup,*rush=stats[name]
    m=Model(name);m.rand=random.Random(name)
    bip=name.startswith('goblin') or name in ('skeleton','golem','antler_shaman')
    slime=name.startswith('slime')
    if bip:(shaman if name=='antler_shaman' else sentinel)(m)
    elif slime:jelly(m)
    elif name=='ghost_owl':owl(m)
    else:beast(m)
    m.scale=height/max(y for verts,*_ in m.groups.values() for x,y,z in verts)
    m.contact={'Move':.556 if speed>3 else .409,'Run':.322 if bip else .281,'Rush':.189}
    m.clips={'Idle':2.64 if name in boss else 2.16,'Move':0,'Run':0,'Attack':windup,'Hit':.25,'Death':.88,'Stagger':2.4 if name in boss else 1.4}
    if name in flyers:m.clips['Fly']={'dragon':1.18,'ghost_owl':.492,'dragon_young':.854}[name]
    if rush:m.clips['Rush']=0
    for role in ('Move','Run','Rush'):
        if role not in m.clips:continue
        if slime:m.clips[role]=m.scale*(1.24 if role=='Move' else 1.53)/speed
        elif name=='ghost_owl':m.clips[role]=.422 if role=='Run' else .552
        else:
            sweep=(.448 if bip else .678*m.dim[2]) if role=='Move' else (.568 if bip else .858*m.dim[2])
            if name=='spine_drake':sweep*=1.24
            m.clips[role]=sweep*m.scale/(pace(m,role)*m.contact[role])
            if role=='Run' and name=='ember_fox':
                m.clips[role]=.269;m.contact[role]=sweep*m.scale/(pace(m,role)*m.clips[role])
    count=sum(len(f) for v,f,*_ in m.groups.values())
    assert count<=(40000 if name in boss else 25000)
    vigilia.OUT=PROOF
    sampled={r:max(1.6,t*3) if r in ('Move','Run','Rush') else t for r,t in m.clips.items()}
    body=m.export('enemies',height,sampled,jelly_pose if slime else biped_pose if bip else stride_pose)
    pack(name,m.clips);body['radius']=radius
    if name in shots:body['shot']=projectile(name)
    return body
def proof(names):
    import prova_vigilia as pv
    pv.dest=PROOF;pv.base=OUT if 'publicado' in args else PROOF
    pv.sc.cycles.samples=3
    def board(tag,items,columns,px,ratio):
        sys.argv.append(tag)
        pv.proof(tag,items,columns,px,ratio)
        sys.argv.pop()
    for offset in range(0,len(names),3):
        group=names[offset:offset+3];key=group[0]
        board('forma_'+key,[(f'enemies/{n}.glb','Idle',.182,a,9,1) for n in group for a in [0,42,90]],3,395,.875)
        poses=[]
        for n in group:
            role='Fly' if n in flyers else 'Rush' if len(stats[n])>4 else 'Run'
            for clip,t,angle in [('Move',.31,75),(role,.18,47),(role,.693,63),('Attack',.59,37),('Attack',.957,67),('Hit',.293,32),('Stagger',.45,34),('Death',.94,66)]:
                poses.append((f'enemies/{n}.glb',clip,t,angle,9,1))
        board('gesto_'+key,poses,8,187,.895)
    board('longe_'+names[0],[(f'enemies/{n}.glb','Idle',.121,29,10,1) for n in names],6,160,.8)
def publish(bodies):
    root=OUT.parent
    files=[PROOF/e['model'].removeprefix('assets/') for e in bodies.values()]
    files.extend(PROOF/e['shot']['model'].removeprefix('assets/') for e in bodies.values() if 'shot' in e)
    assert len(files)==23 and sum(p.stat().st_size for p in files)<40000000
    for p in files:shutil.copyfile(p,OUT/'enemies'/p.name)
    (root/'game/enemies.json').write_text(json.dumps(dict(enemies=bodies),ensure_ascii=False,indent=2)+'\n',encoding='utf8',newline='\n')
    credits=OUT/'CREDITS.md'
    text=credits.read_text(encoding='utf8')
    updated=[]
    for p in sorted(files):
        updated.append(f'`enemies/{p.name}` | [Portadores de Maré](../blender/bestiario_v7.py) | Codex · GameNew | Criação própria (§10) | {p.stat().st_size}')
    text=re.sub(r'(?m)^(?:`enemies/[^\n]+\n)+','\n'.join(updated)+'\n',text,count=1)
    credits.write_text(text,encoding='utf8',newline='\n')
if __name__=='__main__':
    names=[n for n in args[1:] if n!='publicado'] or list(stats)
    if 'prancha' in args:proof(names)
    else:
        bodies={name:generate(name) for name in names}
        if not args:publish(bodies)

