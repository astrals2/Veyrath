"""Sentinelas da Coroa Partida."""
from vigilia import *
def claws(m,b,x,y,z,s,c,scale=1):
    m.o(b,c,(x,y,z),(.094*scale,.108*scale,.091*scale),10,6)
    for j in range(4):
        d=(j-1.5)*.039*scale
        m.path(b,c,[(x+s*.051*scale,y+.025*scale,z+d),(x+s*.086*scale,y-.052*scale,z+d),(x+s*.045*scale,y-.106*scale,z+d),(x-s*.028*scale,y-.091*scale,z+d)],np.array([.024,.029,.026,.016])*scale,7,dye=[c,c,c,cord])
    m.path(b,c,[(x-s*.051*scale,y+.038*scale,z+.029*scale),(x-s*.08*scale,y-.011*scale,z+.065*scale),(x-s*.055*scale,y-.049*scale,z+.072*scale)],np.array([.037,.034,.023])*scale,8)
def shin(m,b,x,z,c,armor=True):
    m.rings(b,boot,rows((0,.104,.163,ink),(.03,.112,.169,ink),(.044,.111,.167,cord),(.084,.108,.153,c),(.126,.094,.104,c),(.188,.084,.084,boot)),14,x,z+.055,.76,lambda i,a,p:((p[0],p[1],p[2]+(.037 if i<4 else -.042)),1))
    if armor:
        m.rings(b,'*'+steel,[(.054,.113,.129,.131),(.084,.116,.128,.135),(.135,.088,.083,.102),(.15,.051,.052,.073)],12,x,z,.76)
        m.path(b,'*'+gold,[(x-.088,.097,z+.204),(x,.132,z+.213),(x+.088,.097,z+.204)],.009,6)
def armature(m):
    m.bone('Bacia',(0,.693,0));m.bone('Peito',(0,.805,0),'Bacia');m.bone('Cabeça',(0,1.201,.11),'Peito')
    for s in sides:
        k=str(s)
        m.bone('Coxa'+k,(s*.143,.696,0),'Bacia')
        m.bone('Joelho'+k,(s*.212,.385,.087),'Coxa'+k)
        m.bone('Pé'+k,(s*.234,.128,-.019),'Joelho'+k)
        m.bone('Braço'+k,(s*.282,1.125,.021),'Peito')
        m.bone('Cotovelo'+k,(s*.389,.83,.069),'Braço'+k)
        m.bone('Mão'+k,(s*.414,.685,.283),'Cotovelo'+k)
def belt(m,b,y,w,d):
    m.rings(b,boot,rows((y-.069,w,d,ink),(y-.054,w+.011,d+.009,cord),(y-.046,w+.01,d+.01,boot),(y+.042,w,d,boot),(y+.049,w,d,cord),(y+.062,w-.006,d-.005,ink)),20)
    m.gem(b,0,y,d+.008,.044,.044,red)
    for s in sides:
        for a in (.44,.91,1.43,2.03,2.55):
            m.o(b,'*'+gold,(s*w*sin(a),y,d*cos(a)),(.014,.016,.014),7,4)
def mantle(m,b,c,w,y,d,n=9,length=.4):
    for j in range(n):
        a=j*tau/n
        def p(t,h,r):return (w*r*sin(t),h,d*r*cos(t))
        l=length*(1-.29*abs(sin(a))+.071*cos(7*a))
        a1=a-pi/n*.985;a2=a+pi/n*.985
        v=[p(a1,y,.89),p(a,y,.91),p(a2,y,.89),p(a1,y-l*.79,1.17),p(a,y-l,1.24),p(a2,y-.79*l,1.17)]
        m.mesh(b,c,v,[(0,3,4),(0,4,1),(1,4,5),(1,5,2)],[.47,.74,.45,.8,1,.67])
        m.path(b,gold,[v[3],v[4],v[5]],.007,5)
        m.path(b,rust,[v[1],p(a,y-l*.75,1.185),v[4]],[.004,.018,.001],5)
