"""A Vigília do Sal. Malhas, pigmentos e articulações para Blender 5.3, em eixos glTF."""
import sys,math,json
from pathlib import Path
from math import sin,cos,pi,sqrt,radians,atan2
from mathutils import Vector as V, Quaternion as Q, Matrix, Euler
from atelier import OUT,save,acc,loft,norms,rgb,np,bpy
from functools import lru_cache
tau=pi*2
ink='171425'; iron='34334a';steel='65728a'; edge='b9c9d4'; gold='d3984f';light='ffdc91';rust='793338';wine='991f3c';red='e44b44';bone='e6d3a3';boot='382638';cord='875445';coal='231e32';ice='72eee4'; flame='ff853e'
sides=(-1,1)
@lru_cache(None)
def col(c):return np.array(rgb(c))
def mix(a,b,t):return np.array(a)*(1-t)+np.array(b)*t
def clamp(x):return min(1,max(0,x))
def ease(t):
    t=clamp(t);return t*t*(3-2*t)
def motion(t,*pts):
    for (a,u),(b,v) in zip(pts,pts[1:]):
        if t<=b:return u+(v-u)*ease((t-a)/(b-a))
    return pts[-1][1]
def rot(x=0,y=0,z=0):return Euler(tuple(map(radians,(x,y,z))),'XYZ').to_quaternion()
def mat(c):return c[1:] if c[0] in '!*' else c
def goldrim(c):return '*'+c
def sgn(x):return 1 if x>=0 else -1
def power(x,p):return sgn(x)*abs(x)**p
class Model:
    def __init__(self,name):
        self.name=name;self.bones={};self.groups={};self.bone('Root',(0,0,0),None)
    def bone(self,n,p,parent='Root'):
        assert n not in self.bones
        self.bones[n]=(V(p),parent)
        return n
    def pos(self,n):return self.bones[n][0]
    def mesh(self,b,c,v,f,shade=None,flat=False):
        key=c[0] if c[0] in '!*' else '.'
        if key=='!':key=c
        verts,faces,colors,joints,weights=self.groups.setdefault(key,([],[],[],[],[]))
        v=list(map(tuple,v));base=col(mat(c))
        colors0=[base]*len(v) if shade is None else [base*q if np.isscalar(q) else q for q in shade]
        names=list(self.bones)
        def skin(i):
            w=b if isinstance(b,str) else b(V(v[i]))
            if isinstance(w,str):return (names.index(w),0,0,0),(1,0,0,0)
            if isinstance(w,list):
                w=[(names.index(a),t) for a,t in w if t>.001][:4];k=sum(t for _,t in w);w+=[(0,0)]*(4-len(w))
                return tuple(a for a,_ in w),tuple(t/k for _,t in w)
            a,d,t=w;t=clamp(t)
            return (names.index(a),names.index(d),0,0),(1-t,t,0,0)
        idx=len(verts)
        if flat:
            ids=[i for face in f for i in face];faces.extend((i,i+1,i+2) for i in range(idx,idx+len(ids),3))
        else:
            ids=range(len(v));faces.extend(tuple(idx+i for i in face) for face in f)
        for i in ids:
            verts.append(v[i]);colors.append(colors0[i]);j,w=skin(i);joints.append(j);weights.append(w)
    def rings(self,b,c,rows,n=16,x=0,z=0,p=1,warp=None,flat=False,cap=True):
        # rows from sole to crown: elevation, radii, forward offset, lateral offset, dye
        rings=[];dyes=[]
        for i,row in enumerate(rows):
            y,w,d,dz,dx,s=(*row,*[0,0,1][len(row)-3:])
            ring=[]
            for j in range(n):
                a=tau*j/n
                pt=(x+dx+w*power(sin(a),p),y,z+dz+d*power(cos(a),p))
                q=1
                if warp:pt,q=warp(i,a,pt)
                ring.append(pt);dyes.append(q*(col(s) if isinstance(s,str) else col(mat(c))*s))
            rings.append(ring)
        self.mesh(b,c,*loft(rings,cap),dyes,flat)
    def path(self,b,c,pts,r,n=8,axis=None,flat=False,dye=None,cap=True):
        pts=list(map(V,pts));rings=[];sh=[]
        if isinstance(r,(int,float)):r=[r]*len(pts)
        e=V(axis) if axis else None
        for i,o in enumerate(pts):
            t=(pts[min(len(pts)-1,i+1)]-pts[max(0,i-1)]).normalized()
            if e is None or abs(e.dot(t))>.995:e=min([V((1,0,0)),V((0,0,1)),V((0,1,0))],key=lambda a:abs(a.dot(t)))
            h=t.cross(e).normalized();e=h.cross(t).normalized()
            w,d=r[i] if isinstance(r[i],tuple) else (r[i],r[i])
            rings.append([o+e*(w*cos(tau*k/n))+h*(d*sin(tau*k/n)) for k in range(n)])
            q=dye[i] if dye else 1
            sh.extend([col(q) if isinstance(q,str) else q]*n)
        self.mesh(b,c,*loft(rings,cap),sh,flat)
    def o(self,b,c,at,r,n=12,k=8,ang=(0,0,0),flat=False):
        a=rot(*ang);center=V(at)
        rings=[]
        for i in range(k+1):
            t=(i/k-.5)*3.08
            rings.append([center+a@V((r[0]*sin(j*tau/n)*cos(t),r[1]*sin(t),r[2]*cos(j*tau/n)*cos(t))) for j in range(n)])
        self.mesh(b,c,*loft(rings),flat=flat)
    def panel(self,b,c,points,h=.006,flat=False):
        # bevelled convex relief, face towards +Z
        v=list(map(V,points));m=sum(v,V())/len(v);n=len(v)
        if sum((p-m).cross(v[(i+1)%n]-m).z for i,p in enumerate(v))<0:v.reverse()
        self.mesh(b,c,v+[m+V((0,0,h))],[(i,(i+1)%n,n) for i in range(n)],flat=flat)
    def gem(self,b,x,y,z,w,h,c,frame=gold):
        for i,(a,k) in enumerate([(1.35,'*'+frame),(1.08,ink),(1,c)]):
            t=z+i*.004
            self.panel(b,k,[(x,y+h*a,t),(x-w*a,y,t),(x,y-h*a,t),(x+w*a,y,t)],w*.42,True)
    def hoop(self,b,c,at,rx,ry,r,n=16,ang=(0,0,0)):
        q=rot(*ang)
        self.path(b,c,[V(at)+q@V((rx*cos(i*tau/n),ry*sin(i*tau/n),0)) for i in range(n+1)],r,6,(0,0,1) if not ang[0] else (0,1,0),cap=False)
    def export(self,folder,height,clips,pose):
        scale=height/max(y for v,*_ in self.groups.values() for x,y,z in v)
        j=dict(asset=dict(version='2.0',generator='Vigília • GameNew / Blender'),scene=0,scenes=[dict(nodes=[0,1])],nodes=[dict(name=self.name,mesh=0,skin=0)],meshes=[dict(name=self.name,primitives=[])],skins=[],materials=[],animations=[],bufferViews=[],accessors=[])
        buf=bytearray()
        def add(a,t='VEC3',k=5126):return acc(j,buf,a,t,k)
        bones=list(self.bones);ib=[];loc={}
        for i,(b,(pt,parent)) in enumerate(self.bones.items()):
            loc[b]=(pt-self.pos(parent) if parent else pt)*scale
            j['nodes'].append(dict(name=b,translation=list(loc[b])))
            if parent:j['nodes'][1+bones.index(parent)].setdefault('children',[]).append(i+1)
            ib.append(np.array(Matrix.Translation(-pt*scale)).T.flatten())
        j['skins'].append(dict(name='Vigília',skeleton=1,joints=list(range(1,len(bones)+1)),inverseBindMatrices=add(ib,'MAT4')))
        for key,(v,f,colors,jo,w) in self.groups.items():
            ns=norms(v,f);assert np.isfinite(ns).all()
            pigment=np.array(colors)
            glow=key[0]=='!'
            if not glow:
                # hard painted bounce, cool halftone, warm lit plane
                L=ns@np.array([-.32,.82,.45])
                pigment*=np.where(L[:,None]<-.22,[.52,.54,.68],np.where(L[:,None]<.28,[.78,.79,.87],[1.08,1.04,1.01]))
            material=dict(name={'*':'Aço brunido','.':'Têmpera'}.get(key,'Brasa '+key[1:]),doubleSided=True,pbrMetallicRoughness=dict(metallicFactor=.34 if key=='*' else 0,roughnessFactor=.38 if key=='*' else .82))
            if glow:material['emissiveFactor']=rgb(key[1:])
            attr=dict(POSITION=add(np.array(v)*scale),NORMAL=add(ns),COLOR_0=add(np.clip(pigment,0,1)),JOINTS_0=add(jo,'VEC4',5123),WEIGHTS_0=add(w,'VEC4'))
            j['meshes'][0]['primitives'].append(dict(attributes=attr,indices=add(np.ravel(f),'SCALAR',5123),material=len(j['materials'])))
            j['materials'].append(material)
        if folder=='enemies':
            # Evaluate the skinned surface, including soles, claws and shield rims.
            sample=np.array([v for vs,*_ in self.groups.values() for v in vs])
            joints=np.array([q for _,_,_,js,_ in self.groups.values() for q in js])
            weights=np.array([q for _,_,_,_,ws in self.groups.values() for q in ws])
            soft=np.array([b.startswith(('Asa','Dedo','Arma','Escudo','Maos')) for b in self.bones])[joints[:,0]]*9.0 # wings and weapons never hold the body up
            positions=np.asarray([list(p) for p,parent in self.bones.values()])
            def ground(frame):
                world={}
                for b,(pos,parent) in self.bones.items():
                    pt=pos-(self.pos(parent) if parent else V())+frame.get((b,'translation'),V())
                    tr=Matrix.LocRotScale(pt,frame.get((b,'rotation'),Q()),frame.get((b,'scale'),V((1,1,1))))
                    world[b]=world[parent]@tr if parent else tr
                row=np.array([list(tr[1]) for tr in world.values()])
                row[:,3]-=(row[:,:3]*positions).sum(axis=1)
                low=0
                for k in range(4):
                    co=row[joints[:,k]]
                    low=low+weights[:,k]*(np.einsum('ij,ij->i',co[:,:3],sample)+co[:,3])
                offset=-float((low+soft).min())
                return offset
        for name,dur in clips.items():
            a=dict(name=name,channels=[],samplers=[]);j['animations'].append(a)
            ts=np.linspace(0,dur,max(12,round(dur*(30 if folder=='enemies' else 18)))+1)
            time=add(ts,'SCALAR');j['accessors'][time].update(min=[0.0],max=[float(np.float32(dur))])
            frames=[pose(self,name,t/dur) for t in ts]
            if folder=='enemies' and name!='Fly' and name not in getattr(self,'free',()):
                offsets=[]
                for frame in frames:
                    dy=ground(frame)
                    if self.name.startswith('slime') and name not in ('Death','Idle','Hit'):dy=max(0,dy)
                    if hasattr(self,'free') and name!='Death':dy=max(0,dy)
                    if name=='Attack' and self.name=='wolf':dy=max(0,dy)
                    offsets.append(dy)
                for frame,dy in zip(frames,offsets):
                    if abs(dy)>1e-5:frame['Root','translation']=V((0,dy,0))
            for i,b in enumerate(bones):
                for path,default,kind in [('rotation',Q(),'VEC4'),('translation',V(),'VEC3'),('scale',V((1,1,1)),'VEC3')]:
                    track=[sample.get((b,path),default) for sample in frames]
                    if all(v==default for v in track):continue
                    if path=='translation':track=[v*scale+loc[b] for v in track]
                    if path=='rotation':
                        for k in range(1,len(track)):
                            if track[k-1].dot(track[k])<0:track[k].negate()
                        track=[(q.x,q.y,q.z,q.w) for q in track]
                    a['channels'].append(dict(sampler=len(a['samplers']),target=dict(node=i+1,path=path)))
                    a['samplers'].append(dict(input=time,output=add(track,kind),interpolation='LINEAR'))
        path=OUT/folder/(self.name+'.glb');path.parent.mkdir(exist_ok=True)
        save(path,j,buf)
        return dict(model='assets/'+folder+'/'+path.name,scale=1,height=height,animations={k.lower():k for k in clips})
def bind(a,b,level,r):
    return lambda p:(a,b,ease((p.y-level+r)/(2*r)))
def rows(*arr):return [(*p[:3],0,0,p[3]) for p in arr]
def posekit():
    frame={}
    def R(b,x=0,y=0,z=0):frame[b,'rotation']=x if isinstance(x,Q) else rot(x,y,z)
    def P(b,x=0,y=0,z=0):frame[b,'translation']=V((x,y,z))
    def S(b,x,y,z):frame[b,'scale']=V((x,y,z))
    return frame,R,P,S

