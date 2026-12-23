/**
 * Packs the .glb files and the villagers (npcs/*.vrm) of the build (EXT_meshopt_compression, SCHEMA §45). The sources in design/assets stay as they are, readable by
 * the Blender scripts; `src/design/assets.js` turns every attribute back into plain floats, so the game sees the same data.
 *
 *   node scripts/compactar-glb.mjs in.glb out.glb     try one file
 */
import { MeshoptEncoder as M } from 'meshoptimizer/encoder';

const COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const FLOAT = 5126, U16 = 5123, S16 = 5122;

export async function compactar(input) {
  await M.ready;
  const file = Buffer.from(input), dv = new DataView(file.buffer, file.byteOffset, file.length);
  if (dv.getUint32(0, true) !== 0x46546c67) return input;
  const jsonLen = dv.getUint32(12, true), J = JSON.parse(file.subarray(20, 20 + jsonLen).toString('utf8'));
  if (!J.buffers?.length || J.extensionsUsed?.includes('EXT_meshopt_compression')) return input;
  const bin = file.subarray(28 + jsonLen);

  // what each accessor is for
  const role = new Map(), mark = (i, r) => { if (i !== undefined) role.set(i, role.has(i) && role.get(i) !== r ? 'raw' : r); };
  for (const m of J.meshes || []) for (const p of m.primitives) {
    mark(p.indices, p.mode === undefined || p.mode === 4 ? 'triangles' : 'indices');
    for (const [k, i] of Object.entries(p.attributes)) mark(i, k.replace(/_\d+$/, ''));
    for (const t of p.targets || []) for (const [k, i] of Object.entries(t)) mark(i, k === 'POSITION' ? 'POSITION' : 'raw');
  }
  for (const a of J.animations || []) for (const s of a.samplers) { mark(s.input, 'time'); mark(s.output, 'key'); }

  const out = [], views = []; let size = 0, virtual = 0;
  const push = (bytes) => { const pad = (4 - (size % 4)) % 4; if (pad) { out.push(Buffer.alloc(pad)); size += pad; } const at = size; out.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)); size += bytes.byteLength; return at; };
  const packed = (data, count, stride, mode, filter) => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength), comp = M.encodeGltfBuffer(bytes, count, stride, mode);
    virtual = Math.ceil(virtual / 4) * 4;
    const view = { buffer: 1, byteOffset: virtual, byteLength: count * stride, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: push(comp), byteLength: comp.byteLength, byteStride: stride, count, mode, ...(filter && { filter }) } } };
    virtual += count * stride;
    views.push(view); return views.length - 1;
  };
  const plain = new Map(); // bufferViews used by images, sparse data and the like: copied once
  const copy = (i) => {
    if (!plain.has(i)) { const v = J.bufferViews[i], o = v.byteOffset || 0; views.push({ ...v, buffer: 0, byteOffset: push(bin.subarray(o, o + v.byteLength)) }); plain.set(i, views.length - 1); }
    return plain.get(i);
  };
  /** Values of an accessor, tightly packed. */
  const read = (a) => {
    const T = TYPES[a.componentType], n = COMP[a.type], v = J.bufferViews[a.bufferView], stride = v.byteStride || n * T.BYTES_PER_ELEMENT, r = new T(a.count * n);
    const base = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), src = new DataView(bin.buffer);
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) r[i * n + k] = src[get](base + i * stride + k * T.BYTES_PER_ELEMENT, true);
    return r;
  };
  const wide = (r, n, to, T = r.constructor) => { const o = new T((r.length / n) * to); for (let i = 0, j = 0; i < r.length; i += n, j += to) for (let k = 0; k < n; k++) o[j + k] = r[i + k]; return o; };

  J.accessors.forEach((a, i) => {
    if (a.bufferView === undefined) { if (a.sparse) { a.sparse.indices.bufferView = copy(a.sparse.indices.bufferView); a.sparse.values.bufferView = copy(a.sparse.values.bufferView); } return; }
    const n = COMP[a.type], what = role.get(i), F = a.componentType === FLOAT;
    const set = (view) => { a.bufferView = view; delete a.byteOffset; };
    if (a.sparse || a.type.startsWith('MAT') || what === 'raw' || !what) {
      if (a.sparse) { a.sparse.indices.bufferView = copy(a.sparse.indices.bufferView); a.sparse.values.bufferView = copy(a.sparse.values.bufferView); }
      a.bufferView = copy(a.bufferView); return;
    }
    let r = read(a);
    if (what === 'triangles' || what === 'indices') {
      if (a.componentType === 5121) { r = Uint16Array.from(r); a.componentType = U16; }
      return set(packed(r, a.count, r.BYTES_PER_ELEMENT, what === 'triangles' && a.count % 3 === 0 ? 'TRIANGLES' : 'INDICES'));
    }
    if (F && what === 'NORMAL') {
      const q = new Int16Array(a.count * 4); // 12 bits: well under a tenth of a degree
      const f = wide(r, 3, 4); for (let k = 0; k < a.count; k++) { const l = Math.hypot(f[k * 4], f[k * 4 + 1], f[k * 4 + 2]) || 1; f[k * 4] /= l; f[k * 4 + 1] /= l; f[k * 4 + 2] /= l; }
      q.set(new Int16Array(M.encodeFilterOct(f, a.count, 8, 12).slice().buffer));
      a.componentType = S16; a.normalized = true; delete a.min; delete a.max;
      return set(packed(q, a.count, 8, 'ATTRIBUTES', 'OCTAHEDRAL'));
    }
    if (F && what === 'COLOR') {
      let hi = 0; for (const x of r) if (x > hi) hi = x;
      if (hi <= 1) { const q = wide(Uint16Array.from(r, (x) => Math.round(Math.min(1, Math.max(0, x)) * 65535)), n, 4); a.componentType = U16; a.normalized = true; delete a.min; delete a.max; return set(packed(q, a.count, 8, 'ATTRIBUTES')); }
    }
    if (F && what !== 'time') {
      const bits = { POSITION: 18, TEXCOORD: 17, WEIGHTS: 14, key: 16 }[what] || 20;
      return set(packed(new Uint8Array(M.encodeFilterExp(r, a.count, n * 4, bits, 'Separate')), a.count, n * 4, 'ATTRIBUTES', 'EXPONENTIAL'));
    }
    const bytes = n * r.BYTES_PER_ELEMENT, stride = Math.ceil(bytes / 4) * 4;
    if (stride !== bytes && a.type === 'SCALAR') { a.bufferView = copy(a.bufferView); return; }
    if (stride !== bytes) r = wide(r, n, stride / r.BYTES_PER_ELEMENT);
    set(packed(r, a.count, stride, 'ATTRIBUTES'));
  });
  for (const im of J.images || []) if (im.bufferView !== undefined) im.bufferView = copy(im.bufferView);

  for (const l of ['extensionsUsed', 'extensionsRequired']) (J[l] ||= []).push('EXT_meshopt_compression');
  J.accessors.forEach((a) => { // interleaved padding must be declared for attributes narrower than their stride
    const e = views[a.bufferView]?.extensions?.EXT_meshopt_compression;
    if (e?.mode === 'ATTRIBUTES' && e.byteStride !== COMP[a.type] * TYPES[a.componentType].BYTES_PER_ELEMENT) views[a.bufferView].byteStride = e.byteStride;
  });
  J.bufferViews = views;
  J.buffers = [{ byteLength: size }, { byteLength: virtual, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]);
  const tail = Buffer.concat([...out, Buffer.alloc((4 - (size % 4)) % 4)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8), total = 28 + js.length + tail.length;
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8); head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  mid.writeUInt32LE(tail.length, 0); mid.writeUInt32LE(0x004e4942, 4);
  const done = Buffer.concat([head, js, mid, tail]);
  return done.length < file.length ? done : input;
}

/** What the build packs: every .glb and the villagers' .vrm (the hero's own .vrm is left as it is). */
export const empacota = (fileName, sources = []) => fileName.endsWith('.glb') || (fileName.endsWith('.vrm') && sources.some((s) => s.replaceAll('\\', '/').includes('assets/npcs/')));

/** Vite plugin: packs the models of the build. */
export const compactarGlb = () => ({
  name: 'compactar-glb', apply: 'build',
  async generateBundle(_, bundle) {
    let before = 0, after = 0;
    for (const f of Object.values(bundle)) {
      if (f.type !== 'asset' || !empacota(f.fileName, f.originalFileNames)) continue;
      before += f.source.length; f.source = await compactar(f.source); after += f.source.length;
    }
    this.info(`modelos: ${(before / 1e6).toFixed(1)} -> ${(after / 1e6).toFixed(1)} MB`);
  },
});

if (process.argv[1]?.endsWith('compactar-glb.mjs')) {
  const { readFileSync, writeFileSync } = await import('node:fs');
  const [, , a, b] = process.argv, src = readFileSync(a), r = await compactar(src);
  if (b) writeFileSync(b, r);
  console.log(a, src.length, '->', r.length);
}
