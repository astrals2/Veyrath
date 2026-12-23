"""Romaria • retratos, indumentária e ofícios dos habitantes."""
from vigilia import *
from sentinelas import shin
# altura total, compleição, tez, cabelo, penteado, tecido principal, forro, traje, adereço
people={
'avelume/mestra-ines':('Mestra Inês','Há quarenta anos acerto o relógio pela fonte. Hoje a sombra parou na direção da Coroa.',1.81,0,1,'d1c3bc','coque','46325f','b44656','talar','agulha'),
'avelume/feirante':('Dália, a feirante','Guardei alguns frascos debaixo da banca. Depois do anoitecer, até os guardas vêm me pedir um.',1.69,0,3,'452635','trança','91314a','ed9951','saia','bolsas'),
'avelume/ferreira':('Brígida, a ferreira','Deixe a lâmina na bigorna. Quero ver se o fio aguenta o ferro que veio da torre.',1.83,2,2,'aa4235','cauda','39354a','b35332','avental','martelo'),
'avelume/tomas':('Tomás','Fui buscar água pra oficina. O balde voltou cheio de cinza.',1.72,1,1,'412636','curto','264752','b95a35','curto','rolo'),
'avelume/lia':('Lia','Este fio era branco. Bastou mergulhar a ponta na fonte pra ficar cor de sangue.',1.56,0,0,'753436','duplo','3f4869','cd5468','saia','flor'),
'avelume/nilo':('Nilo','Se vir uma luz no caminho da torre, conte os passos. Ontem dei cem e voltei à praça.',1.66,1,3,'222435','preso','34625c','e1ae55','curto','lanterna'),
'avelume/guardia':('Raquel, a guardiã','Passe pelo portão antes do sino. Depois do terceiro toque, eu abaixo a grade.',1.94,2,2,'272334','cauda','273655','95334a','guarda','lança'),
'avelume/arquivista':('Elias, o arquivista','A tinta sumiu de todos os decretos do rei. Só restaram as sentenças de morte.',1.84,1,0,'998f91','liso','2e4656','8671a3','talar','livro'),
'coroa-partida/espectro':('O rei sem nome','Ouço alguém bater debaixo do trono. Conheço esse anel contra a pedra. É o meu.',2.06,1,4,'b0ddd8','longo','23415b','50cdc9','fantasma','coroa'),
'coroa-partida/batedora':('Mara, a batedora','Entre pela torre leste. Na escada, pise junto à parede. O meio dos degraus cede.',1.77,0,2,'593044','curto','303748','a83547','curto','aljava'),
'quatro-fontes/barqueira':('Célia, a barqueira','Fale baixo. Desde a queda da estrela, o lago devolve as vozes de quem se afogou.',1.79,0,3,'22253c','trança','24475a','5fafa1','saia','remo'),
'quatro-fontes/sacerdote':('Irmão Gaspar','Deixei as quatro taças vazias ao entardecer. Ao nascer da lua, uma delas transbordou.',1.93,1,2,'3a2930','preso','544162','e3c08a','talar','sol'),
'primeira-neve/eremita':('Amaro, o eremita','Amarrei sinos aos arcos pra ouvir o degelo. Se tocarem sem vento, procure abrigo.',1.89,3,1,'d3c9bb','barba','384869','b4c6d6','inverno','sinos'),
'tecedeira/romeira':('Constança, a romeira','Vim seguindo um fio de cobre desde o rio. Aqui ele se enfia debaixo da pedra.',1.75,0,1,'38282e','longo','723449','da8948','talar','cajado'),
'tecedeira/oleiro':('Simão, o oleiro','Encoste o ouvido neste jarro. Toda peça que queimo aqui guarda o barulho do rio.',1.77,3,3,'402932','barba','604036','4a9d93','avental','jarro'),
'pavio/faroleira':('Luzia, a faroleira','Já troquei o pavio três vezes. Assim que a chama fica azul, vem um sopro da escada.',1.81,0,0,'dfc49a','cauda','27355b','4eadd7','inverno','lanterna'),
'raposas/prisioneiro':('Bento, o prisioneiro','Não olhe pra cá. A capitã traz a chave presa ao cinto, do lado da faca.',1.74,1,2,'423034','liso','514557','9d4b42','trapos','grilhões'),
'agulhas/mestre':('Mestre Baltasar','Reconheço cada casco deste cais pelo rangido. Hoje de madrugada ouvi um a mais.',1.95,3,3,'a9a6a0','barba','243650','b94939','casaco','âncora'),
'agulhas/aprendiz':('Rui, o aprendiz','O mestre mandou conferir as amarras. Alguém cortou as cordas por baixo da água.',1.67,1,1,'b05b37','curto','2b5869','d19951','curto','corda'),
'agulhas/peixeira':('Rosa, a peixeira','Abra a barriga de qualquer peixe da banca. Vai achar uma agulha preta lá dentro.',1.74,2,2,'311f2d','coque','3f5063','a93b51','avental','peixe'),
'agulhas/mercador':('Duarte, o mercador','A última jangada trouxe aço e remédios. O barqueiro deixou a carga e se recusou a pisar no cais.',1.91,3,1,'412639','preso','573556','c28c4d','casaco','bolsas'),
'mil-cartas/espirito':('A última carta','Ainda lembro a primeira palavra. Se eu lembrar o nome no envelope, talvez consiga partir.',1.89,0,5,'efe2db','longo','653657','f293ac','fantasma','flores'),
'mil-cartas/druida':('Íria, a druida','Ande entre as raízes. Se uma flor chamar pelo seu nome, espere que ela termine de ler.',1.98,0,3,'386059','trança','204441','acb653','talar','galhos'),
'nona-lua/juiza':('Juíza Severina','Guarde a lâmina até o gongo soar. Na última disputa precisei enterrar os dois.',1.94,0,0,'252034','coque','3b233f','c02b46','guarda','leque'),
'trigo/moleiro':('Dinis, o moleiro','Tranquei a mó antes de dormir. De manhã havia farinha vermelha até na soleira.',1.85,3,1,'75402b','barba','52414c','dfa559','avental','saco'),
'trigo/lavradora':('Alda, a lavradora','Olhe a fileira vermelha. Plantei o trigo em linha reta, e agora ele faz uma curva até o poço.',1.82,2,3,'392536','duplo','584332','b73c36','saia','trigo'),
'trigo/caseiro':('Vicente, o caseiro','Deixei a porteira aberta pra você. Feche quando passar. O gado anda fugindo do moinho.',1.79,1,2,'636073','curto','364939','ae7846','casaco','chaves')}
def face(m):
    b='Rosto';c=m.skin;hair=m.hair;style=m.style;f=m.fem;g=m.ghost
    eyes=b if g else m.bone('Olhos',(0,1.564+.002*(m.seed%4),.116),b)
    w=m.width;eye='!'+m.trim if g else ['407077','99502c','598383','855238'][m.seed%4]
    # jaw, cheekbones, brow ridge, skull. Wrapped eye contours with two catchlights
    m.rings(b,c,[(1.441,.023*w,.034,.068),(1.457,.052*w,.064,.046),(1.484,.081*w,.086,.027),(1.523,.108*w,.103,.014),(1.567,.118*w,.111,.007),(1.605,.121*w,.113,.006),(1.659,.123*w,.11,.002),(1.703,.105*w,.101,-.001),(1.735,.064*w,.063,-.002),(1.747,.019,.019,0)],32,p=.86)
    def skinpt(x,y,z=0):
        return (x*w,y,.1205-.17*max(0,1.526-y)-3.47*x*x+z)
    for s in sides:
        m.o(b,c,(s*.115*w,1.544,-.002),(.023,.037,.02),12,7,(0,0,-s*13))
        m.o(b,'b56d58' if not g else m.trim,(s*.123*w,1.545,.011),(.009,.021,.009),9,5)
        h=1.564+.002*(m.seed%4);k=1 if f else .766
        def point(x,y,d=.003):return skinpt(s*x,h+y*k,d)
        b=eyes
        if not g:
            m.panel(b,'fff1df',[point(x,y,.002) for x,y in [(.018,-.003),(.026,.011),(.051,.015),(.074,.01),(.081,.005),(.069,-.01),(.046,-.014),(.028,-.011)]],.005)
        for color,r,d in [(ink,1,.006),(eye,.805,.008)]:
            m.o(b,color,point(.05,0,d),(.015*r*w,.017*r*k,.004),16,8,(0,s*19,0))
        if not g:
            m.o(b,ink,point(.05,.003,.012),(.0068,.011*k,.002),12,6,(0,s*19,0))
            m.o(b,'fff9eb',point(.044,.008,.014),(.004,.004,.002),8,5)
            m.o(b,light,point(.054,-.008,.012),(.002,.002,.001),7,4)
        m.path(b,ink,[point(x,y,.009) for x,y in [(.017,-.002),(.029,.011),(.052,.015),(.074,.012),(.092,.019)]],[.0009,.0028,.0036,.004,.0001],7)
        m.path(b,ink,[point(.041,-.014),point(.067,-.011),point(.08,.003)],[.0003,.0012,.0006],5)
        b='Rosto'
        m.path(b,hair if not g else m.trim,[point(.017,.027),point(.054,.039),point(.076,.038),point(.091,.031)],[.002,.005 if f else .007,.003,.0002],7)
        if f or m.prop in ('sol','bolsas','coroa'):
            m.hoop(b,'*'+gold,(s*.127*w,1.503,.023),.013,.021,.0028,12)
            m.gem(b,s*.127*w,1.471,.023,.007,.015,m.trim)
        if m.prop in ('aljava','grilhões','lança','leque') and s<0:
            m.path(b,rust,[point(.083,.046,.006),point(.074,.014,.008),point(.062,-.038,.005)],[.0004,.0027,.0002],6)
        if m.prop=='livro':
            m.hoop(b,'*'+gold,(s*.052,h,.133),.043,.034,.0026,24,(0,s*16,0))
            m.path(b,'*'+gold,[(0,h+.006,.137),(s*.013,h+.004,.139)],.0026,5)
    m.rings(b,c,[(1.521,.005,.009,.114),(1.526,.014,.013,.118),(1.534,.01,.014,.119),(1.558,.005,.006,.116)],10)
    b=m.bone('Boca',(0,1.493,.115),'Rosto')
    m.path(b,'733742' if not g else ink,[skinpt(x,1.495+q,.005) for x,q in [(-.028,-.001),(-.009,.001),(.002,0),(.014,.001),(.029,.001)]],[.0003,.0018,.0013,.0016,.0002],6)
    if f:m.path(b,'d7877b' if not g else m.trim,[skinpt(x,1.49,.006) for x in (-.016,0,.015)],[.0005,.002,.0005],6)
    b='Rosto'
    if style=='barba' or m.prop in ('coroa','bolsas') and not f:
        for s in sides:
            m.path(b,hair,[(s*.002,1.514,.117),(s*.031,1.515,.115),(s*.068,1.489,.099)],[.006,.012,.002],8)
            for i in range(6):
                t=i/5;d=.165 if m.prop=='sinos' else .069
                m.path(b,hair,[(s*t*.099,1.476+.06*t*t,.098-.054*t*t),(s*t*.087,1.44+.035*t,.077-.034*t*t),(s*t*.072,1.427-d*(1-t)+.01*cos(i*4),.105-.063*t*t)],[(.019,.017),(.026,.023),(.001,.001)],8,(1,0,0),dye=[.49,1,.65])
    if g or m.prop in ('galhos','agulha','leque'):m.gem(b,0,1.617,.121,.009,.017,'!'+m.trim if g else wine)