def gobface(m,chief,armor,arch):
    b='Cabeça';skin=m.skin;hi=m.hi;dark=m.dark
    m.rings(b,skin,[(1.139,.094,.102,.221),(1.172,.164,.149,.218),(1.226,.203,.179,.198),(1.306,.211,.187,.165),(1.384,.238,.195,.138),(1.463,.243,.197,.115),(1.545,.212,.164,.105),(1.592,.144,.113,.093),(1.607,.069,.061,.081)],24,p=.83)
    m.o(b,skin,(0,1.219,.324),(.173,.075,.071),16,8)
    m.path(b,ink,[(-.158,1.274,.329),(-.105,1.263,.382),(0,1.247,.398),(.105,1.263,.382),(.158,1.274,.329)],[.002,.009,.013,.009,.002],7)
    m.rings(b,hi,[(1.279,.034,.047,.374),(1.301,.088,.072,.358),(1.335,.075,.061,.36),(1.391,.043,.044,.33),(1.457,.033,.04,.296)],12,p=.76)
    for s in sides:
        # spear ears and inset cartilage
        for c,d,r in [(skin,0,1),(dark,.044,.68)]:
            m.path(b,c,[(s*.174,1.361,.11+d),(s*.276,1.367,.105+d),(s*.378,1.429,.063+d*.74),(s*(.535-.037*(1-r)),1.516,.023+d*.21)],[(.069*r,.053*r),(.091*r,.049*r),(.06*r,.032*r),(.001,.001)],10,(0,1,0),dye=[dark,c,c,hi])
        if s<0 or chief:m.hoop(b,'*'+gold,(s*.335,1.338,.103),.037,.059,.008)
        for c,x,y,z,w,d in [(dark,.137,1.362,.308,.094,.054),(ink,.135,1.369,.322,.088,.045),('!ffb92e',.13,1.366,.336,.061,.028),(ink,.13,1.366,.354,.009,.025)]:
            m.o(b,c,(s*x,y,z),(w,d,.014),12,6,(0,s*26,s*21))
        m.path(b,dark,[(s*.015,1.388,.344),(s*.119,1.413,.342),(s*.208,1.454,.266),(s*.26,1.478,.186)],[.023,.042,.038,.002],9,dye=[skin,dark,dark,skin])
        m.path(b,hi,[(s*.058,1.319,.342),(s*.149,1.321,.316),(s*.227,1.352,.232)],[.007,.032,.011],7)
        m.o(b,dark,(s*.055,1.301,.409),(.019,.009,.01),8,4)
        m.path(b,bone,[(s*.107,1.218,.36),(s*.129,1.261,.388),(s*.142,1.32+.029*chief,.367)],[.033,.027,.001],9,dye=[cord,bone,'fff4d1'])
        for j in range(3):
            m.path(b,wine,[(s*(.135+j*.022),1.306-j*.002,.332-j*.02),(s*(.163+j*.019),1.269-j*.009,.316-j*.023)],[.008,.001],5)
    if not armor and not arch:
        for i in range(9):
            z=.259-i*.041
            m.path(b,ink,[(0,1.507,z),(0,1.611,z-.062),(.023*sin(i),1.717+.084*sin(pi*i/9),z-.158)],[(.032,.047),(.051,.044),(.001,.001)],8,dye=[dark,wine if not arch else iron,red if not arch else hi])
    elif armor:
        m.rings(b,'*'+iron,rows((1.421,.265,.218,iron),(1.446,.28,.234,gold),(1.464,.271,.231,iron),(1.574,.269,.237,steel),(1.663,.2,.18,iron),(1.693,.075,.081,gold)),20,z=.115,warp=lambda i,a,p:((p[0],p[1]-.064*abs(sin(a))**3+.009*cos(a*4),p[2]),1))
        m.gem(b,0,1.469,.355,.043,.084,'!ffaf32')
        for s in sides:
            m.path(b,'*'+gold,[(s*.195,1.491,.106),(s*.311,1.554,.087),(s*.381,1.678,.041),(s*(.341 if chief else .406),1.792+.135*chief,-.055)],[.089,.072,.043,.001],9,flat=True,dye=[iron,gold,bone,light])
            m.path(b,'*'+steel,[(s*.221,1.404,.245),(s*.232,1.289,.251),(s*.186,1.163,.26)],[.035,.047,.003],6,flat=True)
            if chief:
                for j in range(3):
                    m.path(b,'*'+gold,[(s*j*.062,1.513,.271),(s*j*.078,1.659,.201),(s*j*.108,1.852-.061*j,.099)],[.025,.038,.001],6,flat=True)
    if arch:
        m.rings(b,'29424b',[(1.124,.25,.219,.092),(1.179,.28,.219,.081),(1.26,.249,.171,.051),(1.442,.235,.124,.015),(1.583,.246,.201,.061),(1.691,.189,.171,.052),(1.745,.105,.12,-.018),(1.773,.018,.03,-.163)],20)
        for s in sides:m.path(b,gold,[(s*.234,1.421,.197),(s*.201,1.565,.212),(s*.128,1.646,.216),(0,1.694,.232)],.011,7)
