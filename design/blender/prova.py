"""Prancha de conferência local da silhueta no Blender."""
import sys,bpy,math,shutil
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import T,OUT
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
shutil.copy(OUT/'characters/iara.vrm',T/'prova.glb')
bpy.ops.import_scene.gltf(filepath=str(T/'prova.glb'))
root=bpy.data.objects.new('Pose',None);s.collection.objects.link(root)
for o in list(s.objects):
    if o!=root and not o.parent:o.parent=root
s.render.engine='CYCLES';s.cycles.samples=3;s.cycles.use_denoising=False
s.render.resolution_x=620;s.render.resolution_y=850;s.render.resolution_percentage=100
s.view_settings.view_transform='Standard'
s.world=bpy.data.worlds.new('Linho');s.world.color=(.35,.47,.58)
bpy.ops.object.camera_add(location=(0,-4,.905))
cam=bpy.context.object;cam.rotation_euler=(math.pi/2,0,0);cam.data.type='ORTHO';cam.data.ortho_scale=1.91;s.camera=cam
bpy.ops.object.light_add(type='SUN',location=(1,-2,4));sun=bpy.context.object;sun.data.energy=2;sun.rotation_euler=(.7,.3,-.6)
for a in (0,155):
    root.rotation_euler.z=math.radians(a)
    s.render.filepath=str(T/('prova%d.png'%a));bpy.ops.render.render(write_still=True)
