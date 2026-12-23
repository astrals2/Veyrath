"""Iara IX • reconstrução da protagonista. Parte da matriz (modelo anterior) só para rosto, corpo, esqueleto e molas.
blender -b --python design/blender/iara_v9.py    -> grava design/assets/characters/iara.vrm
Matriz: design/blender/.v6-cache/iara9/base.vrm (cópia do iara.vrm do commit 4f61a6a).
"""
import sys, shutil
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from atelier import *
from cabelo import Cranio, Malha, spline, textura, unit

T = Path(__file__).parent / '.v6-cache' / 'iara9'
T.mkdir(parents=True, exist_ok=True)
out = OUT / 'characters/iara.vrm'
base = T / 'base.vrm'
if not base.exists():
    shutil.copyfile(out, base)
j, d = load(base)
nodes, mats, meshes = j['nodes'], j['materials'], j['meshes']
rng = np.random.default_rng(7)
parent = {k: i for i, n in enumerate(nodes) for k in n.get('children', [])}


def pos(i):
    return vec(nodes[i].get('translation', [0] * 3)) + (pos(parent[i]) if i in parent else 0)


A = lambda i: arr(j, d, i).copy()

# ---------------------------------------------------------------- crânio
face = meshes[0]['primitives'][7]
body = meshes[1]['primitives']
skull_parts = [face, body[3]]
V, F = [], []
for p in skull_parts:
    v = A(p['attributes']['POSITION']); f = A(p['indices']).reshape(-1, 3)
    m = len(V); V += list(v); F += list(f + m)
HEAD = 20
hb = A(body[3]['attributes']['POSITION'])[np.unique(A(body[3]['indices']))]
center = np.array([0.0, (hb[:, 1].max() + 1.50) / 2 + 0.004, (hb[:, 2].min() + 0.085) / 2])
S = Cranio(V, F, center)
print('centro', center.round(3), 'topo', hb[:, 1].max())

# ---------------------------------------------------------------- remover o cabelo antigo
del body[3]
meshes[1]['primitives'] = body
meshes[2]['primitives'] = []
traje = meshes[3]['primitives']
OLD_HAIR = {16, 17, 18, 32}
traje[:] = [p for p in traje if p['material'] not in OLD_HAIR]
nodes[165].pop('mesh'); nodes[165].pop('skin', None)

# ---------------------------------------------------------------- mechas
roxo, prata = Malha(), Malha()
radial = lambda p: p - center


def head_bind(n):
    return [(HEAD, HEAD, 0.0)] * n


def chain_bind(ids, steps):
    r = []
    for s in steps:
        k = int(min(len(ids) - 2, max(0, s))); r.append((ids[k], ids[k + 1], float(np.clip(s - k, 0, 1))))
    return r


def uspan(wide=0.34):
    a = rng.random() * (1 - wide)
    return (a, a + wide)


tie_node = 167
tie = pos(tie_node)
tie_dir = unit(tie - center)
tie_base = S.at(tie_dir, 0.014)
print('amarra', tie.round(3))

# --- calota: mechas penteadas da linha do cabelo até a amarra
HAIRLINE = [(0, 47), (30, 42), (55, 24), (78, 6), (95, -4), (115, -22), (140, -34), (180, -40)]


def hairline(theta):
    t = abs(((theta + 180) % 360) - 180)
    return float(np.interp(t, *zip(*HAIRLINE)))


def sweep_cap(theta, lift, w, thick, phase):
    a = Cranio.dir(theta, hairline(theta))
    om = np.arccos(np.clip(np.dot(a, tie_dir), -1, 1))
    pts = []
    for t in np.linspace(0, 0.96, 12):
        dr = unit((np.sin((1 - t) * om) * a + np.sin(t * om) * tie_dir) / max(1e-4, np.sin(om)))
        bulge = lift * (0.45 + np.sin(pi * min(1, t * 1.05)) * 0.9)
        pts.append(S.at(dr, 0.0035 + bulge))
    pts = np.array(pts)
    t = np.linspace(0, 1, len(pts))
    ww = w * (0.55 + 0.45 * np.sin(pi * np.clip(t * 0.9 + 0.08, 0, 1))) * (1 - 0.72 * t ** 2)
    tk = thick * (0.3 + np.sin(pi * t) * 0.8)
    roxo.mecha(pts, ww, tk, radial, head_bind(len(pts)), uspan(), ridges=2, seg=9, soft=center, vspan=(0.02, 0.62))