def weapon(m,style):
    b='Mão-1';x=-.414
    if style=='goblin_archer':
        b='Mão1';x=.414
        nock=m.bone('Encaixe',(x+.035,.685,.117),b)
        arrow=m.bone('Flecha',m.pos(nock),nock)
        m.path(arrow,bone,[(x+.035,.685,.117),(x+.035,.685,.823)],.009,7)
        m.path(arrow,'*'+edge,[(x+.035,.685,.771),(x+.035,.685,.813),(x+.035,.685,.911)],[.016,.037,.001],5)
        m.path(arrow,red,[(x+.035,.685,.129),(x+.035,.685,.211),(x+.035,.685,.264)],[.027,.024,.004],5)
        for s in sides:
            m.path(b,cord,[(x,.685,.283),(x+.028,.685+s*.201,.33),(x+.055,.685+s*.36,.267),(x+.035,.685+s*.48,.153),(x,.685+s*.545,.204)],[.024,.032,.022,.014,.002],9,dye=[boot,gold,cord,cord,light])
            m.path(lambda p:(nock,b,abs(p.y-.685)/.48),bone,[(x+.035,.685+s*.48,.153),(x+.035,.685,.117)],.003,5)
        m.path('Peito',boot,[(-.132,.787,-.205),(-.316,1.309,-.224),(-.329,1.341,-.224)],[.076,.101,.104],12,dye=[cord,boot,gold])
        for i in range(5):
            x=-.316+.06*cos(i*2);z=-.224+.06*sin(i*2);y=1.51+.047*sin(i)
            m.path('Peito',bone,[(x,1.265,z),(x-.08,y,z)],.008,6)
            m.path('Peito',red,[(x-.045,y-.11,z),(x-.072,y-.025,z),(x-.088,y+.018,z)],[.005,.024,.009],6)
        return
    b=m.bone('Arma',m.pos(b),b)
    heavy=style in ('goblin_chief','goblin_armored')
    m.path(b,boot,[(x,.502,.247),(x,.534,.254),(x,.86,.318),(x,.921,.33)],[.032,.046,.031,.044],10,dye=[gold,cord,boot,gold])
    for i in range(6):m.path(b,cord,[(x,.546+i*.051,.256+i*.01),(x,.563+i*.051,.26+i*.01)],.039,8)
    if heavy:
        m.path(b,'*'+steel,[(x,.843,.321),(x,1.279,.414),(x,1.425,.449)],[.046,.04,.003],8)
        for s in sides if style=='goblin_chief' else (1,):
            # One continuous bevel from the dark socket to the honed crescent.
            contour=[(1.004,.006),(.969,.161),(.866,.298),(1.001,.345),(1.151,.353),(1.263,.327),(1.361,.269),(1.229,.164),(1.195,.006)]
            def loop(q,side):
                return [(x+side,y*q+1.118*(1-q),.383+s*(.119+(v-.119)*q)) for y,v in contour]
            rr=[loop(q,side) for q,side in [(.27,-.057),(.81,-.039),(.865,-.035),(1,0),(.865,.035),(.81,.039),(.27,.057)]]
            m.mesh(b,'*'+steel,*loft(rr),[col(c) for c in (steel,'8fa3b2',edge,'f2f7fa',edge,'8fa3b2',steel) for _ in contour],True)
            for side in sides:
                m.path(b,'*'+gold,[(x+side*.055,.998,.383+s*.187),(x+side*.057,1.114,.383+s*.232),(x+side*.055,1.226,.383+s*.175)],[.002,.013,.002],6)
        m.o(b,'*'+gold,(x,1.118,.374),(.076,.079,.076),10,6)
    else:
        m.path(b,'*'+gold,[(x,.924,.149),(x,.87,.318),(x,.896,.484)],[.008,.043,.015],8)
        m.path(b,'*'+steel,[(x,.891,.323),(x,.983,.337),(x,1.19,.418),(x,1.362,.547),(x,1.468,.687)],[(.021,.062),(.027,.099),(.025,.087),(.019,.069),(.001,.001)],4,(1,0,0),True,[steel,edge,'8fa3b2',edge,'eef6fa'])
        m.path(b,'*'+edge,[(x,.954,.421),(x,1.185,.504),(x,1.35,.611),(x,1.468,.687)],[.014,.014,.011,.001],6)
    if style in ('skeleton','goblin_armored'):
        b=m.bone('Escudo',m.pos('Mão1'),'Mão1');x=.415
        for i,(w,c) in enumerate([(.341,'*'+gold),(.319,'*'+iron),(.273,'*'+steel),(.252,'*'+iron)]):
            m.o(b,c,(x,.757,.383+i*.023),(w,1.19*w,.081),16,6)
        for s in sides:
            m.path(b,'*'+gold,[(x,.535,.505),(x+s*.141,.749,.52),(x,.952,.505)],.012,6)
        m.gem(b,x,.752,.528,.059,.121,'!ef562c')

