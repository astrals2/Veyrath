"""Oficina das Agulhas. Eixos glTF, distâncias em metros."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from veios import *
from collections import defaultdict
from mathutils import Matrix
root=OUT.parent
def read(p):return json.loads((root/p).read_text(encoding='utf8'))
def dump(p,j):(root/p).write_text(json.dumps(j,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def start():
    global doc,buf,parts
    doc=dict(asset=dict(version='2.0',generator='Oficina das Agulhas / Blender 5.3'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],materials=[],bufferViews=[],accessors=[])
    buf=bytearray();parts=defaultdict(list)
def pigment(name,metal=0,rough=.78,light=None):
    mat=dict(name=name,doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=metal,roughnessFactor=rough))
    if light:mat['emissiveFactor']=rgb(light)
    doc['materials'].append(mat)
    return len(doc['materials'])-1
def mesh(m,c,geo,uv=None,smooth=False):
    v,f=geo;v=np.asarray(v);f=np.asarray(f)
    p=v[f];n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    area=np.linalg.norm(n,axis=1)
    n/=np.maximum(area[:,None],1e-9)
    if smooth:
        sn=np.zeros_like(v,dtype=float)
        for k in range(3):np.add.at(sn,f[:,k],n)
        sn/=np.maximum(np.linalg.norm(sn,axis=1,keepdims=True),1e-9)
        N=sn[f]
    else:N=n[:,None,:].repeat(3,axis=1)
    col=vec(rgb(c) if isinstance(c,str) else c)
    C=col[f] if col.ndim==2 else np.broadcast_to(col,p.shape)
    fields=[p,N,C]
    if uv is not None:
        if isinstance(uv,str):uv=panel_uv(p,N)
        elif callable(uv):uv=uv(p,n)
        else:uv=np.asarray(uv)[f]
        fields.append(uv)
    parts[m].append(np.concatenate(fields,axis=2)[area>1e-9])
def node(name,limit):
    idx=len(doc['nodes']);doc['nodes'].append(dict(name=name,mesh=idx))
    doc['scenes'][0]['nodes'].append(idx)
    prim=[];count=0
    for mat,blocks in parts.items():
        X=np.concatenate(blocks).astype('f')
        count+=len(X)
        V,I=np.unique(X.reshape(-1,X.shape[-1]),axis=0,return_inverse=True)
        assert np.isfinite(V).all() and len(V)<65536
        A=dict(POSITION=acc(doc,buf,V[:,:3]),NORMAL=acc(doc,buf,V[:,3:6]),COLOR_0=acc(doc,buf,np.clip(V[:,6:9],0,1)))
        if V.shape[1]>9:A.update(TEXCOORD_0=acc(doc,buf,V[:,9:],'VEC2'))
        prim.append(dict(attributes=A,indices=acc(doc,buf,I.flatten(),'SCALAR',5123),material=mat))
    doc['meshes'].append(dict(name=name,primitives=prim))
    print(name,count);assert count<=limit
    parts.clear()
def cliffs():
    start()
    rock=texture(doc,buf,'Gnaisse e líquen',OUT/'textures/rock_albedo.jpg',OUT/'textures/rock_normal.jpg',.56)
    doc['materials'][rock]['doubleSided']=False
    proxy=pigment('Envoltória')
    # Parede corrida em +Z. As duas asas voltam para dentro do terreno.
    # A raiz do contraforte fica atrás da face mesmo num paredão vertical.
    for i,(name,width,height,lean) in enumerate([
        ('Folhelho',9.6,15.2,-1.3),('Dente',6.85,20.4,1.55),
        ('Cornija',8.85,17.5,1.14),('Escarpa',7.9,18.9,-1.15)]):
        rng=np.random.default_rng(931+i);R=rng.uniform
        raw=i%2
        profile=[(-.94,.99,1.32),(-.46,1.04,4.7),(-.105,1,4.2),
                 (.09,.94,3.72),(.244,.81,2.55),(.31,.66,1.14)]
        xz=vec([[-1,-1.85],[-.78,-.94],[-.33,.04],[.22,-.03],
                [.77,-.99],[1,-1.8],[.68,-5.4],[-.72,-5.2]])
        xz[:,0]+=R(-.066,.066,8)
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
        # Mesmo contorno das quinas e do coroamento na malha de escalada.
        mesh(proxy,'ffffff',loft([np.roll(row,1,axis=0) for row in rows]));node('COL_Rock_'+name,100)
        body=[];colors=[]
        fissures=R(.29,.68,5)
        for k,a in enumerate(rows):
            b=rows[min(5,k+1)]
            # Lábios de pedra iluminados, seguidos pela sombra sob a laje.
            stages=[(0,0,1)] if k==5 else [(0,-.055,.67),(.11,.026,.96),(.93,.064,1.06)]
            if k==0:stages=[(0,0,.59)]
            if raw and k in (1,3):stages=[(0,0,.83),(.95,.035,1.04)]
            for t,lip,shade in stages:
                line=a*(1-t)+b*t;ring=[]
                for j in range(8):
                    cuts=[(0,0,1)]
                    if j in (1,2,3):
                        u=fissures[j]+.114*sin(j+1.2*(k+t))
                        cuts.extend([(u-.078,.044,1.06),(u,-.17,.51),(u+.047,-.026,.88)])
                    for u,d,v in cuts:
                        p=line[j]*(1-u)+line[(j+1)%8]*u
                        # Fechar as fendas no pé e no topo sem inverter as faces do leque.
                        if k not in (0,5):
                            p[2]+=lip+d
                            p[1]+=.077*sin(2.6*j+u*4+k+t)
                        ring.append(p)
                        moss=sat((.48*sin(2.91*j+u*1.1+i)+.21*cos(4*j+k)+(.77 if k==5 else -.27)+.19*(t>.8)-.35)*2)
                        tone=vec([.86,.856,.87])*(1-.105*cos(j*4.6+k))*(.79+.037*k)*shade*v
                        colors.append(tone*(1-moss)+moss*vec([.36,.53,.138])*v)
                body.append(ring)
        verts,faces=loft(body,False)
        size=len(body[0])
        for side,index in [(-1,0),(1,len(body)-1)]:
            # Mesmo leque a partir do canto posterior esquerdo nas duas malhas.
            for m in range(size-2):
                tri=[index*size+x for x in (size-1,m,m+1)]
                faces.append(tri if side==1 else tri[::-1])
        def planar(p,n):
            x,y,z=p.transpose(2,0,1)
            top=(abs(n[:,1])>.74)[:,None];side=(abs(n[:,0])>.71)[:,None]
            return np.stack([np.where(side&~top,z,x),np.where(top,z,-y)],axis=2)/6.65
        mesh(rock,colors,(verts,faces),planar)
        node('Rock_'+name,1500)
    save(OUT/'props/penhascos.glb',doc,buf)
    dump('world/cliffs.json',dict(model='assets/props/penhascos.glb',minSlope=.345,spacing=7.33,scale=[.93,1.31],embed=2.04,maxInstances=2500,seed=346))
def relief():
    m=read('world/map.json');t=m['terrain'];t['textures']['rock']['scale']=6.65
    # Preservar os encontros da ponte, as obras do porto e os eixos das estradas.
    river=next(s for s in t['shapes'] if s['type']=='channel' and s['height']==-5)
    river['points']=[[73,-416],[100,-396],[95,-363],[81,-338],[84,-317],[67,-283],[58,-241],[64,-217],[80,-195],[79,-173],[85,-146],[76,-106],[80,-89],[72,-50],[67,-22],[74,6],[72,31],[72,78],[77,104],[72,121],[57,148],[58,166],[41,198],[35,224],[47,248],[46,270],[64,305],[56,335],[61,363],[46,434]]
    if not any(s.get('edgeScale')==13.7 for s in t['shapes']):
        banks=[
          (42,[[-269,-143],[-260,-149],[-249,-125],[-246,-107],[-230,-92],[-227,-69],[-246,-58],[-254,-75],[-251,-94],[-263,-115]]),
          (49,[[144,-116],[170,-154],[203,-168],[211,-153],[186,-143],[179,-131],[160,-124],[154,-108]]),
          (36,[[-204,-256],[-184,-270],[-161,-268],[-154,-240],[-175,-234],[-187,-241],[-206,-236]]),
          (38,[[165,222],[178,208],[194,214],[212,238],[207,252],[188,249],[178,241],[163,240]]),
          (42,[[376,260],[390,247],[406,256],[420,282],[410,293],[402,281],[386,283],[388,272]]),
          (31,[[-41,254],[-27,245],[-14,256],[4,260],[7,273],[-1,282],[-25,277],[-28,267],[-42,266]])]
        new=[dict(type='area',points=p,height=y,blend=8.8+(i%3)*1.6,edgeNoise=3.45,edgeScale=13.7,relief=1.35,reliefScale=9.7) for i,(y,p) in enumerate(banks)]
        # Escarpas da costa e do norte, em torno das bases protegidas pelo terreno local.
        for s in t['shapes']:
            if s['type']=='rect' and s['x'] in (321,-90):
                pts=([[276,302],[296,303],[315,295],[333,306],[355,302],[363,318],[358,331],[367,346],[359,372],[344,380],[326,383],[308,379],[282,387],[275,370],[282,353],[269,342],[277,324]] if s['x']==321 else [[-146,-446],[-119,-451],[-101,-443],[-72,-450],[-49,-443],[-35,-449],[-32,-428],[-58,-422],[-78,-426],[-92,-420],[-108,-428],[-132,-419],[-148,-426]])
                s.update(type='area',points=pts,edgeNoise=3.1,edgeScale=16,relief=.67,reliefScale=12)
                for key in ['x','z','width','depth','cornerRadius','rotation']:s.pop(key,None)
        k=t['shapes'].index(river);t['shapes'][k:k]=new
    dump('world/map.json',m)
if __name__=='__main__':cliffs();relief()
