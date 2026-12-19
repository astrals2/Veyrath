"""Bestiário do sal. Modelagem em metros locais."""
from vigilia import *
def slime(m,l):
    m.level=l
    b=m.bone('Gota',(0,0,0));h=m.bone('Coroa',(0,.53,0),b)
    base,mid,hi,fire=[('084344','13ac72','b4f774','ccff83'),('141e65','2364db','59eafc','9dfaff'),('540e32','d52136','ff7a3b','ffe781')][l]
    def ripple(i,a,p):
        x,y,z=p
        amp=(cos(7*a+.2)+.26*cos(11*a))*.095*max(0,1-y*2.8)
        return (x*(1+amp),y+(.023*cos(7*a+.2)+.008*sin(4*a))*sin(y*pi/.79),z*(1+amp)),1+.12*cos(a*5+y*7)
    m.rings(bind(b,h,.55,.25),mid,rows((0,.41,.365,base),(.018,.53,.46,base),(.06,.58,.5,mid),(.1,.575,.5,hi),(.123,.56,.49,mid),(.19,.515,.457,base),(.32,.49,.425,mid),(.47,.46,.4,mid),(.59,.393,.343,mid),(.685,.32,.28,mid),(.754,.21,.18,hi),(.79,.07,.067,hi)),56,warp=ripple)
    for s in sides:
        def face(x,y,off=0):
            return (s*x,y,.44-.16*(y-.29)-.85*x*x-.59*max(y-.45,0)+off)
        for c,f,z in [(base,1.4,.001),(ink,1.21,.009),('!'+fire,.79,.026)]:
            m.panel(b,c,[face(.151+(x-.151)*f,.395+(y-.395)*f,z) for x,y in [(.048,.383),(.27,.47),(.215,.367),(.135,.338),(.085,.35)]],.019)
        m.path(b,ink,[face(.16,.427,.05),face(.15,.389,.054),face(.153,.359,.047)],[.001,.012,.001],6)
        for k in range(l+1):
            x=s*(.27+.106*k)
            m.path(h,'*'+iron,[(x*.77,.55,-.03),(x,.696-.062*k,-.02),(x*1.11,.796+.06*l-.073*k,-.07),(x*(1.13-.095*l),.845+.12*l-.085*k,-.14)],[.104,.077,.042,.001],8,flat=True,dye=[base,iron,mid,hi])
        for j in range(3):
            m.o(h if j==0 else b,hi,[(s*.215,.647,.244),(s*.322,.277,.337),(s*.373,.306,.292)][j],[(.077,.025,.016),(.027,.013,.012),(.01,.012,.01)][j],10,5,(-33,s*29,-s*23))
        for j in range(2+l):
            a=.62+j*.4
            m.path(b,base,[(s*sin(a)*.437,.14,cos(a)*.39),(s*sin(a)*.5,.075,cos(a)*.44),(s*sin(a)*.68,.035,cos(a)*.58),(s*sin(a)*.74,.015,cos(a)*.64)],[(.085,.065),(.105,.069),(.053,.032),(.004,.002)],10,axis=(cos(a),0,-s*sin(a)),dye=[base,mid,mid,hi])
    m.gem(h,0,.58,.36,.044+.01*l,.073,'!'+fire,base if not l else gold)
    for i in range(3+l*2):
        a=i*2.4
        m.path(h,mid,[(.14*sin(a),.67,.09*cos(a)),(.19*sin(a),.775,.12*cos(a)),(.24*sin(a)+.055,.87+.13*l+.055*sin(3.4*i),-.19+.17*cos(a))],[.085,.046,.001],10,dye=[mid,hi,hi])
    if l:
        m.panel(b,ink,[(x,.239+u,.463-.88*x*x) for x,u in [(-.22,.046),(0,0),(.22,.046),(.14,-.032),(0,-.06),(-.14,-.032)]],.013)
        for s in sides:
            for i in range(l+1):
                x=s*(.047+i*.052)
                m.path(b,light,[(x,.242+.15*abs(x),.476-x*x),(x*.92,.208-.011*i,.482-x*x)],[.019,.001],6)