def sentinel(m):
    armature(m);m.aim=(0,.907,.42) if m.name in ('goblin','skeleton') else (0,.977,.21);chief=m.name=='goblin_chief';armor=chief or m.name=='goblin_armored';arch=m.name=='goblin_archer';sk=m.name=='skeleton';g=m.name=='golem'
    m.skin,m.hi,m.dark=('83734c','be955b','482838') if chief else ('77924e','b4bd62','354337') if not arch else ('529078','98c38c','193537')
    b='Peito';a='Bacia';h='Cabeça';c=iron if armor else boot
    if g:
        for i,(at,par) in enumerate((((0,1.0,.1),'Peito'),((0,1.2,0),'Peito'))):m.bone('Casca'+str(i),at,par)
        m.bone('Maos',(0,.62,.5),'Peito');basalt(m);runes(m);return shell(m)
    if not sk:
        gobface(m,chief,armor,arch)
        m.rings(bind(a,b,.824,.099),m.skin,[(.621,.202,.139),(.717,.211,.151),(.823,.183,.133),(.937,.237,.164,.021),(1.056,.299,.218,.022),(1.131,.342,.193,.018),(1.189,.214,.154,.042),(1.266,.136,.122,.102)],20)
        if armor:
            for i in range(4):
                y=.804+i*.086;w=.226+i*.035;d=.175+i*.023
                m.rings(b,'*'+iron,rows((y,w,d,gold),(y+.018,w+.008,d+.005,steel),(y+.031,w+.004,d,iron),(y+.099,w-.006,d-.011,steel)),16,z=.013,p=.82,warp=lambda i,a,p:((p[0],p[1]-.044*cos(a*2),p[2]),1))
            m.gem(b,0,1.019,.273,.067,.106,'!ff933a')
        else:
            m.path(b,boot,[(-.256,1.175,-.062),(-.24,1.151,.15),(-.105,1.039,.236),(.052,.931,.202),(.175,.793,.095)],[(.066,.028)]*5,8,(1,1,0))
            m.gem(b,-.104,1.045,.254,.036,.044,ice if arch else red)
    else:ossuary(m)
    belt(m,a,.755,.233,.172)
    mantle(m,a,'256065' if arch else wine if chief or sk else cord,.256,.723,.201,9,.343 if armor or sk else .26)
    for s in sides:
        u='Braço'+str(s);v='Cotovelo'+str(s);hand='Mão'+str(s);leg='Coxa'+str(s);shinB='Joelho'+str(s);ft='Pé'+str(s)
        for b1,b2,size in [(u,v,.106),(v,hand,.086),(leg,shinB,.114),(shinB,ft,.091)]:
            p=m.pos(b1);q=m.pos(b2);axis=(1,0,0)
            if sk:
                for j in (-1,1) if b1 in (v,shinB) else (0,):
                    d=V((j*.022,0,0))
                    m.path(b1,bone,[p,p.lerp(q,.14)+d,p.lerp(q,.56)+d,p.lerp(q,.87)+d,q],np.array([.46,.31,.221,.31,.45])*size*(.77 if j else 1),9,axis,dye=[cord,bone,bone,bone,cord])
                m.o(b1,bone,p,(.055,.051,.053),10,6)
            else:
                m.path(lambda pt:(b1,b2,ease(((pt-p).dot(q-p)/(q-p).length_squared-.76)/.44)),c if b1 in (leg,shinB) else m.skin,[p.lerp(q,t) for t in (-.13,.09,.37,.76,1,1.17)],np.array([.72,1.12,1.14,.85,.83,.54])*size,12,axis)
            if b1 in (v,shinB) and (not sk or s==1):
                for i in range(3):
                    t=.145+i*.247
                    m.path(b1,'*'+iron if armor else boot,[p.lerp(q,t+h) for h in (0,.045,.23,.251)],np.array([1.18,1.24,1.11,1.1])*size*(1-i*.088),10,axis,dye=[gold if armor else cord,steel if armor else boot,c,gold if armor else cord])
        shin(m,ft,.234*s,-.019,iron if armor else boot,armor or sk)
        claws(m,hand,s*.414,.68,.283,s,bone if sk else boot,.81 if sk else 1)
        if armor or (s==-1 and not arch):
            for j in range(2):
                y=1.001+j*.1;w=.169-j*.009
                m.rings(u,'*'+iron,rows((y,w,.18,gold),(y+.021,w+.005,.186,steel),(y+.09,w*.84,.149,iron),(y+.144,w*.46,.09,steel),(y+.153,w*.24,.061,gold)),12,x=s*(.349-j*.029),z=.03,p=.8)
            for j in range(3 if armor else 1):
                m.path(u,'*'+edge,[(s*(.297+j*.047),1.223-j*.033,.037),(s*(.348+.065*j),1.311-.049*j,.04),(s*(.41+j*.092),1.39+.073*chief-j*.076,.021)],[.052,.036,.001],7,flat=True,dye=[iron,gold,bone])
        if chief:
            m.path(b,wine,[(s*.159,1.175,-.099),(s*.266,.933,-.228),(s*.352,.552,-.307),(s*.503,.219,-.428)],[(.174,.043),(.258,.049),(.236,.037),(.008,.003)],9,(1,0,0),dye=[rust,wine,rust,wine])
    weapon(m,m.name)
