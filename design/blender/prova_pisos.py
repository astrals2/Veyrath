"""Corte horizontal para revisar juntas, soleiras e pátios no Blender."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='BLENDER_WORKBENCH'
s.display.shading.light='FLAT';s.display.shading.color_type='VERTEX'
s.display.shading.show_cavity=True;s.display.shading.cavity_type='WORLD'
s.display.shading.background_type='WORLD';s.world=bpy.data.worlds.new('Fundo');s.world.color=(.04,.062,.09)
s.view_settings.view_transform='Standard'
s.render.resolution_x=1800;s.render.resolution_y=900;s.render.resolution_percentage=100
bpy.ops.object.camera_add(location=(0,0,60))
cam=bpy.context.object;s.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=320
for i,(key,size,z) in enumerate([('castelo',80,0),('vila',70,3),('farol',23,1),('mina',63,-11),('orbe',47,2),('bando',48,0),('arena',57,0),('flor',47,0)]):
    j,d=load(OUT/'structures'/(key+'.glb'))
    for node in j['nodes']:
        if node['name'].startswith('COL_'):continue
        p=j['meshes'][node['mesh']]['primitives'][0]
        xyz=arr(j,d,p['attributes']['POSITION'])
        faces=arr(j,d,p['indices']).reshape(-1,3)
        faces=faces[xyz[faces,1].max(axis=1)<.74]
        if len(faces)==0:continue
        v=xyz[:,[0,2,1]]*[1,-1,1]+[0,z,0]
        me=bpy.data.meshes.new(key);me.from_pydata(v.tolist(),[],faces.tolist());me.update()
        col=me.color_attributes.new(name='Cor',type='FLOAT_COLOR',domain='POINT')
        rgba=np.ones((len(v),4),'f');rgba[:,:3]=arr(j,d,p['attributes']['COLOR_0'])
        col.data.foreach_set('color',rgba.ravel())
        ob=bpy.data.objects.new(key,me);s.collection.objects.link(ob)
        ob.scale=(76/size,)*3;ob.location=((i%4-1.5)*80,(.5-i//4)*80,0)
s.render.filepath=str(OUT.parent/'notes/provas/v5-pisos.png')
bpy.ops.render.render(write_still=True)
