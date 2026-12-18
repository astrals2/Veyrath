"""Blender -b -t 4 -P design/blender/coplanares.py -- [--detalhes] [arquivo.glb ...]

Mede em metros no espaço do modelo, depois de aplicar a hierarquia glTF.
Soma por par de triângulos. Não subtrai partes ocultas por outros sólidos.
"""
import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from atelier import OUT, arr, load, np
from mathutils import Matrix, Quaternion, Vector

FOLGA = .012 - 1e-8  # 12 mm exatos podem arredondar para baixo no GLB
ANGULO = .0005  # radianos, inclui erro de arredondamento dos vértices float32
AREA_MIN = 1e-8  # m²


def superficies(j, d):
    """Triângulos e tinta por face. Atlas tem cores constantes, astrolábio usa materiais."""
    def visitar(i, pai):
        no = j['nodes'][i]
        if no.get('name', '').startswith('COL_'):
            return
        if 'matrix' in no:
            local = np.array(no['matrix']).reshape(4, 4).T
        else:
            x, y, z, w = no.get('rotation', (0, 0, 0, 1))
            local = np.array(Matrix.LocRotScale(None, Quaternion((w, x, y, z)),
                                                Vector(no.get('scale', (1, 1, 1)))))
            local[:3, 3] = no.get('translation', (0, 0, 0))
        m = pai @ local
        for filho in no.get('children', []):
            yield from visitar(filho, m)
        if 'mesh' not in no:
            return
        for p in j['meshes'][no['mesh']]['primitives']:
            assert p.get('mode', 4) == 4
            a = p['attributes']
            v = arr(j, d, a['POSITION']) @ m[:3, :3].T + m[:3, 3]
            ids = arr(j, d, p['indices']) if 'indices' in p else np.arange(len(v))
            ids = ids.reshape(-1, 3)
            cor = np.ones((len(ids), 4))
            if 'COLOR_0' in a:
                c = arr(j, d, a['COLOR_0'])
                if j['accessors'][a['COLOR_0']].get('normalized'):
                    c = c / np.iinfo(c.dtype).max
                if np.any(c[ids] != c[ids[:, :1]]):
                    raise ValueError('A malha usa gradientes por face, verificar interpolação')
                cor[:, :c.shape[1]] = c[ids[:, 0]]
            tinta = np.column_stack((np.full(len(ids), p.get('material', -1)), cor))
            yield v[ids], tinta, [no.get('name', str(i))] * len(ids)

    for i in j['scenes'][j.get('scene', 0)]['nodes']:
        yield from visitar(i, np.eye(4))


def candidatos(t, n, tinta):
    """Varredura de caixas em blocos. Cada par não ordenado aparece uma vez."""
    lo, hi = t.min(1), t.max(1)
    eixo = np.argmax(np.ptp(lo, axis=0) / np.maximum((hi-lo).mean(0), FOLGA))
    ordem = lo[:, eixo].argsort()
    fim = np.searchsorted(lo[ordem, eixo], hi[ordem, eixo] + FOLGA, side='right')
    for k in range(0, len(t), 256):
        a = np.arange(k, min(k+256, len(t)))
        qtd = fim[a] - a - 1
        b = np.arange(qtd.sum()) + np.repeat(fim[a] - qtd.cumsum(), qtd)
        i, j = ordem[np.repeat(a, qtd)], ordem[b]
        ok = tinta[i] != tinta[j]
        for e in range(3):
            ok &= (lo[i, e] <= hi[j, e]+FOLGA) & (lo[j, e] <= hi[i, e]+FOLGA)
        i, j = i[ok], j[ok]
        ok = np.einsum('ij,ij->i', n[i], n[j]) >= np.cos(ANGULO)
        i, j = i[ok], j[ok]
        delta = np.einsum('ijk,ik->ij', t[j]-t[i, :1], n[i])
        ok = (delta.min(1) < FOLGA) & (delta.max(1) > -FOLGA)
        yield from zip(i[ok], j[ok])


def recortar(poligono, a, b):
    """Semiplano à esquerda da aresta orientada a-b, em coordenadas locais."""
    saida = []
    x, y = a[:2]
    dx, dy = b[0]-x, b[1]-y
    def lado(p):
        return dx*(p[1]-y) - dy*(p[0]-x)
    p = poligono[-1]
    u = lado(p)
    for q in poligono:
        v = lado(q)
        if u*v < 0:
            saida.append([s+(r-s)*u/(u-v) for s, r in zip(p, q)])
        if v >= 0:
            saida.append(q)
        p, u = q, v
    return saida