def slime_pose(m,role,t):
    f,R,P,S=posekit();w=t*tau
    a=.035*sin(w);lift=lean=tilt=0
    if role in ('Move','Run'):
        k=1 if role=='Run' else .58
        lift=k*.26*max(0,sin(w-.42));a=k*(.18*sin(w)-.14*cos(2*w));lean=k*12*cos(w)
    if role=='Attack':
        a=motion(t,(0,0),(.54,-.38),(.81,.25),(1,-.12))
        lean=motion(t,(0,0),(.53,-11),(.94,22),(1,18))
        lift=.31*max(0,sin((t-.56)*6.5))
    if role=='Hit':a=-.32*sin(t*pi);tilt=16*sin(t*pi)
    if role=='Death':a=motion(t,(0,0),(.21,.23),(.67,-.93),(1,-.985))
    S('Gota',1-a*.52,1+a,1-a*.52);P('Gota',0,lift+abs(lean)*.007,.49*ease((t-.56)*2.5) if role=='Attack' else 0)
    R('Gota',lean,0,tilt);R('Coroa',-a*28,6*sin(w),4*sin(w-.7))
    return f

def beast(m,dragon,elder):
    m.dragon=dragon;m.elder=elder
    dark,coat,shine,belly,glint,web=[('191a30','38415e','7783a3','c6cbd5','ffe04d',''),('17203a','236078','53b8b4','c1d9b4','7afff0','2b9490'),('24162f','722038','d14b44','db9554','ffb52b','bf3742')][int(dragon)+int(elder)]
    b=m.bone('Peito',(0,.71,0));neck=m.bone('Nuca',(0,.84,.37),b)
    y=1.31 if dragon else .99;z=.97 if dragon else .68
    h=m.bone('Crânio',(0,y,z-.09),neck);jaw=m.bone('Presa',(0,y-.059,z+.04),h)
    m.path(b,coat,[(0,.72,-.68),(0,.718,-.53),(0,.7,-.36),(0,.74,-.1),(0,.74,.13),(0,.73,.33),(0,.78,.51),(0,.83,.59)],[(.07,.105),(.227,.236),(.235,.264),(.209,.221),(.263,.286),(.294,.354),(.25,.277),(.146,.146)],18,(1,0,0),dye=[dark,coat,coat,coat,coat,shine,coat,coat])
    m.path(lambda p:(b,neck,ease((p.z-.34)*4)),coat,[(0,.755,.31),(0,.829,.458),(0,y-.12,z-.18),(0,y,z),(0,y,z+.08)],[(.249,.323),(.264,.3),(.21,.23),(.165,.184),(.115,.119)],18,(1,0,0),dye=[coat,shine,coat,dark,dark])
    for i in range(6):
        r=i/5
        m.path(neck if i>1 else b,belly,[(0,.51+r*(y-.59),.49+r*(z-.45)),(0,.57+r*(y-.59),.552+r*(z-.49)),(0,.66+r*(y-.59),.567+r*(z-.5))],[(.075,.048),(.168-.053*r,.068),(.134-.047*r,.04)],10,(1,0,0),dye=[coat,belly,belly])
    # skull, muzzle, ink line between jaws
    m.rings(h,coat,[(y-.147,.116,.136,z+.04),(y-.07,.193,.194,z+.023),(y+.031,.216,.214,z),(y+.124,.193,.181,z-.026),(y+.187,.114,.121,z-.045),(y+.2,.026,.042,z-.063)],20,p=.84)
    m.path(h,coat,[(0,y+.012,z+.035),(0,y-.012,z+.145),(0,y-.047,z+.287),(0,y-.036,z+.36)],[(.164,.118),(.143,.102),(.094,.071),(.08,.056)],14,(1,0,0),dye=[coat,coat,shine,dark])
    m.o(h,dark,(0,y-.025,z+.352),(.091,.052,.047),12,6)
    m.path(jaw,belly,[(0,y-.082,z+.039),(0,y-.149,z+.159),(0,y-.163,z+.288),(0,y-.143,z+.347)],[(.134,.078),(.115,.055),(.08,.037),(.055,.022)],12,(1,0,0),dye=[coat,belly,belly,shine])
    m.path(jaw,'521933',[(0,y-.081,z+.05),(0,y-.109,z+.155),(0,y-.123,z+.334)],[(.137,.052),(.116,.038),(.065,.02)],10,(1,0,0))
    for s in sides:
        for j in range(6):
            x=s*(.139-j*.011);a=z+.121+j*.04
            m.path(h,bone,[(x,y-.076,a),(x*.96,y-(.157 if j in (1,4) else .128),a+.008)],[.024 if j in (1,4) else .015,.001],6)
        m.o(h,ink,(s*.051,y-.009,z+.387),(.02,.016,.009),8,5)
        for c,size,d in [(ink,1.6,0),('!'+glint,1,.012)]:
            m.o(h,c,(s*(.138+d),y+.04,z+.146+d),(.066*size,.024*size,.018*size),12,6,(0,s*38,s*20))
        m.path(h,shine,[(s*.046,y+.049,z+.187),(s*.153,y+.086,z+.151),(s*.249,y+.14,z+.008)],[.008,.041,.002],8,dye=[coat,shine,shine])
        for i in range(4):
            m.path(h,coat,[(s*.128,y+.053-.036*i,z+.066),(s*(.227+.009*i),y+.044-.039*i,z-.042),(s*(.31-.006*i),y+.066-.071*i,z-.219+i*.017)],[(.059,.052),(.085,.046),(.002,.001)],8,(0,1,0),dye=[dark,shine if i<2 else belly,coat])
        if dragon:
            for k in range(1+int(elder)):
                m.path(h,'*'+gold,[(s*.122,y+.11-.11*k,z-.04),(s*.223,y+.24-.19*k,z-.16),(s*.258,y+.306-.208*k,z-.335),(s*.228,y+.435-.24*k,z-.49)],[.096,.068,.044,.001],9,flat=True,dye=[dark,gold,belly,light])
            m.path(jaw,gold,[(s*.089,y-.139,z+.177),(s*.135,y-.256,z+.107),(s*.095,y-.327,z+.022)],[.032,.022,.001],7)
        else:
            for c,d,r in [(dark,0,1),(rust,.044,.63)]:
                m.path(h,c,[(s*.125,y+.112,z-.056+d),(s*.171,y+.217,z-.095+d),(s*.208,y+.38-.045*(1-r),z-.159+d*.48)],[(.112*r,.065*r),(.08*r,.046*r),(.002,.001)],10,(1,0,0),dye=[coat,c,c])
        # layered guard hairs or swept scales
        for i in range(8):
            for k in range(2):
                a=.43-i*.102
                m.path(b,coat,[(s*(.13+k*.072),.923-k*.13,a),(s*(.249+k*.025),.885-k*.15,a-.11),(s*(.308+k*.019),.839-k*.221+.041*sin(i*4),a-.29)],[(.069,.054),(.117,.056),(.001,.001)],7,(0,1,0),dye=[dark,shine if (i+k)%3==0 else coat,dark])
        for front in (True,False):
            key=('F' if front else 'T')+str(s)
            x=s*.19;d=.353 if front else -.421
            knee=d+(-.107 if front else .168)
            heel=d+(-.035 if front else -.09)
            u=m.bone('Braço'+key,(x,.726,d),b);v=m.bone('Canela'+key,(x,.421,knee),u);foot=m.bone('Garra'+key,(x,.113,heel),v)
            m.path(bind(v,u,.44,.105),coat,[(x,.884,d),(x,.728,d),(1.12*x,.588,(d+knee)/2),(x,.43,knee),(x,.35,knee-.018),(x,.232,heel-.046),(x,.112,heel),(x,.063,heel+.018)],[.086,.153,.147 if front else .17,.102,.084,.056,.065,.057],12,axis=(1,0,0),dye=[coat,shine,coat,dark,coat,shine,dark,dark])
            m.rings(foot,dark,[(0,.09,.102,heel+.046),(.037,.106,.139,heel+.064),(.089,.088,.106,heel+.032),(.146,.061,.057,heel)],12,x=x)
            for k in (-1,0,1):
                xx=x+.062*k
                m.o(foot,coat,(xx,.046,heel+.142-.017*abs(k)),(.044,.044,.066),8,5)
                m.path(foot,bone,[(xx,.055,heel+.175),(xx,.036,heel+.218),(xx,.006,heel+.249-.018*abs(k))],[.022,.015,.001],6)
            if dragon:
                m.path(u,'*'+gold,[(x,.82,d),(x*1.64,.877,d-.046),(x*2,.982,d-.2)],[.084,.05,.001],7)
    for i in range(10):
        r=i/9;a=.64-r*1.22;alt=(1.09+.18*dragon)*(1-r)+.914*r-.04*sin(pi*r)
        m.path(neck if i<2 else b,shine,[(0,alt-.134,a),(0,alt+.012,a-.061),(0,alt+.049+.14*(1-r)*dragon,a-.211)],[.084,.055,.001],8,dye=[dark,shine,gold if elder else coat])
    last=b;tail=[]
    for i in range(9):
        r=i/8
        p=(.1*sin(4*r),.773-.392*sin(r*pi*.87)+(.23 if dragon else 0)*r,-.515-(1.82 if dragon else .96)*r);tail.append(p)
        if i<8:last=m.bone('Cauda'+str(i),p,last)
    def tw(p):
        t=max(0,min(7,(tail[0][2]-p.z)/(tail[0][2]-tail[1][2])))
        return ('Cauda'+str(int(t)),'Cauda'+str(min(7,int(t)+1)),t-int(t))
    rr=[.155,.146,.126,.104,.081,.065,.051,.035,.001] if dragon else [.098,.102,.129,.144,.156,.146,.125,.07,.001]
    m.path(tw,coat,tail,rr,14,(1,0,0),dye=[coat]*5+[shine]*4)
    for i in range(8):
        x,y,z=tail[i]
        for s in sides:
            m.path('Cauda'+str(i),shine,[(x,y,z),(x+s*rr[i]*.77,y+.03,z-.099),(x+s*rr[i]*(2 if dragon else 1),y+(.12 if dragon else -.028),z-.231)],[rr[i]*.53,rr[i]*.61,.001],7,dye=[coat,gold if elder else shine,dark])
    if dragon:
        wings(m,b,dark,coat,shine,web,elder)
        wyrm(m,b,h,neck,jaw,1.31,.97,dark,coat,shine,belly,elder)

