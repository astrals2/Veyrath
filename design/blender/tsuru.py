"""Estampa Tsuru. Matrizes de cor, pinceladas cúbicas e reservas de tinta em coordenadas da seda."""
from atelier import *
import zlib
W,H=2048,1280
k=W/1800
ink='17213f'; indigo='20315a'; jade='087876'; teal='0b9990'; pale='70d7bd'
gold='f7be53';light='ffe9a1';silk='fff6d9';gray='97c8c0';red='e6382e';rust='96203b'
def col(c):return np.array(list(bytes.fromhex(c)))
def poly(c,pts):
    # Scanline com paridade para contornos côncavos.
    p=np.asarray(pts)*k+[W/2,0]
    lo=max(0,int(p[:,1].min()));hi=min(H,int(p[:,1].max())+1)
    lines=[[] for _ in range(hi-lo)]
    for (x,y),(xx,yy) in zip(p,np.roll(p,-1,axis=0)):
        if y==yy:continue
        for row in range(max(lo,math.ceil(min(y,yy)-.5)),min(hi,math.ceil(max(y,yy)-.5))):
            lines[row-lo].append(round(x+(xx-x)*(row+.5-y)/(yy-y)))
    color=col(c)
    for i,line in enumerate(lines):
        line.sort()
        for a,b in zip(line[::2],line[1::2]):
            if b>0 and a<W:canvas[i+lo,max(0,a):min(b,W)]=color
def brush(c,*cmd,s=1):
    pts=[]
    for xy in cmd:
        if len(xy)==2:pts.append(xy);continue
        a=vec(pts[-1]);b,d,e=vec(xy).reshape(3,2)
        for u in np.linspace(0,1,25)[1:]:
            pts.append((1-u)**3*a+3*u*(1-u)**2*b+3*u*u*(1-u)*d+u**3*e)
    poly(c,vec(pts)*[s,1])
def oval(c,x,y,w,h=None):
    h=h or w
    a=np.arange(72)*pi/36
    poly(c,np.stack([x+w*np.cos(a),y+h*np.sin(a)],1))
