"""Ferramentas de arte do Mirante, apenas para Blender em modo background."""
import bpy, os, sys, struct, json, math, tempfile
from math import sin, cos, pi, sqrt
from pathlib import Path
import numpy as np
from mathutils import Vector
T = Path(tempfile.gettempdir()) / 'iara-art-v2'
OUT = Path(__file__).resolve().parents[1] / 'assets'
def load(f):
    data=f.read_bytes()
    if f.suffix=='.gltf':
        j=json.loads(data)
        return j,bytearray((f.parent/j['buffers'][0]['uri']).read_bytes())
    n=struct.unpack_from('<I',data,12)[0]
    return json.loads(data[20:20+n]),bytearray(data[28+n:])
def arr(j,d,i):
    a=j['accessors'][i];v=j['bufferViews'][a['bufferView']]
    return np.frombuffer(d,dtype={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']],count=a['count']*dict(SCALAR=1,VEC2=2,VEC3=3,VEC4=4,MAT4=16)[a['type']],offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(a['count'],-1)
def limits(a,data):
    a.update(min=data.min(0).tolist(),max=data.max(0).tolist())
def block(j,d,payload):
    d.extend(bytes(-len(d)%4));i=len(j['bufferViews'])
    j['bufferViews'].append(dict(buffer=0,byteOffset=len(d),byteLength=len(payload)))
    d.extend(payload)
    return i
def acc(j,d,values,typ='VEC3',ct=5126):
    data=np.asarray(values,dtype={5126:'<f4',5123:'<u2',5125:'<u4'}[ct])
    a=dict(type=typ,count=len(data),componentType=ct,bufferView=block(j,d,data.tobytes()))
    if typ=='VEC3':limits(a,data)
    j['accessors'].append(a)
    return len(j['accessors'])-1
def save(f,j,d):
    d.extend(bytes(-len(d)%4))
    j['buffers']=[dict(byteLength=len(d))]
    js=json.dumps(j,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode()
    js+=b' '*(-len(js)%4)
    f.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(d),len(js),0x4e4f534a)+js+struct.pack('<II',len(d),0x004e4942)+d)
    print(f.name, len(d), 'bytes',sum(j['accessors'][p['indices']]['count']//3 for m in j.get('meshes',[])for p in m['primitives']),'tris')
def rgb(col):
    return [((int(col[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)]
def paint(path,brush,size=1024,alpha=True):
    # Paint the diffuse material in sRGB on the original UV layout.
    im=bpy.data.images.load(str(path),check_existing=False)
    im.colorspace_settings.name='Non-Color'
    im.alpha_mode='CHANNEL_PACKED'
    w,h=im.size
    if max(w,h)>size:
        k=size/max(w,h);w,h=round(w*k),round(h*k);im.scale(w,h)
    pixels=np.empty(w*h*4,np.float32);im.pixels.foreach_get(pixels)
    a=pixels.reshape(h,w,4)[::-1]
    y,x=np.ogrid[0:h,0:w]
    brush(a,x/w,y/h)
    np.clip(pixels,0,1,out=pixels)
    im.pixels.foreach_set(pixels);im.update()
    im.file_format='PNG' if alpha else 'JPEG'
    dst=T/('atelier.png' if alpha else 'atelier.jpg')
    im.filepath_raw=str(dst);im.save()
    bpy.data.images.remove(im)
    return dst.read_bytes()
def tex(j,d,i,path,brush,size=1024,alpha=True):
    pic=j['images'][i]
    pic.pop('uri',None)
    pic.update(bufferView=block(j,d,paint(path,brush,size,alpha)),mimeType='image/png' if alpha else 'image/jpeg')
def compact(j,d):
    # Repack only referenced image and geometry buffers.
    refs=[*j['accessors'],*j.get('images',[])]
    old=j['bufferViews'];j['bufferViews']=[];buf=bytearray();lookup={}
    for ref in refs:
        if 'bufferView' not in ref:continue
        i=ref['bufferView'];v=old[i];o=v.get('byteOffset',0)
        if i not in lookup:
            k=block(j,buf,d[o:o+v['byteLength']]);lookup[i]=k
            for key in ('target','byteStride'):
                if key in v:j['bufferViews'][k][key]=v[key]
        ref['bufferView']=lookup[i]
    return buf
def vec(a):return np.asarray(a,dtype=float)
def loft(rings,cap=True):
    N=len(rings[0]);L=len(rings)
    v=[p for ring in rings for p in ring];f=[]
    for i in range(L-1):
        for k in range(N):
            a=i*N+k;b=i*N+(k+1)%N
            f.extend([(a,b,b+N),(a,b+N,a+N)])
    if cap:
        for k in range(1,N-1):
            r=(L-1)*N
            f.extend([(0,k+1,k),(r,r+k,r+k+1)])
    return v,f
def oval(x,y,z,rx,rz,n=24,fold=0,tilt=0):
    return [(x+rx*sin(a),y+fold*cos(2*a+.8)+tilt*sin(a),z+rz*cos(a))for a in np.arange(n)*2*pi/n]
def pathmesh(points,widths,depths=None,n=10,axis=(1,0,0)):
    rings=[];points=vec(points)
    if depths is None:depths=widths
    for i,p in enumerate(points):
        tangent=Vector(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
        side=tangent.cross(Vector(axis)).normalized()
        across=side.cross(tangent).normalized()
        rings.append([p+vec(across)*widths[i]*cos(a)+vec(side)*depths[i]*sin(a) for a in np.arange(n)*2*pi/n])
    return loft(rings)
def norms(verts,faces):
    mesh=bpy.data.meshes.new('Atelier')
    mesh.from_pydata(verts,[],faces);mesh.update()
    n=np.array([v.normal[:] for v in mesh.vertices])
    bpy.data.meshes.remove(mesh)
    return n