def hairdo(m):
    b='Rosto';c=m.hair;w=m.width;style=m.style
    def dome(i,a,p):
        x,y,z=p;k=(1+cos(a))*.5
        return (x,y-(1-k**3)*[.131,.079,.034,.007,0,0][i],z),.92+.065*cos(a*13)
    m.rings(b,c,[(1.621,.142*w,.134,-.007),(1.654,.152*w,.148,-.009),(1.696,.144*w,.146,-.013),(1.733,.111*w,.117,-.019),(1.753,.064*w,.071,-.021),(1.768,.003,.004,-.027)],28,warp=dome)
    def lock(at,wid,axis=(1,0,0),tone=1):
        m.path(b,c,at,[(wid*q,wid*r) for q,r in [(.55,.36),(1,.63),(.92,.55),(.53,.3),(.01,.01)]],8,axis,dye=[.61*tone,1.19*tone,.91*tone,.69*tone,.43*tone])
    part=[-.042,.047,-.015,.007][m.seed%4]
    for i in range(9):
        t=(i-4)/4;x=.116*t;dx=part*.3+.015*sin(i*1.8);z=.144-.062*t*t
        y=1.608+.022*sin(7.9*i+m.seed)+.017*abs(t)-(.033 if i==4 and m.prop not in ('leque','agulha') else 0)
        if style in ('barba','coque','preso'):y+=.032
        if style=='curto':y-=.012
        lock([(part+.027*t,1.737,.025),(x*.66+part*.57,1.714-.04*abs(t),z*.77),(x+dx,1.679-.026*abs(t),z),(x-dx*.43,1.646-.013*abs(t),z+.002),(x-.021*sgn(part),y,z+.005)],.023+.007*(i%2),tone=.91+.16*sin(i*2.7))
    for s in sides:
        for i in range(8):
            a=1.04+i*.28;xx=w*s*sin(a);z=cos(a);l=.06+.016*cos(i*4)
            if style in ('longo','liso'):l+=.395 if style=='longo' else .132
            if style=='curto':l-=.086
            if style in ('preso','barba','coque','duplo','cauda'):l-=.057
            lock([(xx*.061,1.732,z*.071-.024),(xx*.126,1.648,z*.139-.014),(xx*.137,1.56,z*.14-.021),(xx*(.135+.016*sin(i)),1.497-l*.48,z*.148-.029-l*.23),(xx*(.148+.045*sin(3*i)),1.467-l+.046*cos(i*3.75),z*.17-.034-l*.36)],.033,(s*cos(a),0,-sin(a)),.9+.12*sin(i*1.5))
        if m.fem:
            lock([(s*.087*w,1.689,.07),(s*.103*w,1.605,.09),(s*.109*w,1.521,.089),(s*.107*w,1.452,.097),(s*.097*w,1.365+.036*s,.134)],.017)
        if style=='duplo' or (s>0 and style in ('preso','coque')):
            x=s*.125 if style=='duplo' else 0;z=-.067 if style=='duplo' else -.115
            m.o(b,c,(x,1.715,z),(.079,.083,.079),16,9)
            for i in range(3):m.hoop(b,m.trim,(x,1.661+.012*i,z),.072,.071,.006,16,(90,0,0))
    if style=='cauda':
        m.o(b,m.trim,(0,1.694,-.122),(.061,.071,.069))
        for i in range(7):
            a=i*tau/7;d=sin(a)*.061
            lock([(0,1.7,-.124),(d,1.764,-.23+cos(a)*.041),(d*1.33,1.629,-.294+cos(a)*.064),(d*.88,1.444,-.279+cos(a)*.041),(.058+d,1.265+.089*sin(a*3),-.347+cos(a)*.023)],.034)
    if style=='trança':
        for i in range(11):
            for s in sides:
                m.o(b,c,(s*.019,1.501-.041*i,-.139-.008*i),(.031,.048,.037),10,6,(0,0,-s*31))
        m.o(b,m.trim,(0,1.069,-.224),(.041,.022,.035))
        m.path(b,c,[(0,1.068,-.224),(0,1.019,-.222),(.019,.924,-.24)],[.028,.043,.003],8)
