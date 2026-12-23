"""Cabelo em mechas (reutilizável): mechas com seção em lente e sulcos, pontas afiadas e textura com gradiente.
Convenção glTF/VRM1: Y para cima, +Z para a frente. Usado por iara_v9.py.
"""
import bpy
import numpy as np
from math import pi
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def unit(v):
    return v / max(1e-9, float(np.linalg.norm(v)))


def spline(points, n):
    """Catmull-Rom amostrado em n pontos."""
    p = np.asarray(points, float)
    out = []
    for u in np.linspace(0, len(p) - 1, n):
        k = min(len(p) - 2, int(u)); t = u - k
        a, b, c, e = [p[max(0, min(len(p) - 1, q))] for q in (k - 1, k, k + 1, k + 2)]
        out.append(b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - e + t * (3 * (b - c) + e - a))))
    return np.array(out)


class Cranio:
    """Superfície do crânio amostrada por raios a partir do centro."""

    def __init__(self, verts, faces, center):
        self.c = np.asarray(center, float)
        self.bvh = BVHTree.FromPolygons([tuple(v) for v in verts], [tuple(map(int, f)) for f in faces])

    @staticmethod
    def dir(theta, elev):
        """theta: 0 = frente, +90 = lado esquerdo do personagem (+X); elev em graus."""
        t, e = np.radians(theta), np.radians(elev)
        return np.array([np.sin(t) * np.cos(e), np.sin(e), np.cos(t) * np.cos(e)])

    def radius(self, d):
        # raio de fora para dentro: pega a casca externa
        o = Vector(tuple(self.c + d * 0.4)); r = self.bvh.ray_cast(o, Vector(tuple(-d)), 0.4)
        return float(np.linalg.norm(np.array(r[0]) - self.c)) if r[0] is not None else 0.095

    def at(self, d, lift):
        d = unit(d)
        return self.c + d * (self.radius(d) + lift)


class Malha:
    def __init__(self):
        self.v, self.n, self.uv, self.f, self.w = [], [], [], [], []

    def mecha(self, path, width, thick, out, bind, uspan=(0.0, 1.0), ridges=3, seg=9, soft=None, vspan=(0.0, 1.0), twist=0.0):
        """path: pontos (N,3). width/thick: perfis (N,). out(p) -> direção "para fora" no ponto.
        bind: lista (j0, j1, t) por ponto. soft: centro para misturar normais (leitura de massa única)."""
        N = len(path)
        start = len(self.v)
        rows = []
        for i, p in enumerate(path):
            tan = unit(path[min(i + 1, N - 1)] - path[max(i - 1, 0)])
            o = unit(out(p))
            side = unit(np.cross(tan, o))
            o = unit(np.cross(side, tan))
            a = twist * i / (N - 1)
            side, o = side * np.cos(a) + o * np.sin(a), o * np.cos(a) - side * np.sin(a)
            ring, nor = [], []
            front = np.linspace(-1, 1, seg)
            back = np.linspace(1, -1, seg // 2 + 2)[1:-1]
            for s in front:
                lens = max(0.0, 1 - s * s) ** 0.6
                groove = 1 + 0.34 * np.cos(ridges * pi * s) * (1 - abs(s) ** 3)
                ring.append(p + side * width[i] * s + o * thick[i] * lens * groove)
                nor.append(unit(side * s * 0.9 + o * (lens + 0.25) + side * 0.35 * np.sin(ridges * pi * s)))
            for s in back:
                ring.append(p + side * width[i] * s - o * thick[i] * 0.45 * max(0.0, 1 - s * s))
                nor.append(unit(side * s * 0.9 - o))
            if soft is not None:
                radial = unit(p - soft)
                nor = [unit(x * 0.45 + radial * 0.55) for x in nor]
            rows.append(len(ring))
            self.v += ring
            self.n += nor
            t = i / (N - 1)
            v = vspan[0] + (vspan[1] - vspan[0]) * t
            us = list(front) + list(back)
            self.uv += [[uspan[0] + (uspan[1] - uspan[0]) * (s * 0.5 + 0.5), v] for s in us]
            self.w += [bind[i]] * len(ring)
        M = rows[0]
        for i in range(N - 1):
            for k in range(M):
                a = start + i * M + k
                b = start + i * M + (k + 1) % M
                self.f += [(a, b, b + M), (a, b + M, a + M)]
        # ordem das faces coerente com a normal (culling e contorno)
        i0 = len(self.f) - (N - 1) * M * 2
        probe = [self.f[i0 + k] for k in range(0, (N - 1) * M * 2, 7)]
        s = 0.0
        for a, b, c in probe:
            g = np.cross(self.v[b] - self.v[a], self.v[c] - self.v[a])
            s += float(np.dot(g, self.n[a] + self.n[b] + self.n[c]))
        if s < 0:
            self.f[i0:] = [(a, c, b) for a, b, c in self.f[i0:]]


def textura(path, raiz, meio, ponta, brilho, seed, w=1024, h=1024, anel=(0.27, 0.075)):
    """Gradiente raiz→ponta, fios finos e anel de brilho quebrado (anisotropia pintada)."""
    rng = np.random.default_rng(seed)
    x = (np.arange(w) + .5) / w
    y = ((np.arange(h) + .5) / h)[:, None]
    hexv = lambda c: np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)], 'f')
    r, m, p, b = map(hexv, (raiz, meio, ponta, brilho))

    def fios(n, sharp):
        k = rng.random(n)
        xs = np.linspace(0, 1, n)
        base = np.interp(x, xs, k)[None, :]
        wav = np.interp(x + 0.004 * np.sin(y * 9 + 1.3), x, base[0]) if False else base
        return np.tanh((wav - .5) * sharp)

    grad = np.where(y[..., None] < .45, r + (m - r) * np.clip(y / .45, 0, 1)[..., None],
                    m + (p - m) * np.clip((y - .45) / .55, 0, 1)[..., None] ** 1.3)
    img = np.repeat(grad, w, 1).astype('f')
    f1, f2, f3 = fios(46, 2.2), fios(150, 3.0), fios(23, 2.0)
    img *= (1 + 0.09 * f1 + 0.055 * f2 + 0.06 * f3)[..., None]
    # sombra nas bordas da mecha
    img *= (1 - 0.20 * np.abs(x * 2 - 1) ** 2.2)[None, :, None]
    jag = 0.045 * np.interp(x, np.linspace(0, 1, 64), rng.random(64)) + 0.015 * np.cos(x * 6 * pi)
    y0, wid = anel
    d = y - (y0 + jag[None, :])
    hl = np.exp(-(d / wid) ** 2) * (0.55 + 0.45 * np.clip(f2 + f1, -1, 1)) + 0.45 * np.exp(-((d - 0.085) / 0.012) ** 2) * np.clip(f2, 0, 1)
    img += (b - img) * np.clip(hl * 1.15, 0, 1)[..., None]
    img = np.clip(img, 0, 1)
    a = np.ones((h, w, 4), 'f')
    a[..., :3] = img
    im = bpy.data.images.new('h', w, h, alpha=True, is_data=True)
    im.pixels.foreach_set(np.ascontiguousarray(a[::-1]).ravel())
    im.file_format = 'PNG'; im.filepath_raw = str(path); im.save()
    bpy.data.images.remove(im)
    return path.read_bytes()
