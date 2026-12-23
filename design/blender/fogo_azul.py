"""Fogo azul da protagonista (SCHEMA §36): sons sintetizados e dados. Determinístico; pode ser rodado de novo.
uv run --with numpy python design/blender/fogo_azul.py
Lê e escreve design/vfx/presets.json, design/sfx/sounds.json, design/character/weapon.json, design/ui/hud.json;
escreve design/assets/sfx/fogo_{lancar,onda,erupcao,despertar}.wav.
"""
import json, re, wave, colorsys
from pathlib import Path
import numpy as np

D = Path(__file__).resolve().parents[1]
SR = 44100
rng = np.random.default_rng(36)


def lowpass(x, cut):
    """One-pole low-pass with a cutoff (Hz) that may vary per sample."""
    a = 1 - np.exp(-2 * np.pi * np.broadcast_to(cut, x.shape) / SR)
    y, s = np.empty_like(x), 0.0
    for i in range(len(x)):
        s += a[i] * (x[i] - s)
        y[i] = s
    return y


def fire(seconds, attack, peak, end, low, crackle, chord=()):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    env = np.minimum(1, t / attack) * np.exp(-np.maximum(0, t - attack) / (seconds / 4.2))
    cut = np.interp(t, [0, attack, seconds], [low, peak, end])
    roar = lowpass(rng.standard_normal(n), cut)
    roar = roar - lowpass(roar, 70.0)
    roar *= 1 + 0.45 * lowpass(rng.standard_normal(n), 14.0) * 14  # turbulence
    pops = np.zeros(n)
    for i in rng.choice(n - 400, int(crackle * seconds), replace=False):
        pops[i:i + 300] += rng.standard_normal(300) * np.exp(-np.arange(300) / 45) * rng.uniform(0.2, 1)
    out = roar / np.abs(roar).max() + 0.22 * (pops - lowpass(pops, 900.0))
    for k, f in enumerate(chord):  # glassy shimmer of the spirit inside the flame
        out += 0.09 / (k + 1) ** 0.5 * np.sin(2 * np.pi * f * t + 3 * np.sin(2 * np.pi * (4 + k) * t) * 0.3) * np.minimum(1, t / (attack * 2))
    out *= env * np.minimum(1, (seconds - t) / 0.05)
    return out / np.abs(out).max() * 0.89


def save(name, x):
    with wave.open(str(D / 'assets' / 'sfx' / name), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())


save('fogo_lancar.wav', fire(0.55, 0.16, 2600, 300, 180, 40, (523.25, 784)))
save('fogo_onda.wav', fire(0.8, 0.03, 4200, 250, 1400, 90, (392,)))
save('fogo_erupcao.wav', fire(1.7, 0.02, 3200, 90, 900, 160, (98, 146.8)))
save('fogo_despertar.wav', fire(1.6, 0.55, 2000, 200, 120, 70, (261.6, 392, 523.25, 659.25)))


def read(p):
    raw = p.read_bytes().decode('utf-8')
    return json.loads(raw), '\r\n' in raw


def write(p, data, crlf):
    s = json.dumps(data, ensure_ascii=False, indent=2) + '\n'
    p.write_bytes((s.replace('\n', '\r\n') if crlf else s).encode('utf-8'))


def one(v):
    return json.dumps(v, ensure_ascii=False, separators=(',', ':'))


def put(text, section, key, value):
    """Adds or replaces one `"key": value` line inside a top-level section, leaving every other line as written."""
    lines = text.split('\n')
    start = next(i for i, l in enumerate(lines) if l.startswith(f'  "{section}": {{'))
    end = next(i for i in range(start + 1, len(lines)) if lines[i].rstrip('\r') in ('  }', '  },'))
    cr = '\r' if lines[start].endswith('\r') else ''
    for i in range(start + 1, end):
        if lines[i].startswith(f'    "{key}":'):
            comma = ',' if lines[i].rstrip('\r').endswith(',') else ''
            lines[i] = f'    "{key}": {one(value)}{comma}{cr}'
            return '\n'.join(lines)
    lines.insert(start + 1, f'    "{key}": {one(value)},{cr}')
    return '\n'.join(lines)


# ---------- sounds ----------
sp = D / 'sfx' / 'sounds.json'
text = sp.read_bytes().decode('utf-8')
for key, name, file, vol in (('spiritCast', 'soproAzul', 'fogo_lancar', 0.5), ('spiritWave', 'laminaDeChama', 'fogo_onda', 0.55),
                             ('spiritBurst', 'erupcaoAzul', 'fogo_erupcao', 0.75), ('spiritAwaken', 'despertarAzul', 'fogo_despertar', 0.65)):
    text = put(text, 'sounds', name, {'files': [f'assets/sfx/{file}.wav'], 'volume': vol, 'pitchVariance': 0.03})
    text = put(text, 'events', key, name)
sp.write_bytes(text.encode('utf-8'))

# ---------- particles ----------
vp = D / 'vfx' / 'presets.json'
text = vp.read_bytes().decode('utf-8')