def ossuary(m):
    b='Peito';h='Cabeça'
    m.rings(h,bone,[(1.226,.094,.098,.188),(1.292,.108,.135,.172),(1.341,.154,.154,.146),(1.419,.173,.177,.13),(1.492,.176,.174,.12),(1.571,.15,.149,.102),(1.608,.092,.106,.101),(1.621,.046,.049,.1)],20,p=.81)
    m.o(h,ink,(0,1.241,.284),(.107,.048,.044))
    m.panel(h,ink,[(0,1.382,.318),(-.035,1.318,.314),(0,1.324,.321),(.035,1.318,.314)])
    for i in range(7):
        x=(i-3)*.026
        for j in range(2):m.o(h,bone,(x,1.221+j*.041,.327-3*x*x),(.013,.02,.012),7,5)
    for s in sides:
        m.o(h,ink,(s*.082,1.403,.289),(.072,.06,.025),14,7,(0,s*24,s*17))
        m.o(h,'!54fffe',(s*.078,1.401,.315),(.02,.021,.009),10,6)
        m.path(h,bone,[(s*.021,1.439,.31),(s*.089,1.46,.295),(s*.177,1.467,.209)],[.021,.034,.017],9)
        m.path(h,bone,[(s*.141,1.36,.21),(s*.134,1.272,.221),(s*.091,1.189,.27),(0,1.181,.294)],[.036,.022,.031,.031],9)
        for i in range(5):
            y=.883+i*.054;w=.147+sin(i*.77)*.072
            m.path(b,bone,[(s*.014,y+.038,-.087),(s*w*.74,y+.062,-.088),(s*w,y+.042,0),(s*w*.809,y,.113),(s*.029,y+.01,.164)],[(.014,.019),(.021,.024),(.022,.024),(.018,.023),(.011,.013)],8,(0,1,0),dye=[cord,bone,bone,bone,bone])
        m.path(b,bone,[(0,1.131,.131),(s*.151,1.171,.102),(s*.283,1.128,.021)],[.032,.029,.042],9)
        m.path('Bacia',bone,[(0,.648,0),(s*.149,.644,.038),(s*.184,.751,0),(s*.064,.767,-.054)],[.044,.063,.061,.045],9)
    for i in range(11):
        m.rings(b,bone,[(.766+i*.047,.051,.048),(.797+i*.047,.06,.06),(.811+i*.047,.04,.04)],9,z=-.069+.134*(i/10)**3)
    m.path(b,bone,[(0,.891,.15),(0,1.038,.158),(0,1.139,.138)],[.013,.037,.041],8)
    m.gem(b,0,1.042,.186,.032,.072,'!54fffe')
    for i in range(2):m.rings(b,wine,[(1.111+.041*i,.15,.124),(1.152+.041*i,.196,.159),(1.189+.041*i,.15,.147)],16,z=.046)
