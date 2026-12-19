"""Detalhes costurados e esculpidos no espaço de repouso de iara.py."""
# Isolar ilhas de pele por índice. Os dedos compartilham a metade inferior do atlas das meias.
body=meshes[1]['primitives']
bp=next(p for p in body if p['material']==9)
cp=next(p for p in body if p['material']==10)
co=arr(j,d,bp['attributes']['POSITION'])
cloth=np.unique(arr(j,d,cp['indices']))
x,y,z=co[cloth].T.copy()
fall=np.clip((1.113-y)/.35,0,1)
wave=np.sin(16*np.arctan2(x,z-.012)+7*y)
co[cloth,0]=x*(1-fall*(.163+.027*wave))-np.sign(x)*.063*np.clip((abs(x)-.35)/.24,0,1)
co[cloth,2]=z*(1-fall*(.082+.028*wave))
co[cloth,1]=y+.012*wave*fall**3
limits(j['accessors'][cp['attributes']['POSITION']],co)
faces=arr(j,d,bp['indices']).copy().reshape(-1,3)
handmask=abs(co[faces,0]).mean(1)>.503
del co
# O punho tem uma luva de couro e recortes livres nas pontas.
glove=material('Couro de ameixa','532e41',.0006)
bp['indices']=acc(j,d,faces[~handmask].ravel(),'SCALAR',5123)
body.append(dict(material=glove,attributes=bp['attributes'],indices=acc(j,d,faces[handmask].ravel(),'SCALAR',5123)))
bronze=material('Bronze antigo','a8532a',.0005)
linen=material('Cetim da gola','fff1c3',.0005)
shadow=material('Fita de veludo','0c5057',.0006)
iris=material('Fios de violeta','8b7cce',0)
def cord(mat,points,r,b,axis=(1,0,0),n=6):
    add(mat,pathmesh(points,[r]*len(points),n=n,axis=axis),b)
def arc(mat,center,rx,ry,r,b,lo=0,hi=2*pi):
    cord(mat,[(center[0]+rx*sin(a),center[1]+ry*cos(a),center[2]) for a in np.linspace(lo,hi,33)],r,b,(0,0,1))
def leaf(mat,a,b,w,bind,normal=(0,0,1)):
    a,b=vec(a),vec(b);mid=(a+b)*.5;side=np.cross(b-a,normal);side*=w/np.linalg.norm(side)
    add(mat,([a,mid+side,b,mid-side,mid+vec(normal)*w*.55],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)]),bind)
def compass(x,y,z,r,bind):
    arc(bronze,(x,y,z-.002),r,r,.003,bind)
    arc(butter,(x,y,z),r,r,.0016,bind)
    for k in range(8):
        a=k*pi/4
        leaf(butter if k%2==0 else gold,(x,y,z+.001),(x+r*sin(a)*(.79 if k%2 else 1.31),y+r*cos(a)*(.79 if k%2 else 1.31),z+.001),.14*r,bind)
    orb(jade,(x,y,z+.005),(.24*r,.24*r,.12*r),bind,9)
    orb(glint,(x-.065*r,y+.075*r,z+.008),(.07*r,)*3,bind,6)
compass(.023,1.342,.169,.026,14)
compass(.014,1.108,.161,.017,12)
# Bordas do lenço seguem o drapeado, com pregas diagonais.
for mat,h,rx,rz,r in [(butter,1.383,.164,.123,.002),(honey,1.396,.155,.119,.0024),(butter,1.418,.123,.106,.0015)]:
    cord(mat,[(rx*sin(a),h-.018*cos(2*a+.8)+.012*sin(a),.012+rz*cos(a)) for a in np.linspace(-pi,pi,57)],r,14,(0,1,0))