def wings(m,b,dark,coat,shine,web,elder):
    for s in sides:
        root=V((s*.164,.898,.22));el=V((s*.667,1.227,-.067));hand=V((s*1.195,1.686,.24))
        ends=[V((s*x,y,z)) for x,y,z in [(2.574,1.39,-.355),(2.269,.894,-.81),(1.764,.693,-1.126),(1.176,.53,-1.235),(.635,.576,-1.035),(.123,.763,-.56)]]
        a=m.bone('Asa'+str(s),root,b);u=m.bone('Pulso'+str(s),el,a);v=m.bone('Vela'+str(s),hand,u)
        def wing(p):
            if abs(p.x)<.44:return (b,a,ease((abs(p.x)-.12)/.32))
            if abs(p.x)<.92:return (a,u,ease((abs(p.x)-.44)/.48))
            return (u,v,ease((abs(p.x)-.92)/.48))
        m.path(wing,coat,[root,el,hand,hand+V((s*.089,.142,.04)),hand+V((s*.115,.247,.121))],[.112,.089,.071,.044,.001],10,dye=[dark,coat,shine,gold,light])
        for k,end in enumerate(ends):
            # Fan of fingers follows the leading edge back to the scapula.
            def hinge(j):return [hand,hand,hand,hand,el,root][j]
            start=hinge(k)
            def ray(j,t):
                p=hinge(j).lerp(ends[j],t)
                return p+V((s*.071,.139,-.048))*sin(t*pi)
            m.path(wing,dark,[ray(k,i/6) for i in range(7)],[.062 if k==0 else .04,.048,.041,.035,.024,.016,.001],8,dye=[coat,shine,coat,dark,dark,gold if elder else shine,light])
            if k==5:continue
            points=[];tones=[];faces=[]
            for i in range(10):
                t=.018+.982*i/9
                for j in range(9):
                    r=j/8;p=ray(k,t).lerp(ray(k+1,t),r)
                    p+=V((0,.085*sin(t*pi)+.136*t**4,.22*t**4))*sin(pi*r)
                    points.append(p)
                    tones.append(mix(col(dark),col(web),(.26+.73*sin(pi*r)**.7)*(.44+.56*sin(t*2.45))) if i<9 else col(shine if elder else coat))
                    ix=i*9+j
                    if i*j:faces.extend([(ix-10,ix-9,ix),(ix-10,ix,ix-1)])
            m.mesh(wing,web,points,faces,tones)
            for j in (2,6):
                m.path(wing,coat,[points[i*9+j] for i in range(1,9)],[.003,.006,.007,.005,.004,.003,.002,.001],5)
