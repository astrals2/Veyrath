"""Recorte da Universal Animation Library CC0 sem manequim nem root motion."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
folder=T/'universal-animation-library'
j,d=load(next(folder.rglob('UAL1_Standard.glb')))
ref,rm=load(next(folder.rglob('UAL1_Standard_RM.glb')))
names='Idle_Loop Walk_Loop Jog_Fwd_Loop Sprint_Loop Jump_Start Jump_Loop Jump_Land Roll Swim_Fwd_Loop Swim_Idle_Loop'.split()
for a in ref['animations']:
    if a['name'] not in names:continue
    for c in a['channels']:
        if c['target']==dict(node=64,path='translation'):
            sampler=a['samplers'][c['sampler']]
            q=arr(ref,rm,sampler['output']);time=arr(ref,rm,sampler['input']).ravel()
            print(a['name'],round(float(time[-1]-time[0]),4),round(float(np.linalg.norm(q[-1]-q[0])),4))
j['animations']=[a for a in j['animations'] if a['name'] in names]
for k in ['skins','meshes','materials']:j.pop(k)
j['nodes'][65]=dict(name='UAL');j['nodes'][66]['children']=[64]
orig=j['accessors'];j['accessors']=[];used={}
for a in j['animations']:
    old=a['samplers'];a['samplers']=[];ch=a['channels'];a['channels']=[]
    for c in ch:
        t=c['target'];i=t['node']
        if not (i in (0,1,22,23,24,25,46,47,48,49,50,51,52,54,55,56,57,59,60,61,62,63,64)and(t['path']=='rotation'or(i==63 and t['path']=='translation'))):continue
        s=old[c['sampler']]
        for k in ['input','output']:
            ix=s[k]
            if ix not in used:used[ix]=len(j['accessors']);j['accessors'].append(orig[ix])
            s[k]=used[ix]
        if t['path']=='translation' and a['name'].startswith('Swim'):
            # UAL uses the water surface as its origin. The controller already subtracts swimDepth.
            q=arr(j,d,s['output']).copy();q[:,2]+=.936
            s['output']=acc(j,d,q)
        c['sampler']=len(a['samplers']);a['channels'].append(c);a['samplers'].append(s)
save(OUT/'anims/iara.glb',j,compact(j,d))
