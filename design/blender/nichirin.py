# Substituído por montante.py. Arquivo histórico.
"""Game-ready Nichirin: lighter meshes of the user's sword + a saya (sheath) modelled around the blade.

blender --background --python design/blender/nichirin.py -- <Nichirin.glb>
Writes design/assets/weapons/nichirin.glb with the nodes `Katana` and `Saya`, both in the sword's own space
(glTF: blade along +X, edge towards -Y), so "sheathed" is simply the same transform for the two.
"""
import bpy, math, os, sys
from mathutils import Vector

SRC = sys.argv[sys.argv.index("--") + 1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "weapons", "nichirin.glb")

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]

# the wrap and the ray-skin pearls carry 115k of the 150k triangles and are seen from metres away
RATIO = {"Tsukamaki": 0.07, "Pérolas": 0.1, "Ferragem": 0.3, "Rebite": 0.35, "Nó": 0.6, "Samegawa": 0.7}
for o in meshes:
    world = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = world
    if o.data.users > 1:
        o.data = o.data.copy()
    r = RATIO.get(o.name)
    if r:
        m = o.modifiers.new("lod", "DECIMATE")
        m.ratio = r
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=m.name)

# blade profile (Blender space: X = length, Z = glTF Y = width, Y = thickness)
blade = next(o for o in meshes if o.name.startswith("L"))
pts = [blade.matrix_world @ v.co for v in blade.data.vertices]
x0, x1 = min(p.x for p in pts), max(p.x for p in pts)
samples = []
for i in range(17):
    x = x0 + (x1 - x0) * i / 16
    near = [p.z for p in pts if abs(p.x - x) < 0.03]
    if len(near) > 1 and max(near) - min(near) > 0.02:
        samples.append((x, (max(near) + min(near)) / 2))


def fit_quadratic(data):
    """Least squares z = a x² + b x + c (the sori of the blade)."""
    S = [sum(x ** k for x, _ in data) for k in range(5)]
    T = [sum(z * x ** k for x, z in data) for k in range(3)]
    A = [[S[4], S[3], S[2], T[2]], [S[3], S[2], S[1], T[1]], [S[2], S[1], S[0], T[0]]]
    for c in range(3):
        for r in range(c + 1, 3):
            f = A[r][c] / A[c][c]
            A[r] = [a - f * b for a, b in zip(A[r], A[c])]
    sol = [0, 0, 0]
    for r in (2, 1, 0):
        sol[r] = (A[r][3] - sum(A[r][k] * sol[k] for k in range(r + 1, 3))) / A[r][r]
    return sol


a, b, c = fit_quadratic(samples)
curve = lambda x: a * x * x + b * x + c


def material(name, hexa, rough, metal):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes["Principled BSDF"]
    lin = lambda v: (v / 255) ** 2.2
    n.inputs["Base Color"].default_value = (*[lin(int(hexa[i:i + 2], 16)) for i in (0, 2, 4)], 1)
    n.inputs["Roughness"].default_value = rough
    n.inputs["Metallic"].default_value = metal
    return m


LACQUER = material("saya_laca", "241015", 0.25, 0.1)
EMBER = material("saya_chama", "c4301c", 0.4, 0.0)
FLAME = material("saya_labareda", "f07a1e", 0.4, 0.0)
GOLD = material("saya_ouro", "d9a83e", 0.3, 0.9)
CORD = material("saya_sageo", "a8231c", 0.8, 0.0)


