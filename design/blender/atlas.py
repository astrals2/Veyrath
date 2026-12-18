"""Atlas da Aurora. Executar uma vez em Blender 5.3 --background --factory-startup --python.
Malhas autorais em metros no referencial glTF. Uma paleta por vértice para reduzir draw calls.
Os volumes fechados COL_ são independentes dos detalhes de cantaria e marcenaria.
"""
import sys, random
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
from pisos import assentar
from encaixes import aparar
from math import atan2, hypot, radians, tau
from mathutils import Matrix
from collections import defaultdict
from functools import lru_cache
random.seed(1707)
rand=random.uniform
pick=random.choice
folder=OUT/'structures'
folder.mkdir(exist_ok=True)
wood='734337'; oak='ac6740'; honey='d59959'; ink='37314a'; ivory='fff0c9'
gold='f6b845'; copper='bc6e39'; jade='218987'; glass='63ffe3'; sea='205577'
stone='9295a8'; chalk='dae0dc'; slate='535875'; red='be413f'; tile='cf533b'
moss='73964b'; wine='7a2840'
palette=[stone,'9ba3b3','b8b9bf','acaeba','898da3']
def ry(a):return np.array(Matrix.Rotation(a,3,'Y'))
def rz(a):return np.array(Matrix.Rotation(a,3,'Z'))
def rx(a):return np.array(Matrix.Rotation(a,3,'X'))
I=np.eye(3)
rgb=lru_cache(None)(rgb)
def start():
    global groups
    groups=defaultdict(lambda:[[],[],[]])
def mesh(c,geo,p=(0,0,0),R=I,g='Oficina',visiveis=None):
    vs,fs=geo
    def add(key,faces):
        v,f,k=groups[key];off=len(v)
        v.extend(np.array(vs)@R.T+p);f.extend(np.asarray(faces)+off)
        k.extend([rgb(c or 'ffffff')]*len(vs))
    if c:add(g,fs if visiveis is None else visiveis)
    if not c or g=='solid':
        add('COL_Piso',fs)
def finish(name,pivot=None):
    assentar(name,mesh,box,lathe,ry)
    aparar(groups)
    j=dict(asset=dict(version='2.0',generator='Blender 5.3 / Atlas da Aurora'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],materials=[dict(name='Esmalte',doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.91))],accessors=[],bufferViews=[])
    buf=bytearray();total=0
    for key,(v,f,k) in groups.items():
        v=np.array(v);f=np.array(f);total+=len(f)
        node=dict(name=key,mesh=len(j['meshes']))
        if key=='Pas':node['translation']=list(pivot);v-=pivot
        # Normais planas nas quinas. Soldar apenas vértices de faces coplanares.
        if key.startswith('COL_'):n=norms(v.tolist(),f.tolist())
        else:
            pts=v[f];n=np.cross(pts[:,1]-pts[:,0],pts[:,2]-pts[:,0])
            n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
            ix=f.ravel();n=n.repeat(3,axis=0)
            _,sel,f=np.unique(np.column_stack((ix,n.round(4))),axis=0,return_index=True,return_inverse=True)
            v=v[ix[sel]];k=np.array(k)[ix[sel]];n=n[sel]
        attr=dict(POSITION=acc(j,buf,v),NORMAL=acc(j,buf,n),COLOR_0=acc(j,buf,k))
        j['scenes'][0]['nodes'].append(len(j['nodes']));j['nodes'].append(node)
        j['meshes'].append(dict(name=key,primitives=[dict(material=0,attributes=attr,indices=acc(j,buf,np.ravel(f),'SCALAR',5123 if len(v)<65536 else 5125))]))
    assert total<60000,(name,total)
    save(folder/(name+'.glb'),j,buf)
    start()
def solid(on):return 'solid' if on else 'Oficina'
def box(c,x,y,z,w,h,d,col=False,R=I,g=None):
    v=[(i*w/2,j*h/2,k*d/2) for j in [-1,1] for i,k in [(1,1),(1,-1),(-1,-1),(-1,1)]]
    mesh(c,loft([v[:4],v[4:]]),(x,y,z),R,g or solid(col))
def lathe(c,x,y,z,profile,n=12,col=False,R=I,ratio=1,g=None):
    mesh(c,loft([oval(0,h,0,r,r*ratio,n) for h,r in profile]),(x,y,z),R,g or solid(col))
def beam(c,a,b,r,s=None,n=7,g='Oficina'):
    v=vec(b)-a
    R=np.array(Vector((0,1,0)).rotation_difference(Vector(v)).to_matrix())
    lathe(c,*a,[(0,r),(np.linalg.norm(v),r if s is None else s)],n,R=R,g=g)
def hoop(c,x,y,z,r,t,R=I,n=32,g='Oficina'):
    ring=[(sin(a)*r,cos(a)*r,0) for a in np.linspace(0,tau,n+1)]
    mesh(c,pathmesh(ring,[t]*(n+1),n=6,axis=(0,0,1)),(x,y,z),R,g)
def gem(x,y,z,r,c=glass,R=I):
    lathe(c,x,y,z,[(-1.7*r,.015*r),(-.12*r,r),(.4*r,.91*r),(1.8*r,.012*r)],6,R=R)
def post(x,z,h=6,y=0,r=.62):
    lathe(chalk,x,y,z,[(0,1.5*r),(.22,1.5*r),(.45,r),(.6,.87*r),(h-.6,.73*r),(h-.25,1.32*r),(h,1.32*r)],10)
    for a in [.52,h-.59]:lathe(gold,x,y+a,z,[(0,1.08*r),(.13,1.08*r)],10)
    box(None,x,y+h/2,z,1.68*r,h,1.68*r)
def altar(x,z,y=0,r=1):
    lathe(slate,x,y,z,[(0,r),(.15,r),(.26,.78*r),(.93,.55*r),(1.1,r),(1.24,r)],8)
    lathe(gold,x,y+1,z,[(0,r+.017),(.12,r+.017)],8)
    box(None,x,y+.6,z,1.56*r,1.24,1.56*r)
    gem(x,y+1.91,z,.34*r)
