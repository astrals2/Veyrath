"""Refaz só as animações de inimigos, chefes e habitantes, sem tocar em malha, material ou esqueleto dos GLB publicados.
python design/blender/clipes.py [bestiario] [povo] [nome...]   (Python com o pacote bpy)"""
import bpy
import sys,json,copy,tempfile
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
import vigilia
from vigilia import *
from atelier import load,arr,limits
from feras import *
from sentinelas import *
from dragoes import dragon,dragon_pose,ELDER,YOUNG,CLIPS,ROLES
from golpes import human_pose,wolf_pose,slime_moves,clips as takes,roles,PASSO
TMP=Path(tempfile.mkdtemp());vigilia.OUT=TMP
def transplanta(novo,alvo):
    """Animações de `novo` no lugar das de `alvo`; os esqueletos têm de ser iguais."""
    a,da=load(novo);b,db=load(alvo);ia={n['name']:i for i,n in enumerate(b['nodes'])}
    for n in a['nodes'][1:]:
        assert max(abs(x-y) for x,y in zip(n['translation'],b['nodes'][ia[n['name']]].get('translation',[0,0,0])))<2e-3,(alvo.name,n['name'])
    # guarda as malhas, joga fora os dados das animações antigas
    j={k:v for k,v in copy.deepcopy(b).items() if k not in('accessors','bufferViews','animations','buffers')};j.update(accessors=[],bufferViews=[],animations=[]);d=bytearray();feitos={}
    def leva(i):
        if i not in feitos:
            o=b['accessors'][i];feitos[i]=acc(j,d,arr(b,db,i),o['type'],o['componentType']) if o['componentType']!=5121 else None
            assert feitos[i] is not None;j['accessors'][feitos[i]].update({k:v for k,v in o.items() if k in('min','max','normalized')})
        return feitos[i]
    imgs=j.get('images',[])
    for im in imgs:
        if 'bufferView' in im:
            v=b['bufferViews'][im['bufferView']];o=v.get('byteOffset',0);im['bufferView']=vigilia_block(j,d,bytes(db[o:o+v['byteLength']]))
    for m in j['meshes']:
        for p in m['primitives']:
            p['attributes']={k:leva(i) for k,i in p['attributes'].items()}
            if 'indices' in p:p['indices']=leva(p['indices'])
            for t in p.get('targets',[]):t.update({k:leva(i) for k,i in t.items()})
    for s in j.get('skins',[]):s['inverseBindMatrices']=leva(s['inverseBindMatrices'])
    for an in a['animations']:
        n=dict(name=an['name'],channels=[],samplers=[]);tempos={};j['animations'].append(n)
        for c in an['channels']:
            s=an['samplers'][c['sampler']]
            if s['input'] not in tempos:
                x=arr(a,da,s['input']);tempos[s['input']]=acc(j,d,x,'SCALAR');limits(j['accessors'][tempos[s['input']]],x)
            n['channels'].append(dict(sampler=len(n['samplers']),target=dict(node=ia[a['nodes'][c['target']['node']]['name']],path=c['target']['path'])))
            n['samplers'].append(dict(input=tempos[s['input']],output=acc(j,d,arr(a,da,s['output']),a['accessors'][s['output']]['type']),interpolation='LINEAR'))
    save(alvo,j,d)
from atelier import block as vigilia_block
REAL=Path(__file__).resolve().parents[1]
def grava(secao,mudancas):
    f=REAL/'game'/(secao+'.json');doc=json.loads(f.read_text('utf8'))
    for k,campos in mudancas.items():
        for c,v in campos.items():
            if isinstance(v,dict) and isinstance(doc[secao][k].get(c),dict):doc[secao][k][c].update(v)
            else:doc[secao][k][c]=v
    f.write_text(json.dumps(doc,ensure_ascii=False,indent=2)+'\n','utf8')
args=sys.argv[1:];so=[a for a in args if a not in('bestiario','povo')]
if 'bestiario' in args:
    mud={}
    for name,height,step in [('slime_green',.69,.81),('slime_blue',.83,.69),('slime_red',1.01,.62),('wolf',1.18,.62),('goblin',1.36,.72),('goblin_archer',1.34,.71),('goblin_armored',1.57,.86),('skeleton',1.75,.81),('golem',2.91,1.14),('goblin_chief',2.21,.84),('dragon_young',2.9,.86),('dragon',5.3,1.16)]:
        if so and name not in so:continue
        m=Model(name);clips=takes(name,step)
        if name.startswith('slime'):slime(m,['slime_green','slime_blue','slime_red'].index(name));pose=slime_moves
        elif name=='wolf':beast(m,False,False);pose=wolf_pose
        elif name.startswith('dragon'):dragon(m,ELDER if name=='dragon' else YOUNG);pose=dragon_pose;clips=CLIPS
        else:sentinel(m);pose=human_pose
        m.export('enemies',height,clips,pose);transplanta(TMP/'enemies'/(name+'.glb'),REAL/'assets/enemies'/(name+'.glb'))
        mud[name]=dict(animations=dict(ROLES) if name.startswith('dragon') else roles(clips))
        # m/s em que o pé apoiado fica parado no chão
        k=height/max(y for v,*_ in m.groups.values() for x,y,z in v)
        g=PASSO.get(name) or (((.2,.64),(.44,.3)) if name=='wolf' else ((.42,.66),(.74,.36)) if name.startswith('dragon') else None)
        if g:
            ai=mud[name]['ai']={c:round(2*a[0]*k/(a[1]*clips[r]),2) for c,r,a in (('stride','Move',g[0]),('runStride','Run',g[1]))}
            ai['runFrom']=round((ai['stride']*ai['runStride'])**.5,2) # troca de passo no meio das duas velocidades
    grava('enemies',mud)
if 'povo' in args:
    from romaria import people,person
    from oficios import body
    from barqueiro import pilot
    def faz(n):
        if so and n not in so:return
        transplanta(TMP/'npcs'/(n+'.glb'),REAL/'assets/npcs'/(n+'.glb'))
    for key,(name,line,height,*style) in list(people.items()):
        n=key.split('/')[1]
        if so and n not in so:continue
        m=Model(n);person(m,*style);body(m,height);faz(n)
    if not so or 'barqueiro' in so:pilot(model_only=True);faz('barqueiro')
