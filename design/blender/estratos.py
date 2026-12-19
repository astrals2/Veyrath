"""Penhascos em estratos: mesmas envoltórias de costao.py, face partida em lajes e juntas, duas variantes baixas.

blender --background --python design/blender/estratos.py
Gera assets/props/penhascos.glb e world/cliffs.json. Eixos glTF, metros. Frente +Z para fora da encosta.
"""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
import costao as C
from costao import np,vec,loft,texture,OUT,cos,sin

PROFILE=[(-.94,.99,1.32),(-.46,1.04,4.7),(-.105,1,4.2),(.09,.94,3.72),(.244,.81,2.55),(.31,.66,1.14)]
XZ=[[-1,-1.85],[-.78,-.94],[-.33,.04],[.22,-.03],[.77,-.99],[1,-1.8],[.68,-5.4],[-.72,-5.2]]
# nome, largura, altura, inclinação, semente, perfil próprio (None = PROFILE)
CORNICE=[(-.94,.99,1.32),(-.46,1.04,4.4),(-.105,1,3.9),(.09,.97,3.95),(.244,.95,4.35),(.31,.86,3.3)]
MESA=[(-.94,1.02,1.4),(-.46,1.06,4.5),(-.105,1.03,4.1),(.09,1,3.8),(.244,.98,3.4),(.31,.94,2.6)]
VARIANTS=[('Folhelho',9.6,15.2,-1.3,931,None),('Dente',6.85,20.4,1.55,932,None),
          ('Cornija',8.85,17.5,1.14,933,CORNICE),('Escarpa',7.9,18.9,-1.15,934,None),
          ('Laje',12.2,8.6,.6,935,MESA),('Degrau',9.3,12.4,-.8,936,MESA)]

def envelope(i,width,height,lean,seed,profile):
    """Os seis anéis de 8 pontos de costao.cliffs (mesma sequência aleatória)."""
    rng=np.random.default_rng(seed);R=rng.uniform
    raw=i%2
    xz=vec(XZ);xz[:,0]+=R(-.066,.066,8)
    ridge=R(-.35,.41,8);tilt=R(-.14,.14)
    rows=[]
    for k,(level,w,z) in enumerate(profile):
        row=[]
        for j,(u,offset) in enumerate(xz):
            x=u*w*width+lean*level+R(-.27,.27)
            front=z+offset+ridge[j]+R(-.23,.23)
            if j in (0,5):front-=1.44+.42*abs(level)
            if j>=6:front=offset-abs(level)*1.6
            y=height*level+tilt*x+R(-.31,.31)
            if raw and k>=3:
                y+=(k-2)*(.66*cos(j*1.48+i)+.27*sin(2.5*j))
                x+=.43*(k-2)*sin(i+j)
            row.append([x,y,front])
        rows.append(vec(row))
    return rows,rng

def sample(rows,s,c):
    """Ponto na envoltória: s em [0,5] entre anéis, c em [0,8) ao redor."""
    k=min(4,int(s));t=s-k
    a=rows[k]*(1-t)+rows[k+1]*t
    j=int(c)%8;u=c-int(c)
    return a[j]*(1-u)+a[(j+1)%8]*u

def body(i,rows,rng,height):
    R=rng.uniform
    # Colunas: contorno original com a frente (1..4) partida em terços.
    cols=[0.]
    for j in (1,2,3):cols+=[j,j+R(.28,.4),j+R(.6,.72)]
    cols+=[4.,5.,6.,7.]
    front=[k for k,c in enumerate(cols) if 1<=c<=4]
    # Juntas verticais: algumas colunas da frente recuam em toda a altura de uma faixa.
    joint={k:R(.18,.42) for k in front if R()<.45}
    # Estratos mais finos em cima, onde a encosta descobre a pedra.
    n=7 if height>11 else 5
    cuts=.9+(4.86-.9)*np.linspace(0,1,n+2)[1:-1]**.8+R(-.12,.12,n)
    cuts=np.sort(np.clip(cuts,.95,4.8))
    rings=[];tones=[];shelf=[]
    def ring(s,lip,band,ledge):
        pts=[]
        for k,c in enumerate(cols):
            p=sample(rows,s,c).copy()
            if k in front:
                p[2]+=lip+R(-.14,.14)-(joint.get(k,0) if band%2==0 else joint.get(k,0)*.35)
                p[1]+=R(-.18,.18)
                p[0]+=R(-.1,.1)
            pts.append(p)
        rings.append(pts);tones.append(band);shelf.append(ledge)
    ring(0,0,0,0)
    for b,s in enumerate(cuts):
        # Cara da laje até o lábio, depois a sombra recuada sob a laje de cima.
        out=R(.16,.36);back=R(.1,.26)
        ring(s-.05,out,b,0)
        ring(s+.03,-back,b+1,1)
    ring(5,0,len(cuts)+1,2)
    verts=[p for r in rings for p in r];size=len(cols)
    _,faces=loft(rings,False)
    for side,index in [(-1,0),(1,len(rings)-1)]:
        for m in range(size-2):
            tri=[index*size+x for x in (size-1,m,m+1)]
            faces.append(tri if side==1 else tri[::-1])
    colors=[]
    for r,(band,ledge) in enumerate(zip(tones,shelf)):
        for k in range(size):
            shade=(.9+.1*cos(band*2.3+i))*(1-.07*cos(k*4.6+r))
            if ledge==1:shade*=.8
            moss=C.sat((.5*sin(2.9*k+band*1.7+i)+(.75 if ledge==2 else .2 if ledge==1 else -.35))*1.6)
            tone=vec([.86,.856,.87])*(.82+.02*band)*shade
            colors.append(tone*(1-moss)+moss*vec([.36,.53,.138]))
    return vec(verts),faces,vec(colors)

def cliffs():
    C.start()
    rock=texture(C.doc,C.buf,'Gnaisse e líquen',OUT/'textures/rock_albedo.jpg',OUT/'textures/rock_normal.jpg',.56)
    C.doc['materials'][rock]['doubleSided']=False
    proxy=C.pigment('Envoltória')
    def planar(p,n):
        x,y,z=p.transpose(2,0,1)
        top=(abs(n[:,1])>.74)[:,None];side=(abs(n[:,0])>.71)[:,None]
        return np.stack([np.where(side&~top,z,x),np.where(top,z,-y)],axis=2)/4.4
    for i,(name,width,height,lean,seed,profile) in enumerate(VARIANTS):
        rows,rng=envelope(i,width,height,lean,seed,profile or PROFILE)
        C.mesh(proxy,'ffffff',loft([np.roll(row,1,axis=0) for row in rows]));C.node('COL_Rock_'+name,100)
        v,f,col=body(i,rows,rng,height)
        C.mesh(rock,col,(v,f),planar)
        C.node('Rock_'+name,1500)
    C.save(OUT/'props/penhascos.glb',C.doc,C.buf)
    C.dump('world/cliffs.json',dict(model='assets/props/penhascos.glb',minSlope=.345,spacing=7.8,scale=[.85,1.45],embed=2.04,maxInstances=2500,seed=346))

if __name__=='__main__':cliffs()
