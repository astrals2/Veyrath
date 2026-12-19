"""Texturas periódicas da costa. Blender 5.3, espaço de cor sRGB nos pigmentos."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
from math import tau
studio=OUT.parent/'blender'/'provas_costa'
studio.mkdir(exist_ok=True)
def image(path,c):
    h,w=c.shape[:2]
    im=bpy.data.images.new(path.name,w,h,alpha=False)
    im.colorspace_settings.name='Non-Color'
    a=np.ones((h,w,4),'f');a[:,:,:3]=c[::-1]
    im.pixels.foreach_set(np.clip(a,0,1).reshape(-1));im.update()
    im.file_format='JPEG';im.filepath_raw=str(path);im.save(quality=95)
    bpy.data.images.remove(im)
def normal(h,k):
    dx,dy=[(np.roll(h,1,a)-np.roll(h,-1,a))*k for a in (1,0)]
    n=np.stack([dx,-dy,np.ones_like(h)],axis=2)
    return .5+.5*n/np.linalg.norm(n,axis=-1,keepdims=True)
def delta(x):return (x+.5)%1-.5
def sat(x):return np.clip(x,0,1)
def band(x,w):return np.exp(-np.square(x/w))
def canvas(size,seed):
    global u,v,rng
    rng=np.random.default_rng(seed)
    v,u=np.mgrid[0:size,0:size].astype('f')/size
def noise(a,b,x=None,y=None):
    x=(u if x is None else x)*a;y=(v if y is None else y)*b
    i=np.floor(x).astype(int);j=np.floor(y).astype(int)
    x=x-i;y=y-j;x*=x*(3-2*x);y*=y*(3-2*y)
    grid=rng.uniform(-1,1,(b,a))
    def row(z):return grid[z%b,i%a]*(1-x)+grid[z%b,(i+1)%a]*x
    return (row(j)*(1-y)+row(j+1)*y).astype('f')
def timber(bark=False):
    canvas(1024,83 if bark else 234)
    # Along the cambium bands, bend the fibres around dormant buds.
    x=u;y=v+.012*noise(4,7)+.003*noise(10,22)
    if bark:y+=.023*noise(3,9)
    knots=0;eye=0
    for a,b,r in [(.16,.152,1),(.785,.34,.71),(.45,.545,1.17),(.94,.74,.56),(.232,.82,.68),(.626,.955,.79)]:
        dx=delta(x-a)/(.084*r);dy=delta(v-b)/(.034*r)
        d=np.sqrt(dx**2+dy**2)
        y-=.039*r*dy*np.exp(-.75*d*d)
        knots+=band(d-.51,.14)+.63*band(d-.92,.065)+.51*band(d-1.27,.056)
        eye+=np.exp(-d*d*7)
    brush=noise(16,128,x,y);var=noise(5,34,x,y)
    rings=y*(17 if bark else 26)+.47*noise(3,10,x,y)+.053*brush
    ridge=delta(rings)
    streak=delta(y*73+.41*var+.08*brush)
    fissure=band(ridge,.053 if not bark else .092)*sat(.7+noise(7,23,x,y))
    fine=band(streak,.071)*sat(.54+noise(11,86,x,y))
    pores=noise(40,312,x,y)
    val=.862+.064*var+.037*brush+.016*pores+.036*noise(5,8)-.32*fissure-.128*fine-.21*knots-.491*eye
    val+=.102*band(ridge-.113,.078)+.071*band(streak-.134,.075)
    if bark:
        plates=noise(8,45,x,y)
        val+=.12*plates-.16*band(ridge,.21)-.16*sat((-plates-.25)*4)+.066*sat(4*brush)
    h=val-.31*fissure+.06*var
    col=val[:,:,None]*[1.035,1,.974]+(val[:,:,None]-.79)*[0,.16,.28]
    if bark:
        col=col.transpose(1,0,2);h=h.T
    fname='casca' if bark else 'cedro'
    image(studio/(fname+'.jpg'),col);image(studio/(fname+'_n.jpg'),normal(h,1.37 if bark else .69))
def quarry():
    canvas(1536,532)
    shard=noise(37,48);grain=noise(143,181);wide=noise(4,6)
    x=u+.026*noise(4,4)+.005*shard+.001*grain
    y=v+.026*noise(4,3)+.006*noise(13,12)+.002*shard+.0009*grain
    def cells(nx,ny):
        a=x*nx;b=y*ny
        i=np.floor(a).astype(int);j=np.floor(b).astype(int)
        offsets=rng.uniform(.13,.87,(ny,nx,2)).astype('f')
        ranks=rng.uniform(-1,1,(ny,nx)).astype('f')
        first=second=4;choice=0
        for di in (-1,0,1):
            for dj in (-1,0,1):
                I=i+di;J=j+dj;dx,dy=offsets[J%ny,I%nx].transpose(2,0,1)
                dist=((a-I-dx)**2+(b-J-dy)**2).astype('f')
                choice=np.where(dist<first,ranks[J%ny,I%nx],choice)
                second=np.minimum(second,np.maximum(dist,first));first=np.minimum(dist,first)
        return np.sqrt(second)-np.sqrt(first),choice
    edge,tone=cells(5,9);gash,chips=cells(13,19)
    stria=delta(24*y+.14*noise(8,12))
    strat=band(stria,.059)*sat(.32+noise(7,17))
    fault=band(edge,.032)*sat(.71+noise(5,6))
    light=band(edge-.079,.047)*sat(.61+noise(13,13))
    split=band(gash,.035)*sat(1.57*noise(10,11)-.08)
    fleck=noise(38,116,x,y)
    drift=.42*wide+.24*shard+.12*grain+.12*fleck+.24*tone+.115*chips
    val=drift*.153+np.round(drift*5)*.012-.246*fault+.104*light-.115*split-.131*strat
    val+=.027*band(stria+.102,.081)+.013*noise(390,418)
    col=[.635,.668,.701]+val[:,:,None]*[1.12,1,.81]+tone[:,:,None]*[.029,.007,-.023]
    lichen=sat((noise(7,8)+.43*shard+.24*grain- .78)*6)
    col+=lichen[:,:,None]*[.033,.057,-.103]
    h=.22*drift-.23*fault-.14*strat-.101*split+.037*light+.032*fleck+.013*grain
    image(OUT/'textures/rock_albedo.jpg',col)
    image(OUT/'textures/rock_normal.jpg',normal(h,2.52))
def texture(j,d,name,albedo,norm=None,strength=.5):
    def embed(path):
        i=len(j.setdefault('images',[]))
        j['images'].append(dict(name=path.stem,bufferView=block(j,d,path.read_bytes()),mimeType='image/jpeg'))
        t=len(j.setdefault('textures',[]));j['textures'].append(dict(source=i))
        return t
    m=dict(name=name,doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.86,baseColorTexture=dict(index=embed(albedo))))
    if norm:m['normalTexture']=dict(index=embed(norm),scale=strength)
    j['materials'].append(m)
    return len(j['materials'])-1
def timbermat(j,d,bark=False):
    base='casca' if bark else 'cedro'
    return texture(j,d,base,studio/(base+'.jpg'),studio/(base+'_n.jpg'),.74)
def arbor():
    for name,color in [('canopy','925434'),('dawnTree','834443'),('fir','775142')]:
        path=OUT/('props/'+name+'.glb');j,d=load(path)
        m=j['materials'][0];p=m['pbrMetallicRoughness']
        p['baseColorFactor']=[*rgb(color),1];m['normalTexture']['scale']=.74
        for key,idx in [('casca',p['baseColorTexture']['index']),('casca_n',m['normalTexture']['index'])]:
            pic=j['images'][j['textures'][idx]['source']]
            pic.update(bufferView=block(j,d,(studio/(key+'.jpg')).read_bytes()),mimeType='image/jpeg')
        save(path,j,compact(j,d))
def panel_uv(vertices,normals,bark=False):
    # Choose the longitudinal edge per face and keep both triangles in the same plane.
    p=vertices;edges=np.roll(p,-1,axis=1)-p
    lens=np.linalg.norm(edges,axis=2)
    row=np.arange(len(p))
    e=edges[row,np.argsort(lens,axis=1)[:,1]]
    n=normals.mean(axis=1)
    def unit(x):return x/np.maximum(1e-7,np.linalg.norm(x,axis=1,keepdims=True))
    e=unit(e);e*=np.where(e[row,np.argmax(abs(e),axis=1)]<0,-1,1)[:,None]
    side=unit(np.cross(n,e))
    if bark:
        up=np.tile([0.,1.,0.],(len(p),1))
        if abs(p[:,:,0]).max()<2:up=np.tile([1.,0.,0.],(len(p),1))
        side=unit(np.cross(n,up));e=unit(np.cross(side,n))
    def axis(q):return (q[:,None,:]*p).sum(2)
    ab=axis(e);cd=axis(side)
    # stable offset per course of planks
    bias=np.round((p*n[:,None,:]).sum(2).mean(1),3)
    a=ab/3.86+bias[:,None]*.71;b=cd/1.37+bias[:,None]*.39
    if bark:
        s=4.2 if np.max(abs(p))>8 else .71
        a,b=cd/s,ab/(s*2.2)
    return np.stack([a,b],axis=2)
def joinery():
    pal='734337 ac6740 d59959 bb8052 b37650 94563b c69258 ac754a b88152 ba814d 693b32 59374a 774151 8c5352 855058 633847 814653 81463d 8e5048 97544a 754043'.split()
    for name in 'vila templo moinho cais ponte bando mina flor castelo farol vigias orbe arena cume mae log waymark'.split():
        prop=name in ('log','waymark')
        path=OUT/(('props/' if prop else 'structures/')+name+'.glb')
        j,d=load(path);bark=name in ('log','flor','mae')
        if j['asset'].get('extras',{}).get('cedro'):continue
        mat=None
        for mesh in j['meshes']:
            if mesh['name'].startswith('COL_'):continue
            for p in list(mesh['primitives']):
                a=p['attributes']
                f=arr(j,d,p['indices']).reshape(-1,3).copy()
                col=arr(j,d,a['COLOR_0'])[f[:,0],:3]
                if prop:
                    mask=np.linalg.norm(col-rgb('754331'),axis=1)<.078
                    mask|=np.linalg.norm(col-rgb('965c37'),axis=1)<.065
                else:
                    mask=np.zeros(len(f),bool)
                    for c in pal:
                        if c=='d59959' and name in ('vila','moinho'):
                            mask|=(np.linalg.norm(col-rgb(c),axis=1)<.0001)&(np.ptp(arr(j,d,a['POSITION'])[f],axis=1).max(1)>.65)
                        else:mask|=np.linalg.norm(col-rgb(c),axis=1)<.0001
                if not mask.any():continue
                if mat is None:mat=timbermat(j,d,bark)
                sel=f[mask]
                pos,nrm,tint=[arr(j,d,a[t])[sel] for t in ('POSITION','NORMAL','COLOR_0')]
                uv=panel_uv(pos,nrm,bark)
                tint=np.clip(tint*1.38,0,1)
                vals=np.concatenate([pos,nrm,tint,uv],axis=2).reshape(-1,11)
                uniq,idx=np.unique(vals,axis=0,return_inverse=True)
                attrs=dict(POSITION=acc(j,d,uniq[:,:3]),NORMAL=acc(j,d,uniq[:,3:6]),COLOR_0=acc(j,d,uniq[:,6:9]),TEXCOORD_0=acc(j,d,uniq[:,9:],'VEC2'))
                q=dict(material=mat,attributes=attrs,indices=acc(j,d,idx.flatten(),'SCALAR',5123 if len(uniq)<65536 else 5125))
                if mask.all():mesh['primitives'].remove(p)
                else:p['indices']=acc(j,d,f[~mask].ravel(),'SCALAR',5125 if f.max()>65535 else 5123)
                mesh['primitives'].append(q)
        if mat is not None:
            j['asset'].setdefault('extras',{})['cedro']=1
            save(path,j,compact(j,d))
def emenda():
    """No T do cais prevalece a prancha longa, inclusive sobre madeira do mesmo tom."""
    path=OUT/'structures/cais.glb'
    j,d=load(path)
    for m in j['meshes']:
        if m['name']!='Oficina':continue
        for p in m['primitives']:
            if j['materials'][p['material']]['name']!='cedro':continue
            a=p['attributes'];xyz=arr(j,d,a['POSITION']).copy()
            tri=arr(j,d,p['indices']).reshape(-1,3).copy()
            x,y,z=xyz[tri].transpose(2,0,1)
            ends=((abs(x)<=3.401)&(z>28.5)&(z<30)&(y>=-.2601)&(y<=.0001)).all(1)
            short=ends&(np.abs(np.abs(x)-3.4)<.0001).any(1)
            # A fibra dos conveses dos veleiros acompanha a quilha em todo o leque.
            uv=arr(j,d,a['TEXCOORD_0'])
            top=(np.abs(y+.33)<.001).all(1)&(z>14).all(1)
            ids=np.unique(tri[top]);s,t=xyz[ids,0],xyz[ids,2]
            uv[ids,0]=t/4.1;uv[ids,1]=s/1.64
            del uv
            if short.any():
                print('Faces redundantes',short.sum())
                p['indices']=acc(j,d,tri[~short].ravel(),'SCALAR',5123)
    save(path,j,compact(j,d))
if __name__=='__main__':
    timber();timber(True);quarry();arbor();joinery();emenda()
