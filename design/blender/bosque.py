"""Pigmentos, atlas de folhagem e escala em metros. Fonte Quaternius Standard."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
folder=T/'stylized-nature-megakit'/'glTF'
flora={'canopy':'CommonTree_1','dawnTree':'TwistedTree_2','fir':'Pine_2','berryBush':'Bush_Common_Flowers','mushroom':'Mushroom_Common','mossRock':'Rock_Medium_1','flatRock':'Rock_Medium_2','daisy':'Flower_3_Group','bell':'Flower_4_Group','buttercup':'Flower_3_Single','fern':'Fern_1'}
for key,src in flora.items():
    j,d=load(folder/(src+'.gltf'))
    for p in j['meshes'][0]['primitives']:
        attr=p['attributes']
        if 'COLOR_0'in attr:
            col=arr(j,d,attr['COLOR_0'])
            if col.dtype.kind=='f':
                np.clip(col,0,1,out=col)
                if 'min' in j['accessors'][attr['COLOR_0']]:limits(j['accessors'][attr['COLOR_0']],col)
        if key=='flatRock':
            a=arr(j,d,attr['POSITION']);a[:,1]*=.53;limits(j['accessors'][attr['POSITION']],a)
            n=arr(j,d,attr['NORMAL']);n[:,1]/=.53;n/=np.linalg.norm(n,axis=1)[:,None]
    d=bytearray(d)
    for i,pic in enumerate(j['images']):
        filename=pic['uri'];path=folder/filename
        def paintleaf(a,x,y):
            c=a[:,:,:3]
            if '_Normal.png' in filename:return
            if '_C.png' in filename or filename=='Leaves.png':
                base={'fir':[.155,.448,.333],'dawnTree':[.978,.436,.34],'berryBush':[.258,.57,.25]}.get(key,[.408,.638,.239])
                lum=c.max(2,keepdims=True)
                ref=.63 if key=='dawnTree' else (.35 if key=='fir' else .48)
                c[:]=vec(base)*np.clip(.18+.82*lum/ref,.42,1.55)
            if filename=='Flowers.png':
                color={'daisy':[1,.987,.883],'bell':[.575,.513,.978],'buttercup':[1,.676,.124],'berryBush':[1,.386,.396]}[key]
                center=(c[:,:,0]>c[:,:,2]+.28)&(c[:,:,1]>c[:,:,2]+.18)
                v=c.max(2,keepdims=True).copy()
                c[:]=vec(color)*(.38+.70*v)
                if key!='bell':c[center]=[1,.765,.208]
            if 'Rocks_' in filename:
                v=c.mean(2,keepdims=True)
                m=np.clip((c[:,:,1:2]-c[:,:,2:3])*6,0,1)if key=='mossRock' else 0
                c[:]=(.54+v*1.46)*((1-m)*vec([.525,.565,.645])+m*vec([.39,.535,.205]))
            if filename.startswith('Bark_'):
                c[:]=c*[.85,.84,.96]+[.044,.029,.053]
        alpha=not filename.startswith(('Rocks','Mushrooms','Bark_'))
        size=1024 if key in ('canopy','dawnTree','fir') and 'Normal.png' not in filename else 512
        tex(j,d,i,path,paintleaf,size,alpha)
    for m in j['materials']:
        if 'normalTexture'in m:m['normalTexture']['scale']=.55
    save(OUT/f'props/{key}.glb',j,compact(j,d))
# Art-direct Poly Haven albedos to the midday palette. Preserve microrelief.
for name,src,base,contrast,strength in [('grass','grass_ground',[.48,.685,.31],.48,.34),('rock','rock_face_03',[.599,.63,.677],.75,.67),('sand','sand_01',[.93,.826,.625],.6,.42),('dirt','dirt_floor',[.812,.631,.428],.61,.43)]:
    def albedo(a,x,y):
        c=a[:,:,:3];v=c.mean(2,keepdims=True);delta=v-v.mean()
        c[:]=vec(base)+delta*contrast+.17*(c-c.mean((0,1)))
    def normal(a,x,y):
        c=a[:,:,:3]*2-1;c[:,:,:2]*=strength
        c/=np.maximum(.001,np.linalg.norm(c,axis=2,keepdims=True));a[:,:,:3]=.5+.5*c
    for suffix,channel,brush in [('diff','albedo',albedo),('nor_gl','normal',normal)]:
        (OUT/f'textures/{name}_{channel}.jpg').write_bytes(paint(T/f'{src}_{suffix}.jpg',brush,1024,False))
