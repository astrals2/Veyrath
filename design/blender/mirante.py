"""Cantaria, bronze, madeira entalhada e ondulações. Unidades em metros."""
import sys,zipfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
from mathutils import Matrix
rng=np.random.default_rng(27183)
def start():
    global V,F,C
    V=[];F=[];C=[]
def put(col,shape,offset=(0,0,0),rot=None,noise=.068):
    v,f=shape;v=np.array(v)
    if rot is not None:v=v@np.array(rot).T
    v+=vec(offset);k=len(V);V.extend(v);F.extend(np.array(f)+k)
    c=vec(rgb(col))
    C.extend(np.minimum(1,c*rng.uniform(1-noise,1+noise,(len(v),1))))
def done(name):
    j=dict(asset=dict(version='2.0',generator='Blender / Mirante da Aurora'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(name=name,mesh=0)],meshes=[],materials=[dict(name='Pigmentos',doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.88))],accessors=[],bufferViews=[])
    d=bytearray()
    attr=dict(POSITION=acc(j,d,V),NORMAL=acc(j,d,norms(V,F)),COLOR_0=acc(j,d,C))
    j['meshes'].append(dict(name=name,primitives=[dict(material=0,attributes=attr,indices=acc(j,d,np.ravel(F),'SCALAR',5123))]))
    assert len(F)<=6000
    save(OUT/f'props/{name}.glb',j,d)
def turn(a,axis='Y'):return Matrix.Rotation(a,3,axis)
def rim(col,levels,n=16,off=(0,0,0),rot=None):
    put(col,loft([oval(0,y,0,r,r,n) for y,r in levels]),off,rot)
def vine(y,r,h,rev,steps):
    def loc(u):
        a=rev*u+.65
        return vec([r*sin(a),y+h*u,r*cos(a)])
    put('516f38',pathmesh([loc(i/steps) for i in range(steps+1)],[.015]*(steps+1),n=5))
    for i in range(steps):
        u=(i+.5)/steps;a=rev*u+.65;side=(-1)**i;sz=rng.uniform(.62,1.22)
        mesh=([(0,0,0),(-.095,-.04,.048),(-.071,-.126,.074),(0,-.205,.083),(.083,-.11,.065),(.09,-.037,.055),(0,-.076,.089)],[(k,(k+1)%6,6)for k in range(6)])
        put(['5d913d','96bd43','398655'][i%3],(vec(mesh[0])*sz,mesh[1]),loc(u),turn(a)@turn(side*.68,'Z'))
slate='556276';lime='d4c6a1';sand='b5ac91';brass='d99937';lit='ffdb76';jade='158479';wood='754331'
start()
for col,levels in [(slate,[(-.22,.77),(.13,.77),(.19,.71)]),(sand,[(.18,.67),(.31,.69),(.38,.58)]),(lime,[(.37,.54),(.48,.59),(.56,.482)]),(jade,[(.56,.476),(.65,.476)]),(brass,[(.62,.49),(.67,.49)])]:rim(col,levels,8)
rings=[]
for y,r in [(.661,.464),(.794,.45),(1.79,.399),(1.826,.4),(1.84,.39),(2.66,.391),(3.42,.389)]:
    ring=[]
    for i in range(48):
        a=i*pi/24;rad=r*(.917 if i%3==0 else 1)+rng.normal(0,.004)
        height=y if y<3 else y+.39*sin(a+.8)+rng.uniform(-.111,.078)
        ring.append((rad*sin(a),height,rad*cos(a)))
    rings.append(ring)
put('b1b5ae',loft(rings),noise=.16)
for h in [.73,1.813,2.63]:
    r=.46 if h<1 else .411
    rim(slate,[(h-.032,r),(h+.031,r)],16);rim(brass,[(h-.018,r+.006),(h+.01,r+.006)],16)
put('859849',loft([rings[-1],[(x*.94,y+.035,z*.94)for x,y,z in rings[-1]]]))
vine(.31,.452,2.73,8.2,42);vine(2.19,.408,1.038,-4.7,24)
done('pillar')
start()
for col,levels in [(slate,[(-.21,1.27),(.137,1.27),(.22,1.19)]),(sand,[(.222,1.15),(.39,1.15),(.48,.985)]),(jade,[(.47,.93),(.69,.872)]),(brass,[(.62,.937),(.704,.958)]),(lime,[(.7,.946),(.82,.89),(1.17,.57),(1.39,.67)]),(slate,[(1.38,.708),(1.52,.74)]),(brass,[(1.5,.77),(1.59,.77),(1.66,.686)])]:rim(col,levels,12)
def orbit(col,r,w,z=0,tilt=0):
    v=[];f=[];n=64
    for i in range(n):
        a=2*pi*i/n
        for k in range(8):
            angle=k*pi/4;rad=r+w*cos(angle)
            v.append((rad*sin(a),rad*cos(a),w*sin(angle)))
            a0=i*8+k;b=i*8+(k+1)%8
            f.extend([(a0,(a0+8)%(n*8),b),(b,(a0+8)%(n*8),(b+8)%(n*8))])
    put(col,(v,f),(0,3.41,z),turn(tilt))
