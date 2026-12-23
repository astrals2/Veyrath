"""Iara VIII • identidade do fogo azul. Troca o laço do rabo de cavalo por um broche com cristal de chama e pendura
uma lanterna de chama azul no quadril (com mola). Lê characters/iara.vrm da v7 (guardado em .v6-cache/iara8/base.vrm)
e grava characters/iara.vrm. Rodar de novo parte sempre da matriz v7.
uv run --with numpy python design/blender/iara_v8.py   (ou blender --background --python design/blender/iara_v8.py)
Nós vazios `ChamaBroche` e `ChamaLanterna` marcam onde o jogo acende as chamas (SCHEMA §36).
"""
import sys, types, shutil, copy
from math import pi, cos, sin
from pathlib import Path
import numpy as np
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
try:
    import bpy  # noqa: F401
except ImportError:  # atelier imports bpy only for painting, which this script does not do
    sys.modules['bpy'] = types.ModuleType('bpy')
    sys.modules['mathutils'] = types.ModuleType('mathutils')
    sys.modules['mathutils'].Vector = sys.modules['mathutils'].Matrix = None
from atelier import load, save, arr, acc, compact, pathmesh, norms, vec, OUT

T = Path(__file__).parent / '.v6-cache' / 'iara8'
T.mkdir(parents=True, exist_ok=True)
out = OUT / 'characters' / 'iara.vrm'
base = T / 'base.vrm'
if not base.exists():
    shutil.copyfile(out, base)
j, d = load(base)
assert 'iara8' not in j['asset'].get('extras', {}), 'a matriz precisa ser a v7'
j['asset']['extras']['iara8'] = 1
nodes, mats, meshes, sp = j['nodes'], j['materials'], j['meshes'], j['extensions']['VRMC_springBone']
dress = next(m for m in meshes if any(p['material'] == 22 for p in m['primitives']))
skin = j['skins'][next(n['skin'] for n in nodes if n.get('mesh') == meshes.index(dress))]
HEAD, HIPS_BELT = 20, 12
parent = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}


def pos(k):
    p = np.zeros(3)
    while k is not None:
        p += nodes[k].get('translation', [0, 0, 0])
        k = parent.get(k)
    return p


def bone(name, par, at):
    k = len(nodes)
    nodes[par].setdefault('children', []).append(k)
    nodes.append(dict(name=name, translation=(vec(at) - pos(par)).tolist()))
    parent[k] = par
    return k


# ---------- remove the old bow (every piece behind the head, above the nape) ----------
removed = 0
for p in dress['primitives']:
    f = arr(j, d, p['indices']).copy().reshape(-1, 3)
    v = arr(j, d, p['attributes']['POSITION']).copy()
    c = v[f].mean(1)
    cut = (c[:, 1] > 1.625) & (c[:, 2] < -0.06) & (np.abs(c[:, 0]) < 0.13) & (p['material'] in (19, 20, 21, 22, 23, 29))
    if cut.any():
        removed += int(cut.sum())
        p['indices'] = acc(j, d, f[~cut].ravel(), 'SCALAR', 5123)
dress['primitives'] = [p for p in dress['primitives'] if j['accessors'][p['indices']]['count']]


# ---------- materials ----------
def material(name, src, color, emissive=None, shade=None):
    m = copy.deepcopy(mats[src])
    m['name'] = name
    pbr = m['pbrMetallicRoughness']
    pbr.pop('baseColorTexture', None)
    lin = lambda h: [(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)]
    pbr['baseColorFactor'] = [*lin(color), 1]
    for k in ('emissiveTexture', 'normalTexture'):
        m.pop(k, None)
    m['emissiveFactor'] = lin(emissive) if emissive else [0, 0, 0]
    mt = m['extensions']['VRMC_materials_mtoon']
    mt.pop('shadeMultiplyTexture', None)
    mt['shadeColorFactor'] = lin(shade or color)
    mats.append(m)
    return len(mats) - 1


CRYSTAL = material('Cristal de chama', 24, '1c6fff', emissive='1f8fff', shade='0b2fb0')
CORE = material('Coracao da chama', 24, 'd8fbff', emissive='8fe8ff', shade='55c8ff')
GOLD = material('Ouro do fogo', 22, 'e9b552', shade='8a4a2a')
STEEL = material('Ferro azulado', 29, '2c3560', shade='141a38')
SILK = material('Seda cobalto', 19, '2447c8', shade='121e70')

geo = {}


def add(mat, verts, faces, joint):
    v = np.asarray(verts, float)
    g = geo.setdefault(mat, ([], [], [], [], []))
    m = len(g[0])
    g[0].extend(v)
    g[1].extend(norms(v, faces))
    g[2].extend([(x * 3 + z, y * 3) for x, y, z in v])
    g[3].extend([tuple(m + i for i in tri) for tri in faces])
    g[4].extend([joint] * len(v))


