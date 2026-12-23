"""Lâmina de Brasa: a espada que é uma pena de escrever. Malha inteira própria, gerada só com numpy.

    python3 design/blender/lamina.py        -> design/assets/weapons/lamina-de-brasa.glb (nós `Katana` e `Saya`)

Eixo X: do pomo (-) para a ponta (+); fio em -Y e +Y; espessura em Z. Os pontos de `weapon.json → points` valem para esta malha.
O morph `Embainhada` encolhe a lâmina para o comprimento que o braço consegue tirar da cintura (SCHEMA §33).
"""
import json, struct
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parents[1] / 'assets/weapons/lamina-de-brasa.glb'
COLAR, LONGA, CURTA, FIM = -.228, 1.12, .75, .7634     # começo da lâmina, escalas aberta e embainhada, comprimento
TINTA = 'Tinta viva'                                   # corre no canal; acende com o foco (weapon.json → fire.emissive)
CORES = {'Aço de tinta': '#34407c', 'Fio claro': '#cfe0f4', TINTA: '#5fbcff', 'Ouro': '#e8b13a', 'Ouro fundo': '#a86f1f',
         'Couro': '#3a2a5c', 'Fita': '#e9ddc4', 'Laca': '#1d4a63', 'Laca clara': '#35a89a', 'Cordão': '#d8482f'}
centro = lambda s: s * s / 15.8 + .003 * s


class Malha:
    def __init__(self): self.p = {}
    def tri(self, mat, *v): self.p.setdefault(mat, []).append(v)
    def quad(self, mat, a, b, c, d): self.tri(mat, a, b, c); self.tri(mat, a, c, d)
    def faixa(self, mat, A, B, fecha=False):
        n = len(A); m = n if fecha else n - 1
        for i in range(m): k = (i + 1) % n; self.quad(mat, A[i], A[k], B[k], B[i])


def anel(x, cy, ry, rz, n=20, lobo=0, forca=0, cz=0, giro=0):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); k = 1 + forca * np.cos(lobo * a + giro)
    return np.stack([np.full(n, x), cy + ry * k * np.cos(a), cz + rz * k * np.sin(a)], 1)


def torno(M, mat, perfil, n=20, cy=lambda x: 0., lobo=0, forca=0, tampa=True):
    R = [anel(x, cy(x), ry, rz, n, lobo, forca) for x, ry, rz in perfil]
    for a, b in zip(R, R[1:]): M.faixa(mat, a, b, True)
    if tampa:
        for r, inv in ((R[0], True), (R[-1], False)):
            c = r.mean(0)
            for i in range(n):
                k = (i + 1) % n
                M.tri(mat, *((c, r[k], r[i]) if inv else (c, r[i], r[k])))


