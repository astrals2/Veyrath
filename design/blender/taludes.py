"""Taludes do Mirante. Blender 5.3 em segundo plano, metros, Y para cima, +Z para fora.
Gera a pedra e seu casco de contato no mesmo referencial, sem transformações de nó.
"""
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
import costao as C
import veios as V
import numpy as np
from math import sin, cos

PROOF = Path(__file__).parent / 'provas_penhascos'
PROOF.mkdir(exist_ok=True)
FILE = C.OUT / 'props/penhascos.glb'
CFG = dict(model='assets/props/penhascos.glb', minSlope=.40, spacing=8.45,
           scale=[.94, 1.28], embed=1.38, maxInstances=2500, seed=346, crest=-.12, yawJitter=6)
# Meia largura, altura da raiz, altura da crista, quebra transversal, avanço dos contrafortes.
SHAPES = [
    ('Folhelho', 9.4, 12.8, 5.3, -1.1, [0, .1, .55, -.23, .25, -.08, 0]),
    ('Dente', 7.3, 14.6, 7.1, 1.42, [0, -.12, -.26, .79, .25, .22, 0]),
    ('Cornija', 9.1, 12.3, 6.05, .82, [0, .38, .73, -.17, .59, .01, 0]),
    ('Escarpa', 8.2, 15.1, 6.7, -1.5, [0, .18, .21, .02, .91, .52, 0]),
    ('Laje', 10.6, 10.9, 4.6, .92, [0, .4, .31, .65, -.08, .14, 0]),
    ('Degrau', 8.8, 11.4, 5.55, -.77, [0, -.11, .71, .46, -.19, .57, 0])
]

def unit(v):
    return v / np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-10)

def normals(p):
    return unit(np.cross(p[:,1]-p[:,0], p[:,2]-p[:,0]))

def shell(i, shape):
    _, w, root, h, lean, ribs = shape
    R = np.random.default_rng(1621+i).uniform
    u = np.array([-1,-.77,-.42,-.05,.32,.71,1,.74,.04,-.72]) + R(-.067,.067,10)
    z = np.array([-1.35,1.74,3.24,3.69,3.43,2,-1.06,-4.25,-5.17,-4.18])
    z += np.r_[ribs,[0,0,0]] + R(-.19,.19,10)
    # A raiz volta por baixo do terreno. Os dois ombros convergem numa dorsal assimétrica.
    stages = [(-root,.61,.24,-2.64),(-root*.47,.94,.89,-.13),
              (-.24,1,1,0),(.59*h,.91,.91,-.14),(.91*h,.67,.60,-1.04)]
    verts=[]; faces=[]; charts=[]
    crest = R(-.28,.16,10)
    for k,(y,width,depth,shift) in enumerate(stages):
        for j in range(10):
            x = w*u[j]*width + lean*(y/h)*.56 + R(-.24,.24)
            b = z[j]*depth + shift + R(-.28,.28)
            a = y + .46*lean*u[j] + R(-.59,.59)
            if k == 1:
                a+=1.06*sin(1.7*j+i)
                b+=.34*cos(j+i)
            if k == 4:
                a = h*(.97-.27*u[j]**2+.095*lean*u[j]+.44*crest[j])
                b += .32*sin(3*j+i)
            elif k == 3:
                a = min(a,h*(.77-.23*u[j]**2+.095*lean*u[j]+.44*crest[j]))
                b += .37*sin(2.55*j+i)
            elif k==2:
                b += .25*cos(j*2.1+i)
            verts.append([x,a,b])
    verts.extend([[-lean,-root-.61,-3.22],[lean*1.24,h+.16,-1.82]])
    v=np.array(verts)
    for k in range(4):
        for j in range(10):
            a=k*10+j; b=k*10+(j+1)%10
            c=b+10; d=a+10
            # Escolher a diagonal de menor dobra do plano da fratura.
            pairs=[[[a,b,c],[a,c,d]],[[a,b,d],[b,c,d]]]
            def bend(pair):
                m,n=normals(v[pair])
                return 1-m@n
            faces.extend(min(pairs,key=bend))
            charts.extend([('base' if k==0 else 'alto' if k==3 else 'face',0 if j<6 else 1)]*2)
    for j in range(10):
        t=(j+1)%10
        faces.extend([[50,t,j],[51,40+j,40+t]])
        charts.extend([('pe',0),('crista',0)])
    return v,np.array(faces),charts