for k in range(30):
    theta = -180 + k * 12 + rng.uniform(-2, 2)
    sweep_cap(theta, 0.005, 0.030, 0.0055, k)
for k in range(18):
    theta = -180 + k * 20 + 7 + rng.uniform(-3, 3)
    sweep_cap(theta, 0.0125, 0.019, 0.0052, k)

# --- franja prateada: pontas cheias, divididas, mais longas nas laterais
BANGS = [(-50, 1.555, .019), (-37, 1.575, .020), (-24, 1.597, .021), (-12, 1.588, .022), (0, 1.601, .020),
         (11, 1.586, .022), (23, 1.598, .021), (36, 1.574, .020), (49, 1.553, .019)]


def bang(theta, ytip, w, lift, thick, sway, bone):
    root = S.at(Cranio.dir(theta * 0.35 - 6, 74), 0.006)
    mid1 = S.at(Cranio.dir(theta * 0.75 - 3, 54), lift + 0.006)
    mid2 = S.at(Cranio.dir(theta * 0.97, 26), lift + 0.004)
    elev = np.degrees(np.arcsin(np.clip((ytip - center[1]) / 0.105, -1, 1)))
    tip = S.at(Cranio.dir(theta * 1.04 + sway, elev), lift - 0.001)
    tip[1] = ytip
    pts = spline([root, mid1, mid2, tip], 18)
    t = np.linspace(0, 1, 18)
    ww = w * np.clip(np.minimum(0.45 + t * 2.2, 1.0) * (1 - np.clip((t - .55) / .45, 0, 1) ** 1.6), .02, 1)
    tk = thick * np.clip(1 - t ** 3, .08, 1) * (0.35 + np.minimum(1, t * 3) * 0.65)
    ids = [HEAD, bone, bone + 1]
    prata.mecha(pts, ww, tk, radial, chain_bind(ids, np.clip((t - .3) * 2.4, 0, 1.6)), uspan(0.4), ridges=3,
                soft=center, vspan=(0.04, 0.9))


for i, (th, yt, w) in enumerate(BANGS):
    bone = 31 if th < -15 else 38 if th > 15 else 40
    bang(th, yt, w * 0.86, 0.0125 + 0.0025 * (i % 2), 0.0062, rng.uniform(-2, 3), bone)
for i, (th, yt, w) in enumerate(BANGS[:-1]):
    th2 = th + 6 + rng.uniform(-2, 2)
    bang(th2, yt + 0.008 + rng.uniform(0, .006), w * 0.42, 0.0185, 0.0038, rng.uniform(-5, 5),
         31 if th2 < -15 else 38 if th2 > 15 else 40)

# --- mechas longas prateadas emoldurando o rosto
for sign in (-1, 1):
    ids = [HEAD] + list(range(42, 47) if sign == 1 else range(47, 52))
    for k, (th, z, end, w) in enumerate([(54, .062, 1.415, .016), (60, .052, 1.452, .012), (50, .072, 1.475, .0065)]):
        root = S.at(Cranio.dir(sign * th * .6, 62), .012)
        a = S.at(Cranio.dir(sign * th, 28), .017)
        b = S.at(Cranio.dir(sign * (th + 8), -4), .016)
        c = np.array([sign * (.091 - k * .006), 1.505, z])
        e = np.array([sign * (.073 - k * .004), end, z + .006])
        pts = spline([root, a, b, c, e], 22)
        t = np.linspace(0, 1, 22)
        ww = w * np.minimum(.5 + t * 2, 1) * (1 - np.clip((t - .62) / .38, 0, 1) ** 1.4 * .97)
        prata.mecha(pts, ww, ww * .42 + .0004, radial, chain_bind(ids, np.interp(t, [0, .34, .6, .82, 1], [0, 1, 2, 3, 4.4])),
                    uspan(), ridges=3, soft=center, vspan=(0.04, 0.97))

