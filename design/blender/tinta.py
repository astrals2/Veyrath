"""Peças da história "A tinta que fugiu": um .glb com um nó por peça, citado por design/world/cenario.json.
   <venv>/bin/python design/blender/tinta.py      (Blender 5.3 como módulo, `bpy`)
Usa as ferramentas de atlas.py (mesma paleta por vértice). Origem de cada peça: centro da base, frente em +Z. `COL_<peça>` é a colisão.
Grupos terminados em `_luz` recebem o material que brilha."""
from pathlib import Path
exec(open(Path(__file__).with_name('atlas.py')).read().split('# O marco de viagem')[0])
ruby='d3222c'; ink2='1d1a33'; paper='f6e9c8'; wax='b3202c'; salt='a98bf0'
parts={}
def peca(name):
    parts[name]=dict(groups);start()
def espiga(x,z,s=1,g='Oficina',cores=(ruby,'ee4a3c','ffb04a')):
    for k,(a,b) in enumerate([(0,0),(.14,.1),(-.12,.12)]):
        h=s*(1.15-.16*k)
        beam('8a5a2c',(x+a*.3,0,z+b*.3),(x+a,h,z+b),.03,.02,5,g)
        for i in range(5):
            y=h-.05+i*.085*s
            lathe(cores[0] if i%2 else cores[1],x+a,y,z+b,[(0,.02),(.05*s,.088*s),(.1*s,.02)],6,g=g)
        beam(cores[2],(x+a,h+.38*s,z+b),(x+a+.02,h+.62*s,z+b),.012,.003,4,g)
        for e in (-1,1):beam('b8702e',(x+a*.6,h*.45,z+b*.6),(x+a+e*.3*s,h*.8,z+b+.1),.05,.006,4,g)
# --- moinho
for s in (-1,1):
    box(wood,s*1.36,1.2,0,.2,2.5,.2); gem(s*1.36,2.55,0,.1,gold)
box(oak,0,1.72,0,2.9,1.02,.14); box(ink2,0,1.72,.075,2.66,.8,.02); box('b98a57',0,1.72,.085,2.6,.74,.02)
for k in range(6):
    a=-1.05+k*.42
    for dy in (.22,-.22):lathe(ink2,a,1.72+dy,.1,[(0,.03),(.012,.03)],8,R=rx(radians(90)))
box(sea,0,2.32,0,3.2,.16,.55)
box(None,0,1.3,0,2.9,2.6,.24); peca('Placa')
espiga(0,0); peca('EspigaRubra')
espiga(0,0,cores=('d9a233','f2c55a','fff0b8')); peca('EspigaDourada')
lathe(stone,0,0,0,[(0,1.4),(.86,1.28),(1,1.42)],14,True); lathe(ink2,0,1.01,0,[(0,1.16),(.02,1.16)],14)
for s in (-1,1):box(wood,s*1.22,1.6,0,.18,3.2,.18)
beam(wood,(-1.3,2.7,0),(1.3,2.7,0),.09); beam('caa676',(0,2.7,0),(0,1.62,0),.025); lathe(copper,0,1.3,0,[(0,.2),(.34,.27)],10)
gable(0,3.0,0,3.6,2.1,1.0,red); peca('Poco')
box(oak,0,.42,0,1.15,.84,.85,True)
for a in (.12,.72):box(wood,0,a,0,1.22,.12,.92)
R=rx(radians(-24))@ry(radians(9))
box(paper,0,1.0,.02,.74,.028,.5,R=R)
for s in (-1,1):box('d9c499',s*.175,1.02,.02,.4,.012,.02,R=R@ry(radians(s*33)))
lathe(wax,0,1.015,.03,[(0,.075),(.03,.07)],10,R=R); peca('CaixaCarta')
for h in (.45,.95,1.45):box(oak,2.1,h,0,4.2,.2,.13)
box(wood,2.1,.95,.09,4.3,.17,.07,R=rz(radians(14)))
for a in (.08,4.12):box(wood,a,.9,0,.2,1.75,.2)
box(None,2.1,1,0,4.3,2,.24); peca('Porteira')
for k,(r,y) in enumerate([(1.7,.05),(1.2,.13),(.7,.22)]):lathe(['a5222a','c23338','d9484a'][k],0,-.03,0,[(0,r),(y,r*.72)],16)
for i in range(4):
    a=i*1.7; lathe('d8b98a',1.35*sin(a)+.3,0,1.0*cos(a)-.4,[(0,.3),(.32,.37),(.6,.25),(.72,.1),(.8,.17)],9); lathe(ruby,1.35*sin(a)+.3,.78,1.0*cos(a)-.4,[(0,.14),(.05,.03)],9)
