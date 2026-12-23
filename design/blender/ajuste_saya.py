# Substituído por montante.py. Arquivo histórico.
"""Ajuste de comprimento e talabarte. Executar depois de espada.py.
Preserva o rig e o restante do arquivo VRM, inclusive as texturas autorais.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from atelier import *

def fit_sword():
    path=OUT/'weapons/nichirin.glb'
    j,d=load(path)
    if j['asset'].get('extras',{}).get('ajusteIara'):return
    # Encurtar a lâmina e a saya pelo mesmo fator, preservando o perfil
    # transversal e a tangente do dorso. A guarda e o colar ficam intactos.
    seen=set()
    for mesh in j['meshes']:
        for prim in mesh['primitives']:
            a=prim['attributes']
            if a['POSITION'] in seen:continue
            seen.add(a['POSITION'])
            v=arr(j,d,a['POSITION'])
            n=arr(j,d,a['NORMAL'])
            s=np.maximum(0,v[:,0]+.228)
            u=np.minimum(0,v[:,0]+.266)
            v[:,0]-=.25*s+.16*u
            v[:,1]-=.25*(s*s/15.8+.003*s)
            n[:,0]=(n[:,0]+.25*(s>0)*(s/7.9+.003)*n[:,1]) / np.where(s>0,.75,np.where(u<0,.84,1))
            n[:]/=np.maximum(1e-8,np.linalg.norm(n,axis=1)[:,None])
            limits(j['accessors'][a['POSITION']],v)
    j['asset'].setdefault('extras',{})['ajusteIara']=1
    save(path,j,d)

def suspension(hips,add,gold,hide,suede):
    def cord(mat,points,r,b,axis):
        add(mat,pathmesh(points,[r]*len(points),n=6,axis=axis),b)
    socket=json.loads((OUT.parent/'character/weapon.json').read_text(encoding='utf8'))['sheath']
    mouth=hips+vec(socket['position'])
    direction=vec(socket['direction']);direction/=np.linalg.norm(direction)
    cross=np.cross(direction,socket['up']);cross/=np.linalg.norm(cross)
    vertical=np.cross(cross,direction)
    for sign in (-1,1):
        anchor=vec([.121,1.119,.036+sign*.064])
        end=mouth+direction*(.094-.018*sign)-cross*.014
        spine=[anchor*(1-u)+end*u+vec([0,-.017*sin(pi*u),0])for u in np.linspace(0,1,12)]
        add(hide,pathmesh(spine,[.014]*12,[.0045]*12,8,(0,1,0)),3)
        for side in (-1,1):
            cord(suede,[pt+vec([0,.011*side,.003])for pt in spine],.00165,3,(0,1,0))
        add(gold,loft([oval(anchor[0]+.008,anchor[1]+.008*sin(a),anchor[2],.006*cos(a),.008*cos(a),8) for a in np.linspace(-1.54,1.54,9)]),3)
    for dist,m,r in [(.083,gold,.0027),(.093,hide,.007),(.103,gold,.0027)]:
        cord(m,[mouth+direction*dist+cross*.021*cos(a)+vertical*.031*sin(a) for a in np.linspace(0,2*pi,25)],r,3,direction)

def fit_belt():
    from gesto import rest
    path=OUT/'characters/iara.vrm'
    j,d=load(path)
    geo={}
    def add(mat,shape,bind):
        verts,faces=shape
        v,f=geo.setdefault(mat,([],[]))
        base=len(v)
        v.extend(verts)
        f.extend([[i+base for i in face] for face in faces])
    suspension(vec(rest['hips']),add,22,25,26)
    for material,(verts,faces) in geo.items():
        prim=next(p for p in j['meshes'][-1]['primitives'] if p['material']==material)
        a=prim['attributes']
        v=arr(j,d,a['POSITION'])
        base=len(v)-len(verts)
        assert np.array_equal(arr(j,d,prim['indices']).ravel()[-3*len(faces):],np.ravel(faces)+base)
        v[base:]=verts
        limits(j['accessors'][a['POSITION']],v)
        arr(j,d,a['NORMAL'])[base:]=norms(verts,faces)
    save(path,j,d)

if __name__=='__main__':
    fit_sword()
    fit_belt()