def rosette(m,b,x,y,z,c,r):
    for i in range(5):
        a=i*tau/5
        m.o(b,c,(x+r*.57*sin(a),y+r*.57*cos(a),z),(.36*r,.6*r,.18*r),8,5,(0,0,-i*72))
    m.o(b,'*'+gold,(x,y,z+.009),(r*.3,r*.3,r*.28),8,5)
STRIPS=8;TOP=.83
CUT={} # shape of the skirt being modelled: hem height, middle joint, radii
def girth(y):
    # half width and depth of the skirt at a height
    t=clamp((TOP-y)/(TOP-CUT['hem']));return (.205+(CUT['r']-.205)*t)*CUT['w'],.162+.03*t
def strips(m,hem,skirt):
    """eight strips of two joints around the hips: the engine swings them and the legs push them (src/character/skirt.js)."""
    CUT.update(hem=hem,r=skirt,w=m.w,mid=(TOP+hem)/2)
    for i in range(STRIPS):
        up='Quadril'
        for n,y in (('Pano',TOP),('Barra',CUT['mid']),('Fim',hem)):
            rx,rz=girth(y);a=i*tau/STRIPS;up=m.bone(n+str(i),(rx*sin(a),y,rz*cos(a)),up)
def cloth(p):
    k=ease((TOP+.05-p.y)/.13);mid=CUT['mid'];low=ease((mid+.07-p.y)/.14) if p.y<TOP-.08 else 0
    rx,rz=girth(p.y);u=(atan2(p.x/rx,p.z/rz)/tau*STRIPS)%STRIPS;i=int(u)%STRIPS;f=ease(u-int(u));j=(i+1)%STRIPS
    return [('Quadril',1-k)]*(k<1)+[(n+str(q),k*a*b) for n,b in (('Pano',1-low),('Barra',low)) for q,a in ((i,1-f),(j,f))]