orbit(slate,1.89,.15);orbit(lit,1.905,.038,.15);orbit(brass,1.612,.053,0,.49)
for i in range(24):
    a=pi*i/12;length=.42 if i%6==0 else (.265 if i%3==0 else .133)
    put(lit if i%3==0 else brass,pathmesh([(0,1.765,.13),(0,1.93,.165),(0,1.96+length,.118)],[.039,.112 if i%3==0 else .06,.004],[.022,.077,.012],6),(0,3.41,0),turn(a,'Z'))
for i in range(8):
    a=i*pi/4
    put(jade if i%2 else brass,pathmesh([(0,.07,0),(0,.44,0),(0,1.55 if i%2==0 else .94,0)],[.05,.185,.004],[.032,.088,.002],6),(0,3.41,0),turn(a,'Z'))
rim(lit,[(-.3,.002),(0,.319),(.3,.002)],8,(0,3.41,.017),turn(pi/2,'X'))
vine(.05,1.03,.68,4.9,23)
done('sunDial')
start()
rim(slate,[(-.2,.204),(.19,.204),(.28,.162)],8)
rim(wood,[(.11,.103),(.42,.115),(1.17,.096),(2.17,.083),(2.26,.058)],9)
for h in [.35,1.38,1.798,2.16]:
    rim(brass,[(h-.032,.115),(h+.032,.115)],10)
def board(x,y,width,height,depth,slant,col):
    line=[(-width/2,-height/2),(.29*width,-height*.49),(width*.5,0),(.31*width,.5*height),(-width*.5,.46*height),(-width*.46,.12*height)]
    put(col,loft([[(u,v,z)for u,v in line]for z in [-depth/2,depth/2]]),(x,y,.097),turn(slant,'Z'))
board(.18,1.722,1.22,.285,.089,.038,wood)
board(-.174,1.39,.97,.219,.08,3.091,'965c37')
board(.28,1.738,.79,.106,.012,.038,lit)
board(-.218,1.404,.63,.085,.011,3.091,'92e0bb')
for x,h in [(.01,1.724),(.01,1.4)]:
    rim(slate,[(-.014,.032),(.01,.038),(.025,.019)],8,(x,h,.148),turn(pi/2,'X'))
rim(jade,[(2.205,.029),(2.354,.121),(2.536,.003)],6)
rim(lit,[(2.325,.116),(2.357,.13),(2.386,.11)],6)
vine(.175,.126,.83,5.1,14)
done('waymark')
start()
# Coppiced log with broken bark, sapwood, growth rings, two branches and shelf fungi.
n=26
rad=rng.uniform(.197,.241,n);ends=rng.uniform(-.08,.08,n)
def section(x,fac=1,rag=0):
    return [(x+ends[k]*rag,.22+rad[k]*fac*cos(a)+.018*sin(4*x),rad[k]*fac*sin(a)+.042*cos(2*x))for k,a in enumerate(np.arange(n)*2*pi/n)]
put('694739',loft([section(x,fac,rag)for x,fac,rag in [(-1.3,1.08,1),(-1.16,1.028,0),(-.44,1,0),(.38,.953,0),(.92,.87,0),(1.226,.84,1)]]),noise=.29)
for side,x,r in [(-1,-1.3,1.08),(1,1.226,.84)]:
    for k in range(7):
        rr=r*(.85-.117*k);dx=x+side*(k+.5)*.005
        put('e0ae6d' if k%2==0 else 'af7246',loft([section(dx,rr,1),section(dx+.004*side,rr-.02,1)]))
for x,sign in [(-.38,1),(.68,-1)]:
    line=[(x,.26,0),(x+.074,.377,.161*sign),(x+.225,.504,.313*sign),(x+.33,.569,.382*sign)]
    put(wood,pathmesh(line,[.13,.115,.076,.059],n=10))
for i in range(14):
    x=rng.uniform(-1,.9);z=rng.uniform(.04,.186)
    rim('de9e57',[(0,.021),(.021,.095),(.045,.08),(.081,.01)],9,(x,.31+(.17-z)*.54,z))
done('log')
# Convert a periodic CC0 height field into a tangent-space normal map.
src=T/'onda.png'
with zipfile.ZipFile(T/'waves5.zip') as z:src.write_bytes(z.read('waves5/000.png'))
def ondas(a,x,y):
    h=a[:,:,0].copy()
    n=np.stack([(np.roll(h,1,1)-np.roll(h,-1,1))*2.45,(np.roll(h,-1,0)-np.roll(h,1,0))*2.45,np.ones_like(h)],2)
    a[:,:,:3]=.5+.5*n/np.linalg.norm(n,axis=2,keepdims=True)
(OUT/'textures/water_normal.png').write_bytes(paint(src,ondas,512))