def torch(x,z,y=0):
    lathe(ink,x,y,z,[(0,.52),(.22,.54),(.45,.24),(1,.16),(1.45,.62),(1.56,.6)],8)
    lathe(copper,x,y+1.45,z,[(0,.66),(.16,.66)],8)
    for i in range(6):
        a=i*tau/6
        beam('ff882b',(x,y+1.54,z),(x+.38*sin(a),y+rand(1.98,2.55),z+.38*cos(a)),.21,.012)
    gem(x,y+1.94,z,.32,'fff28b')
    box(None,x,y+.77,z,.73,1.54,.73)
def flag(x,y,z,h=5,c=red):
    beam(wood,(x,y,z),(x,y+h,z),.09);gem(x,y+h,z,.12,gold)
    for i in range(10):
        a=i*.36
        box(c if i!=2 else gold,x+.14+.25*i,y+h-.89+.12*sin(a),z+.31*sin(a),.29,1.45-.06*i+(.05 if i==2 else 0),.045,R=ry(-.41*cos(a)))
def stairs(x,z,w,h,n,d=0.58,y=0,c=chalk):
    for i in range(n):
        a=h*(i+1)/n
        box(c if i%3 else 'bcc2d0',x,y+a/2-.04,z-d*(i+.5),w,a+.08,d+.01,True)
        box(stone,x,y+a-.1,z-d*i,w,.092,.042)
        box(None,x,y+a-.1,z-d*i,w,.092,.042)
def panel(x,y,z,w,h,c=jade):
    box(ink,x,y,z,w+.28,h+.26,.15)
    box(c,x,y,z+.085,w,h,.05)
    for a in [-1,0,1]:box(wood,x+w*.48*a,y,z+.15,.085,h+.14,.11)
    box(honey,x,y-h*.5,z+.15,w+.44,.16,.3)
    box(wood,x,y+.22*h,z+.16,w,.09,.08)
def gable(x,y,z,w,d,h,c=tile):
    # Beirais de duas águas, cumeeira de cobre, fasquias de alturas alternadas.
    for s in [-1,1]:
        angle=-s*atan2(h,w/2)
        for k in range(6):
            u=(k+.5)/6
            # Telhas alternadas em relevo nas duas faces da água.
            box(c if k%2 else {'cf533b':'db6444','205577':'286786','218987':'299b93'}.get(c,c),x+s*w*u/2,y+h*(1-u),z,hypot(w/2,h)/6+.12,.246 if k%2 else .214,d+.1*k,False,rz(angle))
        for a in [-1,1]:box(wood,x+s*w/4,y+h/2-.07,z+a*(d/2+.31),hypot(w/2,h)+.44,.32,.27,R=rz(angle))
    box(copper,x,y+h+.12,z,.39,.36,d+1.1)
    for a in [-1,1]:gem(x,y+h+.17,z+a*(d/2+.54),.21,gold)
def house(x,z,c=tile,openroom=False,high=0):
    h=4.1+high
    for s in [-1,1]:
        box(ivory,x+s*4,h/2,z,.32,h,7.2,True)
        box(ivory,x+s*2.64,h/2,z+3.48,2.74,h,.28,True)
        for e in [-1,1]:box(wood,x+s*4,h/2,z+e*3.58,.42,h+.28,.44)
        panel(x+s*2.64,1.99,z+3.68,1.14,1.4,'ffc76c')
        for e in [-1,1]:box(c,x+s*2.64+e*.93,1.98,z+3.72,.42,1.56,.13)
        box(wood,x+s*1.24,1.55,z+3.69,.24,3.1,.34)
        for a in [.37,h-.22]:
            box(wood,x+s*2.66,a,z+3.67,2.87,.31,.24)
            box(wood,x+s*4.14,a,z,.23,.31,7.6)
        for j in [-2,0,2]:
            box(wood,x+s*4.14,h/2,z+j,.22,h,.19)
            box(sea,x+s*4.18,1.95,z+j+.84,.09,1.45,1.07)
    box(ivory,x,h/2,z-3.48,8,h,.32,True)
    box(ivory,x,(h+3)/2,z+3.48,2.6,h-3,.28,True)
    box(wood,x,3,z+3.7,2.75,.28,.36)
    if not openroom:
        box(c,x,1.5,z+3.5,2.45,3,.25,True)
        for i in [.55,2.32]:box(wood,x,i,z+3.67,2.31,.16,.15)
        gem(x+.68,1.36,z+3.8,.12,gold)
    else:
        for i in range(16):box(honey if i%2 else oak,x-3.75+i*.5,.035,z,.493,.11,6.95)
        box(None,x,.015,z,8,.15,7)
        box(red,x,.1,z,3,.021,5)
        for s in [-1,1]:
            box(wood,x+3*s,.48,z-1,1.36,.96,3.4,True)
            for i in range(7):box(pick([jade,red,sea,gold]),x+3*s,1.21,z-2.3+i*.21,.61,rand(.34,.65),.19)
        panel(x,2.1,z-3.24,2.6,1.76,'e7b268')
    for a in [-1,1]:
        for k in range(9):box(ivory,x,h+.132+k*.27,z+a*3.46,8-.81*k,.28,.21)
        box(wood,x,h,z+a*3.69,8.8,.33,.25);box(wood,x,h+1.29,z+a*3.69,.23,2.64,.24)
        for s in [-1,1]:beam(wood,(x+s*2.7,h,z+a*3.68),(x,h+2.3,z+a*3.68),.132)
    gable(x,h,z,10,8.65,3,c)
    box(stone,x-2.4,h+1.4,z-1.8,1,3.86,1)
    box(wood,x-2.4,h+3.4,z-1.8,1.24,.31,1.24)
    box(None,x,h+.25,z,8,.52,7.1)
    box(c,x,3.25,z+4.08,3.6,.22,1.47,R=rx(.19))
    for s in [-1,1]:gem(x+s*1.52,2.79,z+4.37,.18,'ffcb51')
def fence(x,z,n):
    for i in range(n+1):lathe(wood,x+2*i,0,z,[(-.12,.145),(1.33,.145),(1.52,.015)],5)
    for h in [.45,1.05]:box(oak,x+n,h,z,n*2,.2,.13)
    box(None,x+n,.63,z,n*2+.14,1.26,.21)