def pares(t, cores):
    _, tinta = np.unique(cores, axis=0, return_inverse=True)
    ab = t[:, 1]-t[:, 0]
    n = np.cross(ab, t[:, 2]-t[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-15)
    u = ab / np.maximum(np.linalg.norm(ab, axis=1, keepdims=True), 1e-15)
    bases = np.stack((u, np.cross(n, u), n), axis=2)
    for i, j in candidatos(t, n, tinta):
        # Base ortonormal do primeiro plano. A terceira coordenada mede a distância.
        a = ((t[i]-t[i, 0]) @ bases[i]).tolist()
        p = ((t[j]-t[i, 0]) @ bases[i]).tolist()
        for k in range(3):
            p = recortar(p, a[k-1], a[k])
            if len(p) < 3:
                break
        else:
            area = .5*sum(p[k-1][0]*q[1]-p[k-1][1]*q[0] for k, q in enumerate(p))
            if area <= AREA_MIN:
                continue
            dist = [q[2] for q in p]
            gap = max(0., min(dist), -max(dist))
            if gap < FOLGA:
                yield i, j, area, gap, n[i]


def amostras(path, j, t, cores, nos):
    """Reproduz o teste de pisos do jogo na pose de exportação, inclusive cruzamentos."""
    mapa = json.loads((OUT.parent/'world/locations.json').read_text(encoding='utf8'))
    cor = cores[:, 1:4].copy()
    for i, mat in enumerate(j['materials']):
        cor[cores[:, 0] == i] *= mat.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1]*4)[:3]
    n = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])
    mod = np.linalg.norm(n, axis=1)
    cima = np.flatnonzero((n[:, 1] >= .9*mod) & (mod >= .02))
    for local in mapa['locations']:
        for item in [*local['structures'], local.get('waypoint', {})]:
            if Path(item.get('model', '')).name != path.name:
                continue
            def giro(a):
                r = np.radians(a)
                return np.array([[np.cos(r), -np.sin(r)], [np.sin(r), np.cos(r)]])
            r = giro(local.get('rotation', 0))
            pos = local['position'] + item['position'] @ r
            xz = t[cima][:, :, [0, 2]] * item.get('scale', 1) @ giro(item.get('rotation', 0)) @ r + pos
            grade = (xz - [.17, .23])*2
            alturas = t[:, :, 1]*item.get('scale', 1)+local['baseHeight']+item.get('y', 0)
            camadas = defaultdict(list)
            pontos = {}
            for i, tri in zip(cima, grade.tolist()):
                (a,b),(c,d),(e,f) = tri
                det = (d-f)*(a-e)+(e-c)*(b-f)
                for x in range(int(np.ceil(min(a,c,e))), int(np.floor(max(a,c,e)))+1):
                    for z in range(int(np.ceil(min(b,d,f))), int(np.floor(max(b,d,f)))+1):
                        u = ((d-f)*(x-e)+(e-c)*(z-f))/det
                        v = ((f-b)*(x-e)+(a-e)*(z-f))/det
                        if min(u,v,1-u-v) <= .002:
                            continue
                        h = alturas[i]
                        y = u*h[0]+v*h[1]+(1-u-v)*h[2]
                        for yy, k in camadas[x,z]:
                            if abs(y-yy)<.005 and np.linalg.norm(cor[i]-cor[k])>.02:
                                pontos[x,z] = (x/2+.17, round(float(y),4), z/2+.23,
                                               str(nos[i]), int(i), int(k))
                        camadas[x,z].append((y,i))
            print('grade', local['id'], len(pontos)/4, 'm2', list(pontos.values())[:20])


def auditar(path, detalhes, grade):
    j, d = load(path)
    assert not any(v.get('byteStride') for v in j['bufferViews']), 'Accessor intercalado'
    t, cores, nos = map(np.concatenate, zip(*superficies(j, d)))
    if grade:
        amostras(path, j, t, cores, nos)
    grupos = defaultdict(list)
    def rotulo(i):
        rgb = np.rint((1.055*cores[i, 1:4]**(1/2.4)-.055)*255).clip(0, 255)
        mat = int(cores[i, 0])
        return nos[i] + '/' + (j['materials'][mat]['name'] if mat >= 0 else '-') + '/%02x%02x%02x' % tuple(rgb.astype(int))
    total = cima = 0.
    count = 0
    for i, k, area, gap, normal in pares(t, cores):
        count += 1
        total += area
        if normal[1] > .9 and gap < .005:
            cima += area
        if detalhes:
            key = (*sorted((rotulo(i), rotulo(k))), round(gap*1000, 1))
            grupos[key].append((area, i, k, normal))
    print(f'{path.stem:10} {count:6} pares  {cima:12.7f} cima<5   {total:12.7f} m2 <12', flush=True)
    for key, itens in sorted(grupos.items(), key=lambda kv: -sum(x[0] for x in kv[1])):
        area, i, k, normal = max(itens, key=lambda x: x[0])
        print('  %.8f' % sum(x[0] for x in itens), len(itens), *key, 'mm',
              'n', normal.round(4), 'centros', t[i].mean(0).round(4), t[k].mean(0).round(4))
    return count


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--detalhes', action='store_true')
    parser.add_argument('--grade', action='store_true')
    parser.add_argument('glb', nargs='*', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    arquivos = args.glb or sorted((OUT/'structures').glob('*.glb'))
    assert arquivos
    print('Total de pares', sum(auditar(path, args.detalhes, args.grade) for path in arquivos))