def tube(mat, pts, radii, joint, n=8, axis=(1, 0, 0), flat=1.0):
    radii = [radii] * len(pts) if np.isscalar(radii) else list(radii)
    add(mat, *pathmesh([vec(p) for p in pts], radii, [r * flat for r in radii], n=n, axis=axis), joint)


def ring(mat, centre, u, w, radius, r, joint, a0=0, a1=2 * pi, n=40, taper=False):
    c, u, w = vec(centre), vec(u), vec(w)
    ts = np.linspace(a0, a1, n)
    pts = [c + radius * (cos(t) * u + sin(t) * w) for t in ts]
    radii = [r * (max(0.12, sin(pi * i / (n - 1)) ** 0.6) if taper else 1) for i in range(n)]
    tube(mat, pts, radii, joint, axis=tuple(np.cross(u, w)))


def gem(mat, centre, up, height, radius, joint, sides=6):
    """Faceted crystal: flat shading through unshared vertices."""
    c, up = vec(centre), vec(up) / np.linalg.norm(up)
    u = np.cross(up, [0, 0, 1] if abs(up[2]) < 0.9 else [1, 0, 0])
    u /= np.linalg.norm(u)
    w = np.cross(up, u)
    belt = [c + radius * (cos(2 * pi * i / sides) * u + sin(2 * pi * i / sides) * w) - up * height * 0.12 for i in range(sides)]
    top, bottom = c + up * height * 0.62, c - up * height * 0.38
    verts, faces = [], []
    for i in range(sides):
        a, b = belt[i], belt[(i + 1) % sides]
        for tri in ((a, b, top), (b, a, bottom)):
            m = len(verts)
            verts.extend(tri)
            faces.append((m, m + 1, m + 2))
    add(mat, verts, faces, joint)


# ---------- hair clasp: gold band around the tail, two crescent horns, a blue flame crystal ----------
tail = pos(167)
axis = pos(168) - tail
axis /= np.linalg.norm(axis)
side = np.array([1.0, 0, 0])
up = np.cross(axis, side)
up /= np.linalg.norm(up)
if up[1] < 0:
    up = -up
root = tail + axis * 0.012
ring(GOLD, root, side, up, 0.038, 0.0085, HEAD)
ring(STEEL, root + axis * 0.014, side, up, 0.033, 0.0045, HEAD)
crown = root + up * 0.045
# crescent opening upwards, seen from the back
ring(GOLD, crown + up * 0.028, side, up, 0.05, 0.0085, HEAD, pi * 0.9, pi * 2.1, taper=True)
ring(GOLD, crown + up * 0.028 + axis * 0.01, side, up, 0.034, 0.0045, HEAD, pi * 0.98, pi * 2.02, taper=True)
gem(CRYSTAL, crown + up * 0.028, up, 0.092, 0.02, HEAD)
gem(CORE, crown + up * 0.022, up, 0.04, 0.0085, HEAD)
for s in (-1, 1):
    gem(CRYSTAL, crown + up * 0.015 + side * s * 0.03, up + side * s * 0.45, 0.042, 0.0085, HEAD)
    # two short cobalt ribbons falling beside the tail
    pts = [root + side * s * (0.035 + 0.035 * t) + axis * (0.02 + 0.06 * t) - np.array([0, 0.19 * t * t + 0.02 * t, 0]) for t in np.linspace(0, 1, 12)]
    tube(SILK, pts, [0.013 * (1 - 0.35 * t) for t in np.linspace(0, 1, 12)], HEAD, n=6, flat=0.16)
    tube(GOLD, [pts[-1], pts[-1] - np.array([0, 0.018, 0])], [0.006, 0.0015], HEAD)
bone('ChamaBroche', HEAD, crown + up * 0.012)

# ---------- hip lantern, on a spring so it swings ----------
hang = vec([0.168, 1.092, -0.03])  # ring on the belt, left side
lamp = hang + vec([0.058, -0.135, -0.014])
l0 = bone('Lanterna_0', HIPS_BELT, hang)
l1 = bone('Lanterna_1', l0, lamp + vec([0, 0.055, 0]))
l2 = bone('Lanterna_2', l1, lamp - vec([0, 0.045, 0]))
bone('ChamaLanterna', l1, lamp - vec([0, 0.006, 0]))
ring(GOLD, hang, (0, 1, 0), (0, 0, 1), 0.016, 0.0035, HIPS_BELT)
for i in range(5):  # chain
    t0, t1 = i / 5, (i + 1.15) / 5
    a, b = hang + (lamp + vec([0, 0.07, 0]) - hang) * t0, hang + (lamp + vec([0, 0.07, 0]) - hang) * t1
    mid, half = (a + b) / 2, (b - a) / 2
    other = (1, 0, 0) if i % 2 else (0, 0, 1)
    ring(STEEL, mid, half / np.linalg.norm(half), other, float(np.linalg.norm(half)), 0.0022, l0, n=16)