def person(m,build,tone,hair,style,base,trim,outfit,prop):
    m.seed=list(people).index(next(k for k in people if k.endswith('/'+m.name)))
    m.fem=build in (0,2);m.ghost=tone>=4;m.style=style;m.hair=hair;m.base=base;m.trim=trim;m.outfit=outfit;m.prop=prop
    m.skin=['f2b799','d69671','b66d4e','844936','4a7583','dda6ad'][tone];m.width=[.968,1.03,1.01,1.108][build]
    hips=m.bone('Quadril',(0,.93,0));b=m.bone('Tronco',(0,1.018,0),hips);h=m.bone('Rosto',(0,1.417,0),b);m.bone('Manto',(0,1.29,-.09),b);a=cloth
    w=[.93,1.04,1.035,1.22][build];m.w=w
    face(m);hairdo(m)
    m.rings(b,m.skin,[(1.314,.069,.068),(1.392,.052,.054),(1.502,.053,.052,.006)],14)
    long=outfit in ('talar','inverno','fantasma');guard=outfit=='guarda';apron=outfit=='avental'
    hem={'talar':.115,'inverno':.233,'fantasma':.108,'saia':.314,'guarda':.65,'casaco':.45,'avental':.555,'curto':.599,'trapos':.508}[outfit]
    for s in sides:
        m.bone('Perna'+str(s),(s*.09*w,.86,0),hips)
    skirt=.245+.081*long+.052*(outfit=='saia');strips(m,hem,skirt)
    for s in sides:
        x=s*(.099 if long or outfit in ('saia','casaco') else .116)*w;z=.022*s
        if not long:
            x+=s*(.029 if guard or prop in ('martelo','remo','âncora') else .009)
            z+=s*(.047 if m.seed%2 else -.068)
        up,low,sole='Perna'+str(s),m.bone('Canela'+str(s),(s*.09*w+(x-s*.09*w)*.526,.46,z*.526+.03),'Perna'+str(s)),m.bone('Sola'+str(s),(x,.1,z),'Canela'+str(s))
        m.path(lambda p:(low,up,ease((p.y-.4)/.12)),iron if guard else coal,[(s*.085*w,.875,0),(s*.094*w,.733,0),(x,.538,z+.016),(x,.454,z+.012),(x,.362,z),(x,.142,z)],[.076,.079,.064,.059,.054,.052],12,(1,0,0))
        m.rings(low,boot,rows((.093,.071,.082,boot),(.161,.061,.058,ink),(.221,.06,.06,boot),(.345,.085,.083,boot),(.368,.087,.087,cord),(.383,.09,.091,gold),(.396,.088,.087,iron)),14,x,z)
        m.rings(sole,boot,[(0,.071,.128,.052,0,ink),(.028,.076,.131,.054,0,ink),(.037,.076,.13,.054,0,cord),(.062,.073,.13,.052),(.092,.067,.108,.03),(.148,.061,.062,0)],14,x,z,.77)
        m.path(sole,'*'+gold if guard else cord,[(x-.062,.077,z+.079),(x,.107,z+.094),(x+.062,.077,z+.079)],.008,6)
        if guard:m.gem(low,x,.319,z+.085,.031,.055,iron)
    # layered wrap tunic and ribbed hems
    def fold(i,t,p):
        x,y,z=p;q=(.968+.036*sin(t*14+.27*y)+.012*cos(24*t))*1.025
        delta=(.04*cos(t*5)+.12*abs(sin(7*t))) if outfit in ('trapos','fantasma') else .013*cos(6*t)+.019*sin(t+.6)
        return (x*q,y+delta*max(0,1-i*.12),z*q),1+.109*cos(14*t)
    rr=rows((hem,skirt,.193,ink),(hem+.012,skirt+.002,.195,trim),(hem+.029,skirt,.194,trim),(hem+.034,skirt,.193,gold),(hem+.045,skirt,.192,base),(hem+.075,skirt-.005,.186,base),(hem+.082,skirt-.006,.185,trim),(hem+.092,skirt-.009,.184,base),((hem+.947)*.5+.042,.245,.189,base),(.84,.203,.159,base),(.969,.16,.108,ink))
    m.rings(a,base,[(y,r*w,d,0,0,c) for y,r,d,_,__,c in rr],56,warp=fold)
    m.rings(bind(hips,b,1,.077),base,[(.886,.181*w,.127),(.968,.155*w,.112),(1.07,.14*w,.101),(1.147,.166*w,.118,.006),(1.234,.193*w,.136 if m.fem else .117,.009),(1.302,.205*w,.116),(1.348,.202*w,.096),(1.375,.115*w,.079),(1.392,.076,.07)],24)
    for s in sides:
        def lapel(x,y,z):return (x*s*w,y,z+.011*s)
        pts=[lapel(.079,1.387,.037),lapel(.1,1.329,.093),lapel(.057,1.249,.15),lapel(-.028,1.15,.134),lapel(-.117,1.027,.082)]
        if apron or outfit=='trapos' or (s<0 and (long or prop in ('aljava','corda','lança','chaves','bolsas','leque'))):continue
        m.path(b,trim if not apron else cord,pts,[(.029,.014),(.036,.019),(.036,.016),(.032,.013),(.023,.012)],8,(1,0,0))
        m.path(b,'*'+gold if not apron else boot,[(x+.019*s,y,z+.012) for x,y,z in pts],.0045,5)
    if outfit!='trapos':
        m.rings(b,trim,rows((1.306,.166,.12,base),(1.334,.197,.128,trim),(1.371,.146,.102,trim),(1.402,.113,.09,base),(1.413,.101,.087,gold)),24,warp=lambda i,t,p:((p[0],p[1]+.023*sin(2*t+.6+i*.51),p[2]),1))
    if outfit in ('inverno','casaco','guarda','fantasma','talar'):
        for s in sides:
            m.path(lambda p:('Tronco','Manto',ease((1.25-p.y)/.3)),iron if guard else base,[(.061*s,1.364,-.031),(.193*s*w,1.333,-.022),(.227*s*w,1.263,-.079),(.199*s*w,1.049,-.134),(.227*s*w,hem+.181,-.235),(.26*s*w,hem+.047,-.283)],[(.075,.051),(.074,.065),(.087,.064),(.116,.048),(.125,.028),(.008,.002)],12,(1,0,0),dye=[coal,base,base,ink,base,trim])
            if outfit=='inverno':
                for j in range(12):
                    t=j*2.4/12
                    m.path(b,bone,[(s*.23*sin(t),1.359,.126*cos(t)),(s*.266*sin(t),1.327,.146*cos(t)),(s*.268*sin(t),1.241+.052*sin(5*j),.161*cos(t))],[.043,.046,.001],8,dye=[cord,bone,'fff0cb'])
    if apron:
        m.path(lambda p:bind(hips,b,1,.15)(p) if p.y>.86 else cloth(p),cord,[(0,1.242,.156),(0,1.005,.132),(0,.842,.172),(0,.512,.224),(0,.465,.225)],[(.106,.012),(.137,.014),(.151,.014),(.174,.016),(.151,.012)],12,(1,0,0),dye=[boot,cord,cord,boot,cord])
    m.rings(a,boot,rows((.903,.186*w,.142,ink),(.92,.191*w,.15,cord),(.931,.188*w,.153,gold),(.94,.187*w,.152,boot),(.984,.178*w,.144,boot),(.995,.176*w,.14,trim),(1.01,.166*w,.138,trim),(1.021,.158*w,.13,ink)),24)
    m.gem(a,0,.964,.161,.041,.04,m.trim if not m.ghost else '!'+m.trim)
    if not apron and outfit!='trapos':
        for s in sides:
            m.path(a,trim,[(.021*s,.954,.144),(.086*s,.913,.152),(.101*s,.807,.171),(.124*s,.746,.18),(.148*s,.644+.073*s,.185)],[(.019,.01),(.042,.009),(.033,.008),(.027,.006),(.001,.001)],7,(1,0,0),dye=[base,trim,trim,trim,gold])
        m.gem(b,0,1.303,.143,.028,.041,'!'+trim if m.ghost else trim)
    embroidery(m,hem,skirt)
    for s in sides:sleeve(m,s)
    tools(m)
