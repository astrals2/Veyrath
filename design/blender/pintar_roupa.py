"""Repinta o vestido a partir da textura original CC0 (máscaras suaves preservam as dobras).
uv run --with pillow --with numpy python design/blender/pintar_roupa.py   -> .v6-cache/iara9/tops.png
"""
import io, json, struct, os, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).parent
base = Path(tempfile.gettempdir()) / 'iara-art-v2' / 'Victoria_Rubin.vrm'
b = base.read_bytes(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bn = b[28 + n:]
m = next(m for m in j['materials'] if 'Tops' in m['name'])
t = m['pbrMetallicRoughness']['baseColorTexture']['index']
v = j['bufferViews'][j['images'][j['textures'][t]['source']]['bufferView']]; o = v.get('byteOffset', 0)
src = Image.open(io.BytesIO(bn[o:o + v['byteLength']])).convert('RGBA').resize((2048, 2048))
a = np.asarray(src, np.float32) / 255
rgb, alpha = a[..., :3], a[..., 3]
R, G, B = rgb[..., 0], rgb[..., 1], rgb[..., 2]
L = rgb @ np.array([.3, .59, .11], np.float32)
H = W = 2048
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) / 2  # coordenadas em 1024
rng = np.random.default_rng(11)
sm = lambda x, a0, a1: np.clip((x - a0) / (a1 - a0), 0, 1)
col = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
pink = sm(np.minimum(R - G, B - G * .96), .015, .10)
gold = sm(R - B, .30, .48) * sm(G - B, .14, .28)
sleeve = ((yy < 537) & ((xx < 268) | (xx > 756))).astype(np.float32)
bodice = ((yy < 537) & (sleeve == 0)).astype(np.float32)
skirt = (yy >= 537).astype(np.float32)


def shade(ref, k):
    """fator de dobra: luminância da pintura original em relação à base da região."""
    return np.clip(1 + (L - ref) * k, .55, 1.18)[..., None]


def lay(img, color, mask):
    img += (color - img) * np.clip(mask, 0, 1)[..., None]