def loft(name, xa, xb, half_w, half_t, mat, seg=40, sides=16, cap=True, shift=lambda u: 0.0, scale=lambda u: 1.0):
    """Elliptic tube following the blade curve from xa to xb."""
    V, F = [], []
    for i in range(seg + 1):
        u = i / seg
        x = xa + (xb - xa) * u
        s = scale(u)
        for k in range(sides):
            t = 2 * math.pi * k / sides
            V.append((x, math.sin(t) * half_t * s, curve(x) + shift(u) + math.cos(t) * half_w * s))
    for i in range(seg):
        for k in range(sides):
            j = i * sides + k
            n = i * sides + (k + 1) % sides
            F.append((j, j + sides, n + sides, n))
    if cap:
        F.append(tuple(range(sides)))
        F.append(tuple(reversed(range(seg * sides, (seg + 1) * sides))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(V, [], F)
    mesh.update()
    mesh.materials.append(mat)
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    return o


MOUTH, END = -0.228, x1 + 0.03
W, T = 0.025, 0.0135
round_end = lambda u: 1.0 if u < 0.94 else max(0.35, math.cos((u - 0.94) / 0.06 * math.pi / 2))
saya = [loft("body", MOUTH, END, W, T, LACQUER, seg=56, scale=round_end)]
saya.append(loft("koiguchi", MOUTH, MOUTH + 0.035, W * 1.14, T * 1.2, GOLD, seg=4))
saya.append(loft("kojiri", END - 0.075, END + 0.004, W * 1.08, T * 1.14, GOLD, seg=8,
                 scale=lambda u: 1.0 if u < 0.5 else max(0.35, math.cos((u - 0.5) / 0.5 * math.pi / 2.4))))
for k, x in enumerate((MOUTH + 0.05, END - 0.1)):
    saya.append(loft(f"band{k}", x, x + 0.012, W * 1.07, T * 1.1, GOLD, seg=2))
# flames licking down from the mouth, one tongue after the other
for k, (start, length, amp, mat) in enumerate((
        (MOUTH + 0.06, 0.27, 0.010, EMBER), (MOUTH + 0.06, 0.18, -0.012, EMBER),
        (MOUTH + 0.062, 0.15, 0.004, FLAME), (MOUTH + 0.33, 0.12, -0.006, EMBER))):
    saya.append(loft(f"flame{k}", start, start + length, W * 0.36, T * (1.035 + k * 0.004), mat, seg=20, cap=False,
                     shift=lambda u, amp=amp: amp * math.sin(u * math.pi * 1.7), scale=lambda u: max(0.02, (1 - u) ** 0.8)))
# sageo: wrapped cord at the kurigata and two tails
kx = MOUTH + 0.13
saya.append(loft("kurigata", kx - 0.018, kx + 0.018, W * 1.1, T * 1.5, GOLD, seg=4))
for k in range(5):
    x = kx - 0.014 + k * 0.007
    saya.append(loft(f"wrap{k}", x, x + 0.0055, W * 1.17, T * 1.62, CORD, seg=1))
for k, side in enumerate((-1, 1)):
    crv = bpy.data.curves.new(f"tail{k}", "CURVE")
    crv.dimensions = "3D"
    crv.bevel_depth = 0.0045
    crv.bevel_resolution = 2
    sp = crv.splines.new("BEZIER")
    P = [(kx, side * T * 1.6, curve(kx) - 0.01), (kx + 0.05, side * 0.034, curve(kx) - 0.06), (kx + 0.04 + 0.03 * k, side * 0.03, curve(kx) - 0.14)]
    sp.bezier_points.add(len(P) - 1)
    for bp, p in zip(sp.bezier_points, P):
        bp.co = Vector(p)
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    crv.materials.append(CORD)
    o = bpy.data.objects.new(f"tail{k}", crv)
    bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    saya.append(bpy.context.view_layer.objects.active)


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.name = o.data.name = name
    return o


katana = join(meshes, "Katana")
sheath = join(saya, "Saya")
for o in list(bpy.context.scene.objects):
    if o not in (katana, sheath):
        bpy.data.objects.remove(o)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True)
for o in (katana, sheath):
    o.data.calc_loop_triangles()
    print("TRIS", o.name, len(o.data.loop_triangles))
print("RANGE", round(x0, 3), round(x1, 3), "curve", [round(v, 4) for v in (a, b, c)])