# --- laterais e nuca roxas, até abaixo do queixo
for sign in (-1, 1):
    for k, (th, end, w, lift) in enumerate([(70, 1.452, .022, .018), (86, 1.425, .025, .014), (100, 1.47, .02, .02),
                                            (116, 1.405, .026, .012), (134, 1.445, .024, .016), (152, 1.41, .025, .012),
                                            (168, 1.44, .022, .015)]):
        root = S.at(Cranio.dir(sign * th * .8, 48), .008)
        a = S.at(Cranio.dir(sign * th, 12), lift + .006)
        b = S.at(Cranio.dir(sign * th, -24), lift + .008)
        x, z = np.sin(np.radians(sign * th)), np.cos(np.radians(th))
        c = np.array([x * .100, 1.49, center[2] + z * .100])
        e = np.array([x * .078, end, center[2] + z * .088 + .01])
        if th < 80:
            e = np.array([sign * .087, end, .03])
        pts = spline([root, a, b, c, e], 22)
        t = np.linspace(0, 1, 22)
        ww = w * np.minimum(.45 + t * 2, 1) * (1 - np.clip((t - .42) / .58, 0, 1) ** 1.15 * .97)
        roxo.mecha(pts, ww, ww * .3 + .0008, radial, head_bind(22), uspan(), ridges=3, soft=center, vspan=(0.08, 0.93))
        # ponta solta por cima, curta e virada para fora: quebra o corte reto
        flick = e + [x * .026, .030 + .022 * (k % 3), z * .022]
        pts = spline([b + [x * .006, 0, z * .006], c + [x * .009, -.008, z * .009], flick], 14)
        t = np.linspace(0, 1, 14)
        ww = w * .5 * np.sin(pi * (.12 + .88 * t)) ** .8 * (1 - t ** 3 * .9)
        roxo.mecha(pts, ww, ww * .34 + .0005, radial, head_bind(14), uspan(.25), ridges=2, soft=center, vspan=(0.3, 0.95))

# --- rabo de cavalo: massa em três camadas presa às correntes existentes
springs = j['extensions']['VRMC_springBone']['springs']
core = next(s for s in springs if s.get('name') == 'Rabo alto')
core_ids = [x['node'] for x in core['joints']]
sides = []
for k in range(7):
    s = next(s for s in springs if s.get('name') == 'Anil %d' % k)
    sides.append([x['node'] for x in s['joints']])
pon = np.array([pos(i) for i in core_ids])
# rabo: sobe na amarra, arqueia e cai até o quadril
path_ctrl = [tie + [0, -.012, .012], tie + [0, .040, -.040], tie + [0, .040, -.100]] + [p for p in pon[3:]]
path_ctrl[-1] = pon[-1] + [0, -.075, .012]
spine = spline(path_ctrl, 64)
for _ in range(10):  # tira quinas
    spine[1:-1] = spine[1:-1] * .5 + (spine[:-2] + spine[2:]) * .25
NS = len(spine)
side_axis = np.array([1.0, 0, 0])


def tail_lock(phi, rad, w, thick, length, wave, phase, chain, malha=roxo, vs=(0.06, 1.0), curl=0.0):
    n = 30
    t = np.linspace(0, 1, n)
    pts = []
    for i, u in enumerate(t):
        s = u * length * (NS - 1)
        k = int(min(NS - 2, s)); f = s - k
        p = spine[k] * (1 - f) + spine[k + 1] * f
        tan = unit(spine[min(k + 1, NS - 1)] - spine[max(k - 1, 0)])
        e1 = unit(np.cross(tan, side_axis)); e2 = unit(np.cross(e1, tan))
        a = phi + curl * u + 0.22 * np.sin(u * 5 + phase)
        swell = 0.16 + np.sin(pi * np.clip(u * 0.93 + 0.04, 0, 1)) ** 0.8 + 0.55 * max(0, u - .7)
        r = rad * swell
        offset = e2 * np.cos(a) * r * (0.9 + 1.5 * np.clip((u - .22) / .4, 0, 1)) + e1 * np.sin(a) * r * 0.85
        offset += e2 * wave * np.sin(u * 7.5 + phase) * u * u
        pts.append(p + offset)
    pts = np.array(pts)

    def outward(p):
        i = int(np.argmin(((spine - p) ** 2).sum(1)))
        o = p - spine[i]
        return o if np.linalg.norm(o) > 1e-4 else np.array([0, 0, -1.0])

    ww = w * (0.30 + 0.70 * np.sin(pi * np.clip(t * 0.82 + 0.06, 0, 1)) ** 0.7) * (1 - np.clip((t - .70) / .30, 0, 1) ** 1.25 * .985)
    tk = thick * (0.45 + 0.55 * np.sin(pi * t)) * (1 - t ** 5 * .9)
    steps = np.clip(t * length * 7.6 - 0.25, 0, 6.999)
    malha.mecha(pts, ww, tk, outward, chain_bind(chain, steps), uspan(), ridges=3, seg=9, vspan=vs)