peca('Farinha')
# --- ponte
for i in range(6):box([honey,oak,'bb7846'][i%3],-1.05+i*.42,-.1,0,.405,.2,6.5)
for s in (-1,1):
    box(wood,0,-.32,s*2.6,2.9,.3,.34); beam('caa676',(-1.4,.95,s*3.22),(0,.72,s*3.22),.05); beam('caa676',(0,.72,s*3.22),(1.4,.95,s*3.22),.05)
    box(None,0,.7,s*3.25,2.9,1.5,.14)
box(None,0,-.1,0,2.9,.2,6.5); peca('Tabuado')
# --- pintura e leitura
box(stone,0,.25,0,3.5,.5,.8,True); box(slate,0,.56,0,3.2,.14,.6)
box(slate,0,1.72,0,3.3,2.2,.3,True); box(gold,0,1.72,.13,3.06,1.96,.07); box(ivory,0,1.72,.15,2.9,1.8,.06)
gable(0,2.84,0,3.7,.7,.5,sea); peca('Mural')
lathe(wood,0,0,0,[(0,.42),(.1,.4),(.16,.12),(1.0,.1),(1.05,.2)],8); box(oak,0,1.16,0,.95,.07,.66,R=rx(radians(28)))
for s in (-1,1):box(paper,s*.2,1.24,.01,.4,.05,.54,R=rx(radians(28))@rz(radians(s*-7)))
box(None,0,.6,0,.6,1.2,.5); peca('Atril')
box(wood,0,.75,0,.13,1.5,.13); box(oak,0,1.42,.07,1.5,.62,.08); box('b98a57',0,1.42,.115,1.4,.52,.02); peca('Tabuleta')
# --- luzes
lathe(ivory,0,0,0,[(0,.09),(.36,.075),(.38,.05)],9); lathe('e2cfa0',0,-.01,0,[(0,.17),(.03,.13)],9)
lathe('fff0a8',0,.4,0,[(0,.02),(.07,.055),(.24,.004)],7,g='_luz'); peca('Vela')
lathe(stone,0,0,0,[(0,.26),(.2,.22)],8); beam(wood,(0,.1,0),(0,2.3,0),.075,.06); beam(ink,(0,2.2,0),(0,2.28,.5),.04)
lathe(ink,0,1.62,.5,[(0,.17),(.05,.17)],6); lathe(ink,0,2.02,.5,[(0,.2),(.16,.03)],6)
lathe('bfe9ff',0,1.68,.5,[(0,.12),(.17,.145),(.34,.11)],6,g='_luz')
box(None,0,1.2,0,.3,2.4,.3); peca('Lanterna')
# --- mina
box(oak,0,1.3,-.12,1.9,1.9,.1)
beam(wood,(0,.45,0),(0,2.0,0),.055,.05); beam(steel:='8fa0b4',(-.62,1.92,.02),(0,2.1,.02),.02,.07,5); beam(steel,(0,2.1,.02),(.62,1.92,.02),.07,.02,5)
beam(wood,(-.7,1.72,.1),(.7,1.72,.1),.05,.05); peca('Picaretas')
lathe(wood,0,0,0,[(0,.34),(.35,.41),(.72,.35)],12,True)
for y in (.12,.55):lathe(ink,0,y,0,[(0,.395),(.05,.4)],12)
lathe('a9b4c0',0,.72,0,[(0,.15),(.34,.17),(.35,.145),(.04,.13)],14); hoop('a9b4c0',.2,.9,0,.1,.022); peca('Caneca')
for x,z,r in [(0,0,.5),(.62,.12,.34),(-.6,.1,.38),(.24,.4,.22),(-.28,.42,.2)]:gem(x,r*1.5,z,r,salt)
lathe('d9c8ff',0,.9,.05,[(0,.03),(.3,.17),(.8,.02)],6,g='_luz'); peca('SalPuro')
# --- coroa
lathe(slate,0,0,0,[(0,1.75),(.22,1.7),(.3,1.5)],28); hoop(gold,0,.31,0,1.18,.05,rx(radians(90)));hoop(gold,0,.31,0,.62,.04,rx(radians(90)))
for i in range(5):
    a=i*tau/5; box(ink2,.9*sin(a),.315,.9*cos(a),.3,.03,.3,R=ry(a))
box(None,0,.15,0,3,.3,3); peca('Selo')
lathe('2b2444',0,0,0,[(0,.95),(.25,1.0),(.8,.9),(1.05,.5),(1.3,.46),(1.42,.6),(1.4,.4),(1.2,.36)],16,True); lathe(gold,0,.5,0,[(0,1.0),(.09,1.0)],16)
lathe('6b4bff',0,1.24,0,[(0,.37),(.02,.37)],16,g='_luz'); peca('Tinteiro')
beam(wood,(0,0,0),(0,5.4,0),.09); gem(0,5.5,0,.16,gold); beam(gold,(-.95,5.04,.15),(.95,5.04,.15),.05); beam(gold,(0,5.04,0),(0,5.04,.15),.04)
def pano(c,ys,meio=lambda y:0,larg=lambda y:.85): # faixa de pano com uma onda leve, sempre à frente do mastro
    mesh(c,loft([[(meio(y)+i*larg(y),y,.15+.02*sin(y*3.1)+k*.015) for i,k in [(1,1),(1,-1),(-1,-1),(-1,1)]] for y in ys]))