def blue(hexa):
    """Green/teal hues of the old jade fire move to the blue of the spirit fire; lightness is kept."""
    r, g, b = (int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    if not (0.25 < h < 0.54 and s > 0.15):
        return hexa
    h = 0.60 if l < 0.62 else 0.545
    return '#' + ''.join(f'{round(c * 255):02x}' for c in colorsys.hls_to_rgb(h, l, min(1, s * 1.15)))


# jade presets and the dodge ghosts: only the colour codes change
lines = text.split('\n')
ghosts = False
for i, line in enumerate(lines):
    ghosts = ghosts or line.startswith('  "afterimages"')
    if line.startswith('    "jade'):
        lines[i] = re.sub(r'("color(?:Start|End)":\s*")(#[0-9a-fA-F]{6})', lambda m: m[1] + blue(m[2]), line)
    elif ghosts:
        lines[i] = re.sub(r'("color":\s*")#[0-9a-fA-F]{6}', r'\g<1>#4aa8ff', line)
text = '\n'.join(lines)

base = {'blending': 'additive', 'opacity': [0.95, 0], 'sizeEnd': 0.1, 'spread': 180}
PRESETS = {}
PRESETS['espiritoBrasa'] = {**base, 'texture': 'spark', 'count': 1, 'rate': 26, 'size': [0.03, 0.075], 'speed': [0.2, 0.8], 'lifetime': [0.6, 1.3], 'colorStart': '#d8f6ff', 'colorEnd': '#3a4dff', 'emitRadius': 0.45, 'gravity': 1.7, 'drag': 1.2, 'maxParticles': 90}
PRESETS['espiritoFaisca'] = {**base, 'texture': 'spark', 'count': 7, 'size': [0.04, 0.1], 'speed': [1.2, 4], 'lifetime': [0.18, 0.45], 'colorStart': '#ffffff', 'colorEnd': '#2f7bff', 'emitRadius': 0.15, 'gravity': 1.2, 'drag': 3, 'stretch': 0.3, 'maxParticles': 160}
PRESETS['espiritoLingua'] = {**base, 'texture': 'flame', 'count': 3, 'size': [0.12, 0.26], 'speed': [0.3, 1.1], 'lifetime': [0.2, 0.42], 'colorStart': '#9fe8ff', 'colorEnd': '#5a2dd6', 'emitRadius': 0.2, 'gravity': 2.4, 'drag': 2, 'sizeEnd': 0.2, 'maxParticles': 100}
PRESETS['espiritoEstouro'] = {**base, 'texture': 'spark', 'count': 110, 'size': [0.07, 0.2], 'speed': [4, 12], 'lifetime': [0.4, 1.1], 'colorStart': '#e8fbff', 'colorEnd': '#4930e0', 'emitRadius': 0.6, 'gravity': -5, 'drag': 1.6, 'stretch': 0.45, 'maxParticles': 200}
PRESETS['espiritoClarao'] = {**base, 'texture': 'soft', 'count': 1, 'size': [2.2, 2.6], 'speed': [0, 0], 'lifetime': [0.2, 0.26], 'colorStart': '#bfeaff', 'colorEnd': '#2b3bd0', 'opacity': [0.75, 0], 'emitRadius': 0, 'sizeEnd': 1.6, 'maxParticles': 6}
for name, value in PRESETS.items():
    text = put(text, 'presets', name, value)
for key, value in (('spiritEmber', 'espiritoBrasa'), ('spiritHit', ['espiritoFaisca', 'espiritoLingua']), ('spiritBurst', ['espiritoEstouro', 'espiritoClarao'])):
    text = put(text, 'events', key, value)
if '\n  "spirit":' not in text:
    spirit = {
        'colors': ['#3d0f9e', '#0a137a', '#1450f0', '#22c3ff', '#e6fbff'],
        'opacity': 0.88, 'coreOpacity': 0.42, 'maxFlames': 30,
        'light': {'color': '#4f9dff', 'intensity': 3, 'flash': 26, 'distance': 9},
    }
    end = text.rstrip().rfind('}')
    nl = '\r\n' if '\r\n' in text else '\n'
    text = text[:end].rstrip() + ',' + nl + '  "spirit": ' + one(spirit) + nl + '}' + nl
json.loads(text)
vp.write_bytes(text.encode('utf-8'))

# ---------- blade fire ----------
wp = D / 'character' / 'weapon.json'
W, crlf = read(wp)
W['fire']['colors'] = ['#f4fdff', '#6fd8ff', '#2358f0', '#2a1270']
W['fire']['idle'] = 0.14
W['fire']['opacity'] = 0.3
W['fire']['light']['color'] = '#66b4ff'
W['fire']['light']['intensity'] = 0.7
W['fire']['glow'] = 2.1
write(wp, W, crlf)

hp = D / 'ui' / 'hud.json'
H, crlf = read(hp)
H['game'].update(spiritColor='#3d7dff', spiritReadyColor='#7ee6ff')
write(hp, H, crlf)
print('ok')
