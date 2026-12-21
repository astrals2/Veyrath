"""Pranchas de controle. Blender --background --python design/blender/prova_vertente.py -- estudo climb climbSide saltos borda topo"""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).parent))
import prova_brisa as studio
from vertente import *
sc=studio.sc
cam=studio.cam
dest=Path(__file__).parent/'provas_vertente'
dest.mkdir(exist_ok=True)
duration={n:d for n,d,_ in takes}
raw=readclip(4)
original=studio.get
def read(name,t):
    if name=='antes':return original('climb',t*.8)
    q,p=raw(name,t*duration[name])
    if name not in ('climb','climbIdle'):
        for s,l in sides:q[l+'UpperArm']=Z(-s*hero['model']['armOut'])@q[l+'UpperArm']
    return q,p
studio.get=read
sc.cycles.samples=2
sc.cycles.max_bounces=2
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.39,.48,.52,1)
sc.render.threads_mode='FIXED';sc.render.threads=6
def sheet(tag,frames,angles=(180,90,135),width=1.34,height=2.04,px=218):
    if tag not in sys.argv:return
    cols=len(frames)
    cam.data.ortho_scale=max(cols*width,len(angles)*height)
    sc.render.resolution_x=cols*px;sc.render.resolution_y=round(len(angles)*height/width*px)
    objects=[];meshes=[]
    for k,(name,t) in enumerate(frames):
        studio.dress(name,t)
        dg=bpy.context.evaluated_depsgraph_get()
        mesh=[(bpy.data.meshes.new_from_object(part.evaluated_get(dg)),part.matrix_world.copy()) for part in studio.body]
        meshes.extend(m for m,a in mesh)
        o=travel('mantle',t) if name=='mantle' else V()
        mid=V((0,0,.92))
        if name=='mantle':mid.z-=.29*sin(pi*t)**2
        for i,angle in enumerate(angles):
            M=Matrix.Rotation(radians(8 if angle==135 else 0),4,'X')@Matrix.Rotation(radians(angle),4,'Z')
            delta=V(((k-(cols-1)/2)*width,0,((len(angles)-1)*.5-i)*height))-M@mid
            for me,matrix in mesh:
                ob=bpy.data.objects.new('Iara',me);sc.collection.objects.link(ob);objects.append(ob)
                ob.matrix_world=Matrix.Translation(delta)@M@matrix
            if angle==90:
                # Traço do perfil da rocha, incluindo a borda.
                for loc,scale in [((wall-o.z,0,.34-o.y),(.003,.003,.66)),
                                  ((wall-o.z+.39,0,1-o.y),(.39,.003,.003))] if name=='mantle' else [((wall,0,.92),(.003,.003,.94))]:
                    bpy.ops.mesh.primitive_cube_add(size=2,location=delta+V(loc))
                    ob=bpy.context.object;ob.scale=scale;objects.append(ob)
    sc.render.filepath=str(dest/(tag+'.png'));bpy.ops.render.render(write_still=True)
    for ob in objects:bpy.data.objects.remove(ob,do_unlink=True)
    for me in meshes:bpy.data.meshes.remove(me)
def row(n,ts):return [(n,t) for t in ts]
sheet('estudo',[('antes',.25),('climbIdle',0),('climb',.25),('climb',.48),('climbSide',.42),('climbGrab',.57),('mantle',.4),('mantle',.61)],px=164)
for name in ('climb','climbSide'):sheet(name,row(name,[0,.1,.2,.3,.4,.5,.6,.7,.8,.9]))
sheet('saltos',row('climbGrab',[0,.18,.41,.61,.82,1])+row('climbJump',[.16,.33,.52,.71,.86,1]),px=176)
sheet('borda',row('mantle',[0,.09,.16,.24,.30,.36,.415,.47]),width=1.6)
sheet('topo',row('mantle',[.515,.56,.62,.68,.735,.8,.88,1]),width=1.6)
sheet('pausa',row('climbIdle',[0,.25,.5,.75,1]))