def basalt(m):
    b='Peito';h='Cabeça';a='Bacia';rock='45435a';slate='696481';lava='!fe6523'
    def stone(b,at,r,seed=0,c=rock):
        x,y,z=at;w,d,l=r
        def cut(i,a,p):
            q=1+.074*cos(a*3+seed)+.031*sin(i*2+a*5)
            return (x+(p[0]-x)*q,p[1]+.059*d*sin(seed+2*a),z+(p[2]-z)*q),.9+.16*cos(a*5+seed)
        m.rings(b,c,rows(*[(y+t*d,w*k,l*k,j) for t,k,j in [(-.95,.626,ink),(-.72,.94,iron),(.44,1,c),(.81,.85,slate),(.97,.56,steel)]]),9,x,z,.68,cut,True)
    stone(a,(0,.683,0),(.277,.163,.205));stone(b,(0,.986,.005),(.437,.312,.245),2)
    stone(h,(0,1.378,.088),(.193,.206,.163),1)
    for i in range(3):
        m.rings(b,lava if i==1 else iron,[(.718+i*.06,.216,.174),(.782+i*.06,.224,.185)],10)
    for s in sides:
        m.path(h,lava,[(s*.012,1.38,.268),(s*.095,1.395,.268),(s*.172,1.426,.217)],[.008,.021,.006],6)
        m.path(h,'*'+gold,[(s*.032,1.419,.268),(s*.151,1.468,.224),(s*.213,1.596,.172),(s*.233,1.71,.091)],[.026,.046,.031,.001],6,flat=True)
        for i in range(3):
            m.path(b,'*'+gold,[(s*.004,.887+i*.078,.268),(s*.184,.938+i*.078,.243),(s*.319,1.066+i*.078,.19)],[.013,.028,.005],5,flat=True)
        for n,k,r in [('Coxa','Joelho',.131),('Joelho','Pé',.143),('Braço','Cotovelo',.176),('Cotovelo','Mão',.192)]:
            u=n+str(s);v=k+str(s);p=m.pos(u);q=m.pos(v)
            m.path(u,lava,[p,q],r*.63,8)
            stone(u,p.lerp(q,.47)+V((s*.054 if n in ('Braço','Cotovelo') else 0,0,0)),(r,r*1.25,r),s*r*17)
            m.path(u,'*'+gold,[p.lerp(q,.64),p.lerp(q,.726)],r*1.041,9)
        u='Braço'+str(s);f='Pé'+str(s);hand='Mão'+str(s)
        stone(u,(s*.39,1.182,.015),(.235,.201,.223),3)
        for i in range(3):
            m.path(u,slate,[(s*(.323+.102*i),1.251-.046*i,0),(s*(.392+.107*i),1.395-.055*i,-.016),(s*(.421+.124*i),1.632-.152*i,-.094)],[.095,.062,.001],6,flat=True,dye=[iron,slate,gold])
        stone(hand,(s*.478,.608,.326),(.167,.176,.162),5)
        for i in range(4):
            stone(hand,(s*(.377+i*.066),.539,.442),(.046,.092,.071),i)
        m.rings(f,rock,rows((0,.164,.215,iron),(.054,.179,.23,rock),(.149,.169,.199,slate),(.194,.123,.121,rock)),9,x=s*.228,z=.056,p=.63,flat=True)
        for i in range(3):stone(f,(s*(.127+.095*i),.063,.226),(.064,.062,.1),i)
    m.gem(b,0,1.042,.283,.095,.152,lava)
    m.gem(h,0,1.491,.261,.027,.06,lava)
