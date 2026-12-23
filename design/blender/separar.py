"""Tira de uma construção os triângulos de uma peça que a história mexe (vão da ponte, porta da mina, grade da gaiola) e os põe em nós próprios
(`<Peça>` e `COL_<Peça>`), sem mudar a geometria. Idempotente: não faz nada se o nó já existe.
   <venv>/bin/python design/blender/separar.py"""
import json,struct,sys
from pathlib import Path
import numpy as np
S=Path(__file__).resolve().parents[1]/'assets'/'structures'
# arquivo, peça, caixa (x, y, z), 'centro' (centro do triângulo na caixa) ou 'dentro' (triângulo inteiro)
PECAS=[('ponte','Vao',(-4.4,4.4,-.95,2.2,-4,4),'centro'),('mina','PortaNorte',(-2.7,2.7,-.02,5.45,-39.4,-38.35),'dentro'),('bando','GradeGaiola',tuple(map(float,sys.argv[1:7])) if len(sys.argv)>6 else (-9.97,-6.03,-.05,3.25,12.8,13.0),'dentro')]
CT={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
for arq,nome,(x0,x1,y0,y1,z0,z1),modo in PECAS:
    f=S/(arq+'.glb');d=f.read_bytes();n=struct.unpack_from('<I',d,12)[0];j=json.loads(d[20:20+n]);buf=bytearray(d[28+n:])
    if any(x.get('name')==nome for x in j['nodes']):print(arq,nome,'já separada');continue
    def arr(i):
        a=j['accessors'][i];v=j['bufferViews'][a['bufferView']];k=NC[a['type']];t=np.dtype(CT[a['componentType']]);st=v.get('byteStride',t.itemsize*k)
        o=v.get('byteOffset',0)+a.get('byteOffset',0);assert st==t.itemsize*k,(arq,'entrelaçado')
        return np.frombuffer(bytes(buf),t,a['count']*k,o).reshape(-1,k)
    def novo(I):
        buf.extend(bytes(-len(buf)%4));t=5123 if I.max()<65536 else 5125;p=I.astype(CT[t]).tobytes()
        j['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=len(p)));buf.extend(p)
        j['accessors'].append(dict(type='SCALAR',count=I.size,componentType=t,bufferView=len(j['bufferViews'])-1));return len(j['accessors'])-1
    saida={nome:[],'COL_'+nome:[]};lo=np.array([x0,y0,z0]);hi=np.array([x1,y1,z1])
    for nd in list(j['nodes']):
        if 'mesh' not in nd:continue
        for pr in j['meshes'][nd['mesh']]['primitives']:
            P=arr(pr['attributes']['POSITION'])+np.array(nd.get('translation',[0,0,0]));I=arr(pr['indices']).reshape(-1,3).astype(np.int64);T=P[I]
            m=((T.mean(1)>lo)&(T.mean(1)<hi)).all(1) if modo=='centro' else ((T>=lo)&(T<=hi)).all((1,2))
            if not m.any():continue
            q=dict(pr);q['indices']=novo(I[m].ravel());saida['COL_'+nome if nd['name'].startswith('COL_') else nome].append(q);pr['indices']=novo(I[~m].ravel());print(arq,nd['name'],m.sum(),'triângulos')
    raiz=j['scenes'][j.get('scene',0)]['nodes']
    for k,prims in saida.items():
        if prims:j['meshes'].append(dict(name=k,primitives=prims));j['nodes'].append(dict(name=k,mesh=len(j['meshes'])-1));raiz.append(len(j['nodes'])-1)
    buf.extend(bytes(-len(buf)%4));j['buffers']=[dict(byteLength=len(buf))];js=json.dumps(j,ensure_ascii=False,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
    f.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(js)+len(buf),len(js),0x4E4F534A)+js+struct.pack('<II',len(buf),0x004E4942)+buf)