def beast_pose(m,role,t):
    f,R,P,S=posekit();w=t*tau;dragon=m.dragon;loop=role in ('Move','Run');run=role=='Run';fly=role=='Fly'
    hit=sin(pi*t) if role=='Hit' else 0;fall=ease((t-.11)/.77) if role=='Death' else 0
    wind=strike=0
    if role=='Attack':
        wind=motion(t,(0,0),(.59,1),(.89,0),(1,0));strike=ease((t-.645)/.315)
    bob=.009*sin(w)-.009;pitch=0
    if loop:bob=(.042 if run else .019)*sin(2*w)-(.048 if run else .023);pitch=(4 if run else 1.7)*cos(w)
    if fly:bob=.129*sin(w-.76);pitch=5*cos(w)
    P('Peito',0,bob-.12*wind+.092*strike-.45*fall,.35*strike-.146*wind-.131*hit)
    R('Peito',pitch-5*wind+3*strike+9*hit,3*sin(w)-13*hit,77*fall+hit*12)
    R('Nuca',-pitch*.74+2.8*sin(w-.56)+-9*wind+6*strike+14*hit,3*sin(w),fall*22)
    R('Crânio',-2*sin(w-.95)+-11*wind+10*strike-13*hit,-6*sin(w+.42),6*hit-31*fall)
    R('Presa',4*sin(w-.8)**2+31*wind+(30 if dragon else 6)*strike+17*hit)
    for i in range(8):R('Cauda'+str(i),3*sin(w-i*.36)+1.6*int(fly),5.7*sin(w-i*.56)+2.8*wind,0)
    for s in sides:
        for front in (True,False):
            key=('F' if front else 'T')+str(s)
            q=w+(s<0)*(1.23 if run else pi)+(not front)*(pi if run else 3.84)
            arc=flex=0
            if loop:
                arc=-(44 if run else 26)*cos(q);flex=max(0,sin(q))*(47 if run else 30)
            if fly:arc=(17 if front else 46)+8*sin(q);flex=37
            arc+=23*wind+(-61 if front else 37)*strike+33*fall
            bend=flex*(1 if front else -1)
            R('Braço'+key,arc-.4*bend,0,s*(8*hit+20*fall+6*wind))
            R('Canela'+key,bend+19*wind,0,0);R('Garra'+key,-arc-bend*.34+flex*.5-31*int(fly))
            if loop or role=='Idle':
                # Inverse kinematics. The two diagonals alternate contact, with flexion
                # reversed on the hind legs. Absorb the ribcage pitch above planted paws.
                hip=m.pos('Braço'+key);knee=m.pos('Canela'+key);toe=m.pos('Garra'+key)
                p=knee-hip;r=toe-knee;u=p.length;v=r.length;body=f['Peito','rotation']
                amp=(.279 if run else .169) if loop else 0
                lift=(.193 if run else .107)*max(0,-sin(q))**1.75 if loop else 0
                target=toe+V((0,lift,amp*cos(q)))
                ray=body.inverted()@(target-m.pos('Peito')-f['Peito','translation'])+m.pos('Peito')-hip
                d=min(u+v-.0001,ray.length)
                z=ray.z;y=-ray.y
                a=math.acos(min(1,(u*u+d*d-v*v)/(2*u*d)))*(-1 if front else 1)
                e=math.acos(min(1,(v*v+d*d-u*u)/(2*v*d)))*(-1 if front else 1)
                up=math.degrees(atan2(p.z,-p.y)-atan2(z,y)-a);low=math.degrees(atan2(r.z,-r.y)-atan2(z,y)+e)
                R('Braço'+key,up);R('Canela'+key,low-up);R('Garra'+key,-low-pitch+lift*135)
        if dragon:
            for i,key in enumerate(['Asa','Pulso','Vela']):
                flap=([33,24,17][i]*sin(w-i*.67)-[20,12,7][i]) if fly else 3*sin(w-i*.6)
                fold=[17,21,12][i] if not fly else 0
                R(key+str(s),0,s*(fold+wind*3+fall*16),s*(flap+wind*14-strike*13-hit*8-fall*12))
    if dragon and role=='Death':
        impact=ease((t-.21)/.57);fold=ease((t-.02)/.68);drop=ease((t-.34)/.56)
        P('Peito',0,-.376*impact,-.07*fold)
        R('Peito',2*drop,0,5*drop)
        R('Nuca',47*drop,17*drop,-4*drop)
        R('Crânio',-19*drop,-14*drop,49*drop)
        R('Presa',9*drop)
        for i in range(8):R('Cauda'+str(i),.94*drop,3.3*fold)
        for s in sides:
            for i,key in enumerate(('Asa','Pulso','Vela')):
                R(key+str(s),0,s*([17,21,12][i]+[17,9,6][i]*fold),s*([6,8,-13][i]*fold))
            for front in (True,False):
                key=('F' if front else 'T')+str(s)
                R('Braço'+key,(39 if front else -43)*impact,0,s*32*impact)
                R('Canela'+key,(-104 if front else 113)*impact)
                R('Garra'+key,(60 if front else -64)*impact)
    return f