def sent_pose(m,role,t):
    f,R,P,S=posekit();w=t*tau;walk=role in ('Move','Run');run=role=='Run';stone=m.name=='golem';arch=m.name=='goblin_archer'
    fall=ease((t-.12)/.75) if role=='Death' else 0;hit=sin(t*pi)**.78 if role=='Hit' else 0
    wind=strike=0
    if role=='Attack':
        wind=motion(t,(0,0),(.52,1),(.7,.94),(.95,0),(1,0));strike=ease((t-.686)/.291)
    lift=.007*sin(w)-.039*wind-.043*strike-.041*hit
    if walk:lift=(.039 if run else .019)*-cos(w*2)-.019
    P('Bacia',.028*sin(w) if walk else .008*sin(w),lift-.487*fall,.146*strike-.049*wind-.077*hit-.094*fall)
    R('Bacia',-85*fall,(-9 if run else -5)*cos(w) if walk else 0,12*fall)
    R('Peito',2.2*sin(w-.63)+(14 if run else 4 if walk else 0)-18*wind+23*strike-29*hit+8*fall,(-32*wind+26*strike)*(0 if stone else 1)+(18 if run else 11 if walk else 3)*cos(w)+hit*11,7*wind-13*strike+14*hit)
    R('Cabeça',-1.4*sin(w-1.34)-8*run+9*wind-11*strike-12*hit+31*fall,17*wind-14*strike-7*sin(w+.83),7*hit-12*fall)
    for s in sides:
        k=str(s);q=w+pi*(s<0)
        dz=(.295 if run else .181)*cos(q) if walk else 0
        dy=(.19 if run else .111)*max(0,-sin(q))**1.6 if walk else 0
        knee='Joelho'+k;hip='Coxa'+k;ft='Pé'+k
        p=m.pos(knee)-m.pos(hip);r=m.pos(ft)-m.pos(knee)
        u=math.hypot(p.y,p.z);v=math.hypot(r.y,r.z)
        z=p.z+r.z+dz-.146*strike+.049*wind+.077*hit
        y=-p.y-r.y-dy+lift
        d=min(u+v-.00001,math.hypot(z,y))
        a=math.acos(min(1,(u*u+d*d-v*v)/(2*u*d)));e=math.acos(min(1,(v*v+d*d-u*u)/(2*v*d)))
        up=math.degrees(atan2(p.z,-p.y)-atan2(z,y)-a);low=math.degrees(atan2(r.z,-r.y)-atan2(z,y)+e)
        R(hip,up+14*fall,s*7*fall,s*9*fall);R(knee,low-up+41*fall);R(ft,-low+dy*108+19*fall)
        swing=(33 if run else 19)*cos(q) if walk else 3*sin(w+.74*s)
        arm=swing+hit*23-37*fall;fore=-17*run-7*hit;wrist=0;abduct=s*(4+9*run+23*hit+33*fall)
        if arch:
            if s==1:
                arm-=59*(wind+strike);fore+=21*(wind+strike);wrist=38*(wind+strike)
            else:arm-=14*wind;fore-=52*wind;abduct+=33*wind
        elif s<0 or stone:
            arm+=(-105 if stone else -82)*wind-48*strike
            fore+=-29*wind+(33 if stone else 17)*strike
            wrist=78*wind+122*strike if not stone else 23*strike
            abduct+=s*(19*wind+4*strike)
        else:arm+=31*wind+24*strike;fore-=17*wind
        R('Braço'+k,arm,(-18 if s>0 else 38)*(wind+strike) if arch else 4*s,abduct)
        R('Cotovelo'+k,fore,0,0)
        R('Mão'+k,wrist,(-55 if s<0 and not stone else 39 if s>0 and arch else 0)*(1-wind-strike),(8*s if not stone else 0)+s*11*wind)
    if role=='Death':
        # Stumble, buckle through one knee, then let the arms and head settle.
        impact=ease((t-.27)/.51);settle=ease((t-.72)/.28);kneel=sin(pi*fall)
        R('Bacia',-86*impact+6*kneel,6*fall,4*fall)
        R('Peito',-17*kneel+5*settle,-14*fall,-7*impact)
        R('Cabeça',-22*kneel+13*settle,29*fall,8*impact)
        for s in sides:
            k=str(s)
            R('Coxa'+k,-(47+9*s)*kneel-7*impact,11*s*fall,13*s*fall)
            R('Joelho'+k,(88+17*s)*kneel+23*impact)
            R('Pé'+k,-39*kneel+8*impact,22*s*fall)
            R('Braço'+k,-32*kneel+21*impact,4*s, s*(5+54*impact+11*kneel))
            R('Cotovelo'+k,24*fall,0,-s*11*impact)
            R('Mão'+k,10*impact,(-55 if s<0 and not stone else 0)*(1-impact),s*(8+42*impact))
    if arch:
        if role=='Attack':draw(m,f,R,P,S,t)
        else:S('Flecha',.001,.001,.001)
    return f
