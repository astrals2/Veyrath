"""Pavimentos do Atlas. Executado por atlas.py após a modelagem de cada local."""
from atelier import *
from math import tau
import random
def assentar(name,mesh,box,lathe,ry):
    rng=random.Random(347)
    stone=['b2aaa1','b9b1a7','c2b9aa','b7ad9d','b7b1a7']
    pearl=['bec3cf','c7cad6','d2d2d6','c9cbd2']
    slate=['626181','666980','73788e','787a8b']
    soil=['916555','97684d','996c50','9f7150']
    wood=['c69258','ac754a','b88152','ba814d']
    bronze='c89754';ink='4e536e';turq='38777f'
    def col(x,z,w,d,h=0,R=None):
        box(None,x,h-.3,z,w,.6,d,**({} if R is None else {'R':R}))
    def quad(c,p,h):
        mesh(c,([(x,h,z) for x,z in p],[(0,1,2),(0,2,3)]),g='Marchetaria')
    def panel(x,z,w,d,c,h):
        quad(c,[(x-w/2,z+d/2),(x+w/2,z+d/2),(x+w/2,z-d/2),(x-w/2,z-d/2)],h)
    def slab(x,z,w,d,pal=stone,tw=1.65,td=1.08,h=0):
        # Juntas rebaixadas. Nas soleiras sobre o disco, a laje passa sob os dois pisos.
        topo=min(h-.013,-.013) if name in ('farol','arena') else h-.013
        box(ink if pal!=wood else '693b32',x,(topo+h-.632)/2,z,w,topo-h+.632,d,g='Fundacao')
        col(x,z,w,d,h)
        ny=max(1,round(d/td));nx=max(1,round(w/tw))
        for i in range(ny):
            cuts=[0]+[v for j in range(nx) if 0<(v:=(j+.5*(i%2))/nx)<1]+[1]
            for u,v in zip(cuts,cuts[1:]):
                panel(x+w*((u+v)*.5-.5),z+d*((i+.5)/ny-.5),w*(v-u)-.018,d/ny-.016,rng.choice(pal),h)
    def disk(x,z,r,pal=stone,count=48,h=0,step=1.2,inlay=()):
        lathe(ink,x,h,z,[(-.62,r),(-.012,r)],count,g='Fundacao')
        lathe(None,x,h,z,[(-.62,r),(0,r)],count)
        cuts=sorted(set([.001,r]+[float(i) for i in np.arange(step,r-.07,step) if all(abs(i-k)>.16 for k,c in inlay)]+[t for k,c in inlay for t in [k-.065,k+.065]]))
        for lo,hi in zip(cuts,cuts[1:]):
            c=next((c for k,c in inlay if lo<k<hi),None)
            for i in range(count):
                a=tau*i/count;b=tau*(i+1)/count
                gap=min(.007,.008/hi)
                quad(c or rng.choice(pal),[(x+q*sin(t),z+q*cos(t)) for q,t in [(hi-.006,a+gap),(hi-.006,b-gap),(lo+.006,b-gap),(lo+.006,a+gap)]],h)
    def star(x,z,r,n=8,h=.012):
        for i in range(n):
            a=i*tau/n
            def p(t,l):return (x+r*l*sin(t),z+r*l*cos(t))
            tip=p(a,1 if i%2==0 else .69)
            for s,c in [(-1,bronze),(1,'ede2bd')]:
                vs=[(x,z),p(a+s*pi/n,.23),tip]
                if s>0:vs.reverse()
                mesh(c,([(u,h,v) for u,v in vs],[(0,1,2)]),g='Marchetaria')
    if name=='castelo':
        # Divisão nas próprias linhas das muralhas. Corredor central livre até o trono.
        slab(0,-16.25,28,31.5,pearl,1.75,1.75)
        for s in [-1,1]:
            slab(24.5*s,-16.25,21,31.5,slate,2,1.5)
            slab(20*s,15.75,30,32.5,stone,2,1.5)
            for x in [3.26,11.65]:
                panel(s*x,-16.25,.19,31.5,ink,.012)
                panel(s*(x+.15),-16.25,.067,31.5,bronze,.013)
            for z in [-5,-12,-19,-26]:star(7.4*s,z,1.56)
        slab(0,16.75,10,34.5,pearl,1.67,1.67)
        for s in [-1,1]:
            panel(s*4.8,16.75,.33,34.5,ink,.013)
            panel(s*4.56,16.75,.095,34.5,bronze,.013)
        star(0,15,4)
        col(0,-15,5.6,26,.109)
    if name=='vila':
        for x,z in [(-16,-18),(18,-18),(-21,-3),(21,-1),(-21,13),(20,15)]:
            slab(x,z,8.35,7.4,wood,3,.38)
        for x,z in [(-16,-18),(-4,-20),(18,-18),(-21,-3),(21,-1),(-21,13),(20,15)]:
            slab(x,z+4.2,4.4,1,stone,1.1,.5,.015)
        slab(0,0,29,25,stone,1.38,.94)
        for i in range(3):
            r=3.36+i*.47
            for j in range(40):
                a=tau*j/40+i*.07
                col(r*sin(a),r*cos(a),r*.149,.431,.0595,ry(a))
    if name in ['vila','moinho']:
        for x,z in ([(-27,26),(14,26)] if name=='vila' else [(-26,12),(-13,12),(9,12),(9,-6)]):
            for i in range(10):col(x+i*1.23,z,1.05,9,.135)
    if name=='farol':
        disk(0,0,8.55,pearl,52,inlay=[(4.7,turq),(7.93,bronze),(8.2,turq)])
        slab(0,9.56,4.2,2.4,stone,1,.55,.018)
    if name=='mina':
        slab(0,-2,11,38,slate,1.52,.83)
        slab(0,-30.5,23,19,slate,1.56,1.23)
        # Em coordenadas de mundo, o float32 pode arredondar a borda para dentro.
        # Reservar 0,05 mm de cada lado dos dormentes, mantendo a cota do topo.
        margem=.00005
        for j in range(38):col(0,16-j*1.2,3.15+2*margem,.34+2*margem,.17)
        for s in [-1,1]:col(s*1.13,-6,.18,45,.305)
    if name=='orbe':
        slab(0,-5,29,28,pearl,1.68,1.68)
        slab(0,15.65,7.2,13.3,slate,1.2,.95)
        for s in [-1,1]:
            panel(s*13.82,-5,.44,28,turq,.013)
            panel(s*13.46,-5,.12,28,bronze,.013)
            star(s*7,-5,3.9)
    if name=='bando':
        disk(0,0,21.15,soil,80,step=1.55,inlay=[(19.1,'784b39')])
        for x,z in [(-11,-9),(0,-14),(11,-9),(-13,4)]:
            slab(x,z,5.76,6.6,wood,2.88,.45,.036)
            col(x,z+1.5,2.48,4.56,.0725)
        slab(-8,11,4.18,4.18,wood,2.09,.44,.035)
        for i in range(12):col(3.2+1.51*sin(i*pi/6),1.51*cos(i*pi/6),.76,.71,.525,ry(i))
    if name=='arena':
        disk(0,0,19.5,['cfb18c','d8b68a','d6b48d','d3af81'],80,inlay=[(7.76,ink),(8.23,ink),(17.2,ink),(17.83,ink)])
        star(0,0,6.76,12)
        for s in [-1,1]:
            slab(s*22.29,0,7.1,10,slate,1.56,1.2,.018)
            slab(0,s*22.29,10,7.1,slate,1.56,1.2,.018)
    if name=='flor':
        disk(0,0,20.22,['c39390','be8789','c68b85','cc998b'],72,step=1.32,inlay=[(7.2,bronze),(12.9,'84465a'),(13.16,bronze),(19.7,'84465a')])
        for i in range(9):
            a=tau*i/9;star(15.65*sin(a),15.65*cos(a),1.71,6)
    if name=='vigias':
        for i in range(5):
            a=i*tau/5+pi
            for j in range(5):col((4+j)*sin(a),(4+j)*cos(a),.19,.83,.065,ry(a))
