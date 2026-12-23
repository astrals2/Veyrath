"""Jade Sword, Ole Gunnar Isager (CC BY 4.0). Executar com Blender 5.3 em background.
O referencial do FBX inclinado é descartado. O zero da espada é a guarda.
"""
import sys
from pathlib import Path
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from atelier import *
import bmesh
source=Path.home()/'Downloads/refs/jade_sword.glb'
dest=OUT/'weapons/montante.glb'
def sword():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    j,d=load(source)
    j['asset'].update(generator='Atelier / Montante • Blender',copyright='Jade Sword © Ole Gunnar Isager CC BY 4.0 • proporções, mapas e bainha adaptados por GameNew')
    j['nodes']=[dict(name='Jade',mesh=0),dict(name='Fecho',mesh=1)]
    j['scene']=0;j['scenes']=[dict(nodes=[0,1])]
    j['meshes'][0]['name']='Jade'
    j['materials'][0]['pbrMetallicRoughness']['baseColorFactor']=[.26,.79,.57,1]
    # Cabo de 29 cm revestido + pomo. A seção oval cabe dentro da luva fechada.
    a=j['meshes'][0]['primitives'][0]['attributes']
    v=arr(j,d,a['POSITION'])
    x,y,z=v.copy().T
    k=np.interp(y,[30,33,34,45.6,47],[.017,.014,.0100,.0100,.015])
    width=np.interp(y,[30,33],[1.34,1])
    v[:,0]=np.interp(y,[-48.037365,31.5,33.6,45.6,50.16519],[1.584,0,-.038,-.318,-.395])
    v[:,1]=x*k*width;v[:,2]=z*k
    limits(j['accessors'][0],v)
    for key in ('NORMAL','TANGENT'):
        n=arr(j,d,a[key])
        n[:,:2]=n[:,[1,0]]*[-1,1]
        slope=np.select([y<31.5,y<33.6,y<45.6],[1.584/79.537365,.018095,.023333],default=.01687)
        n[:,1]*=1/width if key=='NORMAL' else width
        n[:,0]*=k/slope if key=='NORMAL' else slope/k
        n[:,:3]/=np.linalg.norm(n[:,:3],axis=1)[:,None]
    del v,x,y,z,n
    # Reduzir inclusive os mapas de dados sem aplicar curva sRGB à normal nem ao ORM.
    for i,pic in enumerate(j['images']):
        view=j['bufferViews'][pic['bufferView']];o=view.get('byteOffset',0)
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as temp:
            src=Path(temp)/'fonte.png';src.write_bytes(d[o:o+view['byteLength']])
            im=bpy.data.images.load(str(src),check_existing=False)
            im.colorspace_settings.name='Non-Color'
            im.alpha_mode='CHANNEL_PACKED'
            im.scale(2048,2048)
            im.file_format='JPEG';im.filepath_raw=str(src.with_suffix('.jpg'))
            im.save(quality=92)
            data=Path(im.filepath_raw).read_bytes()
            pic.update(mimeType='image/jpeg',bufferView=block(j,d,data))
            bpy.data.images.remove(im)
    return j,compact(j,d)

def bevel(j,d):
    # Duas nervuras polidas. Medir a silhueta real a cada seção para incluir a ponta.
    mesh=j['meshes'][0]['primitives']
    a=mesh[0]
    v=arr(j,d,a['attributes']['POSITION']).copy()
    tri=v[arr(j,d,a['indices']).ravel()]
    ends=np.roll(tri.reshape(-1,3,3),-1,axis=1).reshape(-1,3)
    rings=[[],[]]
    for x in np.linspace(.093,1.583,144):
        mask=(tri[:,0]<=x)&(ends[:,0]>x)
        p=tri[mask];delta=ends[mask]-p
        cut=p+delta*((x-p[:,:1])/delta[:,:1])
        for sign,row in zip([1,-1],rings):
            point=cut[np.argmax(sign*cut[:,1])]
            # O brilho deve sobreviver à câmera a quatro metros nos dois biséis.
            radius=min(.009,.0006+abs(point[1])*.15,(x-.09)*.16)
            row.append([(x,point[1]+radius*cos(i*pi/3),point[2]+radius*sin(i*pi/3)) for i in range(6)])
    j['materials'].append(dict(name='Fio de jade',pbrMetallicRoughness=dict(baseColorFactor=rgb('a3fbd8')+[1])))
    vs=[];fs=[];ns=[]
    for ringside in rings:
        pts,faces=loft(ringside)
        me=bpy.data.meshes.new('Fio');me.from_pydata(pts,[],faces);me.update()
        bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
        me.calc_loop_triangles()
        fs.extend(len(vs)+i for t in me.loop_triangles for i in t.vertices)
        vs.extend(v.co[:] for v in me.vertices);ns.extend(v.normal[:] for v in me.vertices)
        bpy.data.meshes.remove(me)
    mesh.append(dict(attributes=dict(POSITION=acc(j,d,vs),NORMAL=acc(j,d,ns)),indices=acc(j,d,fs,'SCALAR',5123),material=len(j['materials'])-1))

def travel(j,d):
    # A energia do fio se recolhe no berço. Punho, pomo e encaixe permanecem rígidos.
    jade=j['meshes'][0]
    jade.update(weights=[0],extras=dict(targetNames=['Repouso']))
    for p in jade['primitives']:
        v=arr(j,d,p['attributes']['POSITION']).copy()
        shrink=np.zeros_like(v)
        shrink[:,0]=-.16*np.maximum(v[:,0],0)
        shrink[:,1]=-.493*v[:,1]*np.clip((v[:,0]+.045)/.06,0,1)
        p['targets']=[dict(POSITION=acc(j,d,shrink))]

