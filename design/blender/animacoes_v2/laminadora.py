"""Pequena oficina de perfis em milímetros. Coordenadas da arma no jogo, antes da conversão Z-up."""
from math import cos, sin, pi, sqrt
from pathlib import Path
import json
import struct

import bmesh
import bpy
from mathutils import Vector as V


def linear(c):
    x = c / 255
    return x / 12.92 if x < .04045 else ((x+.055)/1.055)**2.4


def pigmento(nome, cor, metal):
    m = bpy.data.materials.new(nome)
    m.diffuse_color = [linear(x) for x in bytes.fromhex(cor)] + [1.]
    m.metallic = metal
    m.roughness = .32 if metal else .56
    m.use_nodes = True
    n = m.node_tree.nodes.get('Principled BSDF')
    n.inputs['Base Color'].default_value = m.diffuse_color
    n.inputs['Metallic'].default_value = m.metallic
    n.inputs['Roughness'].default_value = m.roughness
    return m


def elipse(x, y, z, a, b, n=16, expo=1, fase=0):
    def k(t):
        return (1 if t >= 0 else -1) * abs(t) ** expo
    return [(x, y + a*k(cos(fase+2*pi*i/n)), z + b*k(sin(fase+2*pi*i/n))) for i in range(n)]


def bisel(a, b, c):
    """Retângulo de cantos cortados no plano da seção."""
    return [(a-c, b), (-a+c, b), (-a, b-c), (-a, -b+c), (-a+c, -b), (a-c, -b),
            (a, -b+c), (a, b-c)]


def intervalo(a, b, n):
    return [a + (b-a)*i/n for i in range(n+1)]


class Chapa:
    def __init__(self, nome, tintas):
        self.nome, self.tintas = nome, tintas
        self.pts, self.faces, self.mat = [], [], []

    def ponto(self, p):
        self.pts.append((p[0]*.001, -p[2]*.001, p[1]*.001))
        return len(self.pts)-1

    def face(self, m, *ids):
        self.faces.append(ids)
        self.mat.append(m)

    def fechar(self, aro, m):
        a = self.pts
        p = sum((V(a[i]) for i in aro), V()) / len(aro)
        j = len(self.pts)
        self.pts.append(tuple(p))
        for i in range(len(aro)):
            self.face(m, aro[i-1], aro[i], j)

    def faixa(self, ant, atual, m, invertida=False):
        assert len(ant) == len(atual)
        for j, a in enumerate(ant):
            k = (j+1) % len(ant)
            cor = m(j) if callable(m) else m
            if cor is None:
                continue
            ids = (a, ant[k], atual[k], atual[j])
            self.face(cor, *(ids[::-1] if invertida else ids))

    def perfil(self, aros, m, tampas=None, fechado=False):
        ids = [[self.ponto(p) for p in aro] for aro in aros]
        for i in range(1, len(ids)):
            self.faixa(ids[i-1], ids[i], (lambda j: m(i-1, j)) if callable(m) else m)
        if fechado:
            self.faixa(ids[-1], ids[0], (lambda j: m(len(ids)-1, j)) if callable(m) else m)
        else:
            tampas = tampas or m
            self.fechar(ids[0][::-1], tampas)
            self.fechar(ids[-1], tampas)
        return ids

    def aro(self, x, comprimento, a, b, m, c=1.3, n=16, y=0, expo=1):
        t = comprimento/2
        ch = min(c, t*.68)
        return self.perfil([elipse(x+d, y, 0, a-k, b-k, n, expo, pi/n) for d, k in
                            [(-t, c), (-t+ch, 0), (t-ch, 0), (t, c)]], m)

    def friso(self, caminho, m, n=8, fechado=False):
        """Trajeto de uma haste com seção elíptica variável no plano XY."""
        aros = []
        for i, (x, y, z, a, b) in enumerate(caminho):
            u = caminho[(i-1) % len(caminho) if fechado else max(0, i-1)]
            v = caminho[(i+1) % len(caminho) if fechado else min(len(caminho)-1, i+1)]
            dx, dy = v[0]-u[0], v[1]-u[1]
            l = sqrt(dx*dx + dy*dy)
            aros.append([(x - (dy/l)*a*cos((k+.5)*2*pi/n), y + (dx/l)*a*cos((k+.5)*2*pi/n),
                          z + b*sin((k+.5)*2*pi/n)) for k in range(n)])
        return self.perfil(aros, m, fechado=fechado)

    def selo(self, x, y, z, a, b, h, m, n=8):
        """Rebite ou pedra lapidada, eixo normal à face da lâmina."""
        dz = h if z >= 0 else -h
        self.perfil([[(x+a*k*cos(j*2*pi/n), y+b*k*sin(j*2*pi/n), z+dz*t)
                      for j in range(n)] for t, k in [(-.6, .74), (.28, 1), (1, .78)]], m)

    def construir(self, curta=None):
        me = bpy.data.meshes.new(self.nome)
        me.from_pydata(self.pts, [], self.faces)
        materiais = list(dict.fromkeys(self.mat))
        for k in materiais:
            me.materials.append(self.tintas[k])
        me.polygons.foreach_set('material_index', [materiais.index(m) for m in self.mat])
        assert not me.validate(verbose=True)
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.normal_update()
        assert all(e.is_manifold and e.is_contiguous for e in bm.edges)
        assert min(f.calc_area() for f in bm.faces) > 1e-10
        assert bm.calc_volume(signed=True) > 0
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(self.nome, me)
        bpy.context.collection.objects.link(ob)
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        # Atlas secundário editável. A paleta do jogo não precisa amostrar textura.
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=1.05, island_margin=.0015, scale_to_bounds=True)
        bpy.ops.object.mode_set(mode='OBJECT')
        if curta:
            ob.shape_key_add(name='Aberta', from_mix=False)
            alvo = ob.shape_key_add(name='Na bainha', from_mix=False)
            for pt in alvo.data:
                pt.co.x = curta(pt.co.x * 1000) * .001
        me.calc_loop_triangles()
        return ob