def sleeve(m,s):
    w=m.w;guard=m.outfit=='guarda';wide=m.outfit in ('talar','fantasma','inverno');long=m.outfit!='avental';tool=m.prop
    grip=s<0 and tool in ('martelo','lanterna','lança','remo','cajado','sol','sinos','jarro','leque','trigo','livro','agulha','rolo','peixe','saco','âncora','galhos','grilhões')
    grip=grip or tool=='grilhões'
    a=V((s*.192*w,1.308,0));e=V((s*.26*w,1.049,-.015))
    h=V((s*.328*w,.905,.238)) if grip else V((s*.26*w,.749,.089))
    if tool=='grilhões':h=V((s*.091,.885,.279))
    if tool in ('saco','jarro') and s>0:h=V((.271,.828,.194))
    if tool=='livro' and s>0:h=V((.216,.834,.177))
    b=m.bone('Ombro'+str(s),a,'Tronco');k=m.bone('Pulso'+str(s),e,b);hand=m.bone('Dedos'+str(s),h,k)
    if s<0:m.hand=hand
    m.path(b,m.base,[a.lerp(e,t) for t in (-.16,0,.23,.58,.76,.97,1.104)],[.052,.079,.087,.074,.079,.065,.049],14,(1,0,0),dye=[m.base,m.base,m.base,m.base,m.trim,m.base,m.base])
    m.path(k,m.base if long else m.skin,[e.lerp(h,t) for t in (-.09,.081,.27,.51,.727,.883,1.035)],[.049,.068,.071,.062,.047,.034,.034],12,(1,0,0))
    if long:
        r=.111 if wide else .061
        m.path(k,'*'+steel if guard else m.base,[e.lerp(h,t) for t in (.19,.42,.661,.71,.793,.817,.83)],[.074,.082,r,r,r+.004,r+.002,r*.68],16,(1,0,0),dye=[iron if guard else m.base,steel if guard else m.base,m.base,m.trim,m.trim,gold,ink])
    if guard:
        for j in range(3):
            m.rings(b,'*'+steel,rows((1.194+j*.056,.106-.009*j,.121,gold),(1.216+j*.056,.109-.009*j,.119,iron),(1.266+j*.056,.086-.008*j,.093,steel),(1.284+j*.056,.059,.05,iron)),14,x=s*(.247*w-j*.013),p=.8)
    if tool in ('lança','martelo','aljava','grilhões','chaves','leque','âncora','remo'):
        m.path(k,'*'+iron,[e.lerp(h,t) for t in (.659,.721,.847,.862)],[.059,.059,.049,.051],12,(1,0,0),dye=[gold,boot,iron,gold])
    c=m.skin if tool not in ('martelo','lança','remo','leque','lanterna','aljava') else boot
    m.o(hand,c,h,(.039,.055,.043 if grip else .035),12,7)
    for j in range(4):
        d=(j-1.5)*.019
        if grip:
            pts=[(s*.023,d+.005,.007),(s*.033,d,.043),(s*.013,d,.059),(-s*.017,d,.052)]
        else:
            pts=[(.014*s,-.022,d),(.012*s,-.059,d),(.006*s,-.089+abs(d)*.55,d),(-.006*s,-.103+abs(d)*.76,d)]
        m.path(hand,c,[h+V(p) for p in pts],[.012,.011,.01,.007],7)
    m.path(hand,c,[h+V((-s*.017,.022,.016)),h+V((-s*.04,-.003,.029)),h+V((-s*.035,-.029,.035))],[.016,.014,.009],7)