def chain_for(phi):
    return sides[int(round((phi % (2 * pi)) / (2 * pi / 7))) % 7]


for k in range(9):  # miolo: dá volume e esconde o vazio
    phi = k * 2 * pi / 9
    tail_lock(phi, .018, .050, .017, .80 + .06 * (k % 3), .006, k, chain_for(phi), vs=(0.05, 0.92))
for k in range(14):  # corpo
    phi = k * 2 * pi / 14 + .2
    tail_lock(phi, .040, .038, .012, .70 + .3 * (k % 5) / 4, .018, k * .5, chain_for(phi), curl=.35)
for k in range(11):  # pontas soltas
    phi = k * 2.399963
    tail_lock(phi, .048, .022, .0066, .50 + .48 * rng.random(), .030, k * .7, chain_for(phi), curl=.6)
# nó da amarra
for k in range(12):
    a = k * 2 * pi / 12
    tan = unit(spine[3] - spine[0]); e1 = unit(np.cross(tan, side_axis)); e2 = unit(np.cross(e1, tan))
    ring = e2 * np.cos(a) + e1 * np.sin(a)
    pts = spline([tie_base + ring * .027 - tie_dir * .006, tie + ring * .024, spine[6] + ring * .026], 9)
    t = np.linspace(0, 1, 9)
    roxo.mecha(pts, .017 * np.sin(pi * (t * .8 + .1)), .007 * np.sin(pi * (t * .8 + .1)), lambda p, r=ring: r,
               head_bind(9), uspan(), ridges=2, vspan=(0.12, 0.5))

# ---------------------------------------------------------------- materiais
def add_image(name, payload):
    j['images'].append(dict(name=name, mimeType='image/png', bufferView=block(j, d, payload)))
    j['textures'].append(dict(source=len(j['images']) - 1, sampler=0))
    return len(j['textures']) - 1


t_roxo = add_image('CabeloRoxo', textura(T / 'roxo.png', '2a2063', '4c3a96', '8a62c8', 'd2c4ff', 3, anel=(0.24, 0.085)))
t_prata = add_image('CabeloPrata', textura(T / 'prata.png', 'b9b3d6', 'e9e7f6', 'd9d0f4', 'ffffff', 5, anel=(0.3, 0.06)))


def lin(c):
    return [float(x) for x in rgb(c)]


def hair_mat(name, tex, shade, outline, rim):
    mats.append(dict(
        name=name, doubleSided=False, alphaMode='OPAQUE',
        pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], baseColorTexture=dict(index=tex), metallicFactor=0, roughnessFactor=.8),
        extensions={'VRMC_materials_mtoon': dict(
            specVersion='1.0', shadeColorFactor=lin(shade), shadeMultiplyTexture=dict(index=tex),
            shadingShiftFactor=-0.08, shadingToonyFactor=0.86, giEqualizationFactor=0.9,
            parametricRimColorFactor=lin(rim), parametricRimFresnelPowerFactor=4.0, parametricRimLiftFactor=0.0,
            rimLightingMixFactor=0.8, outlineWidthMode='worldCoordinates', outlineWidthFactor=0.00085,
            outlineColorFactor=lin(outline), outlineLightingMixFactor=0.35)}))
    return len(mats) - 1


m_roxo = hair_mat('Cabelo roxo', t_roxo, 'a58fd4', '1a1240', '4a3aa0')
m_prata = hair_mat('Cabelo prata', t_prata, 'b7abd9', '574a7c', '6a5cb0')

skin = j['skins'][3]
joints = skin['joints']
for M in (roxo, prata):
    for a, b, t in M.w:
        for k in (a, b):
            if k not in joints:
                joints.append(k)
