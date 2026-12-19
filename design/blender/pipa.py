"""Pipa da garça. Seda tensionada, bambu laminado, amarrações e alças de mão."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
from tsuru import imprint
j=dict(asset=dict(version='2.0',generator='Tsuru / Blender 5.3'),scene=0,scenes=[dict(nodes=[0])],
       nodes=[dict(name='Tsuru',mesh=0)],meshes=[dict(name='Asa de seda',primitives=[])],
       materials=[],accessors=[],bufferViews=[])
d=bytearray()
def surface(name,v,f,uv=None,colors=None):
    mat=dict(name=name,doubleSided=True,pbrMetallicRoughness=dict(roughnessFactor=.79,metallicFactor=0))
    att=dict(POSITION=acc(j,d,v),NORMAL=acc(j,d,norms(v,f)))
    if uv is not None:
        j['images']=[dict(name='Garça do sol',mimeType='image/png',bufferView=block(j,d,imprint()))]
        j['textures']=[dict(source=0)]
        mat['pbrMetallicRoughness']['baseColorTexture']=dict(index=0)
        att['TEXCOORD_0']=acc(j,d,uv,'VEC2')
    if colors is not None:att['COLOR_0']=acc(j,d,colors)
    j['meshes'][0]['primitives'].append(dict(material=len(j['materials']),attributes=att,
        indices=acc(j,d,np.array(f).ravel(),'SCALAR',5123)))
    j['materials'].append(mat)
def sheet(u,t):
    a=abs(u);x=1.685*u
    z0=.83-1.18*a**1.22
    z1=-1.17+.456*sin(pi*a)+.21*a+.043*sin(4*pi*a)
    z=z0+(z1-z0)*t
    y=.555+.16*z-.216*a+.145*a**4+.09*sin(pi*t)+.036*abs(sin(3*pi*u))*sin(pi*t)
    return vec((x,y,z))
def grid(n,m):
    f=[]
    for a in range(n):
        for b in range(m):
            i=a*(m+1)+b;k=i+m+1
            f.extend([(i,k,k+1),(i,k+1,i+1)])
    return f
v=[sheet(i/18,k/12) for i in range(-18,19) for k in range(13)]
uv=[(.5+x*860/1.685/1800,(450-z*510)/1125) for x,y,z in v]
surface('Seda estampada',v,grid(36,12),uv)
V=[];F=[];C=[]
def join(v,f,c):
    o=len(V);V.extend(v);F.extend([tuple(i+o for i in face) for face in f])
    if isinstance(c,str):C.extend([rgb(c)]*len(v))
    else:C.extend(c)
honey='e7a44b';gold='ffd877';ink='252443';red='cf3533';lacquer='7a2231';aqua='39dfbe'
def cane(points,r,c=honey,n=7,axis=(0,1,0),factors=None):
    points=vec(points)
    v,f=pathmesh(points,[r*a for a in (factors or [1]*len(points))],n=n,axis=axis)
    if c==honey:
        colors=[rgb(['ffdc86','ffcd69','d88a38','a74920','c0712d','db8e3a','edaa49','fbc266'][k%n]) for k in range(len(v))]
    else:colors=c
    join(v,f,colors)
def collar(a,b,t,w,r,c,n=7):
    v=vec(b)-vec(a);p=vec(a)+v*t;v=v/np.linalg.norm(v)
    cane([p-w*.5*v,p+w*.5*v],r,c,n,axis=(1,0,0) if abs(v[1])>.8 else (0,1,0))
def below(u,t,depth=.012):return sheet(u,t)-[0,depth,0]
for s in [1,-1]:
    for t,r in [(0,.017),(.5,.0145),(1,.009)]:
        pts=[below(s*i/18,t,r*(1.63 if t==.5 else .72))for i in range(19)]
        cane(pts,r,n=6,factors=np.linspace(1,.72,19).tolist())
        for k in ([3,6,10,14,18] if t<1 else [6,12,18]):
            collar(pts[k-1],pts[k],.86,.035,r*(1.1-.013*k),lacquer,6)
    for i in [1,2,3]:
        pts=[below(s*i/3,t,.021) for t in np.linspace(0,1,7)]
        cane(pts,.011,n=6)
        for k in [0,5]:collar(pts[k],pts[k+1],.13 if not k else .91,.04,.014,red,6)
    # Cabrestos dos punhos. Dois montantes e estais até o arco externo.
    A=vec((s*.426,.039,.061))
    for u,t in [(.333,0),(.333,1),(.84,.5),(.04,.5)]:
        B=below(s*u,t,.02)
        r=.011 if u==.333 else .0043
        cane([A,B],r,honey if u==.333 else ink,6,axis=(1,0,0))
        if u==.333:
            for a in [.09,.91]:collar(A,B,a,.054,.0145,red,6)
            collar(A,B,.84,.013,.014,gold,6)
    # Punho de corda trançada e guarda sobre o dorso da luva.
    a=vec((s*.208,.031,.061));b=vec((s*.351,.031,.061))
    cane([a,b],.0215,ink,10)
    for k in range(7):collar(a,b,k/6,.009,.0226,red if k not in (0,6) else gold,8)
    pts=[a,a+[s*.013,.032,-.033],a+[s*.039,.049,-.039],b+[-s*.039,.049,-.039],b+[-s*.013,.032,-.033],b]
    v,f=pathmesh(pts,[.015,.018,.028,.028,.018,.015],[.004]*6,n=6,axis=(0,1,1))
    join(v,f,ink)
    for k in [2,3]:
        collar(pts[k]-[0,0,.008],pts[k]+[0,0,.002],.4,.007,.0065,gold,6)
    for t,c,r,w in [(.864,red,.023,.049),(.93,gold,.025,.018),(.966,ink,.022,.014),(1,aqua,.02,.014)]:
        collar([0,.031,.061],[s*.463,.031,.061],t,w,r,c,8)
    # Fitas com bainha de ouro e ponta bifurcada, já arqueadas pelo vento.
    start=below(s*.944,1,.007)
    for piece in range(2):
        v=[];colors=[];N=15
        for i,t in enumerate(np.linspace(0,1,N+1)):
            p=start+vec((s*(.235*t+.061*sin(5*t)-piece*.29*t),-.156*t+.066*sin(7*t+.3*piece)-.066*sin(.3*piece),-t*(.91-.23*piece)))
            for k,u in enumerate([-1,-.74,0,.74,1]):
                a=sin(t*6)*.82+.38;w=(.048-.023*piece)*(.7+.43*sin(pi*t)+.32*t)
                v.append(p+vec((u*cos(a)*w,u*sin(a)*w,.052*(1-abs(u)) if i==N else 0)))
                color=gold if k in [0,4] or i in [2,12] else (red if not piece else '0e988e')
                colors.append(rgb(color))
        join(v,grid(N,4),colors)
    collar(below(s*.94,.7),start,.96,.052,.02,gold)
    # Medalha de jade no nó da fita.
    for k,c,r in [(0,ink,.024),(1,gold,.019),(2,aqua,.012)]:
        a=start+[0,-.022,0];b=a+[0,-.05,0]
        collar(a,b,.42*k,.024,r,c,7)
# Espinha e barra de comando
pts=[below(0,t,.025) for t in np.linspace(0,1,13)]
cane(pts,.018)
for k in [0,5,11]:
    collar(pts[k],pts[k+1],.4,.063,.021,red)
    collar(pts[k],pts[k+1],.67,.014,.022,gold)
a=vec((-.47,.031,.061));b=vec((.47,.031,.061))
cane([a,b],.016,n=8)
for k in [.39,.47,.53,.61]:collar(a,b,k,.024,.018,ink,8)
collar(a,b,.5,.037,.02,gold)
surface('Taquara, laca e cordões',V,F,colors=C)
(OUT/'glider').mkdir(exist_ok=True)
save(OUT/'glider/pipa.glb',j,d)