def exportar(pasta, nome, objetos, salvar):
    pasta = Path(pasta).resolve()
    pasta.mkdir(exist_ok=True, parents=True)
    arquivo = pasta / (nome+'.glb')
    bpy.ops.object.select_all(action='DESELECT')
    for o in objetos:
        o.select_set(True)
    bpy.context.scene.view_settings.view_transform = 'Standard'
    if salvar:
        assert bpy.ops.wm.save_as_mainfile(filepath=str(pasta/(nome+'.blend'))) == {'FINISHED'}
    assert bpy.ops.export_scene.gltf(filepath=str(arquivo), export_format='GLB', export_yup=True,
        use_selection=True, export_animations=False, export_apply=False, export_morph=True,
        export_morph_normal=True, export_texcoords=False, export_tangents=False,
        export_materials='EXPORT', export_cameras=False, export_lights=False) == {'FINISHED'}
    dados = arquivo.read_bytes()
    fim = 20 + struct.unpack_from('<I', dados, 12)[0]
    g = json.loads(dados[20:fim])
    nos = {n['name']: g['meshes'][n['mesh']] for n in g['nodes'] if 'mesh' in n}
    assert set(nos) == {'Katana', 'Saya'}
    for p in nos['Katana']['primitives']:
        assert len(p.get('targets', [])) == 1 and 'POSITION' in p['targets'][0]
    assert not any(p.get('targets') for p in nos['Saya']['primitives'])
    tr = {n: sum(g['accessors'][p['indices']]['count']//3 for p in m['primitives']) for n, m in nos.items()}
    assert sum(tr.values()) == sum(len(o.data.loop_triangles) for o in objetos)
    return dict(modelo=nome, triangulos=tr, total=sum(tr.values()), bytes=len(dados),
                chamadas=sum(len(m['primitives']) for m in nos.values()),
                materiais=[m['name'] for m in g['materials']])