img = np.zeros((H, W, 3), np.float32)
# mangas e blusa: linho cru, com sombra fria nas dobras
linen = col('f1e8d6') * shade(.96, 2.3)
linen += (col('b9a6b6') - col('f1e8d6')) * np.clip((.95 - L) * 3.2, 0, .55)[..., None]
img[:] = linen
# punhos: jade com renda dourada
cuff = sleeve * sm(yy, 418, 440)
jade = col('17806a') * shade(.86, 1.7)
lay(img, jade, cuff * sm(pink, .05, .35))
lace = cuff * sm(yy, 462, 470) * sm(L, .93, .97)
lay(img, col('e8c06a'), lace * .9)
# gravata ameixa (liga com o cabelo)
poly = Image.new('L', (W, H), 0)
ImageDraw.Draw(poly).polygon([(x * 2, y * 2) for x, y in [(493, 362), (531, 362), (546, 438), (538, 462), (512, 450), (486, 462), (478, 438)]], fill=255)
cravat = np.asarray(poly.filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255 * sm(pink, .06, .2)
lay(img, col('5b3a8c') * shade(.66, 2.0), cravat)
# saia: jade profundo em degradê, painéis mais escuros com renda creme
deep = col('0f5a50') + (col('1b8a72') - col('0f5a50')) * sm(yy, 545, 830)[..., None]
lay(img, deep * shade(.90, 1.6), skirt)
panel = skirt * sm(pink, .05, .4)
lay(img, col('123f47') * shade(.84, 1.4), panel)
edge = 903 + 11 * np.abs(np.sin(xx * np.pi / 46))
hem = skirt * sm(yy, edge - 1.5, edge + 1.5) * (1 - gold)
lay(img, col('efe3c8') * shade(.9, 1.0), hem)
lay(img, col('e8c06a'), skirt * (1 - sm(np.abs(yy - edge + 3), 1.5, 3)))
# pregas pintadas
fold = .5 + .5 * np.cos(xx / 1024 * np.pi * 2 * 22 + np.sin(yy / 90) * .6)
img *= (1 - skirt * (1 - hem) * .13 * sm(yy, 560, 700) * fold ** 3)[..., None]
img *= (1 - skirt * .22 * (1 - sm(yy, 537, 600)))[..., None]
# corselete de couro com cadarço
belt = bodice * sm(yy, 478, 484)
grain = np.asarray(Image.fromarray((rng.random((256, 256)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255
leather = col('4a2c26') * (1 + (grain - .5) * .28)[..., None] * (1.12 - np.abs(yy - 505) / 110)[..., None]
lay(img, leather, belt)
# metal dourado: brilho em faixa
metal = col('b97f2e') + (col('ffe7a6') - col('b97f2e')) * sm(L + .10 * np.sin((xx + yy) / 7), .60, .86)[..., None]
lay(img, metal, gold)

# trama do tecido
weave = (np.sin(xx * 2 * np.pi / 2.1) * np.sin(yy * 2 * np.pi / 2.1)) * .022
img *= (1 + weave * (1 - belt) + (grain - .5) * .035)[..., None]

# pespontos, ilhoses, cadarço e constelações (supersample: desenhados em 2048)
ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
S = 2


def dash(p0, p1, c, w=3, on=10, off=7):
    x0, y0, x1, y1 = *p0, *p1
    ln = np.hypot(x1 - x0, y1 - y0); s = 0
    while s < ln:
        e = min(ln, s + on)
        d.line([((x0 + (x1 - x0) * s / ln) * S, (y0 + (y1 - y0) * s / ln) * S), ((x0 + (x1 - x0) * e / ln) * S, (y0 + (y1 - y0) * e / ln) * S)], fill=c, width=w)
        s += on + off


def dot(x, y, r, c):
    d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=c)


gold_c, cream_c, dark = (232, 192, 106, 255), (240, 232, 210, 235), (35, 18, 16, 255)
for y in (485, 529):
    dash((268, y), (756, y), gold_c, 3, 6, 5)
for x0 in (440, 584):
    dash((x0, 484), (x0, 532), gold_c, 3, 5, 4)
for k in range(5):
    y = 486 + k * 10
    d.line([(496 * S, y * S), (528 * S, (y + 9) * S)], fill=cream_c, width=5)
    d.line([(528 * S, y * S), (496 * S, (y + 9) * S)], fill=cream_c, width=5)
    for x in (494, 530):
        dot(x, y, 4.2, gold_c); dot(x, y, 1.8, dark)
for y in (447, 525):
    for x0, x1 in ((0, 268), (756, 1024)):
        dash((x0, y), (x1, y), cream_c, 3, 7, 6)
dash((0, 552), (1024, 552), gold_c, 4, 12, 8)
for c0 in range(10):
    cx, cy = 40 + c0 * 104 + rng.uniform(-14, 14), rng.uniform(625, 665)
    pts = [(cx + rng.uniform(-34, 34), cy + rng.uniform(-30, 30)) for _ in range(5)]
    d.line([(x * S, y * S) for x, y in pts], fill=(232, 192, 106, 130), width=2)
    for i, (x, y) in enumerate(pts):
        r = 5 if i == 2 else 2.6
        d.polygon([(x * S, (y - r * 1.8) * S), ((x + r * .5) * S, (y - r * .5) * S), ((x + r * 1.8) * S, y * S), ((x + r * .5) * S, (y + r * .5) * S),
                   (x * S, (y + r * 1.8) * S), ((x - r * .5) * S, (y + r * .5) * S), ((x - r * 1.8) * S, y * S), ((x - r * .5) * S, (y - r * .5) * S)], fill=gold_c)
ov = ov.filter(ImageFilter.GaussianBlur(.6))
o_ = np.asarray(ov, np.float32) / 255
img += (o_[..., :3] - img) * o_[..., 3:]

out = HERE / '.v6-cache' / 'iara9'; out.mkdir(parents=True, exist_ok=True)
Image.fromarray((np.clip(np.dstack([img, alpha]), 0, 1) * 255).astype(np.uint8), 'RGBA').save(out / 'tops.png', optimize=True)
# mapa de normal (dobras, pregas, trama e pespontos como relevo)
def blur(x, r):
    return np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255


height = blur(L, 3) * 5.0 + weave * 9 + blur(o_[..., 3], 1) * 1.6 + blur(gold * 1.0, 1) * 1.2 - skirt * (1 - hem) * blur((fold ** 3).astype(np.float32), 4) * 1.5 + belt * grain * .8
gy, gx = np.gradient(height.astype(np.float32))
nm = np.dstack([-gx * 1.6, gy * 1.6, np.ones_like(gx)])
nm /= np.linalg.norm(nm, axis=2, keepdims=True)
Image.fromarray(((nm * .5 + .5) * 255).astype(np.uint8), 'RGB').resize((1024, 1024), Image.LANCZOS).save(out / 'tops_n.png', optimize=True)
print('ok', out / 'tops.png')