ib = np.tile(np.eye(4).reshape(1, 16), (len(joints), 1))
ib[:, 12:15] = [-pos(k) for k in joints]
skin['inverseBindMatrices'] = acc(j, d, ib, 'MAT4')
for mat, M in ((m_roxo, roxo), (m_prata, prata)):
    ji = [[joints.index(a), joints.index(b), 0, 0] for a, b, t in M.w]
    wt = [[1 - t, t, 0, 0] for a, b, t in M.w]
    at = dict(POSITION=acc(j, d, np.array(M.v)), NORMAL=acc(j, d, np.array(M.n)), TEXCOORD_0=acc(j, d, M.uv, 'VEC2'),
              JOINTS_0=acc(j, d, ji, 'VEC4', 5123), WEIGHTS_0=acc(j, d, wt, 'VEC4'))
    traje.append(dict(material=mat, indices=acc(j, d, np.ravel(M.f), 'SCALAR', 5123 if len(M.v) < 65535 else 5125), attributes=at))
    print('cabelo', mats[mat]['name'], len(M.v), 'verts', len(M.f), 'tris')


# ---------------------------------------------------------------- física: colisores e peças que eram rígidas
sp = j['extensions']['VRMC_springBone']


def node_id(name):
    return next(i for i, n in enumerate(nodes) if n.get('name') == name)


def collider(node, offset, radius, tail=None):
    shape = dict(capsule=dict(offset=list(offset), radius=radius, tail=list(tail))) if tail is not None else dict(sphere=dict(offset=list(offset), radius=radius))
    sp['colliders'].append(dict(node=node, shape=shape))
    return len(sp['colliders']) - 1


def group(name, ids):
    sp['colliderGroups'].append(dict(name=name, colliders=ids))
    return len(sp['colliderGroups']) - 1


legs, arms = [], []
for side in 'LR':
    up, low = node_id('J_Bip_%s_UpperLeg' % side), node_id('J_Bip_%s_LowerLeg' % side)
    legs.append(collider(up, [0, 0, 0], .074, (pos(low) - pos(up)).tolist()))
    fore, hand = node_id('J_Bip_%s_LowerArm' % side), node_id('J_Bip_%s_Hand' % side)
    arms.append(collider(fore, [0, 0, 0], .036, (pos(hand) - pos(fore)).tolist()))
    arms.append(collider(hand, ((pos(hand) - pos(fore)) * .3).tolist(), .038))
hip = node_id('J_Bip_C_Hips')
pelvis = collider(hip, [-.052, -.035, -.008], .108, [.052, -.035, -.008])
g_legs = group('Pernas', legs + [pelvis])
g_arms = group('Bracos', arms)
for sg in sp['springs']:
    name = sg.get('name', '')
    add = []
    if 'Skirt' in name:
        add = [g_legs, g_arms]
        for jt in sg['joints']:
            jt.update(hitRadius=.028, gravityPower=.06, gravityDir=[0, -1, 0], dragForce=.5, stiffness=1.9)
    elif name.startswith(('Anil', 'Rabo', 'Len')):
        add = [g_legs, g_arms]
    elif name == 'Lanterna':
        add = [g_legs, g_arms]
    if add:
        sg['colliderGroups'] = sg.get('colliderGroups', []) + add


def new_bone(name, par, at):
    k = len(nodes)
    nodes[par].setdefault('children', []).append(k)
    nodes.append(dict(name=name, translation=(np.asarray(at) - pos(par)).tolist()))
    parent[k] = par
    return k


def spring_chain(name, anchor, points, stiffness, drag, gravity, radius, groups):
    ids, par = [], anchor
    for i, pt in enumerate(points):
        par = new_bone('%s_%d' % (name, i), par, pt)
        ids.append(par)
    sp['springs'].append(dict(name=name, colliderGroups=groups, joints=[
        dict(node=k, hitRadius=radius, stiffness=stiffness, gravityPower=gravity, gravityDir=[0, -1, 0], dragForce=drag) for k in ids]))
    return ids


