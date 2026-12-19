"""Assentar as falanges em repouso depois de iara.py, sem trocar o rig VRM."""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from atelier import OUT,load,arr,limits,save,np
from math import radians,cos,sin

def relax():
    path=OUT/'characters/iara.vrm'
    j,d=load(path)
    if j['asset'].get('extras',{}).get('luvas'):return
    human=j['extensions']['VRMC_vrm']['humanoid']['humanBones']
    skin=j['skins'][1]
    bind=arr(j,d,skin['inverseBindMatrices'])
    a=next(p['attributes'] for p in j['meshes'][1]['primitives'] if p['material']==28)
    pos,norm,joints,weights=[arr(j,d,a[key]) for key in ('POSITION','NORMAL','JOINTS_0','WEIGHTS_0')]
    dv=np.zeros_like(pos);dn=np.zeros_like(norm)
    # Flexão progressiva do indicador ao mínimo, mantendo a articulação
    # da base livre para a pegada fechada da espada. Eixos locais intactos.
    changes={}
    for side,sign in [('left',-1),('right',1)]:
        for f,finger in enumerate(('Index','Middle','Ring','Little')):
            delta=np.zeros(3)
            for segment,angle in zip(('Proximal','Intermediate','Distal'),(5+f,16+2*f,22+3*f)):
                bone=human[side+finger+segment]['node']
                ix=skin['joints'].index(bone)
                center=-bind[ix,12:15]
                theta=radians(sign*angle)
                rot=np.array([[cos(theta),-sin(theta),0],[sin(theta),cos(theta),0],[0,0,1]])
                w=np.sum((joints==ix)*weights,axis=1)
                mask=w>0
                dv[mask]+=((pos[mask]-center)@(rot-np.eye(3)).T+delta)*w[mask,None]
                dn[mask]+=(norm[mask]@(rot-np.eye(3)).T)*w[mask,None]
                changes[bone]=delta
                child=j['nodes'][j['nodes'][bone]['children'][0]]
                offset=np.array(child['translation'])
                child['translation']=(rot@offset).tolist()
                delta=delta+rot@offset-offset
    pos+=dv
    ids=np.any(dn!=0,axis=1)
    norm[ids]+=dn[ids]
    norm[ids]/=np.linalg.norm(norm[ids],axis=1,keepdims=True)
    limits(j['accessors'][a['POSITION']],pos)
    done=set()
    for s in j['skins']:
        key=s['inverseBindMatrices']
        if key in done:continue
        done.add(key)
        ib=arr(j,d,key)
        for ix,bone in enumerate(s['joints']):
            if bone in changes:ib[ix,12:15]-=changes[bone]
    j['asset'].setdefault('extras',{})['luvas']=1
    save(path,j,d)

if __name__=='__main__':relax()