def check(v,f):
    from collections import Counter
    edges=Counter((int(a),int(b)) for row in f for a,b in zip(row,np.roll(row,-1)))
    assert all(n==1 and edges[b,a]==1 for (a,b),n in edges.items())
    assert len(v)-len(edges)//2+len(f)==2
    p=v[f]
    assert np.sum(np.cross(p[:,0],p[:,1])*p[:,2])>0
    assert np.linalg.norm(np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=1).min()>1e-4

def generate(draft=False):
    C.start()
    if draft:
        rock=C.pigment('Granito')
    else:
        rock=paint()
    C.doc['materials'][rock]['doubleSided']=False
    proxy=C.pigment('Contato')
    for i,shape in enumerate(SHAPES):
        name='Rock_'+shape[0]
        v,f,charts=shell(i,shape)
        check(v,f)
        C.mesh(proxy,'ffffff',(v,f)); C.node('COL_'+name,100)
        if draft:
            C.mesh(rock,'99a2b1',(v,f))
        else:
            sculpt(i,v,f,charts,rock)
        C.node(name,1400)
    C.save(PROOF/'estudo.glb' if draft else FILE,C.doc,C.buf)
    if not draft:
        C.dump('world/cliffs.json',CFG)

def paint():
    # Granito pintado em camadas. Descontinuidades curtas sem o padrão fechado de calçamento.
    N=1536
    paths=[PROOF/(s+'.jpg') for s in ('xisto','xisto_n')]
    if 'reusar' not in sys.argv or not all(p.exists() for p in paths):
        V.canvas(N,7014)
        u,v=V.u,V.v
        noise,band,sat=V.noise,V.band,V.sat
        wash=noise(5,6)
        cut=noise(13,22)
        small=noise(56,97)
        grain=noise(216,326)
        x=u+.018*noise(6,4)+.003*noise(21,19)+.0012*small
        y=v+.021*noise(4,5)+.006*cut+.001*small+.00052*grain
        # Lâminas oblíquas, veios de quartzo e poucas fraturas com uma borda clara.
        a=noise(7,16,x,y+.18*noise(2,2)*.26)
        b=noise(16,37,x,y)
        c=noise(35,87,x,y)
        dry=noise(63,224,x,y)
        stroke=.46*a+.29*b+.15*c+.1*dry
        def plane(t):
            return .4*t+.6*np.round(t*4)/4
        val=.072*plane(stroke)+.041*plane(wash)+.025*plane(cut)+.021*plane(c)+.015*small+.012*grain
        val+=.03*sat((dry-.31)*7)*sat(3*b)+.022*sat((c-.26)*8)*sat(4*cut)
        h=.061*stroke+.016*c+.009*grain
        for phase,mask,width,strength in [
            (V.delta(8*y+2*u+.23*noise(5,9)+.036*c),noise(9,13)+.1,.019,1),
            (V.delta(6*x-2*v+.32*noise(7,5)+.012*small),noise(8,7)-.13,.014,.84),
            (V.delta(21*y+4*u+.32*b+.038*small),noise(17,22)-.16,.026,.52)]:
            active=sat(mask*3)*strength
            line=active*(.73*band(phase,width)+.27*band(phase,3.9*width))
            rim=active*band(phase-2.03*width,1.34*width)
            val+=.088*rim-.21*line
            h+=.023*rim-.081*line
        mica=sat((grain+.52*small+.31*dry-.96)*6)
        gold=sat((noise(9,12)+.36*b+.27*small+.24*grain-.74)*6)
        val+=.082*mica+.041*gold
        h+=.031*gold+.013*mica
        col=[.642,.674,.705]+val[:,:,None]*[1.04,1,.91]
        col+=(.55*wash+.45*a)[:,:,None]*[.072,.02,-.047]
        col+=gold[:,:,None]*[.03,.018,-.172]
        V.image(paths[0],col)
        V.image(paths[1],V.normal(h,1.63))
    return V.texture(C.doc,C.buf,'Xisto • quartzo e líquen',*paths,1.0)

