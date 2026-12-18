import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
j,d=load(OUT/'characters/iara.vrm')
folder=OUT.parent/'blender'/'provas_v6'
folder.mkdir(exist_ok=True)
for i in (9,11,15,17,22):
    v=j['bufferViews'][j['images'][i]['bufferView']];o=v['byteOffset']
    name=folder/f'{i}.png';name.write_bytes(d[o:o+v['byteLength']])
    im=bpy.data.images.load(str(name));print(i,im.size[:])
    im.scale(448,448);im.filepath_raw=str(name);im.save()
for m in j['meshes'][:3]:
    for p in m['primitives']:
        a=p['attributes'];ids=arr(j,d,p['indices']).ravel()
        v=arr(j,d,a['POSITION'])[ids];uv=arr(j,d,a['TEXCOORD_0'])[ids]
        if p['material']==9:
            for x in [.53,.56,.59,.61,.65,.68]:
                mask=abs(v[:,0]-x)<.012
                print('hand',x,v[mask].min(0),v[mask].max(0),uv[mask].min(0),uv[mask].max(0))
        print(p['material'],v.min(0),v.max(0),uv.min(0),uv.max(0))