def reweight(prim, select, chain, ys):
    """Vértices selecionados (índices) passam a seguir a corrente conforme a altura (ys decrescente)."""
    at = prim['attributes']
    P, J, W = A(at['POSITION']), A(at['JOINTS_0']).astype(np.uint16), A(at['WEIGHTS_0']).astype(np.float32)
    for k in chain:
        if k not in joints:
            joints.append(k)
    for v in select:
        u = float(np.interp(-P[v, 1], -np.asarray(ys), np.arange(len(ys))))
        k = int(min(len(chain) - 2, u)); t = min(1.0, u - k)
        J[v] = [joints.index(chain[k]), joints.index(chain[k + 1]), 0, 0]
        W[v] = [1 - t, t, 0, 0]
    at['JOINTS_0'] = acc(j, d, J, 'VEC4', 5123)
    at['WEIGHTS_0'] = acc(j, d, W, 'VEC4')


# fita de seda atrás do rabo: uma corrente por ponta
ribbon = next(p for p in traje if mats[p['material']]['name'] == 'Seda cobalto')
P = A(ribbon['attributes']['POSITION']); used_v = np.unique(A(ribbon['indices']))
g_head = 0
for sign in (-1, 1):
    ids_v = [v for v in used_v if P[v, 0] * sign > 0]
    if not ids_v:
        continue
    q = P[ids_v]
    top, bot = q[:, 1].max(), q[:, 1].min()
    ys = np.linspace(top, bot, 4)
    pts = [q[np.abs(q[:, 1] - y) < (top - bot) / 5].mean(0) for y in ys]
    pts = [np.array([c[0], y, c[2]]) for c, y in zip(pts, ys)]
    ch = spring_chain('FitaAmarra%d' % (sign + 1), HEAD, pts, 1.2, .42, .12, .012, [0, 2])
    reweight(ribbon, ids_v, ch, ys)
    print('fita', len(ids_v), round(top, 3), round(bot, 3))

# brincos: tudo o que é da cabeça, baixo e junto das orelhas
ears = {-1: [], 1: []}
for prim in traje:
    at = prim['attributes']
    if mats[prim['material']]['name'].startswith('Cabelo'):
        continue
    P = A(at['POSITION']); J = A(at['JOINTS_0']); W = A(at['WEIGHTS_0'])
    for v in np.unique(A(prim['indices'])):
        head_w = sum(W[v, k] for k in range(4) if joints[J[v, k]] == HEAD)
        if head_w > .9 and 1.44 < P[v, 1] < 1.565 and abs(P[v, 0]) > .07:
            ears[1 if P[v, 0] > 0 else -1].append((prim, v, P[v]))
for sign, items in ears.items():
    if not items:
        continue
    q = np.array([x[2] for x in items])
    top, bot = q[:, 1].max(), q[:, 1].min()
    pivot = q[q[:, 1] > top - .006].mean(0)
    ys = [top, (top + bot) / 2 - .004, bot - .006]
    ch = spring_chain('Brinco%d' % (sign + 1), HEAD, [np.array([pivot[0], y, pivot[2]]) for y in ys], 1.6, .35, .25, .006, [1])
    for prim in {id(x[0]): x[0] for x in items}.values():
        # o gancho no lóbulo fica firme: o primeiro osso cobre o topo
        reweight(prim, [v for pr, v, _ in items if pr is prim], ch, ys)
    print('brinco', sign, len(items), round(top, 3), round(bot, 3))


# ---------------------------------------------------------------- vestido repintado e cintura
pic = T / 'tops.png'
assert pic.exists(), 'rode antes: design/blender/pintar_roupa.py'
tops = next(m for m in mats if 'Tops' in m['name'])
ti = tops['pbrMetallicRoughness']['baseColorTexture']['index']
j['images'][j['textures'][ti]['source']] = dict(name='Vestido', mimeType='image/png', bufferView=block(j, d, pic.read_bytes()))

j['images'].append(dict(name='VestidoNormal', mimeType='image/png', bufferView=block(j, d, (T / 'tops_n.png').read_bytes())))
j['textures'].append(dict(source=len(j['images']) - 1, sampler=0))
tops['normalTexture'] = dict(index=len(j['textures']) - 1, scale=.55)