def wyrm(m,b,h,neck,jaw,y,z,dark,coat,shine,belly,elder):
    # Scutes follow the concave line under the throat. Forked nasal crest, swept temple fans.
    for i in range(9):
        t=i/8;alt=.486+t*.688;d=.542+.49*t-.034*sin(pi*t);w=.171-.071*t
        m.path(b if i<2 else neck,belly,[(0,alt,d),(0,alt+.068,d+.044),(0,alt+.118,d+.063)],[(w*.43,.035),(w,.061),(w*.87,.043)],9,(1,0,0),dye=[dark,belly,gold if elder else shine])
    m.path(h,coat,[(0,y+.011,z+.067),(0,y+.039,z+.212),(0,y+.014,z+.362),(0,y+.054,z+.473)],[(.132,.121),(.105,.083),(.093,.077),(.035,.017)],8,(1,0,0),True,[coat,shine,coat,shine])
    m.path(h,'*'+gold,[(0,y+.129,z+.122),(0,y+.174,z+.031),(0,y+.287,z-.105),(0,y+.31+.139*elder,z-.29)],[.036,.068,.041,.001],7,flat=True,dye=[dark,shine,belly,light])
    for s in sides:
        m.path(h,coat,[(s*.077,y-.06,z+.254),(s*.089,y-.036,z+.381),(s*.041,y+.023,z+.471)],[.064,.057,.019],8,dye=[coat,shine,coat])
        m.o(h,ink,(s*.081,y+.01,z+.391),(.024,.016,.027),9,5)
        m.path(h,'*'+gold,[(s*.053,y+.035,z+.378),(s*.065,y+.102,z+.436),(s*.04,y+.149,z+.521)],[.034,.02,.001],7)
        m.path(jaw,coat,[(s*.059,y-.179,z+.163),(s*.071,y-.164,z+.347),(s*.023,y-.109,z+.446)],[.049,.042,.014],8)
        for i in range(3):
            m.path(h,bone,[(s*.081,y-.061,z+.34+.033*i),(s*.085,y-.137+.017*i,z+.356+.033*i)],[.014,.001],6)
        count=7 if elder else 4
        for i in range(count):
            u=i/(count-1)
            m.path(h,coat,[(s*.147,y+.126-.235*u,z-.013),(s*.281,y+.177-.334*u,z-.167),(s*(.432+.108*elder)*(.84+.16*sin(pi*u)),y+.201-.472*u,z-.298-.117*elder)],[(.071,.052),(.083,.036),(.001,.001)],7,(0,1,0),True,[dark,shine,belly])
        if elder:
            for i in range(3):
                m.path(h,'*'+gold,[(s*.12,y+.165,z-.02),(s*(.22+.086*i),y+.281,z-.17),(s*(.243+.111*i),y+.437,z-.42),(s*(.16+.121*i),y+.529-.072*i,z-.608)],[.045,.053,.029,.001],7,flat=True,dye=[dark,coat,gold,light])
            m.path(jaw,gold,[(s*.105,y-.151,z+.221),(s*.191,y-.318,z+.108),(s*.229,y-.483,z-.069),(s*.351,y-.494,z-.355)],[.021,.015,.01,.001],6)
        for i in range(7):
            t=i/6
            m.path(neck,coat,[(s*.098,.914+.376*t,.36+.401*t),(s*.156,1.105+.334*t,.22+.431*t),(s*.114,1.327+.299*t,.03+.474*t)],[(.062,.053),(.091,.032),(.002,.001)],7,(0,1,0),True,[dark,shine,belly])
        m.path('Cauda7',coat,[(0,.767,-2.074),(s*.139,.831,-2.276),(s*.215,.91,-2.558)],[(.047,.042),(.116,.025),(.002,.001)],8,(1,0,0),True,[coat,shine,gold])
    m.path('Cauda7',shine,[(0,.799,-2.152),(0,.815,-2.352),(0,.923,-2.65)],[.043,.058,.001],8,dye=[coat,shine,light])