def imprint():
    global canvas
    canvas=np.empty((H,W,3),dtype='u1')
    v,u=np.ogrid[0:H,0:W];x=(u-W/2)/k;y=v/k
    def reserve(mask,c):canvas[mask]=col(c)
    canvas[:]=col(jade)
    for i,c in enumerate([teal,'0b8d89','0c817f',jade,'116171','174665',indigo]):
        reserve(y+.3*np.abs(x)>110*i,c)
    # Fileiras deslocadas de ondas seigaiha.
    for n in range(9):
        ry=556+67*n
        rad=np.hypot((x+97*(n%2))%194-97,y-ry)
        for r,c in [(99,ink),(95,'2a8990'),(91,indigo),(78,'308789'),(74,indigo),(60,'308789'),(56,indigo),(41,'308789'),(37,indigo),(21,'287481')]:
            reserve((rad<r)&(y<=ry),c)
    # Sol de laca e ouro sobre fundo verde-petróleo.
    for a in range(32):
        theta=a*pi/16;d=.021 if a%2 else .049
        length=322 if a%2 else 638
        poly('59ba9e' if a%2 else '339c8e',[(r*sin(b),424+r*cos(b))for r,b in [(230,theta-d),(length,theta),(230,theta+d)]])
    for r,c in [(277,ink),(270,gold),(264,jade),(251,light),(241,red)]:oval(c,0,424,r)
    reserve((np.hypot(x,y-424)<240)&(y>440), 'c22339')
    for s in [-1,1]:
        def paint(c,*pts):brush(c,*pts,s=s)
        for xx,yy,w in [(195,317,93),(251,341,115),(302,377,83),(514,501,171),(487,522,122)]:
            oval(light,xx*s,yy,w,5)
        # Leque de penas. As reservas escuras separam penas adjacentes.
        paint(ink,(0,605),(166,609,261,370,517,429),(698,468,781,619,939,618),
              (838,771,677,825,466,781),(274,763,116,701,0,802))
        for i in range(9):
            j=i/8
            X=888-606*j;Y=652+160*sin(j*2.36)-104*j
            x0=454-364*j;y0=449+145*j
            paint(gold,(x0-59,y0+20),(x0+65,y0-86,X-184,Y-47,X,Y),
                  (X-125,Y+63,x0-52,y0+131,x0-59,y0+20))
            paint(ink,(x0-55,y0+18),(x0+57,y0-67,X-170,Y-37,X-25,Y),
                  (X-124,Y+47,x0-46,y0+122,x0-55,y0+18))
            paint('456080',(x0-17,y0+9),(x0+108,y0+1,X-143,Y-20,X-62,Y),
                  (X-182,Y-5,x0+98,y0+17,x0-17,y0+9))
        paint(ink,(8,528),(281,483,240,297,453,363),(615,413,669,569,807,603),
              (568,637,350,736,87,666),(13,660))
        paint(gray,(0,547),(250,493,276,321,435,375),(589,412,650,556,784,599),
              (617,596,602,613,507,589),(528,615,549,627,582,640),
              (486,648,440,642,396,624),(407,642,427,649,445,659),
              (341,678,278,647,242,634),(256,662,279,670,299,677),(143,697,64,636,0,634))
        paint(silk,(0,547),(266,479,272,320,434,375),(577,415,632,542,737,578),
              (577,567,511,506,456,467),(486,518,537,546,594,571),
              (461,569,408,526,360,494),(384,534,429,567,466,581),
              (384,589,323,563,277,535),(288,565,323,587,359,602),
              (263,619,209,593,179,585),(202,607,221,618,244,626),(116,644,40,602,0,581))
        paint(gold,(102,532),(244,490,338,298,477,421),(329,350,269,518,102,532))
        # Fitas do rabo, com contorno de ouro.
        paint(ink,(18,584),(129,659,186,799,220,970),(143,884,72,874,0,762))
        paint(gold,(23,630),(119,679,166,837,203,940),(133,873,55,842,0,760))
        paint(red,(30,659),(106,710,153,833,181,906),(93,833,64,843,20,747))
        paint(light,(14,673),(77,720,85,799,124,849),(80,818,24,802,0,771))
    # Corpo, pescoço, máscara, coroa e bico.
    brush(ink,(-24,821),(-88,743,-161,624,-86,521),(-25,439,-48,378,-58,327),
          (-74,256,-9,220,41,240),(78,249),(182,232),(81,282),
          (0,299,18,392,84,514),(153,628,88,752,22,821))
    brush(gray,(-13,805),(-55,712,-147,627,-73,525),(24,402,-90,292,-18,265),
          (0,383,21,445,72,523),(127,616,86,716,12,805))
    brush(silk,(-10,762),(-42,700,-113,604,-59,530),(-1,447,-30,399,-31,334),
          (8,461,80,523,70,603),(66,690,23,726,-10,762))
    brush(silk,(-41,377),(-99,241,45,219,62,268),(-3,261,-36,298,-41,377))
    brush(red,(-46,280),(-33,221,32,240,44,250),(2,245,-27,260,-46,280))
    brush(gold,(67,257),(165,238),(67,274))
    oval(gold,29,269,10);oval(ink,30,269,5)
    # Bordados em losango e tiras do viés.
    U=np.abs(x)/860
    nose=450-510*(.83-1.18*U**1.22)
    hem=450-510*(-1.17+.456*np.sin(pi*U)+.21*U+.043*np.sin(4*pi*U))
    edge=np.minimum(np.minimum(y-nose,hem-y),860-np.abs(x))
    for w,c in [(72,ink),(64,gold),(57,red),(32,rust),(26,light),(18,ink),(8,gold)]:
        reserve(edge<w,c)
    reserve((np.abs((np.abs(x)+19)%43-21.5)*.75+np.abs(edge-44))<8,light)
    # Granulação de fibra e carga variável de pigmento.
    rng=np.random.default_rng(284)
    grain=rng.normal(0,2.1,(H,W))+1.1*np.sin(2.27*x)+1.5*np.sin(2.37*y)+1.2*np.sin(.049*y+.016*x)
    data=np.uint8(np.clip(canvas.astype(float)+grain[:,:,None],0,255))
    def chunk(id,b):return struct.pack('>I',len(b))+id+b+struct.pack('>I',zlib.crc32(id+b))
    raw=b''.join(b'\0'+r.tobytes() for r in data)
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',W,H,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(raw,8))+chunk(b'IEND',b'')