def cano(M, mat, pts, r, n=8):
    pts = np.asarray(pts, float); T = np.gradient(pts, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    up = np.array([0, 0, 1.]) if abs(T[0][2]) < .9 else np.array([0, 1., 0]); R = []
    for p, t, q in zip(pts, T, np.broadcast_to(r, len(pts))):
        u = up - t * (up @ t); u /= np.linalg.norm(u); up = u; v = np.cross(t, u)
        a = np.linspace(0, 2 * np.pi, n, endpoint=False)[:, None]
        R.append(p + q * (np.cos(a) * u + np.sin(a) * v))
    for a, b in zip(R, R[1:]): M.faixa(mat, a, b, True)


# ------------------------------------------------------------------ lâmina
def lamina(M):
    t = np.unique(np.concatenate([np.linspace(0, 1, 60), np.linspace(.13, .235, 24)]))
    # espiga fina, ombros de pena, depois um cone comprido e côncavo até a ponta
    W = np.interp(t, [0, .05, .09, .13, .17, .21, .3, .45, .62, .8, .92, .975, 1],
                     [.0135, .0135, .0165, .0245, .0305, .0315, .0272, .0218, .0178, .0140, .0104, .0060, .0003])
    W = np.convolve(np.pad(W, 1, 'edge'), [.25, .5, .25], 'valid'); W[-1] = .0003
    H = np.interp(t, [0, .2, .9, 1], [.0044, .0042, .0028, .0006])
    olho = np.sqrt(np.clip(1 - ((t - .185) / .040) ** 2, 0, None)) * .0092                 # olhal
    canal = np.where(t > .185, np.interp(t, [.185, .5, .97, 1], [.0022, .0019, .0010, .0001]), 0)
    C = np.maximum(olho, canal)
    X = COLAR + t * FIM * LONGA; Y = LONGA * centro(t * FIM)
    dY = np.gradient(Y, X); L = np.sqrt(1 + dY ** 2)
    def pt(o, z): return np.stack([X - dY / L * o, Y + o / L, np.broadcast_to(z, X.shape)], 1)
    for lado in (1, -1):
        fio = pt(lado * W, 0)
        chanfro = np.maximum(W * .70, C + (W - C) * .35)
        for f in (1, -1):
            b = pt(lado * chanfro, f * H); l = pt(lado * C, f * H * .92); m = pt(lado * C, 0)
            s = lado * f > 0
            M.faixa('Fio claro', *((b, fio) if s else (fio, b)))
            M.faixa('Aço de tinta', *((l, b) if s else (b, l)))
            M.faixa(TINTA, *((m, l) if s else (l, m)))
    on = t >= .215
    for f in (1, -1):                                                                     # a tinta no fundo do canal
        a, b = pt(-C, f * H * .45)[on], pt(C, f * H * .45)[on]
        M.faixa(TINTA, *((a, b) if f > 0 else (b, a)))
    a = np.linspace(0, 2 * np.pi, 33)                                                     # aro de ouro do olhal
    for f in (1, -1):
        ox = .185 + .046 * np.cos(a); yy = np.interp(ox, t, Y)
        cano(M, 'Ouro', np.stack([np.interp(ox, t, X), yy + .0118 * np.sin(a), np.full(33, f * .0040)], 1), .0015, 6)
    for k in range(5):                                                                    # cinco traços: cinco nomes
        q = .30 + k * .045
        for lado in (1, -1):
            for f in (1, -1):
                w, h = np.interp(q, t, W), np.interp(q, t, H)
                x0, y0 = np.interp(q, t, X), np.interp(q, t, Y)
                A = [x0, y0 + lado * w * .28, f * (h + .0002)]; B = [x0 + .010, y0 + lado * w * .60, f * (h + .0002)]
                d = .0022
                q4 = [A, [A[0] + d, *A[1:]], [B[0] + d, *B[1:]], B]
                M.quad('Ouro', *(q4 if lado * f > 0 else q4[::-1]))


def embainhada(v):
    """Onde cada vértice fica com a espada guardada."""
    s = np.maximum(0, v[:, 0] - COLAR) / LONGA; o = v.copy(); on = v[:, 0] > COLAR
    w = v[:, 1] - LONGA * centro(s)
    o[:, 0] = np.where(on, COLAR + s * CURTA, v[:, 0])
    o[:, 1] = np.where(on, CURTA * centro(s) + np.clip(w, -.0165, .0165), v[:, 1])
    return o


# ------------------------------------------------------------------ guarda, cabo, bainha
def punho(M):
    torno(M, 'Ouro', [(-.243, .0165, .0085), (-.222, .0158, .0070), (-.205, .0146, .0058)], 20)     # colar
    # guarda: borrão de cinco pétalas, com aro
    g = lambda x, k: (x, .040 * k, .034 * k)
    torno(M, 'Aço de tinta', [g(-.2505, .90), g(-.2495, .97), g(-.2425, .97), g(-.2415, .90)], 60, lobo=5, forca=.16)
    r = [anel(x, 0, .040 * k, .034 * k, 60, 5, .16) for x, k in ((-.2525, 1), (-.2515, 1.07), (-.2405, 1.07), (-.2395, 1), (-.2415, .92), (-.2505, .92))]
    for a, b in zip(r, r[1:] + r[:1]): M.faixa('Ouro', a, b, True)
    for k in range(5):
        a = k * 2 * np.pi / 5
        for x, s in ((-.2518, -1), (-.2402, 1)):
            c = np.array([x, .0315 * np.cos(a), .0265 * np.sin(a)])
            gota(M, c, s)
    torno(M, 'Ouro', [(-.262, .0172, .0125), (-.252, .0180, .0134)], 20)
    # cabo: couro escuro, levemente ampulheta, com fita trançada
    cab = lambda x: 1 - .10 * np.sin(np.pi * np.clip((x + .478) / .216, 0, 1))
    xs = np.linspace(-.478, -.262, 13)
    torno(M, 'Couro', [(x, .0158 * cab(x), .0113 * cab(x)) for x in xs], 20)
    voltas = 5; u = np.linspace(0, 1, 170)                                                # fita em espiral, como corda de tinteiro
    for sg in (1,):
        for fase in (0, np.pi):
            a = sg * u * voltas * np.pi + fase; x = -.476 + u * .212; k = cab(x); alto = 1.04
            tx = .0066
            A = np.stack([x - tx, .0160 * k * alto * np.cos(a), .0116 * k * alto * np.sin(a)], 1)
            B = A + [2 * tx, 0, 0]; Mx = (A + B) / 2; Mx[:, 1:] *= 1.07
            P = (A, Mx, B) if sg > 0 else (B, Mx, A)
            M.faixa('Fita', P[0], P[1]); M.faixa('Fita', P[1], P[2]); M.faixa('Fita', P[1], P[0]); M.faixa('Fita', P[2], P[1])
    # pomo: a tampa do tinteiro, com uma gota
    torno(M, 'Ouro', [(-.500, .0120, .0095), (-.497, .0175, .0135), (-.486, .0188, .0146), (-.478, .0170, .0126)], 24, lobo=5, forca=.05)
    torno(M, TINTA, [(-.5105, .0012, .0010), (-.507, .0060, .0050), (-.502, .0088, .0070), (-.499, .0090, .0072)], 16)


def gota(M, c, s):
    n = 10; a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    r = c + np.stack([np.zeros(n), .0045 * np.cos(a), .0045 * np.sin(a)], 1); p = c + [s * .0030, 0, 0]
    for i in range(n):
        k = (i + 1) % n; M.tri(TINTA, *((p, r[i], r[k]) if s > 0 else (p, r[k], r[i])))


def bainha(M):
    cy = lambda x: CURTA * centro(max(0, x - COLAR) / CURTA)
    fim = .366
    R = lambda x: np.interp(x, [COLAR, -.12, .30, fim], [1.02, 1, .90, .74])
    xs = np.linspace(-.222, .335, 26)
    torno(M, 'Laca', [(x, .0228 * R(x), .0126 * R(x)) for x in xs], 24, cy)
    def aro(x0, x1, f, mat='Ouro', lobo=0, forca=0):
        torno(M, mat, [(x0, .0222 * f * R(x0), .0122 * f * R(x0)), (x0 + .002, .0240 * f * R(x0), .0140 * f * R(x0)),
                       (x1 - .002, .0240 * f * R(x1), .0140 * f * R(x1)), (x1, .0222 * f * R(x1), .0122 * f * R(x1))], 24, cy, lobo, forca)
    aro(-.2285, -.204, 1.09); aro(-.198, -.193, 1.04, 'Laca clara')
    aro(-.150, -.140, 1.07); aro(.045, .053, 1.05); aro(.060, .064, 1.04, 'Laca clara')
    # ponteira em forma de bico de pena
    torno(M, 'Ouro', [(.292, .0205, .0116), (.296, .0222, .0132), (.345, .0196, .0120), (.372, .0120, .0088), (.386, .0040, .0036), (.392, .0008, .0008)], 24, cy)
    for f in (1, -1):                                                                     # um traço de pincel dourado ao longo da laca
        u = np.linspace(0, 1, 60); x = -.128 + u * .162
        onda = .0085 * np.sin(u * np.pi * 2.2) * (1 - .3 * u); w = .0032 * np.sin(np.pi * np.clip(u, .02, 1)) ** .6 * (1 - .45 * u) + .0002
        y = np.array([cy(q) for q in x]) + onda
        rz = np.array([.0126 * R(q) * np.sqrt(max(0, 1 - (o / (.0228 * R(q))) ** 2)) for q, o in zip(x, onda)]) + .0006
        A, B = np.stack([x, y - w, f * rz], 1), np.stack([x, y + w, f * rz], 1)
        M.faixa('Ouro', *((A, B) if f > 0 else (B, A)))
    a = np.linspace(0, 2 * np.pi, 25)                                                     # cordão: três voltas e duas pontas
    for x in (-.185, -.177, -.169):
        cano(M, 'Cordão', np.stack([np.full(25, x), cy(x) + .0262 * np.cos(a), .0160 * np.sin(a)], 1), .0036, 8)
    for z, q in ((.004, 0), (-.005, .012)):
        u = np.linspace(0, 1, 14)
        cano(M, 'Cordão', np.stack([-.177 + .02 * np.sin(u * 2.4) + q * u, -.024 - u * (.085 - q), z + .006 * np.sin(u * 5)], 1), .0030, 8)
        e = np.array([-.177 + .02 * np.sin(2.4) + q, -.024 - (.085 - q), z + .006 * np.sin(5)])
        cano(M, 'Ouro', [e, e + [0, -.007, 0]], .0045, 8); cano(M, 'Cordão', [e + [0, -.007, 0], e + [.001, -.030, 0]], [.0040, .0062], 8)


# ------------------------------------------------------------------ gravação
def lin(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return [*np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).tolist(), 1]

def main():
    J = dict(asset=dict(version='2.0', generator='design/blender/lamina.py'), scene=0, scenes=[dict(nodes=[0, 1])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[])
    D = bytearray(); mats = list(CORES); tris = 0
    J['materials'] = [dict(name=m, pbrMetallicRoughness=dict(baseColorFactor=lin(CORES[m]), metallicFactor=.4, roughnessFactor=.4), doubleSided=m in ('Fita', 'Ouro')) for m in mats]
    def bloco(a, typ, ct, alvo):
        D.extend(bytes(-len(D) % 4)); b = a.tobytes()
        J['bufferViews'].append(dict(buffer=0, byteOffset=len(D), byteLength=len(b), target=alvo)); D.extend(b)
        x = dict(bufferView=len(J['bufferViews']) - 1, componentType=ct, count=len(a), type=typ)
        if typ == 'VEC3': x.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        J['accessors'].append(x); return len(J['accessors']) - 1
    def malha(nome, M, morph):
        nonlocal tris
        prims = []
        for m, T in M.p.items():
            v = np.array(T, '<f4'); n = np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]); area = np.linalg.norm(n, axis=1); v = v[area > 1e-12]; n = n[area > 1e-12]
            chave = np.round(v.reshape(-1, 3), 6); _, q = np.unique(chave, axis=0, return_inverse=True); q = q.ravel()
            face = np.repeat(n / np.linalg.norm(n, axis=1)[:, None], 3, 0); peso = np.repeat(n, 3, 0)
            # normais suaves, menos nas quinas com mais de 40 graus
            ordem = np.argsort(q, kind='stable'); S = np.empty_like(face); ini = np.flatnonzero(np.r_[True, np.diff(q[ordem]) > 0, True])
            for a, b in zip(ini, ini[1:]):
                g = ordem[a:b]; perto = (face[g] @ face[g].T) > .766; S[g] = perto @ peso[g]
            S /= np.maximum(1e-12, np.linalg.norm(S, axis=1))[:, None]
            tudo = np.concatenate([chave, np.round(S, 3)], 1); _, prim, inv = np.unique(tudo, axis=0, return_index=True, return_inverse=True)
            P, N, I = v.reshape(-1, 3)[prim].astype('<f4'), S[prim].astype('<f4'), inv.ravel().astype('<u2'); assert len(P) < 65536
            p = dict(attributes=dict(POSITION=bloco(P, 'VEC3', 5126, 34962), NORMAL=bloco(N, 'VEC3', 5126, 34962)), indices=bloco(I, 'SCALAR', 5123, 34963), material=mats.index(m))
            if morph: p['targets'] = [dict(POSITION=bloco((embainhada(P) - P).astype('<f4'), 'VEC3', 5126, 34962))]
            prims.append(p); tris += len(I) // 3
        x = dict(name=nome, primitives=prims)
        if morph: x.update(weights=[0], extras=dict(targetNames=['Embainhada']))
        J['meshes'].append(x); J['nodes'].append(dict(name=nome, mesh=len(J['meshes']) - 1))
    K, S = Malha(), Malha(); lamina(K); punho(K); bainha(S); malha('Katana', K, True); malha('Saya', S, False)
    D.extend(bytes(-len(D) % 4)); J['buffers'] = [dict(byteLength=len(D))]
    js = json.dumps(J, ensure_ascii=False, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    OUT.write_bytes(struct.pack('<4sIIII', b'glTF', 2, 28 + len(js) + len(D), len(js), 0x4e4f534a) + js + struct.pack('<II', len(D), 0x004e4942) + D)
    print(OUT.name, OUT.stat().st_size, 'bytes,', tris, 'triângulos, ponta em', round(COLAR + FIM * LONGA, 5))

if __name__ == '__main__': main()