def tools(m):
    b=m.hand;x,y,z=m.pos(b);z+=.028;p=m.prop;c=m.trim;h='Rosto';t='Tronco';a=cloth
    def rod(length,lo,r=.017):
        m.path(b,cord,[(x,lo,z),(x,lo+.06,z),(x,y-.095,z),(x,y+.095,z),(x,length-.08,z),(x,length,z)],[r*.8,r,r,r,r,r*1.12],10,dye=[gold,boot,cord,cord,boot,gold])
        for d in (lo+.072,length-.081,y-.081,y+.082):
            m.path(b,'*'+gold,[(x,d,z),(x,d+.017,z)],r*1.24,8)
    def flask(b,x,y,z,r,dye):
        m.rings(b,dye,[(y+r*k,r*w,r*w,0,0,q) for k,w,q in [(-1,.53,boot),(-.91,.75,dye),(-.33,1,dye),(-.23,1.01,gold),(-.15,1,dye),(.42,.83,dye),(.71,.4,dye),(.9,.4,gold),(1,.48,cord),(1.06,.28,ink)]],14,x,z)
    if p in ('lança','cajado','sol','sinos','galhos','remo','âncora'):
        rod(1.59 if p!='âncora' else 1.21,.083,.021)
        if p=='lança':
            m.path(b,'*'+steel,[(x,1.54,z),(x,1.65,z),(x,1.728,z),(x,2.063,z)],[(.016,.016),(.072,.024),(.053,.021),(.001,.001)],4,(1,0,0),True,[iron,edge,steel,edge])
            m.path(b,wine,[(x,1.56,z),(x-.084,1.477,z-.06),(x-.142,1.301,z-.084),(x-.214,1.226,z-.146)],[.022,.038,.024,.001],8)
        elif p=='remo':
            m.path(b,cord,[(x,.078,z),(x,.102,z),(x,.358,z),(x,.557,z)],[(.059,.011),(.087,.014),(.073,.019),(.021,.022)],9,(1,0,0),dye=[gold,cord,boot,cord])
            m.path(b,boot,[(x-.067,1.584,z),(x+.067,1.584,z)],.021,8)
        elif p=='âncora':
            for s in sides:
                m.path(b,'*'+iron,[(x,.143,z),(x+.121*s,.193,z),(x+.185*s,.266,z),(x+.198*s,.351,z)],[.034,.037,.05,.001],6,flat=True,dye=[iron,steel,steel,gold])
            m.path(b,'*'+gold,[(x-.137,.682,z),(x+.137,.682,z)],.021,8)
            m.hoop(b,'*'+gold,(x,1.257,z),.053,.055,.015)
        else:
            for j in range(2):m.hoop(b,'*'+gold,(x,1.667,z),.084+.031*j,.106+.026*j,.009,24,(0,0,j*36))
            m.gem(b,x,1.672,z,.026,.061,'!'+(ice if p=='sinos' else c))
            if p=='sinos':
                for i in range(3):
                    xx=x+(i-1)*.081
                    m.path(b,cord,[(xx,1.626,z),(xx,1.423+.039*i,z)],.004,6)
                    m.rings(b,'*'+gold,[(1.418+.039*i,.042,.042),(1.433+.039*i,.035,.035),(1.489+.039*i,.023,.023),(1.498+.039*i,.011,.011)],9,xx,z)
    if p in ('agulha','rolo','martelo','trigo','leque'):
        rod(1.087,.688,.021 if p!='rolo' else .042)
        if p=='martelo':
            m.path(b,'*'+iron,[(x+q,1.091,z) for q in (-.194,-.163,-.109,-.077,.058,.104,.147,.178)],[.066,.078,.079,.064,.063,.08,.079,.062],8,(0,1,0),dye=[edge,steel,iron,gold,iron,iron,steel,edge])
            m.gem(b,x,1.091,z+.069,.032,.039,red)
        elif p=='leque':
            for i in range(15):
                q=-1.125+i*.144
                def at(angle,r):return (x+r*sin(angle),.979+r*cos(angle),z+.012*cos(angle*21))
                m.panel(b,wine if i%2 else m.base,[at(q,.072),at(q,.302),at(q+.144,.302),at(q+.144,.072)])
                m.path(b,'*'+gold,[at(q,.023),at(q,.3)],.004,5)
        elif p=='trigo':
            for i in range(8):
                xx=x+.132*sin(i*2.4);yy=1.271+.103*cos(i*1.8)
                m.path(b,gold,[(x,.932,z),(xx,yy,z+.031*cos(i)),(xx+.029,yy+.115,z)],[.004,.021,.001],7,dye=[cord,gold,light])
        elif p=='agulha':
            m.hoop(b,'*'+gold,(x,1.138,z),.031,.061,.008)
            m.path(b,wine,[(x-.081,1.115,z),(x,1.131,z),(x+.102,1.055,z+.064),(x+.124,.829,z+.011)],[.004,.007,.005,.001],6)
        else:m.path(b,bone,[(x,.734,z),(x,1.047,z)],.048,12)
    if p=='lanterna':
        m.hoop(b,'*'+gold,(x,.846,z),.057,.079,.006)
        m.rings(b,'!'+c,[(.588,.059,.059),(.629,.085,.085),(.758,.075,.075),(.797,.048,.048)],8,x,z)
        for i in range(8):
            q=i*pi/4
            m.path(b,'*'+iron,[(x+r*sin(q),v,z+r*cos(q))for r,v in [(.061,.573),(.092,.618),(.083,.76),(.046,.808)]],.009,6)
        for r,v in ((.096,.59),(.099,.759)):m.rings(b,'*'+iron,[(v,r,.97*r),(v+.024,r*1.02,r),(v+.052,.039,.039)],8,x,z)
    if p=='livro':
        for i in range(3):
            m.path(b,bone if i==1 else boot,[(x-.072,.91,z+.024+i*.027),(x+.174,.91,z+.024+i*.027)],[(.172,.017)]*2,8,(0,1,0))
        m.gem(b,x+.042,.916,z+.098,.048,.079,m.base)
    if p=='jarro':flask(b,x+.049,.762,z+.045,.132,'b46243')
    if p=='saco':
        m.rings(b,'c39467',[(.557,.073,.079),(.589,.124,.124),(.753,.113,.104),(.866,.033,.033),(.916,.078,.078)],14,x,z)
        m.hoop(b,cord,(x,.859,z),.049,.05,.008,14,(90,0,0))
    if p=='peixe':
        for i in range(3):
            xx=x+.059*(i-1)
            m.path(b,cord,[(x,.918,z),(xx,.805,z)],.005,6)
            m.path(b,steel,[(xx,.845,z),(xx,.789,z),(xx,.711,z),(xx,.622,z),(xx,.578,z)],[(.045,.01),(.014,.01),(.053,.03),(.048,.026),(.006,.007)],10,(1,0,0),dye=[wine,iron,steel,edge,iron])
            m.o(b,ink,(xx,.618,z+.026),(.008,.009,.005),8,4)
    if p=='grilhões':
        for i in range(9):
            m.hoop(t,'*'+steel,(.022*(i-4),.814+.004*(i-4)**2,.295),.017,.025,.005,10,(0,48*(-1)**i,0))
    if p in ('corda','chaves','bolsas','aljava','trigo','remo','lança','saco','rolo','martelo'):
        for i in range(3):
            if p=='corda':m.hoop(a,cord,(.186,.83,.123+.012*i),.082,.121,.011,22)
            elif p=='chaves':
                xx=.12+.032*i
                m.hoop(a,'*'+gold,(xx,.883,.138),.022,.029,.005)
                m.path(a,'*'+gold,[(xx,.858,.14),(xx,.759+.013*i,.14),(xx+.019,.759+.013*i,.14)],.006,6)
            else:flask(a,.14+.051*i,.842+.03*sin(i*4),.139-.053*i,.05 if i else .066,(c,cord,boot)[i])
    if p=='aljava':
        m.path(t,boot,[(-.126,.868,-.16),(.247,1.411,-.152),(.265,1.428,-.152)],[.072,.083,.085],12,dye=[cord,boot,gold])
        for i in range(5):
            xx=.264+.044*cos(i);zz=-.152+.046*sin(i)
            m.path(t,bone,[(xx-.05,1.373,zz),(xx+.09,1.577,zz)],.006,6)
            m.path(t,wine,[(xx+.029,1.485,zz),(xx+.084,1.568,zz),(xx+.102,1.602,zz)],[.003,.017,.001],7)
    headwear(m)