def unwrap(v,f,charts):
    # Desenvolve cada faixa em metros. A aproximação rígida evita esticar o grão nos flancos.
    result=np.zeros((len(f),3,2))
    for name in sorted(set(charts)):
        ix=np.array([j for j,c in enumerate(charts) if c==name])
        ids,local=np.unique(f[ix],return_inverse=True)
        local=local.reshape(-1,3)
        p=v[ids][local]
        n=normals(p)
        side=np.cross([0.,1.,0.],n)
        if name[0] in ('pe','crista'):side=np.cross(n,[0.,0.,1.])
        side=unit(side)
        xy=np.stack((side,np.cross(n,side)),axis=2)
        edges=np.roll(p,-1,axis=1)-p
        ideal=edges@xy
        A=np.eye(len(ids))[np.roll(local,-1,axis=1)]-np.eye(len(ids))[local]
        solve=np.linalg.pinv(A.reshape(-1,len(ids)))
        goal=ideal
        for _ in range(12):
            q=solve@goal.reshape(-1,2)
            uv=q[local]
            diff=np.roll(uv,-1,axis=1)-uv
            U,_,T=np.linalg.svd(ideal.transpose(0,2,1)@diff)
            U[:,:,1]*=np.linalg.det(U@T)[:,None]
            goal=ideal@U@T
        for j,idx in enumerate(ix):
            tr=np.linalg.solve(ideal[j,:2],diff[j,:2])
            if np.linalg.det(tr)<0 or max(abs(np.linalg.svd(tr,compute_uv=False)-1))>.21:
                uv[j]=np.array([[0.,0.],goal[j,0],-goal[j,2]])+uv[j,0]
        result[ix]=uv
    return result

def refine(v,f,charts,i):
    # Bissecção compartilhada: cada triângulo permanece inteiramente sobre UMA face do casco.
    import heapq
    R=np.random.default_rng(493+i).uniform
    points=list(v)
    uv=unwrap(v,f,charts)
    tris={k:(tuple(t),uv[k],k) for k,t in enumerate(f)}
    edges={}; queue=[]
    def register(idx):
        tri,_,_=tris[idx]
        for j in range(3):
            a,b=sorted((tri[j],tri[(j+1)%3]))
            if (a,b) not in edges:
                p,q=points[a],points[b]
                priority=np.linalg.norm(p-q)*R(.93,1.07)
                priority*=np.interp((p[2]+q[2])/2,[-3,-1.5,.7,2.2],[.14,.49,.93,1.06])
                heapq.heappush(queue,(-priority,a,b))
                edges[a,b]=set()
            edges[a,b].add(idx)
    for k in tris:register(k)
    idx=len(f)
    while len(tris)<786:
        _,a,b=heapq.heappop(queue)
        mid=len(points)
        t=R(.38,.62)
        points.append(points[a]*(1-t)+points[b]*t)
        owners=sorted(edges[a,b])
        assert len(owners)==2
        for old in owners:
            tri,coords,source=tris.pop(old)
            for j in range(3):
                edges[tuple(sorted((tri[j],tri[(j+1)%3])))].remove(old)
            c=next(k for k in tri if k!=a and k!=b)
            A,B,D=[tri.index(k) for k in (a,b,c)]
            m=coords[A]*(1-t)+coords[B]*t
            for replace in (A,B):
                new=list(tri); new[replace]=mid
                uv=coords.copy();uv[replace]=m
                tris[idx]=(tuple(new),uv,source)
                register(idx);idx+=1
    faces,uv,source=zip(*tris.values())
    return np.array(points),np.array(faces),np.array(uv),np.array(source)

