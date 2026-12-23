"""Textures of the villagers (.vrm) from PNG/JPEG to WebP (EXT_texture_webp, read by three.js), everything else untouched.

    python3 scripts/npcs_webp.py design/assets/npcs/*.vrm      (needs Pillow; files already converted are skipped)
"""
import io, json, struct, sys
from PIL import Image

EXT = 'EXT_texture_webp'
for path in sys.argv[1:]:
    data = open(path, 'rb').read()
    size = struct.unpack('<I', data[12:16])[0]
    doc, body = json.loads(data[20:20 + size]), data[28 + size:]
    if EXT in doc.get('extensionsUsed', []): continue
    swap, webp = {}, set()
    for i, im in enumerate(doc['images']):
        view = doc['bufferViews'][im['bufferView']]; at = view.get('byteOffset', 0)
        src, out = body[at:at + view['byteLength']], io.BytesIO()
        Image.open(io.BytesIO(src)).save(out, 'WEBP', quality=92, method=6, exact=True)
        if len(out.getvalue()) < len(src): swap[im['bufferView']] = out.getvalue(); im['mimeType'] = 'image/webp'; webp.add(i)
    for t in doc['textures']:
        if t.get('source') in webp: t['extensions'] = {**t.get('extensions', {}), EXT: {'source': t.pop('source')}}
    parts, pos = [], 0
    for i, v in enumerate(doc['bufferViews']):
        at = v.get('byteOffset', 0); chunk = swap.get(i, body[at:at + v['byteLength']])
        v['byteOffset'], v['byteLength'] = pos, len(chunk)
        chunk += b'\0' * (-len(chunk) % 4); parts.append(chunk); pos += len(chunk)
    doc['buffers'][0]['byteLength'] = pos
    for k in ('extensionsUsed', 'extensionsRequired'): doc.setdefault(k, []).append(EXT)
    text = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
    out = struct.pack('<III', 0x46546c67, 2, 28 + len(text) + pos) + struct.pack('<II', len(text), 0x4e4f534a) + text + struct.pack('<II', pos, 0x004e4942) + b''.join(parts)
    open(path, 'wb').write(out); print(path, len(data), '->', len(out))
