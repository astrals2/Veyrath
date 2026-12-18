"""Controle de arte no Blender. Topos de pisos e colisores em espaço local."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
from mathutils.bvhtree import BVHTree
def audit(f):
    j,d=load(f);layers=[([],[]),([],[])];tris=0
    for obj in j['nodes']:
        if 'mesh' not in obj:continue
        col=obj['name'].startswith('COL_')
        vertices,faces=layers[col]
        for p in j['meshes'][obj['mesh']]['primitives']:
            v=arr(j,d,p['attributes']['POSITION'])+obj.get('translation',[0,0,0])
            ids=arr(j,d,p['indices']).astype(np.int32).reshape(-1,3)
            tris+=len(ids)
            if f.stem=='waypoint' or obj['name']=='Pas':continue
            a,b,c=v[ids].transpose(1,0,2)
            n=np.cross(b-a,c-a)
            keep=(n[:,1]>.90*np.linalg.norm(n,axis=1))&(np.maximum.reduce([a[:,1],b[:,1],c[:,1]])<.56)
            faces.extend((ids[keep]+len(vertices)).tolist());vertices.extend(v.tolist())
    if f.stem=='waypoint':
        P=np.vstack([arr(j,d,p['attributes']['POSITION']) for m in j['meshes'] for p in m['primitives']])
        print('Astrolábio',tris,P.min(0),P.max(0))
        assert tris<=12000 and P[:,1].min()>=0 and P[:,1].max()<=3.2 and np.ptp(P,axis=0)[[0,2]].max()<=1.8
        for pic in j['images']:
            v=j['bufferViews'][pic['bufferView']]
            assert struct.unpack_from('>II',d,v.get('byteOffset',0)+16)==(1024,1024)
        return tris
    assert tris<=60000
    trees=[BVHTree.FromPolygons(v,fs,all_triangles=True) for v,fs in layers]
    def height(b,x,z):
        p=b.ray_cast((x,.6,z),(0,-1,0),.64)[0]
        return p.y if p is not None else -5
    miss=[];total=0
    for x in np.arange(-40,40,.25):
        for z in np.arange(-42,42,.25):
            h=height(trees[0],x,z)
            if h<-.02:continue
            total+=1
            c=height(trees[1],x,z)
            if abs(h-c)>.03001:miss.append((x,z,h,c))
    print(f.stem,tris,'area',round(total/16,2),'dif>3cm',round(len(miss)/16,2),np.round(miss[::max(1,len(miss)//4)][:4],3).tolist())
    return tris
print('Total',sum(audit(f) for f in sorted((OUT/'structures').glob('*.glb'))))
j,d=load(OUT/'anims/mare.glb')
assert not j.get('meshes') and len(j['animations'])==5
for anim in j['animations']:
    for ch in anim['channels']:
        vals=arr(j,d,anim['samplers'][ch['sampler']]['output'])
        if ch['target']['path']=='translation':
            assert ch['target']['node']==0 and np.ptp(vals[:,[0,2]],axis=0).max()==0
        else:assert np.max(abs(np.linalg.norm(vals,axis=1)-1))<1e-5
        if anim['name'] in ['Crawl','Boiar','Corrente']:assert np.allclose(vals[0],vals[-1])
    print(anim['name'],'OK')