def draw(m,f,R,P,S,t):
    # solve both elbows around the nock, with the bow vertical in world space
    u=ease(t/.46);draw=ease((t-.27)/.51)*(1-ease((t-.893)/.072))
    chest=rot(0,-47*u,0);R('Peito',chest);R('Cabeça',0,42*u,0)
    P('Bacia',0,-.013*u,0)
    a=m.pos('Peito')
    for s in sides:
        k=str(s);arm='Braço'+k;fore='Cotovelo'+k;hand='Mão'+k
        shoulder=m.pos(arm);p=m.pos(fore)-shoulder;q=m.pos(hand)-m.pos(fore)
        goal=V((-.027 if s>0 else .008,1.259,.673 if s>0 else .507-.316*draw))
        target=m.pos(hand).lerp(a+chest.inverted()@(goal-a),u)
        ray=target-shoulder;n=ray.normalized();ref=V((s,-.75,-.81))
        d=min(ray.length,p.length+q.length-.0001)
        x=(p.length_squared-q.length_squared+d*d)/(2*d)
        elbow=n*x+(ref-n*ref.dot(n)).normalized()*sqrt(max(0,p.length_squared-x*x))
        first=p.rotation_difference(elbow);second=q.rotation_difference(n*d-elbow)
        R(arm,first);R(fore,first.inverted()@second);R(hand,second.inverted()@chest.inverted())
    P('Encaixe',0,0,-.316*draw)
    r=.001+.999*ease((t-.27)/.13)*(1-ease((t-.915)/.075))
    S('Flecha',r,r,r)
    P('Flecha',0,0,.44*ease((t-.903)/.097))
def runes(m):
    b='Peito';lava='!ff7731'
    for s in sides:
        for i in range(4):
            x=s*(.314+i*.067);y=1.283-.042*i
            m.path('Braço'+str(s),'*'+gold,[(x-.025*s,y+.027,.202),(x,y-.027,.23),(x+.025*s,y+.027,.202)],.009,5)
        for u,y,z,x,w in [('Cotovelo',.809,.348,.473,.071),('Joelho',.265,.154,.228,.062)]:
            m.gem(u+str(s),x*s,y,z,w,w*1.23,lava,steel)
        for i in range(4):
            m.path(b,iron,[(s*.114,1.238,-.06),(s*(.231+.066*i),1.297,-.152),(s*(.317+.068*i),1.39+.13*sin(i*1.26),-.296)],[.091,.054,.001],7,flat=True,dye=[iron,steel,gold])
        m.path(b,lava,[(s*.051,.972,.256),(s*.128,.94,.261),(s*.119,.887,.253),(s*.191,.831,.224)],[.013,.011,.007,.001],5)
        for j in range(3):
            x=s*(.086+j*.075)
            m.path('Bacia',iron,[(x,.764,.184),(x*1.21,.627,.209),(x*1.43,.487+.025*j,.19)],[(.051,.028),(.059,.051),(.004,.002)],5,(1,0,0),True,[gold,rockshade(j),ink])
    m.hoop(b,'*'+gold,(0,1.047,.259),.172,.169,.013,28)
    for i in range(12):
        a=i*pi/6
        m.path(b,lava,[(r*sin(a),1.047+r*cos(a),.277) for r in (.152,.178)],.006,5)
    m.path('Cabeça','*'+gold,[(0,1.397,.267),(0,1.287,.274),(0,1.222,.247)],[(.022,.017),(.053,.025),(.007,.005)],6,(1,0,0),True)
def rockshade(j):return (steel,iron,'57516b')[j]
def shell(m):
    """Plates over the breast (Casca0) and shoulders (Casca1), and the boulder it tears from the ground."""
    for s in sides:
        for i,(y,w) in enumerate([(1.17,.2),(1.03,.17),(.88,.13)]):
            v=[(s*.03,y+.075,.3),(s*(w+.06),y+.09,.27),(s*(w+.13),y,.215),(s*(w+.03),y-.085,.27),(s*.03,y-.06,.31)]
            m.panel('Casca0',['7d7a94','696481','57516b'][i],v,.05,True)
        for i in range(3):
            a=.35+i*.62;x=s*(.4+.17*sin(a));z=.02+.24*cos(a)
            m.path('Casca1','7d7a94',[(s*.36,1.34,.02),(x,1.33,z*.75),(s*(.43+.23*sin(a)),1.12,z*1.12)],[(.12,.05),(.15,.05),(.05,.03)],6,None,True,['57516b','7d7a94','9a97ad'])
    import random
    r=random.Random(3);c=m.pos('Maos')
    def cut(i,a,p):
        q=1+.13*cos(a*3+i*1.7);return (p[0]*q,p[1],c.z+(p[2]-c.z)*q),.82+.3*r.random()
    m.rings('Maos','57516b',[(c.y+y*1.15,w*1.15,w*1.05,0) for y,w in ((-.26,.12),(-.17,.25),(0,.3),(.16,.24),(.26,.1))],9,0,c.z,1,cut,True)