def vertex_normals(v,f):
    p=v[f]
    n=normals(p)
    sums=np.zeros_like(v)
    for k in range(3):
        a=unit(p[:,(k+1)%3]-p[:,k])
        b=unit(p[:,k-1]-p[:,k])
        angle=np.arccos(np.clip((a*b).sum(1),-1,1))
        np.add.at(sums,f[:,k],n*angle[:,None])
    return unit(sums)

def sculpt(i,base,coarse,charts,rock):
    R=np.random.default_rng(5671+i).uniform
    v,f,uv,source=refine(base,coarse,charts,i)
    n=vertex_normals(v,f)
    x,y,z=v.T
    # Desgaste de juntas, ressaltos e sombra de contato. Desvio máximo de 12 cm antes de instanciar.
    phase=y+.19*x+.28*np.sin(1.36*x+i)+.12*z
    lamina=np.sin(phase*3.16+i)+.41*np.sin(phase*5.13+.82*x)
    split=np.cos(1.65*x-.39*y+.47*np.sin(1.92*y+i)+i)
    pits=V.sat((split-.68)*3)*V.sat(.72+.59*np.cos(1.2*y-x))
    offset=np.clip(.067*lamina-.09*pits+R(-.058,.071,len(v)),-.12,.12)
    offset[:len(base)]=0
    offset*=V.sat((z+4)*.43)
    displaced=v+n*offset[:,None]
    orig=normals(base[coarse])
    for _ in range(6):
        after=normals(displaced[f])
        bad=(after*orig[source]).sum(1)<.79
        if not bad.any():break
        cut=np.unique(f[bad])
        displaced[cut]=(v[cut]+displaced[cut])*.5
    check(displaced,f)
    n=vertex_normals(displaced,f)
    after=normals(displaced[f])
    smooth=n[f]
    influence=V.sat(((smooth*after[:,None,:]).sum(2)-.52)*2)*.67
    N=unit(after[:,None,:]*(1-influence[:,:,None])+smooth*influence[:,:,None])
    relief=(displaced-v)
    deviation=np.linalg.norm(relief,axis=1).max()*CFG['scale'][1]
    assert deviation<.16 and (orig[source]*after).sum(1).min()>.55
    # Refletância linear. Sombras frias nas fendas e líquen amarelo-esverdeado nas quebras expostas.
    crown=V.sat((y/SHAPES[i][3]-.48)*2)
    fleck=np.sin(.94*x+.65*y+i)+.6*np.sin(2.8*x-1.7*z+1.38*y)
    moss=V.sat(.49*crown+.69*n[:,1]+.47*fleck-.35)*V.sat(1.31*crown+.57*n[:,1]+.17)
    ao=.84+.93*offset-.115*pits+.065*lamina+.053*np.cos(.67*z+1.03*y+.4*x+i)
    ao*=.81+.19*V.sat((y+9)/9)
    ao*=1-.28*V.sat(-n[:,1]*1.8)
    warm=V.sat(.27+.25*fleck+.23*crown+.32*n[:,1])
    col=np.array([.85,.91,1.])+warm[:,None]*[.18,.045,-.15]
    col=col*(1-moss[:,None])+moss[:,None]*[.58,.78,.17]
    col=col*ao[:,None]
    uv=uv/4.15+[.27*i,.39*i]
    uv[:,:,1]*=-1
    C.parts[rock].append(np.concatenate([displaced[f],N,col[f],uv],axis=2))
    print('VAL',i,'max desvio (m)',round(deviation,4),'p95 (m)',round(np.percentile(np.linalg.norm(relief,axis=1),95)*CFG['scale'][1],4))

if __name__=='__main__':generate('estudo' in sys.argv)
