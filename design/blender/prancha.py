"""Prancha de inspeção dos GLBs do atlas em Blender, sem colisores nem terreno procedural."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
scene=bpy.context.scene
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='BLENDER_WORKBENCH'
s=scene.display.shading
s.light='STUDIO';s.color_type='VERTEX';s.show_cavity=True;s.cavity_type='WORLD';s.show_shadows=True
s.background_type='WORLD';scene.world=bpy.data.worlds.new('Estúdio');scene.world.color=(.118,.19,.235)
scene.view_settings.view_transform='Standard'
scene.display.render_aa='FXAA'
scene.render.resolution_x=2048;scene.render.resolution_y=1920;scene.render.resolution_percentage=100
def board(name):
    j,d=load(OUT/'structures'/(name+'.glb'))
    for node in j['nodes']:
        if node['name'].startswith('COL_'):continue
        p=j['meshes'][node['mesh']]['primitives'][0]
        xyz=arr(j,d,p['attributes']['POSITION'])+node.get('translation',[0,0,0])
        verts=xyz[:,[0,2,1]]*[1,-1,1]
        f=arr(j,d,p['indices']).reshape(-1,3)
        me=bpy.data.meshes.new(name);me.from_pydata(verts.tolist(),[],f.tolist());me.update()
        col=me.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
        rgba=np.ones((len(verts),4),'f');rgba[:,:3]=arr(j,d,p['attributes']['COLOR_0'])
        col.data.foreach_set('color',rgba.ravel())
        ob=bpy.data.objects.new(name,me);scene.collection.objects.link(ob)
        yield ob
cam=bpy.data.cameras.new('Ortográfica');o=bpy.data.objects.new('Câmera',cam);scene.collection.objects.link(o);scene.camera=o
cam.type='ORTHO';cam.ortho_scale=200;cam.clip_end=600
v=Vector((.38,-1,.62)).normalized();o.location=v*250;o.rotation_euler=(-v).to_track_quat('-Z','Y').to_euler()
R=o.rotation_euler.to_matrix()
for i,name in enumerate('vila castelo templo cume mae vigias farol ponte bando mina cais flor arena moinho orbe arco'.split()):
    objects=list(board(name))
    P=np.array([R.transposed()@Vector(c) for ob in objects for c in ob.bound_box])
    center=(P.min(0)+P.max(0))*.5;size=np.ptp(P,axis=0)
    k=min(46/size[0],43/size[1])
    for ob in objects:
        ob.scale=(k,k,k);ob.location=R@Vector(((i%4-1.5)*50-k*center[0],(1.5-i//4)*46.875-k*center[1],-k*center[2]))
scene.render.filepath=str(OUT.parent/'notes/provas/atlas.png')
bpy.ops.render.render(write_still=True)