def cradle(j,d):
    # Dorso em laca, canal raso com o lado -Y inteiramente livre para o saque lateral.
    # Corte das travessas acompanha a curva do ricasso. As três sapatas são magnéticas.
    prims=[];j['meshes'].append(dict(name='Berço de maré',primitives=prims))
    pieces={k:([],[]) for k in ('laca','ouro','nefrita','seda')}
    def piece(mat,verts,faces):
        v,f=pieces[mat];n=len(v);v.extend(verts);f.extend([tuple(n+i for i in row)for row in faces])
    def rail(mat,stations):
        rings=[]
        for x,y,z,ry,rz in stations:
            rings.append([(x,y+ry*u,z+rz*v) for u,v in [(1,.55),(.8,1),(-.8,1),(-1,.55),(-1,-.55),(-.8,-1),(.8,-1),(1,-.55)]])
        piece(mat,*loft(rings))
    def stud(x,y,z,r,mat):
        piece(mat,*loft([[(x+1.5*s*r*cos(a),y+s*r*sin(a),z+t*r) for a in np.arange(8)*pi/4] for s,t in [(.66,.35),(1,0),(.88,-.4),(.33,-.83)]]))
    def band(mat,pts,rad):
        piece(mat,*pathmesh(pts,rad,n=8,axis=(0,0,1)))
    rail('laca',[(x,y,z,r,h)for x,y,z,r,h in [
        (.058,.033,.031,.026,.004),(.102,.023,.028,.075,.011),(.175,.006,.026,.088,.011),
        (.226,.016,.023,.074,.01),(.31,.029,.021,.051,.009),(.465,.038,.021,.044,.009),
        (.55,.02,.022,.066,.01),(.635,.02,.022,.066,.01),(.69,.037,.021,.044,.008),
        (.817,.046,.02,.035,.007),(.914,.06,.02,.011,.003)]])
    def rim(stations,mat='ouro'):
        rail(mat,[(x,max(y+.016,.101),z,r,h) for x,y,z,r,h in stations])
    rim([(.065,.065,.025,.004,.003),(.105,.109,.021,.011,.008),(.148,.11,.006,.011,.021),
         (.215,.095,.002,.009,.021),(.30,.087,.001,.008,.016),(.57,.087,.001,.007,.016),
         (.695,.087,.004,.007,.014),(.82,.086,.011,.006,.009),(.925,.064,.02,.002,.002)])
    rim([(.1,.108,-.003,.002,.003),(.15,.111,-.016,.007,.007),(.221,.094,-.018,.005,.006),
         (.31,.087,-.014,.004,.005),(.74,.086,-.01,.004,.004),(.82,.086,.004,.001,.001)],'nefrita')
    for x,w in [(.15,.089),(.346,.053),(.592,.069)]:
        for s in (-1,1):
            t=x+s*.024
            band('ouro',[(t,.078,.03),(t,.027,.033),(t,-w+.021,.032),(x,-w+.008,.025)],[.004,.005,.005,.002])
        rail('seda',[(x+a,.018,.027,r,.006) for a,r in [(-.023,w*.65),(-.014,w),(0,w+.006),(.014,w),(.023,w*.65)]])
        stud(x,.117,-.015,.018,'ouro');stud(x,.117,-.027,.011,'nefrita')
        stud(x,-w+.012,.021,.015,'ouro')
    for y in (.066,.044):
        band('ouro',[(.17,.035,.014),(.29,y,.012),(.447,y,.012),(.59,y-.015,.012),(.725,y,.012),(.882,.06,.015)],[.001,.003,.0025,.004,.003,.001])
    for x in (.205,.438,.714):
        stud(x,.04,.029,.02,'ouro');stud(x,.04,.022,.013,'nefrita')
    # Dois reforços de couro no lado do corpo, até o forro da jaqueta.
    for x,y in [(.178,.011),(.36,.024)]:
        rail('laca',[(x+a,y,z,r,h) for a,z,r,h in [(-.058,.034,.016,.004),(-.038,.049,.043,.024),(.025,.051,.046,.025),(.056,.032,.023,.005)]])
    for (mat,(verts,faces)),color in zip(pieces.items(),['15263b','e6b660','32d9b6','743549']):
        # Normais facetadas nos filetes, com as arestas da seção chanfrada preservadas.
        # Canal mais largo, sapatas prolongadas sob o fio e folga para a saída lateral.
        verts=[(x*1.069,y*.768,z+(.021 if z>.004 else 0)) for x,y,z in verts]
        me=bpy.data.meshes.new(mat);me.from_pydata(verts,[],faces);me.update()
        bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
        me.calc_loop_triangles()
        ids=[k for t in me.loop_triangles for k in t.vertices]
        vs=[me.vertices[i].co[:] for i in ids];ns=[t.normal[:] for t in me.loop_triangles for _ in range(3)]
        j['materials'].append(dict(name=mat,pbrMetallicRoughness=dict(baseColorFactor=rgb(color)+[1],metallicFactor=.62 if mat=='ouro' else .1,roughnessFactor=.32)))
        prims.append(dict(attributes=dict(POSITION=acc(j,d,vs),NORMAL=acc(j,d,ns)),indices=acc(j,d,range(len(ids)),'SCALAR',5123),material=len(j['materials'])-1))
        bpy.data.meshes.remove(me)
if __name__=='__main__':
    j,d=sword();bevel(j,d);travel(j,d);cradle(j,d);save(dest,j,d)