def headwear(m):
    b='Rosto';p=m.prop;c=m.trim
    if p in ('remo','trigo','cajado','saco','bolsas','âncora','corda','lanterna','aljava'):
        straw=p in ('remo','trigo','cajado')
        wide=.309 if straw else .213 if p in ('âncora','lanterna') else .169
        shade='b2854c' if straw else m.base
        m.rings(b,shade,rows((1.655,wide,wide,boot),(1.666,wide+.001,wide+.001,gold),(1.676,wide-.012,wide-.012,shade),(1.719,.168,.181,shade),(1.726,.165,.177,c),(1.758,.16,.17,c),(1.766,.146,.155,gold),(1.795,.118,.121,shade),(1.827,.033,.042,shade)),32,z=-.019,warp=lambda i,t,q:((q[0],q[1]+.022*sin(t+.29)*(1-i/10),q[2]),1+.09*cos(15*t)))
        if straw:
            for i in range(16):
                t=i*tau/16
                m.path(b,cord,[(r*sin(t),y+.022*sin(t+.29)*v,r*cos(t)-.019)for r,y,v in [(.302,1.674,.91),(.16,1.721,.69)]],.003,5)
        else:m.gem(b,0,1.741,.156,.021,.031,c)
    elif p in ('leque','sol','coroa','lança','galhos'):
        m.rings(b,'*'+gold,rows((1.632,.14,.145,gold),(1.642,.145,.149,iron),(1.671,.143,.144,iron),(1.679,.14,.143,gold)),24,z=-.012)
        for i in range(-3,4):
            t=i*.51
            hh=.139+.048*cos(i*2.9) if p in ('sol','coroa') else .069+.035*cos(i*2.9)
            m.path(b,'*'+gold,[(r*sin(t),y,r*cos(t)-.011) for r,y in [(.146,1.646),(.145,1.686),(.172,1.688+hh)]],[(.023,.009),(.034,.01),(.001,.001)],6,(cos(t),0,-sin(t)),True,[gold,cord,light])
        m.gem(b,0,1.661,.149,.021,.039,'!'+c if m.ghost else c)
    if p in ('galhos','flores'):
        for s in sides:
            m.path(b,cord,[(.103*s,1.603,0),(.205*s,1.738,0),(.215*s,1.876,-.051),(.317*s,1.998,-.092)],[.026,.021,.014,.001],7,dye=[boot,cord,gold,light])
            for i in range(3):
                m.path(b,gold,[(.209*s,1.752+.052*i,-.026),((.273+.032*i)*s,1.803+.043*i,-.039),((.31+.051*i)*s,1.876+.038*i,-.046)],[.012,.009,.001],6)
                rosette(m,b,s*(.212+.041*i),1.752+.051*i,-.012,c,.035)
    if p in ('flor','agulha','flores','peixe','martelo','jarro','chaves'):
        for i in range(3):
            if p in ('martelo','jarro','chaves'):
                m.rings(b,c,[(1.621,.15*m.width,.15),(1.667,.155*m.width,.155)],24,z=-.006,warp=lambda j,t,q:((q[0],q[1]+.032*sin(t),q[2]),1))
                break
            rosette(m,b,.129*m.width-.018*i,1.626+.029*i,.065+.023*i,c if i!=1 else bone,.023+.01*(i==0))
def idle(m,role,t):
    f,R,P,S=posekit();w=t*tau;q=w+(m.seed%6)*.81
    k=.62 if m.outfit in ('guarda','fantasma') else 1
    # Um olhar, uma respiração e a transferência de apoio não começam juntos.
    side=1 if m.seed%2 else -1
    glance=motion((t+.17*(m.seed%5))%1,(0,0),(.22,0),(.32,1),(.53,1),(.74,0),(1,0))
    burden=m.prop in ('grilhões','jarro','livro','saco')
    dip=8 if m.prop=='grilhões' else 3.5 if burden else 0
    turn=0 if burden else side*(3.2+2*glance)
    R('Tronco',dip+k*(1.1*sin(2*q)+.67*cos(q)),turn+2.3*sin(q),k*(side*1.7+.96*sin(q+.32)))
    P('Tronco',k*(.012*sin(q-.3)-side*.009),.004*sin(2*q-.3),0)
    R('Rosto',dip+k*(2.16*sin(q-.86)-.76*sin(2*q)),-turn+k*(side*10*glance+3*cos(q-.5)),1.66*sin(q+.68)-side)
    if not m.ghost:
        blink=motion((t+.113*m.seed)%1,(0,0),(.241,0),(.257,1),(.267,1),(.291,0),(1,0))
        S('Olhos',1,1-.958*blink,1)
        P('Olhos',0,-.004*blink,0)
    for s in sides:
        r=.26 if s<0 or m.prop=='grilhões' else 1
        free=s>0 and not burden
        bend=(10+4*glance if m.seed%3 else 23+5*glance) if free else 0
        R('Ombro'+str(s),.51*bend+r*2.52*sin(q+s),0,s*(.88*k*sin(2*q-.64)+(3 if free else 0)))
        R('Pulso'+str(s),-bend+r*(2.59*cos(q+s)-1.65),r*2.37*sin(q),0)
        R('Dedos'+str(s),r*1.66*cos(q+s),r*3.16*sin(q-.69),s*r*2.07*sin(q+.23))
    return f
