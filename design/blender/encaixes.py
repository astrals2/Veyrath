"""Recorte de cantaria e tábuas no Atlas, antes de gerar normais e exportar."""
from collections import defaultdict

import numpy as np

from coplanares import pares, recortar


def area_dupla(p):
    return sum(p[i-1][0]*q[1]-p[i-1][1]*q[0] for i, q in enumerate(p))


def diferenca(peca, molde, margem):
    """Subtrai um triângulo de um polígono convexo no plano da peça."""
    original = peca
    fora = []
    for i in range(3):
        a, b = molde[i-1], molde[i]
        # Reservar a precisão dos vértices float32 nas emendas oblíquas.
        dx, dy = b[0]-a[0], b[1]-a[1]
        k = margem / np.hypot(dx, dy)
        a, b = [(x+dy*k, y-dx*k) for x, y in (a, b)]
        dentro = recortar(peca, a, b)
        if len(dentro) < 3 or area_dupla(dentro) < 1e-11:
            return [original]
        parte = recortar(peca, b, a)
        if len(parte) >= 3 and area_dupla(parte) > 1e-11:
            fora.append(parte)
        peca = dentro
    return fora


def retalhos(tri, moldes):
    u, v = tri[1:]-tri[0]
    n = np.cross(u, v)
    n /= np.linalg.norm(n)
    u /= np.linalg.norm(u)
    base = np.stack([u, np.cross(n, u)], axis=1)
    partes = [((tri-tri[0]) @ base).tolist()]
    margem = 2*float(np.spacing(np.float32(np.abs(tri).max())))
    for m in moldes:
        molde = ((m-tri[0]) @ base).tolist()
        partes = [q for p in partes for q in diferenca(p, molde, margem)]
    for p in partes:
        pontos = np.array(p) @ base.T + tri[0]
        for i in range(2, len(p)):
            a, b, c = pontos[[0, i-1, i]]
            # Testar a direção após quantizar. Descartar só as lascas menores
            # que a margem, que podem colapsar ou inverter no arquivo final.
            x, y, z = np.asarray([a, b, c], dtype=np.float32).astype(float)
            largura = max(np.linalg.norm(x-y), np.linalg.norm(y-z), np.linalg.norm(z-x))
            if np.cross(y-x, z-x) @ n > max(1e-9, margem*largura):
                yield a, b, c


def aparar(groups):
    """Na mesma cota, o acabamento prevalece sobre a base, depois a última peça.

    A face mais externa sempre vence quando há desnível. Os recortes conservam
    o plano, a cor e o nó da face original. COL_ não participa da operação.
    """
    ordem = ['Fundacao', 'solid', 'Oficina', 'Marchetaria', 'Pas']
    chaves = [g for g in ordem if g in groups]
    assert set(chaves) == {g for g in groups if not g.startswith('COL_')}
    tris, cores = [], []
    for chave in chaves:
        v, f, k = groups[chave]
        tris.append(np.asarray(v)[f])
        cores.append(np.asarray(k)[np.asarray(f)[:, 0]])
    t, cor = np.concatenate(tris), np.concatenate(cores)
    cortes = defaultdict(list)
    for i, j, area, gap, n in pares(t, cor):
        if gap < 1e-5:
            i, j = sorted((i, j))
        elif (t[j, 0]-t[i, 0]) @ n < 0:
            i, j = j, i
        cortes[i].append(t[j])

    inicio = 0
    for chave in chaves:
        v, faces, k = groups[chave]
        novas = []
        for i, face in enumerate(faces, inicio):
            if i not in cortes:
                novas.append(face)
                continue
            for pontos in retalhos(t[i], cortes[i]):
                novas.append((len(v), len(v)+1, len(v)+2))
                v.extend(pontos)
                k.extend([cor[i]]*3)
        inicio += len(faces)
        faces[:] = novas