def shrink_clasp():
    """O cristal do broche era grande demais: 62% do tamanho, em torno da amarra."""
    for prim in traje:
        at = prim['attributes']
        name = mats[prim['material']]['name']
        if name.startswith('Cabelo'):
            continue
        P = A(at['POSITION']); J = A(at['JOINTS_0']); W = A(at['WEIGHTS_0'])
        head = np.array([sum(W[v, k] for k in range(4) if joints[J[v, k]] == HEAD) > .9 for v in range(len(P))])
        sel = head & (P[:, 1] > 1.69) & (P[:, 2] < -.03)
        if not sel.any():
            continue
        pivot = tie + [0, .012, 0]
        P[sel] = pivot + (P[sel] - pivot) * .62
        print('broche menor', name, int(sel.sum()))
        at['POSITION'] = acc(j, d, P)


shrink_clasp()

def components(prim):
    P = A(prim['attributes']['POSITION']); Fc = A(prim['indices']).reshape(-1, 3)
    key = {}
    wid = np.array([key.setdefault(tuple(np.round(v, 4)), len(key)) for v in P])
    up = list(range(len(key)))

    def root(x):
        while up[x] != x:
            up[x] = up[up[x]]; x = up[x]
        return x
    for a, b, c in wid[Fc]:
        up[root(b)] = root(a); up[root(c)] = root(a)
    g = {}
    for i, tri in enumerate(Fc):
        g.setdefault(root(wid[tri[0]]), []).append(i)
    return P, Fc, list(g.values())


def prune(prim, drop):
    """Remove as peças soltas para as quais drop(nome, n, lo, hi) é verdadeiro."""
    name = mats[prim['material']]['name']
    P, Fc, comps = components(prim)
    keep = []
    for tris in comps:
        v = P[np.unique(Fc[tris])]
        if not drop(name, len(tris), v.min(0), v.max(0)):
            keep += tris
    if len(keep) < len(Fc):
        print('tirado', name, len(Fc) - len(keep), 'tris')
        prim['indices'] = acc(j, d, Fc[sorted(keep)].ravel(), 'SCALAR', 5125 if len(P) > 65535 else 5123)


rings = []


def loose(name, n, lo, hi):
    size, c = hi - lo, (lo + hi) / 2
    if n == 248 and lo[2] < -.14 and .9 < c[1] < 1.1 and c[0] > .03:
        return True  # bolsa antiga (bola sem forma, em cima da lanterna)
    if name == 'Pesponto' and n == 284 and size[0] > .25:
        return True  # filetes dourados soltos em volta do cinto
    if n == 296 and c[0] > .15 and 1.05 < c[1] < 1.15:
        if name.startswith('Lat'):
            rings.append(1)
            return len(rings) > 1  # fica um aro, o da lanterna
        return True  # alça de couro que flutuava sobre o aro
    return False


for prim in list(traje):
    if not mats[prim['material']]['name'].startswith('Cabelo'):
        prune(prim, loose)
traje[:] = [p for p in traje if j['accessors'][p['indices']]['count']]


# bolsa de couro nova, no quadril direito (a lanterna fica no esquerdo)
def superbox(center, half, yaw, e=.35, nu=28, nv=18):
    sg = lambda x: np.sign(x) * np.abs(x) ** e
    R = np.array([[np.cos(yaw), 0, np.sin(yaw)], [0, 1, 0], [-np.sin(yaw), 0, np.cos(yaw)]])
    V, N, UV, F = [], [], [], []
    for i in range(nv + 1):
        a = -np.pi / 2 + np.pi * i / nv
        for k in range(nu + 1):
            b = 2 * np.pi * k / nu
            q = np.array([sg(np.cos(a)) * sg(np.cos(b)), sg(np.sin(a)), sg(np.cos(a)) * sg(np.sin(b))])
            taper = 1 - .10 * (q[1] + 1) / 2
            p = q * half * [taper, 1, taper]
            nrm = unit(np.sign(q) * np.abs(q) ** (2 / e - 1) / half)
            V.append(center + R @ p); N.append(R @ nrm); UV.append([k / nu, i / nv])
    for i in range(nv):
        for k in range(nu):
            x = i * (nu + 1) + k
            F += [(x, x + nu + 1, x + nu + 2), (x, x + nu + 2, x + 1)]
    return V, N, UV, F