for c,a,b in ((jade,1.5,1.86),(gold,1.86,1.94),(ivory,1.94,4.56),(gold,4.56,4.64),(jade,4.64,5.0)):pano(c,np.linspace(a,b,max(2,round((b-a)/.2)+1)))
for s in (-1,1):pano(jade,(.96,1.5),lambda y:s*(.425+.2*(1.5-y)),lambda y:.425*(y-.94)/.56) # rabo de andorinha
peca('Estandarte')
# --- tear da Tecedeira, e o pano que nasce nele
for s in (-1,1):box(wood,s*1.3,1.3,0,.18,2.6,.24); box(wood,s*1.3,.06,0,.26,.12,1.1)
for y in (.4,2.45):beam(oak,(-1.4,y,0),(1.4,y,0),.08)
for i in range(17):beam('e8d8b0',(-1.08+i*.135,.4,0),(-1.08+i*.135,2.45,0),.009,.009,3)
box(None,0,1.3,0,2.8,2.6,.4); peca('Tear')
for i in range(9):box([jade,'2ba39a',copper][i%3 if i%4 else 2],0,.55+i*.21,.03+.02*sin(i),2.3,.215,.035)
peca('Pano')
# --- achados e a lente partida
beam('6d7684',(-.95,.34,0),(.95,.5,0),.06,.06,8)
for x,y in ((-.8,.35),(.62,.47)):
    hoop('565e6c',x,y,0,.34,.045,ry(radians(90)))
    for k in range(4):beam(wood,(x,y,0),(x,y+.32*sin(k*pi/2+.4),.32*cos(k*pi/2+.4)),.03,.025,4)
box(copper,-.05,.43,0,.3,.17,.17,R=rz(radians(5))); peca('Eixo')
beam('11131c',(0,.02,0),(.1,1.15,.02),.012,.05,6); hoop('11131c',.108,1.25,.02,.07,.02); lathe('d6b48a',0,-.02,0,[(0,.42),(.06,.3),(.1,.08)],12); peca('AgulhaPreta')
lathe(stone,0,0,0,[(0,.6),(.16,.55),(.24,.3)],12)
for k in range(3):beam(wood,(.4*sin(k*tau/3),.2,.4*cos(k*tau/3)),(0,1.05,0),.045,.04)
hoop(gold,0,1.62,0,.58,.055,rx(radians(8)))
for k in range(5):
    a=k*tau/6+.35; beam('a9ecf2',(.5*cos(a),1.62+.5*sin(a),0),(.16*cos(a+.35),1.62+.16*sin(a+.35),0),.012,.12,4,'_luz')
box(None,0,.8,0,.9,1.6,.5); peca('Lente')
# ---- arquivo
j=dict(asset=dict(version='2.0',generator='Blender 5.3 / A tinta que fugiu'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],accessors=[],bufferViews=[],
 materials=[dict(name='Esmalte',doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.91)),dict(name='Luz',doubleSided=True,emissiveFactor=[1,1,1],pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=1))])
buf=bytearray()
for name,gs in parts.items():
    vis=[k for k in gs if not k.startswith('COL_')];node=dict(name=name)
    prims=[]
    def prim(keys,mat):
        V=[];F=[];K=[]
        for k in keys:
            v,f,c=gs[k];F.append(np.array(f)+len(V));V.extend(v);K.extend(c)
        v=np.array(V);f=np.concatenate(F);pts=v[f];n=np.cross(pts[:,1]-pts[:,0],pts[:,2]-pts[:,0]);n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
        ix=f.ravel();n=n.repeat(3,axis=0);_,sel,g=np.unique(np.column_stack((ix,n.round(4))),axis=0,return_index=True,return_inverse=True)
        return dict(material=mat,attributes=dict(POSITION=acc(j,buf,v[ix[sel]]),NORMAL=acc(j,buf,n[sel]),COLOR_0=acc(j,buf,np.array(K)[ix[sel]])),indices=acc(j,buf,np.ravel(g),'SCALAR',5123))
    prims.append(prim([k for k in vis if k!='_luz'],0))
    if '_luz' in gs:prims.append(prim(['_luz'],1))
    j['meshes'].append(dict(name=name,primitives=prims));node['mesh']=len(j['meshes'])-1;j['scenes'][0]['nodes'].append(len(j['nodes']));j['nodes'].append(node)
    if 'COL_Piso' in gs:
        j['meshes'].append(dict(name='COL_'+name,primitives=[prim(['COL_Piso'],0)]));j['scenes'][0]['nodes'].append(len(j['nodes']));j['nodes'].append(dict(name='COL_'+name,mesh=len(j['meshes'])-1))
save(OUT/'props'/'tinta.glb',j,buf)
print(list(parts))