def field(x,z,n=9):
    for i in range(n):
        a=x+i*1.23
        box('945839',a,.055,z,1.05,.16,9)
        for j in range(14):
            b=z+j*.61-4;s=rand(.6,1.15)
            beam(moss,(a,0,b),(a+.16,s,b),.048,.033,4)
            for e in [-1,1]:
                beam('9ab941',(a,s*.37,b),(a+.47*e,s*.85,b+.2),.104,.009,4)
            lathe(pick([gold,'ffdb67',honey]),a+.16,s-.22,b,[(0,.06),(.25,.132),(.57,.013)],5)
def stand(x,z,c):
    box(wood,x,.55,z,4.6,1.1,1.85,True)
    for s in [-1,1]:box(wood,x+2.1*s,1.48,z,.18,3.4,.2)
    for i in range(9):
        a=x+(i-4)*.59;t=c if i%2==0 else ivory
        box(t,a,3.05,z,.59,.12,3.1,R=rx(.19))
        box(t,a,2.52,z+1.5,.59,.47,.105)
        for j in range(3):
            lathe([red,gold,moss][i//3],x+(i-4)*.45,1.1,z-.5+j*.46,[(0,.12),(.18,.24),(.35,.15)],6)
def board(x,z):
    for s in [-1,1]:box(wood,x+s*1.3,1.41,z,.19,2.9,.23)
    box(oak,x,1.72,z,2.73,1.73,.22,True)
    for i in range(4):box(ivory,x-.91+.6*i,rand(1.52,1.88),z+.13,.52,rand(.68,1.17),.04,R=rz(rand(-.14,.14)))
    box(sea,x,2.76,z,3.34,.24,.87)
start()
# O marco de viagem tem sua própria oficina e bake em astrolabio.py.
for x,z,c,h in [(-16,-18,sea,1),(-4,-20,tile,0),(18,-18,jade,1.6),(-21,-3,tile,0),(21,-1,sea,0),(-21,13,jade,.5),(20,15,tile,1.1)]:house(x,z,c,x==-4,h)
for x,z,c in [(-11,-5,jade),(11,-5,red),(11,4,gold)]:stand(x,z,c)
lathe(stone,0,0,0,[(0,3.2),(.19,3.2),(.34,2.55),(.79,2.88),(.91,2.84)],24,True)
lathe('49cfde',0,.92,0,[(0,2.65),(.04,2.65)],24)
post(0,0,3.2);hoop(gold,0,4.2,0,1.13,.106);gem(0,4.19,0,.49)
for i in range(10):
    a=i*tau/10
    mesh('b6fafa',pathmesh([(r*sin(a),h,r*cos(a)) for r,h in [(.45,2.63),(1,2.74),(1.5,2.45),(1.91,1.85),(2.1,.92)]],[.073]*5,n=5,axis=(cos(a),0,-sin(a))))
lathe(stone,-10,0,6,[(0,1.34),(.86,1.24),(1,1.4)],12,True)
lathe(ink,-10,1.01,6,[(0,1.16),(.02,1.16)],12)
for x in [-11.2,-8.8]:box(wood,x,1.49,6,.18,3,.18)
gable(-10,2.88,6,3.7,2.15,1.08,sea)
board(-6,-7)
for x in [-27,14]:field(x,26,10);fence(x-1,31,7)
for x in [-16,6]:fence(x,19,5)
for x in [-8,8]:flag(x,0,12,5,jade)
for i in range(3):
    r=3.36+i*.47
    for j in range(40):
        a=tau*j/40+i*.07
        box(palette[(j*3+i)%5],r*sin(a),.026,r*cos(a),r*.149,.067,.431,R=ry(a))
finish('vila')
def spiral(x,z,turns,beacon):
    h=13*turns
    # O último disco de ardósia fecha a torre. A tampa de cal fica só no colisor.
    torre=loft([oval(0,y,0,4,4,32) for y in (-.4,h)])
    mesh(chalk,torre,(x,0,z),g='solid',visiveis=[face for face in torre[1] if min(face)<32])
    for j in range(2*turns):
        y=j*6.5
        lathe(red if beacon else slate,x,y,z,[(0,4.055),(1.62,4.055)],32)
        for i in range(12):
            R=ry(i*tau/12)
            box(ink,*(vec([x,y+3.83,z])+R@[0,0,4]),.64,2.17,.13,R=R)
            box(gold,*(vec([x,y+3.83,z])+R@[0,0,4.1]),.18,1.89,.08,R=R)
    for i in range(turns*52):
        a=tau*(i+.5)/52;y=.25*(i+1);R=ry(a)
        def tread(r1,r2,yy,th,c,col):
            rings=[[(r*sin(b),level,r*cos(b)) for r,b in [(r2,.062),(r1,.062),(r1,-.062),(r2,-.062)]] for level in [yy-th,yy]]
            mesh(c,loft(rings),(x,0,z),R,solid(col))
        tread(3.91,7.55,y,.59,chalk if i%2 else 'c2c7d1',True)
        tread(7.52,7.67,y-.21,.28,copper,False)
        tread(7.52,7.67,y-.21,.28,None,False)
        if i%3==0:beam(ink,(x+7.44*sin(a),y,z+7.44*cos(a)),(x+7.44*sin(a),y+1,z+7.44*cos(a)),.09)
        if i>1 and i<turns*52-2:
            beam(gold,(x+7.44*sin(a-.062),y+.84,z+7.44*cos(a-.062)),(x+7.44*sin(a+.062),y+1.09,z+7.44*cos(a+.062)),.068)
    lathe(slate,x,h-.26,z,[(0,4.06),(.26,4.06)],32,True)
    for i in range(8):
        a=i*tau/8
        if i in [0,7]:continue
        post(x+3.75*sin(a),z+3.75*cos(a),5.1,h,.32)
    lathe(sea if beacon else jade,x,h+5,z,[(0,5.26),(.35,5.37),(.76,4.09),(3.6,1.36),(4.25,1.26),(6.5,.08)],16)
    for dy,r in [(4.985,5.42),(8.6,1.42)]:lathe(gold,x,h+dy,z,[(0,r),(.19,r)],16)
    if beacon:
        altar(x,z,h);gem(x,h+2.46,z,.86,'ffba33');hoop(gold,x,h+2.55,z,1.62,.105)
        box(oak,x-.1,12.73,z+8.7,4,.54,2.81,True)
        for k in [-1,1]:beam(wood,(x+k,9.9,z+4),(x+k,12.6,z+9.9),.19)
    else:flag(x,h+10,z,6,red)
def crown(x,z,r,h,broken=False):
    lathe(stone,x,0,z,[(-.32,r+1),(2,r+.67),(3,r),(h-2,r),(h-.93,r+.67),(h,r+.67)],16,True)
    for j in [1.75,h*.45,h-2]:
        lathe(slate,x,j,z,[(0,r+.39),(.36,r+.44)],16)
    for i in range(16):
        a=i*tau/16;R=ry(a);hh=rand(.42,6) if broken else 1.6
        box(pick(palette),x+r*sin(a),h+hh/2,z+r*cos(a),r*.29,hh,1.41,R=R)
        if i%2==0:
            for y in [h*.31,h*.68]:
                box(ink,x+r*sin(a),y,z+r*cos(a),1.05,3.6,.2,R=R)
                box(gold,x+r*sin(a),y+1.74,z+r*cos(a),1.17,.23,.32,R=R)
    if not broken:
        lathe(sea,x,h,z,[(0,r-.35),(r*1.68,1.02),(r*2,.14)],16);flag(x,h+r*2,z,5)
def arch(x,z,w,h,y=0,c=chalk):
    for s in [-1,1]:post(x+s*w/2,z,h,y,.115*w)
    for i in range(13):
        a=(i-6)*pi/13;r=w*.5
        box(c if i%2 else stone,x+r*sin(a),y+h+r*cos(a),z,.134*w,.162*w,.22*w+(.032 if i%2 else 0),R=rz(-a))
    box(None,x,y+h+w*.24,z,w,w*.34,1)
    gem(x,y+h+w*.6,z,.065*w,gold)
def curtain(x,z,w,h,a=0):
    R=ry(a)
    def local(u,v,t):return vec([x,v,z])+R@[u,0,t]
    box(stone,x,h/2,z,w,h,2.45,True,R)
    for y in [1,h-.52]:box(slate,x,y,z,w+.034,.54,2.79,R=R)
    for i in range(int(w/3)):box(chalk,*local(-w/2+1.5+3*i,h+.72,0),1.8,1.44,2.6,R=R)
    for i in range(int(w/5)):
        u=-w/2+2.5+5*i
        box('b6b7c5',*local(u,h*.46-.01,0),1,h*.92+.02,3.15,R=R)
        for j in range(5):box(pick(palette),*local(u+rand(-1.9,1.9),rand(1.25,h-.75),1.235),rand(.67,1.48),.39,.051,R=R)
spiral(0,0,2,True)
for x in [-10,10]:torch(x,8)
finish('farol')
for s in [-1,1]:
    curtain(s*20,32,30,9)
    crown(s*7.8,32,3.7,14)
    if s<0:curtain(s*35,0,64,10,s*pi/2)
    else:
        curtain(35,-10,44,8,pi/2);curtain(35,28,8,4,pi/2)
        for i in range(9):
            box(pick(palette),35,.44,13+i*1.21,2.49,rand(.69,2.21),1.68,R=rx(i*.34))
    crown(s*35,32,4.3,16 if s<0 else 11,s>0)
    crown(s*35,-32,5.6,23,s<0)
    curtain(s*20,-32,30,11)
    box(slate,s*14,7,-16,1,14,30,True)
    box(stone,s*9,7,-1,10,14,1,True)
    for z in [-28,-21,-14,-7]:post(s*12.8,z,14,0,.78)
    for i in range(3):
        box(wine,s*(6+i*3),8,-.38,2.33,10,.11)
        gem(s*(6+i*3),8,-.26,.62,gold)
    torch(s*5.5,26);torch(s*5,2)
    altar(s*5.5,37)
    beam(ink,(s*5.5,1.16,37.42),(s*5.5,1.92,37.81),.08)
    beam(copper,(s*5.5-.27,1.92,37.81),(s*5.5+.27,1.92,37.81),.11)
    flag(s*15,9,32,6)
curtain(0,-32,12,14)
box(slate,0,12,-1,8,4,1,True)
box(chalk,0,14.45,-16,30,.9,32,True)
gable(0,15,-16,32,33,8,sea)
arch(0,-.17,8,6);arch(0,33,9,7)
box(stone,0,11.9,32,10,2.7,2.45,True)
box(ink,0,2.5,-30.55,4.1,5,.22,True)
for i in range(-4,5):box(copper,i*.45,2.5,-30.4,.09,4.88,.1)
hoop(gold,0,2.52,-30.28,1,.095)
box(wine,0,.064,-15,5.6,.09,26)
for s in [-1,1]:box(gold,s*2.73,.122,-15,.11,.023,26)
box(wood,0,.56,-26,3,1.12,1.7,True);box(wine,0,2.45,-26.8,3,4.9,.25,True)
for s in [-1,1]:post(s*1.55,-26.6,5.4,0,.28)
crown(-24,-16,7.1,41,True);spiral(23,-16,1,False)
for i in range(54):
    x=rand(18,31);z=rand(19,29);r=rand(.34,1.41)
    box(pick(palette),x,r*.29,z,r*1.45,r,r*1.12,R=ry(i)@rz(i*.31))
for i in range(8):box(pick(palette),-30+i*2.8,9+rand(.1,1),32,2.45,rand(.71,3.2),2.61)
finish('castelo')
def deck(x,z,w,l,y=0):
    box(None,x,y-.3,z,w,.6,l)
    for i in range(round(l*2)):box(pick([oak,honey,'bb8052']),x,y-.13,z-l/2+.25+.5*i,w,.26,.483)
    for s in [-1,1]:
        box(wood,x+s*(w/2-.42),y-.43,z,.55,.38,l)
        for i in range(int(l/4)+1):
            a=z-l/2+i*4
            lathe(wood,x+s*(w/2-.13),y,a,[(-4,.21),(1,.19),(1.13,.23)],7)
def platform(x,z,w,d,y):
    box(slate,x,y-.4,z,w,.8,d,True)
    for i in [-1,1]:
        box(gold,x+i*(w/2-.34),y+.016,z,.17,.031,d)
        box(gold,x,y+.016,z+i*(d/2-.34),w,.031,.17)
deck(0,49,5.6,58)
platform(0,-1,32,46,.12)
stairs(0,-1,11,1.92,8,.52,.12)
platform(0,-13.58,22,17,2.04)
for s in [-1,1]:
    for z in range(-20,21,5):post(14*s,z,6,.12,.64)
    box(jade,14*s,6.21,0,2,.57,42)
    box(chalk,s*10.5,5.53,-14,1,7,16,True)
    for z in [-20,-13,-6]:post(s*9.5,z,7,2.04,.7)
    for z in [4,15]:altar(s*7,z,.12)
    for k in range(11):box(chalk,s*(16.25+.5*k),-.15-.25*k,9,.51,.54,7,True)
box(chalk,0,5.54,-21.57,22,7,.9,True);gable(0,9,-13,25,20,5,jade)
arch(0,-5.3,9,4.65,2.04);altar(0,-16,2.04,1.75)
hoop(gold,0,6.4,-19,2.65,.16);gem(0,6.44,-19,.93)
finish('templo')
def lintel(x,z,y=0,a=0):
    R=ry(a)
    for s in [-1,1]:
        p=vec([x,y,z])+R@[s*3,0,0]
        lathe(red,*p,[(-.58,.52),(.54,.49),(5.9,.32),(6.38,.48)],10,True)
        lathe(gold,*p,[(.53,.52),(.8,.51)],10)
    for h,w,c in [(4.69,8,red),(5.81,9,ink),(6.12,9.3,gold)]:box(c,x,y+h,z,w,.32,.67 if c==gold else .64,R=R)
    for s in [-1,1]:box(ink,*(vec([x,y+6.1,z])+R@[4.56*s,0,0]),1.72,.34,.75,R=R@rz(.37*s))
    gem(x,y+4.76,z,.39)
lintel(0,9);altar(0,-4,0,1.8)
for x in [-5,5]:torch(x,-4);flag(x,0,-8,6)
hoop(gold,0,4,-7,3.5,.22);gem(0,4,-7,1.17)
finish('cume')
lintel(0,0);finish('arco')
def guardian(x,z,h,a,broken=False,y=0):
    # A Cartógrafa segura o norte na palma da mão. Dobras esculpidas e diadema vazado.
    R=ry(a);origin=vec([x,y,z])
    def p(u,v,w):return origin+R@[u*h,v*h,w*h]
    def sculpt(c,levels,n=20,fold=0):
        rings=[]
        for u,v,w,r,t in levels:
            rings.append([(u+sin(b)*r*(1+fold*cos(10*b)),v,w+cos(b)*t*(1+fold*cos(10*b))) for b in np.arange(n)*tau/n])
        # O leque a partir da borda invertia triângulos nas reentrâncias da saia.
        vs,fs=loft(rings,cap=not fold)
        if fold:
            for base,sign in [(0,-1),(len(vs)-n,1)]:
                centro=len(vs)
                vs.append(np.mean(vs[base:base+n],axis=0))
                fs.extend((centro,base+i,base+(i+sign)%n) for i in range(n))
        mesh(c,(vec(vs)*h,fs),origin,R)
    def line(c,pts,rs,n=9):
        mesh(c,pathmesh([p(*pt) for pt in pts],vec(rs)*h,n=n,axis=(0,0,1)))
    sculpt('b9d3cf',[(0,0,0,.19,.14),(0,.035,0,.2,.15),(0,.18,0,.15,.115),(.01,.41,0,.099,.082),(.022,.53,0,.085,.073),(0,.66,.008,.119,.089),(0,.711,0,.135,.068),(0,.734,0,.044,.043),(0,.79,0,.039,.042)],40,.072)
    sculpt(jade,[(0,.04,0,.202,.151),(0,.068,0,.195,.149)],40,.061)
    sculpt(gold,[(.018,.49,0,.098,.084),(.022,.517,0,.096,.083)],32)
    for s in [-1,1]:
        line(stone,[(s*.096,.68,0),(s*.174,.532,.04),(s*.126,.57,.157),(s*.052,.639,.184)],[.057,.055,.032,.025])
        line(chalk,[(s*.063,.63,.184),(s*.037,.645,.2),(s*.016,.657,.196)],[.025,.024,.014])
        line(sea,[(s*.103,.7,-.01),(s*.15,.51,-.066),(s*.177,.28,-.08),(s*.26,.053,-.117)],[.052,.049,.071,.017])
        line(gold,[(s*.085,.715,.041),(s*.072,.679,.083),(0,.61,.099)],[.012,.012,.014])
    gem(*p(0,.712,.2),h*.041)
    if not broken:
        sculpt(chalk,[(0,.765,.04,.025,.038),(0,.795,.03,.066,.072),(0,.858,.017,.076,.085),(0,.925,0,.058,.069),(0,.946,0,.013,.019)])
        sculpt(slate,[(0,.62,-.082,.123,.042),(0,.79,-.057,.105,.068),(0,.889,-.027,.089,.088),(0,.944,0,.065,.071),(0,.965,0,.009,.01)])
        hoop(gold,*p(0,.846,-.133),h*.18,h*.012,R)
        for s in [-1,1]:
            line(ink,[(s*.013,.839,.101),(s*.033,.834,.096),(s*.053,.841,.079)],[.002,.004,.002],5)
            line(slate,[(s*.016,.933,.049),(s*.069,.872,.062),(s*.085,.777,.056),(s*.068,.704,.073)],[.039,.021,.016,.001])
            line(gold,[(0,.874,.107),(s*.081,.918,.04),(s*.115,1.016,.008)],[.012,.02,.004])
        gem(*p(0,.897,.109),.018*h,gold)
    box(None,*p(0,.34,0),.268*h,.68*h,.213*h,R=R)
    if not broken:box(None,*p(0,.819,0),.14*h,.28*h,.16*h,R=R)
for i in range(8):lathe(chalk if i%2 else stone,0,i*.26,-3,[(0,10-.53*i),(.26,10-.53*i)],32,True)
guardian(0,-3,22,0,y=2.08)
for s in [-1,1]:
    torch(s*6,8);torch(s*11,-3)
    for i in range(6):lathe(pick([red,copper,jade]),s*(.9+i*.39),2.08,1.71,[(0,.15),(.26,.24),(.37,.12),(.46,.14)],9)
altar(0,1.8,2.08,.88)
finish('mae')
for i in range(5):
    a=i*tau/5+pi
    x=10*sin(a);z=10*cos(a)
    lathe(slate,x,0,z,[(0,1.94),(.22,1.94),(.32,1.63)],10,True)
    guardian(x,z,5.4,a+pi,i==3,.32)
    for j in range(5):box(chalk,(4+j)*sin(a),.035,(4+j)*cos(a),.19,.06,.83,R=ry(a))
hoop(gold,0,.038,0,3,.07,rx(pi/2))
finish('vigias')
for s in [-1,1]:
    box(None,s*18.55,-.43,0,35.1,.86,6.4)
    for j in range(54):
        x=s*(1.325+.65*j)
        c=pick([honey,oak,'b37650']);width=rand(6.3,6.66)
        box(c,x,-.14,0,.638,.28,width)
        if width>6.4:box(None,x,-.14,0,.638,.28,width)
    for e in [-1,1]:
        box(wood,s*18.55,-.54,2.75*e,35.1,.58,.45)
        for j in range(9):
            x=s*(2+4*j);z=3.04*e
            box(wood,x,.37,z,.29,2.21,.29)
            box(gold,x,1.47,z,.35,.19,.35)
            if j<8:
                mesh(wood,pathmesh([(x+s*k,1.24-.38*sin(k*pi/4),z)for k in range(5)],[.064]*5,n=5,axis=(0,0,1)))
        for j in range(7):
            beam(wood,(s, -.49,e*(.48+j*.77)),(s*rand(.54,.98),-rand(.45,1.19),e*(.48+j*.77)),.14,.018)
    for j in [11,27]:
        lathe(stone,s*j,-24,0,[(0,3.6),(20,2.3),(23,3.27)],8,True)
        for e in [-1,1]:
            beam(wood,(s*j,-6,e*1.83),(s*(j+e*7),-.54,e*2.56),.47)
finish('ponte')
for i in range(122):
    a=i*tau/122
    if abs(sin(a))<.19 or abs(cos(a))<.13:continue
    h=rand(2.9,4.36);x=sin(a)*21;z=cos(a)*21
    lathe(pick([oak,wood,'94563b']),x,0,z,[(-.26,.62),(h-.57,.61),(h,.035)],7)
    box(None,x,h*.45,z,1.18,h*.92,.92,R=ry(a))
for x,z in [(-11,-9),(0,-14),(11,-9),(-13,4)]:
    for s in [-1,1]:
        box(wine if x==0 else 'c68d55',x+s*1.41,1.68,z,4.49,.13,6.6,R=rz(-.878*s))
        box(None,x+s*2.1,1.05,z,1.44,2.1,6.4)
    beam(wood,(x,3.43,z-3.7),(x,3.43,z+3.7),.12)
    box(oak,x,1.51,z-3,5,3,.17,True)
for i in range(12):box(pick(palette),3.2+1.51*sin(i*pi/6),.27,1.51*cos(i*pi/6),.76,.51,.71,R=ry(i))
for i in range(8):beam(wood,(3.2+1.2*sin(i),.11,1.2*cos(i)),(3.2,1.37,0),.21)
torch(3.2,0)
for x,z in [(-11,-9),(0,-14),(11,-9),(-13,4)]:
    for s in [-1,1]:
        for dz in [-2.83,2.83]:
            beam(honey,(x,3.49,z+dz),(x+s*3.6,.04,z+dz),.05)
            beam(wood,(x+s*3.6,0,z+dz),(x+s*3.6,.49,z+dz),.092)
        box(copper,x+s*1.41,1.69,z+2.6,4.54,.17,.28,R=rz(-.878*s))
    box(wine,x,.035,z+1.5,2.48,.075,4.56)
for x,z in [(-15,-4),(15,8),(-4,-14)]:
    for i in range(3):
        box(oak,x+.52*(i%2),.55+1.1*(i//2),z+1.14*(i%2),1.12,1.1,1.1,True)
        for y in [.18,.89]:box(wood,x+.52*(i%2),y+1.1*(i//2),z+1.14*(i%2),1.16,.12,1.15)
stairs(11,15,3.3,5,20,.51,0,oak);deck(11,2,5.2,6,5)
for x in [8.67,13.33]:
    for z in [-.71,4.4]:box(wood,x,3.45,z,.33,7.2,.33,True)
flag(9,5,0,5,wine)
for s in [-1,1]:
    for j in range(9):
        box(ink,-8+s*1.9,1.61,11+(j-4)*.47,.13,3.22,.13)
        box(ink,-8+(j-4)*.47,1.61,11+s*1.9,.13,3.22,.13)
    box(None,-8+s*1.9,1.6,11,.15,3.2,3.9);box(None,-8,1.6,11+s*1.9,3.9,3.2,.15)
box(wood,-8,3.25,11,4.18,.27,4.18,True)
finish('bando')
def crag(x,y,z,r,h):
    rings=[]
    for v,t in [(-.1,.95),(.33,1),(.84,.76),(1,.41)]:
        rings.append([(x+sin(a)*r*t+v*r*.16,y+h*(v+rand(-.085,.085)),z+cos(a)*r*t)for a in np.arange(8)*pi/4])
    mesh(pick([slate,'67617a','666b82','78758d']),loft(rings))
for s in [-1,1]:
    box(slate,s*5.5,4,-3,2,8,36,True)
    box(slate,s*11,4,-30,2,8,20,True)
    box(slate,s*8,4,-21,7,8,1,True)
    for j in range(13):crag(s*rand(9,20),0,rand(5,11),rand(3,6),rand(8,19))
    box(None,s*14,5.5,9,18,11,12)
    for j in range(20):crag(6.22*s,0,14-1.8*j,2.23,7.6)
    for j in range(10):crag(s*11,0,-21-j*2,2.43,8.84 if s==1 and j==8 else 8.8)
    box(ink,s*1.13,.22,-6,.18,.17,45)
box(slate,0,4,-40,24,8,1.4,True)
box(slate,0,8,-3,12,1.61,36,True);box(slate,0,8,-30,24,1.61,20,True)
for i in range(24):crag(rand(-6,6),6.76 if i==18 else 6.72,rand(8,13),rand(2,4),rand(4,10))
for j in range(38):box(wood,0,.085,16-j*1.2,3.15,.17,.34)
for z in range(-20,16,5):
    for s in [-1,1]:box(wood,s*3.84,3.38,z,.49,6.76,.54,True)
    box(oak,0,6.87,z,8.82,.63,.71)
for z in [6,-14]:
    box(wood,0,1.27,z,2.38,1.37,2.74,True)
    for s in [-1,1]:
        for e in [-1,1]:lathe(ink,s*1.14,.59,z+e*.95,[(-.16,.38),(.16,.38)],10,R=rz(pi/2))
        box(ink,0,1.52+s*.36,z,2.51,.18,2.8)
for x,z in [(-7,-28),(7,-33),(-5,-37),(3,-7)]:
    for i in range(9):
        p=(x+rand(-1,1),1.11,z+rand(-1,1));r=rand(.24,1.25)
        gem(*p,r,pick([glass,'88acff','a97bfe']),ry(i*.137))
box(wood,0,2.65,-39,5.21,5.3,.54,True)
for s in [-1,1]:box(oak,0,2.63,-38.65,6.7,.43,.24,R=rz(s*.78))
finish('mina')
house(-12,-8,sea,True,1.22);board(6,-3)
deck(0,14,6.8,32);deck(0,31,24,5)
for x in [-7,7]:
    for i in range(3):
        z=-2+i*1.2
        box(oak,x,1,z,1.14,2,.96,True)
        for y in [.3,1.67]:box(ink,x,y,z,1.19,.135,1.07)
for x,z,c in [(-6,20,tile),(7,23,jade),(16,32,sea)]:
    lathe(wood,x,-2.43,z,[(0,.53),(.7,1.36),(1.65,1.81),(1.86,1.84)],12,ratio=2.64)
    lathe(c,x,-.61,z,[(0,1.9),(.23,1.98)],12,ratio=2.64)
    lathe(oak,x,-.38,z,[(0,1.79),(.05,1.79)],12,ratio=2.64)
    box(None,x,-.93,z,3.45,1.12,7.31)
    beam(wood,(x,-.35,z),(x,7,z),.135)
    beam(honey,(x-2.7,5.9,z),(x+2.7,5.9,z),.102)
    for i in range(10):
        box(c if i%4==0 else ivory,x,5.66-i*.48,z+.77*sin(i*pi/10),4.89-i*.14,.57,.081,R=rx(-.48*cos(i*pi/10)))
    flag(x,6.1,z,1.35,c)
for x in [8,12]:box(wood,x,2.11,-7,.25,4.22,.25,True)
for i in range(12):
    u=i/11
    beam('dacba2',(8+4*u,.52,-7),(8+4*u,3.8,-7),.031)
    beam('dacba2',(8,.52+3.28*u,-7),(12,.52+3.28*u,-7),.031)
lathe(wood,-9,0,31,[(0,.61),(6.9,.37)],8,True)
beam(oak,(-9,3,31),(-15,8,31),.32)
beam(ink,(-9,6.9,31),(-15,8,31),.058);beam(ink,(-15,8,31),(-15,2,31),.059)
hoop(copper,-15,1.51,31,.46,.09)
finish('cais')
# Copa esculpida em conjuntos irregulares e ramos de sustentação.
def foliage(x,y,z,r,c):
    rings=[]
    for h,t in [(-.64,.11),(-.48,.66),(-.18,.99),(.15,.91),(.39,.65),(.58,.16)]:
        rings.append([(x+r*t*sin(a)*rand(.83,1.13),y+r*(h+rand(-.12,.12)),z+r*t*cos(a)*rand(.86,1.1)) for a in np.arange(10)*tau/10])
    mesh(c,loft(rings))
for j in range(3):
    mesh(['59374a','774151','8c5352'][j],loft([oval(1.8*sin(h*.24+j*2),h,1.7*cos(h*.24+j*2),r,r,12)for h,r in [(-1-.02*j,4.66),(4,3.16),(8,2.47),(14,2.16),(18,2.35),(26,1.58),(33,.52)]]))
lathe(None,0,0,0,[(0,5.21),(6,4.1),(18,3.74),(29,2)],14)
for i in range(19):
    a=tau*i/19;h=rand(13,23);r=rand(12,22)
    def branch(d,v,b=0):return (d*sin(a+b),v,d*cos(a+b))
    pts=[branch(0,h),branch(6,h+4,.16),branch(r*.63,h+5),branch(r,h+10,-.17)]
    mesh(pick([wood,'855058','633847']),pathmesh(pts,[2,1.58,1.02,.38],n=9,axis=(cos(a),0,-sin(a))))
    for k in range(6):
        x,y,z=branch(r+rand(-4,4),h+rand(9,14),rand(-.31,.15))
        # Desencontrar as cristas que se tangenciavam entre ramos vizinhos.
        if (i,k)==(4,2):y-=.033
        if (i,k) in {(16,0),(18,0),(18,2)}:y+=.036
        foliage(x,y,z,rand(3.8,7.6),pick(['982d59','ce4262','ef657a','ff9486','ffb999']) if k<4 else 'ff9797')
    if i%2==0:
        x,y,z=pts[-1];beam(gold,(x,y,z),(x,y-7,z),.038);gem(x,y-7,z,.48)
    # Pequenas inflorescências em cascata quebram a borda das copas maiores.
    floreio=random.Random(1900+i)
    for j in range(6):
        x,y,z=branch(r+floreio.uniform(.9,4.6),h+7.8-j*.45,-.17+floreio.uniform(-.12,.12))
        beam('814653',pts[-1],(x,y,z),.16,.05)
        for k in range(4):
            b=k*tau/4+i
            u=x+cos(b)*.53;v=y-k*.25;w=z+sin(b)*.53
            lathe(['f57178','ff9694','ffbbb1','ffdee0'][k],u,v,w,[(-.55,.16),(-.12,.79),(.28,.62),(.56,.18)],6,ratio=.81)
for i in range(16):
    altura={12:.036,14:-.023,15:-.015}.get(i,0)
    foliage(rand(-8,8),rand(33,39)+altura,rand(-8,8),rand(5,9),pick(['ff998b','fe7473','ffb796']))
for i in range(9):
    a=(i+.5)*tau/9;R=ry(a)
    for j in range(16):
        v=j/15;w=1.17+v*2.93;h=.035+v*3.75
        box(pick(['81463d','8e5048','97544a']),*(R@[0,h/2-.08,19-j*.91]),w,h+.16,.94,True,R)
    for s in [-1,1]:
        mesh('754043',pathmesh([R@[s*(.43+v*1.44),v*3.74-.21,19-v*13.65] for v in np.linspace(0,1,9)],np.linspace(.26,.55,9),axis=(0,1,0),n=7))
hoop(gold,0,4,5,2.02,.15);gem(0,4,5.1,1.04)
altar(-10,1.5);altar(10,1.5)
finish('flor')
for i in range(64):
    a=tau*i/64;R=ry(a)
    if abs(sin(a))<.16 or abs(cos(a))<.16:
        if i%16==0:
            for s in [-1,1]:post(*(R@[s*5,0,24])[[0,2]],8,0,.98)
            box(stone,*(R@[0,8.5,24]),12,1.34,3.11,True,R)
            box(gold,*(R@[0,8.91,24]),12.34,.19,3.29,R=R)
        continue
    n=int(6+3.8*cos(a*3)+rand(-1,1))
    for j in range(n):
        r=19.5+j*1.1
        box(pick(palette),*(R@[0,(j+1)*.387,r]),r*.1,.774*(j+1),1.14,True,R)
        box(chalk,*(R@[0,(j+1)*.774,r]),r*.101,.11,1.18,R=R)
    if i%2==0:
        post(*(R@[0,0,30.4])[[0,2]],n+3,0,.98)
        if i%4==0:flag(*(R@[0,n+3,30.4]),4,wine)
for r in [8,17.5]:hoop(gold,0,.029,0,r,.075,rx(pi/2),64)
for x in [8,12]:box(wood,x,1.92,16,.24,3.84,.34,True)
box(oak,10,3.73,16,5,.33,.53)
lathe(gold,10,1.92,16,[(-.14,1.54),(.12,1.54),(.28,.58),(.47,.33)],24,R=rx(pi/2))
box(None,10,1.92,16,3.1,3.1,.33)
finish('arena')
lathe(ivory,0,0,-6,[(0,4.76),(1.2,4.62),(11,3.45),(14,3.45)],16,True)
for y,r in [(1,4.8),(6.9,4.18),(13.2,3.7)]:lathe(wood,0,y,-6,[(0,r),(.44,r)],16)
lathe(tile,0,14,-6,[(0,4.4),(.37,4.49),(4,.66),(5,.08)],16)
for i in range(12):
    R=ry(tau*i/12)
    box(wood,*(R@[0,7,4.01]+[0,0,-6]),.25,13.4,.25,R=R@rx(-.095))
panel(0,1.67,-1.24,2.05,3.1,wood)
pivot=(0.,10.4,-.3)
beam(wood,(0,10.4,-6),pivot,.56)
for i in range(4):
    R=rz(i*pi/2)
    def wing(c,x,y,w,h,d=.14):box(c,*(R@[x,y,0]+pivot),w,h,d,R=R,g='Pas')
    wing(wood,0,4.41,.27,9,.33);wing(ivory,.98,5.67,1.81,6.17)
    wing(red,.98,8.22,1.84,.81,.17);wing(oak,1.91,5.67,.17,6.41,.22)
    for j in range(8):wing(honey,.93,2.62+j*.86,2.22,.108,.26)
lathe(gold,*pivot,[(-.43,.87),(.4,.87),(.72,.41)],12,R=rx(pi/2),g='Pas')
house(-17,-10,tile,True,.3)
for s in [-1,1]:
    for k in range(8):
        box(red,-17+s*(1.5+k*.34),2.12,-6.15,.31,4.16,.18)
    for v in [.35,3.83]:box(wood,-17+s*2.73,v,-6.03,2.96,.22,.21)
    box(honey,-17+s*2.7,2.1,-6,4.47,.22,.16,R=rz(-.9*s))
hoop(gold,-17,5.1,-6.04,.72,.094)
for x,z in [(-26,12),(-13,12),(9,12),(9,-6)]:
    field(x,z,10);fence(x-1,z+5.2,7)
beam(wood,(6,0,8),(6,3.1,8),.13);beam(oak,(4.6,2,8),(7.4,2,8),.11)
lathe(jade,6,1,8,[(0,.53),(1,.43),(1.22,.26)],9)
lathe(honey,6,2.17,8,[(0,.23),(.37,.46),(.73,.28)],9)
lathe(gold,6,2.81,8,[(0,.83),(.17,.36),(.42,.24)],9)
finish('moinho',pivot)
stairs(0,22,6,6,24,.58)
platform(0,-5,27,26.2,6)
for s in [-1,1]:
    for z in [-15,-6,4]:post(s*11,z,6+rand(0,6),6,1)
    for i in range(11):
        a=rand(-22,17);y=rand(9,33);x=s*rand(16,32);r=rand(.83,3.26)
        crag(x,y,a,r,rand(2,5));box(gold,x,y+1.36,a,r*1.97,.18,r*1.97,R=ry(i)@rz(.21))
for x,z in [(0,-12),(-7,-4),(7,-4)]:
    altar(x,z,6)
    hoop(gold,x,9.64,z,2.37,.19);hoop(jade,x,9.64,z,1.71,.11,ry(.62));gem(x,9.64,z,.61)
for i in range(3):hoop([gold,sea,copper][i],0,17,-8,7+i,.22,rx(.44+i*.7)@ry(.58*i),48)
gem(0,17,-8,2.71)
finish('orbe')