def add_part(mat, pieces, bone):
    V, N, UV, F = [], [], [], []
    for v, n, uv, f in pieces:
        m = len(V); V += v; N += n; UV += uv; F += [tuple(m + i for i in t) for t in f]
    if bone not in joints:
        joints.append(bone)
    ji = [[joints.index(bone), 0, 0, 0]] * len(V)
    wt = [[1, 0, 0, 0]] * len(V)
    traje.append(dict(material=mat, indices=acc(j, d, np.ravel(F), 'SCALAR', 5123), attributes=dict(
        POSITION=acc(j, d, np.array(V)), NORMAL=acc(j, d, np.array(N)), TEXCOORD_0=acc(j, d, UV, 'VEC2'),
        JOINTS_0=acc(j, d, ji, 'VEC4', 5123), WEIGHTS_0=acc(j, d, wt, 'VEC4'))))


def flat_mat(name, color, shade, outline=.0011):
    mats.append(dict(name=name, doubleSided=True, pbrMetallicRoughness=dict(baseColorFactor=[*lin(color), 1], metallicFactor=0, roughnessFactor=.8),
                     extensions={'VRMC_materials_mtoon': dict(specVersion='1.0', shadeColorFactor=lin(shade), shadingShiftFactor=-.05, shadingToonyFactor=.9,
                                 parametricRimColorFactor=lin('3a2a30'), parametricRimFresnelPowerFactor=4.0, rimLightingMixFactor=1.0,
                                 outlineWidthMode='worldCoordinates', outlineWidthFactor=outline, outlineColorFactor=lin('1c0f10'))}))
    return len(mats) - 1


def lin(c):
    return [float(x) for x in rgb(c)]


HIPS = node_id_ = next(i for i, n in enumerate(nodes) if n.get('name') == 'J_Bip_C_Hips')
ang = np.radians(-128)  # atrás, à direita
radial_o = np.array([np.sin(ang), 0, np.cos(ang)])
bag = np.array([0, 1.015, .012]) + radial_o * .168
tang = np.array([radial_o[2], 0, -radial_o[0]])
m_leather = flat_mat('Bolsa couro', '7a4632', '43222a')
m_flap = flat_mat('Bolsa aba', '94583a', '52282c')
m_gold = flat_mat('Bolsa latao', 'e0aa4c', '8a5522', .0006)
add_part(m_leather, [superbox(bag, np.array([.050, .052, .027]), ang)], HIPS)
add_part(m_flap, [superbox(bag + [0, .027, 0] + radial_o * .004, np.array([.055, .028, .031]), ang)]
         + [superbox(bag + [0, .066, 0] + tang * s * .030 - radial_o * .010, np.array([.009, .030, .006]), ang, .25, 12, 8) for s in (-1, 1)], HIPS)
add_part(m_gold, [superbox(bag + [0, .006, 0] + radial_o * .034, np.array([.012, .014, .005]), ang, .5, 16, 10)]
         + [superbox(bag + [0, .078, 0] + tang * s * .030 - radial_o * .006, np.array([.011, .006, .007]), ang, .4, 12, 8) for s in (-1, 1)], HIPS)


# ---------------------------------------------------------------- limpeza e gravação
def finish():
    ib = np.tile(np.eye(4).reshape(1, 16), (len(joints), 1))
    ib[:, 12:15] = [-pos(k) for k in joints]
    skin['inverseBindMatrices'] = acc(j, d, ib, 'MAT4')
    used = set()
    for m in meshes:
        for p in m['primitives']:
            used.add(p['indices']); used.update(p['attributes'].values())
            for tg in p.get('targets', []):
                used.update(tg.values())
    used.update(s['inverseBindMatrices'] for s in j['skins'])
    remap = {i: k for k, i in enumerate(sorted(used))}
    j['accessors'] = [j['accessors'][i] for i in sorted(used)]
    for m in meshes:
        for p in m['primitives']:
            p['indices'] = remap[p['indices']]
            for attr in [p['attributes'], *p.get('targets', [])]:
                for name in attr:
                    attr[name] = remap[attr[name]]
    for s in j['skins']:
        s['inverseBindMatrices'] = remap[s['inverseBindMatrices']]
    empty = [i for i, m in enumerate(meshes) if not m['primitives']]
    for i in sorted(empty, reverse=True):
        del meshes[i]
        for n in nodes:
            if n.get('mesh', -1) > i:
                n['mesh'] -= 1
    buf = compact(j, d)
    tmp = T / 'iara9.vrm'
    save(tmp, j, buf)
    shutil.copyfile(tmp, out)


finish()