def embroidery(m,hem,skirt):
    a=cloth;b='Tronco';w=m.w;c=m.trim;d=m.base;p=m.prop;h='Rosto'
    # Highlights at the temple and a lock crossing the parting.
    s=(-1,1)[m.seed%2]
    if m.style in ('longo','liso','cauda','curto','trança'):
        for j in range(3):
            m.path(h,m.hair,[(s*.052,1.734,.057),(s*.019,1.701,.146),(-s*(.043+.014*j),1.66+.016*j,.143),(-s*(.083+.019*j),1.584+.028*j,.114),(-s*(.095+.022*j),1.535+.031*j,.084)],[(.015,.009),(.026,.012),(.018,.012),(.011,.008),(.001,.001)],8,(1,0,0),dye=[.82,1.28,1.08,.79,.5])
    if m.style=='barba' or p in ('agulha','livro','leque','coroa'):
        for s in sides:
            for j in range(2):
                m.path(h,'8f5346' if not m.ghost else iron,[(s*.051*w,1.545-j*.004,.114),(s*.077*w,1.548-j*.007,.102),(s*.089*w,1.552-j*.008,.091)],[.0002,.001,.0001],5)
    if p in ('flores','galhos','coroa','remo'):
        for s in sides:
            m.path(h,c,[(s*.069,1.54,.108),(s*.068,1.531,.107),(s*.057,1.506,.109)],[.004,.005,.0002],5)
    if m.outfit in ('talar','fantasma','saia','inverno'):
        for i in range(17):
            q=i*tau/17
            def pt(t,y):
                r=(1+.036*sin(14*t)+.015*cos(24*t))
                return ((skirt-.021*y)*w*r*sin(t),hem+.101+y+.013*cos(6*t)+.019*sin(t+.6),.193*r*cos(t))
            if not m.ghost:
                m.path(a,c,[pt(q-.081,.007),pt(q,.041),pt(q+.081,.007)],[.002,.006,.002],5)
                m.path(a,'*'+gold,[pt(q,.053),pt(q,.087)],[.007,.001],5)
        if m.ghost:
            for i in range(11):
                t=tau*i/11
                def at(r,y):return (r*w*sin(t),y,r*.73*cos(t))
                m.path(a,d,[at(.174,.904),at(.263,.576),at(.317,.319),at(.383,.185+.055*cos(i*3)),at(.418,.037+.061*(1+sin(i*3)))],[(.038,.015),(.083,.014),(.062,.016),(.04,.009),(.001,.001)],7,(cos(t),0,-sin(t)),dye=[d,d,d,c,c])
    if m.outfit=='avental':
        for s in sides:
            m.path(b,cord,[(s*.117*w,1.357,-.013),(s*.128*w,1.337,.088),(s*.094,1.233,.158),(s*.086,1.189,.161)],[(.022,.01)]*4,8,(1,0,0))
            m.o(b,'*'+gold,(s*.086,1.216,.172),(.009,.01,.005),9,5)
        m.panel(a,boot,[(-.108,.757,.231),(.109,.757,.231),(.1,.599,.256),(0,.576,.26),(-.098,.599,.256)])
        m.path(a,cord,[(-.107,.741,.24),(0,.739,.245),(.109,.741,.24)],.008,6)
        for j in range(12):
            x=-.095+j*.016
            m.path(a,gold,[(x,.605,.258),(x+.01,.605,.258)],.0019,5)
        if p=='martelo':
            for j in range(3):
                x=.021+j*.022
                m.path(a,'*'+steel,[(x,.75,.238),(x+.015*j,.859+.032*sin(j*4),.173)],[.008,.011],7)
    if m.outfit in ('guarda','casaco','inverno') or p in ('sol','bolsas','livro','agulha'):
        for j in range(2):
            pts=[]
            for i in range(19):
                r=i/18
                pts.append(((.011+.185*r)*w,1.295+.03*r-(.109-.035*j)*sin(pi*r),.164-.092*r*r))
            m.path(b,'*'+gold,pts,.004,5)
            for i in range(2,18,4):m.o(b,'*'+light,pts[i],(.007,.007,.006),7,4)
    if m.outfit=='guarda':
        for i in range(3):
            m.rings(b,'*'+iron,rows((1.021+i*.062,(.166+i*.009)*w,.139+i*.009,gold),(1.034+i*.062,(.171+i*.009)*w,.141+i*.009,steel),(1.09+i*.062,(.163+i*.009)*w,.132+i*.009,iron)),16,p=.88,warp=lambda i,t,p:((p[0],p[1]-.024*cos(2*t),p[2]),1))
        for s in sides:
            for i in range(3):
                y=.695+.066*i
                m.path(a,'*'+iron,[(s*.178,y+.082,.085),(s*.201,y+.02,.083),(s*.213,y-.006,.082)],[(.091,.043),(.105,.047),(.101,.04)],8,(.6*s,0,-.7),dye=[steel,iron,gold])
    if m.outfit=='trapos':
        for i in range(8):
            y=1.055+i*.032;x=.046*sin(i*2)
            m.path(b,boot,[(x-.057,y+.025,.14),(x+.056,y,.141)],[.008,.001],5)
        m.path(b,cord,[(0,1.339,.116),(.117,1.39,0),(0,1.378,-.113),(-.124,1.381,0),(0,1.339,.116)],.009,7)
    if p in ('lanterna','remo','corda','aljava','trigo','chaves','rolo','bolsas'):
        m.path(b,boot,[(.19*w,1.347,-.047),(.159*w,1.346,.087),(.062,1.242,.182),(-.057,1.11,.143),(-.156*w,.981,.083)],[(.031,.011)]*5,7,(1,1,0),dye=[boot,cord,boot,cord,boot])
        m.gem(b,.062,1.242,.196,.017,.025,c)
    if p in ('leque','livro','agulha','sol','coroa'):
        for i in range(5):
            m.path(a,'*'+gold,[(.028*i,.933,.16-.003*i*i),(.034*i,.829-.065*sin(i*pi/4),.191-.003*i*i)],.003,5)
            m.o(a,'*'+gold,(.034*i,.829-.065*sin(i*pi/4),.191-.003*i*i),(.009,.014,.006),8,4)