for s,arm,wrist,leg in [(1,84,89,147),(-1,112,117,160)]:
    # Vira, costuras e fechos das botas.
    for h,rx,rz,z0,mat,r in [(.479,.063,.072,-.032,butter,.002),(.433,.060,.072,-.038,bronze,.003),(.201,.044,.051,-.034,gold,.0018),(.267,.046,.052,-.041,suede,.007)]:
        cord(mat,[(s*(.044+(h-.14)*.041)+rx*sin(a),h+.009*s*sin(a),z0+rz*cos(a)) for a in np.linspace(0,2*pi,31)],r,leg,(0,1,0))
    for off in (-1,1):
        cord(suede,[(s*(.044+(h-.14)*.041)+off*w,h,z)for h,w,z in [(.202,.016,.014),(.27,.018,.009),(.326,.022,.009),(.4,.027,.024),(.43,.028,.029)]],.0026,leg)
    for i in range(4):
        h=.299+i*.032
        for off in [-1,1]:
            cord(bronze,[(s*.051-off*.021,h,.011+i*.004), (s*.051,h+.012,.016+i*.005),(s*.051+off*.022,h+.024,.014+i*.004)],.0021,leg,(0,1,0))
    leaf(gold,(s*.057,.416,.035),(s*.057,.476,.044),.013,leg)
    leaf(jade,(s*.057,.43,.039),(s*.057,.464,.047),.007,leg)
    # Bracelete sobre a costura da manga, pingente no dorso.
    for x,r,mat,w in [(.523,.033,shadow,.013),(.538,.030,gold,.003),(.547,.028,butter,.0015),(.531,.033,bronze,.002)]:
        cord(mat,[(s*x,1.368+r*.82*cos(a),.015+r*sin(a)) for a in np.linspace(0,2*pi,27)],w,arm,(1,0,0))
    for k in [-1,0,1]:
        leaf(gold,(s*.548,1.384,.016+.013*k),(s*(.6-.014*abs(k)),1.385,.016+.019*k),.006,wrist,(0,1,0))
    orb(jade,(s*.564,1.388,.016),(.009,.004,.007),wrist,9)
    # Mechas cônicas enquadram as orelhas e continuam atrás da fita.
    for k in range(4):
        t=np.linspace(0,1,21);p=[(s*(.046+.064*sin(u*2.1)+.006*k),1.72-.235*u-.017*k,.018+.079*sin(3.25*u)-.021*k)for u in t]
        w=[.0006+.009*sin(pi*u)**.72 for u in t]
        add(violet if k%2 else indigo,pathmesh(p,w,[a*.56 for a in w],7,(0,0,1)),20)
        if not k%2:
            add(iris,pathmesh([(x+s*.005,y,z+.002)for x,y,z in p],[.0001+.0016*sin(pi*u)**2 for u in t],n=5,axis=(0,0,1)),20)
    for k in range(3):
        t=np.linspace(0,1,18);p=[(s*(.02+.07*sin(u*2.1)+.003*k),1.725-.086*u-.02*k,.04+.085*sin(u*2)-.017*k)for u in t]
        add(light,pathmesh(p,[.0002+.0017*sin(pi*u)**2 for u in t],n=5,axis=(0,1,0)),20)
    arc(gold,(s*.101,1.517,.044),.009,.016,.0019,20)
    orb(jade,(s*.101,1.493,.046),(.006,.011,.006),20,8)
    # Dupla fita gasta na cintura.
    for h in ((1.096,1.134) if s>0 else ()):
        cord(butter,[(.144*sin(a),h+.012*sin(a),.031+.118*cos(a))for a in np.linspace(-1.53,1.53,24)],.0014,12,(0,1,0))
# Presilha com duas folhas e uma agulha de nácar.
for k in range(5):
    a=k*pi*.4
    leaf(butter,(.09,1.608,.094),(.09+.023*cos(a),1.608+.023*sin(a),.096),.006,20)
orb(gold,(.09,1.608,.096),(.009,.009,.005),20,9)
orb(jade,(.09,1.608,.1),(.006,.006,.004),20,8)
# Folhas de cetim, nervuras e miolo da fita no alto da trança.
for s in [-1,1]:
    for k in range(3):
        line=[(s*x,y+.005*k,z-.006*k) for x,y,z in [(.004,1.716,-.132),(.029,1.74,-.14),(.062,1.747,-.135),(.082,1.735,-.132),(.091,1.71,-.132),(.071,1.692,-.132),(.032,1.698,-.149),(.002,1.714,-.142)]]
        add([honey,amber,butter][k],pathmesh(line,[.005,.011,.013,.013,.011,.009,.005,.003] if k<2 else [.0015]*8,[.004]*8,7,axis=(0,0,1)),20)
    for a in (.12,.32,.57):
        leaf(butter,(s*.006,1.732,-.166),(s*.056,1.74+.019*sin(a*4),-.151+a*.033),.004,20)
orb(gold,(0,1.741,-.145),(.022,.018,.024),20,12)
orb(jade,(0,1.745,-.126),(.012,.011,.011),20,10)
for s in (-1,1):
    # A meia-lua no couro acompanha o peso da falange proximal.
    root=89 if s>0 else 117
    for k in (1,5,9,13):
        center=P[root+k]+vec([s*.006,.008,0])
        cord(bronze,[center+vec([0,.002*cos(a),.006*sin(a)])for a in np.linspace(-1.47,1.47,7)],.0015,root+k,(1,0,0),5)
# Suspensão de duas tiras da bainha no quadril esquerdo.
from ajuste_saya import suspension
suspension(P[3],add,gold,hide,suede)
def patina(mat,v):
    x,y,z=v.T
    s=np.ones((len(x),3))
    if mat in (violet,indigo,light,iris):
        t=np.clip((1.46-y)*1.75,0,1)
        s*=1-(.27+.13*np.cos(x*145+z*84+y*6))[:,None]
        s+=np.exp(-((y-1.607+.023*np.cos(x*32)+.017*np.sin(z*96))/.023)**2)[:,None]*.25
        s*=1-t[:,None]*np.array([.17,.03,.06])
    if mat in (amber,honey,butter):
        s*=.86+.13*np.sin((y*42+12*x+24*z)[:,None])
    if mat in (gold,bronze,hide,suede):
        s*=.77+.2*np.sin((24*y+31*z+13*x)[:,None])
    return np.clip(s,0,1)