X, Z = (1, 0, 0), (0, 0, 1)
for y, r, th, mat in ((0.047, 0.03, 0.006, GOLD), (0.036, 0.036, 0.0035, STEEL), (-0.044, 0.033, 0.006, GOLD), (-0.034, 0.038, 0.0035, STEEL)):
    ring(mat, lamp + vec([0, y, 0]), X, Z, r, th, l1)
for i in range(6):  # curved bars of the cage
    a = 2 * pi * i / 6
    out_dir = vec([cos(a), 0, sin(a)])
    tube(STEEL, [lamp + out_dir * (0.03 + 0.017 * sin(pi * t)) + vec([0, 0.046 - 0.09 * t, 0]) for t in np.linspace(0, 1, 11)], 0.0032, l1)
tube(GOLD, [lamp + vec([0, y, 0]) for y in (0.047, 0.058, 0.066, 0.072)], [0.03, 0.022, 0.01, 0.006], l1, n=16)
ring(GOLD, lamp + vec([0, 0.079, 0]), X, (0, 1, 0), 0.011, 0.003, l1, n=20)
tube(GOLD, [lamp + vec([0, y, 0]) for y in (-0.044, -0.056, -0.068, -0.082)], [0.026, 0.016, 0.007, 0.002], l1, n=16)
gem(CRYSTAL, lamp - vec([0, 0.004, 0]), (0, 1, 0), 0.07, 0.019, l1)
gem(CORE, lamp - vec([0, 0.01, 0]), (0, 1, 0), 0.034, 0.009, l1)
# the lantern must not sink into the skirt
sp['colliders'].append(dict(node=HIPS_BELT, shape=dict(capsule=dict(offset=(vec([0, 1.02, 0]) - pos(HIPS_BELT)).tolist(), tail=(vec([0, 0.86, 0]) - pos(HIPS_BELT)).tolist(), radius=0.175))))
sp.setdefault('colliderGroups', []).append(dict(name='Saia', colliders=[len(sp['colliders']) - 1]))
sp['springs'].append(dict(name='Lanterna', center=HIPS_BELT, colliderGroups=[len(sp['colliderGroups']) - 1], joints=[
    dict(node=k, hitRadius=0.035, stiffness=1.6, gravityPower=0.55, gravityDir=[0, -1, 0], dragForce=0.32) for k in (l0, l1, l2)]))

# ---------- write the new geometry into the outfit mesh ----------
joints = skin['joints']
for g in geo.values():
    for k in g[4]:
        if k not in joints:
            joints.append(k)
ib = np.tile(np.eye(4).reshape(1, 16), (len(joints), 1))
ib[:, 12:15] = [-pos(k) for k in joints]
skin['inverseBindMatrices'] = acc(j, d, ib, 'MAT4')
for mat, (v, n, uv, f, w) in geo.items():
    at = dict(POSITION=acc(j, d, v), NORMAL=acc(j, d, n), TEXCOORD_0=acc(j, d, uv, 'VEC2'),
              JOINTS_0=acc(j, d, [[joints.index(k), 0, 0, 0] for k in w], 'VEC4', 5123),
              WEIGHTS_0=acc(j, d, [[1, 0, 0, 0]] * len(w), 'VEC4'))
    dress['primitives'].append(dict(material=mat, indices=acc(j, d, np.ravel(f), 'SCALAR', 5123), attributes=at))

used = set()
for m in meshes:
    for p in m['primitives']:
        used.add(p['indices'])
        used.update(p['attributes'].values())
        for t in p.get('targets', []):
            used.update(t.values())
used.update(s['inverseBindMatrices'] for s in j['skins'])
remap = {idx: k for k, idx in enumerate(sorted(used))}
j['accessors'] = [j['accessors'][i] for i in sorted(used)]
for m in meshes:
    for p in m['primitives']:
        p['indices'] = remap[p['indices']]
        for attr in [p['attributes'], *p.get('targets', [])]:
            for name in attr:
                attr[name] = remap[attr[name]]
for s in j['skins']:
    s['inverseBindMatrices'] = remap[s['inverseBindMatrices']]
buf = compact(j, d)
target = T / 'iara8.vrm'
save(target, j, buf)
tris = sum(j['accessors'][p['indices']]['count'] // 3 for m in meshes for p in m['primitives'])
assert tris <= 120000, tris
shutil.copyfile(target, out)
print(f'iara8: -{removed} triângulos do laço, total {tris}, {target.stat().st_size / 1e6:.1f} MB')
