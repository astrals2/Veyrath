"""Blender 5.3 --background --python design/blender/cortejo.py -- bestiario povo"""
import bpy  # must come first: outside Blender (pip install bpy) it is what provides mathutils
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
from vigilia import *
from feras import *
from sentinelas import *
from dragoes import dragon,dragon_pose,ELDER,YOUNG,CLIPS,ROLES
def publish(section,data):
    # only the fields that come from the model change: moves, ai, phases and routines are written by hand
    path=OUT.parent/'game'/(section+'.json');doc=json.loads(path.read_text(encoding='utf8')) if path.exists() else {}
    old=doc.setdefault(section,{})
    for key,fields in data.items():old.setdefault(key,{}).update(fields)
    path.write_text(json.dumps(doc,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
if 'bestiario' in sys.argv:
    enemies={}
    for name,height,radius,windup,step in [
        ('slime_green',.69,.45,.6,.81),('slime_blue',.83,.49,.6,.69),('slime_red',1.01,.55,.6,.62),('wolf',1.18,.5,.6,.62),
        ('goblin',1.36,.45,.6,.72),('goblin_archer',1.34,.45,.9,.71),('goblin_armored',1.57,.55,.6,.86),('skeleton',1.75,.45,.6,.81),
        ('golem',2.91,1.1,1.2,1.14),('goblin_chief',2.21,.8,.6,.84),('dragon_young',2.9,1.3,1,.86),('dragon',5.3,2.4,1.3,1.16)]:
        m=Model(name);clips=dict(Idle=step*3.5,Move=step,Run=step*.694,Attack=windup,Hit=.24,Death=.85)
        if name.startswith('slime'):
            slime(m,len(enemies));pose=slime_pose
        elif name=='wolf':
            beast(m,False,False);pose=beast_pose
        elif name.startswith('dragon'):
            dragon(m,ELDER if name=='dragon' else YOUNG);pose=dragon_pose;clips=CLIPS
        else:sentinel(m);pose=sent_pose
        enemies[name]=dict(**m.export('enemies',height,clips,pose),radius=radius)
    for name in ('dragon','dragon_young'):enemies[name]['animations']=dict(ROLES)
    publish('enemies',enemies)
if 'povo' in sys.argv:
    from romaria import people,person,idle
    npcs={}
    for key,(name,line,height,*style) in people.items():
        model=Model(key.split('/')[1]);person(model,*style)
        npcs[key]=dict(name=name,greeting=line,**model.export('npcs',height,dict(Idle=4.2+.19*(len(npcs)%8)),idle))
    if 'retratos' in sys.argv:
        from barqueiro import pilot
        pilot(model_only=True)
    else:publish('npcs',npcs)
