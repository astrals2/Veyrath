/**
 * The light shell of a skinned body (SCHEMA §52): one mesh that draws its ink line, casts its shadow and serves its ghosts.
 * It welds the meshes of the body, keeps a fraction of the triangles and carries smooth normals, so the line does not break at hard edges.
 * The meshes of the body stop casting: the shell does it with a fraction of the work.
 */
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

export const cascaPronta = MeshoptSimplifier.ready; // wait for it once before the first body
export const LINE = { color: '#888888', tint: 0, shade: 0.3, width: 1.4, min: 0.001, max: 0.02, back: 0.012, ratio: 0.3, error: 0.004 };
const GRAIN = 1e4; // vertices closer than a tenth of a millimetre are the same one

/**
 * parts: [{ geometry, ink(i, out) }], all bound to the same skeleton; ink writes [r, g, b, width] (0..1) of vertex i.
 * Returns the welded, lighter geometry with position, normal, skinIndex, skinWeight and aTraco. error is in units of the model.
 */
export function casca(parts, { ratio = LINE.ratio, error = LINE.error } = {}) {
  let T = 0, V = 0;
  for (const { geometry: g } of parts) { V += g.attributes.position.count; T += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), own = new Float32Array(V * 3), bone = new Uint16Array(V * 4), weight = new Float32Array(V * 4), ink = new Uint8Array(V * 4);
  let size = 1024; while (size < V * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), ix = new Uint32Array(T), c = [0, 0, 0, 0];
  let n = 0, t = 0;
  for (const { geometry: g, ink: paint } of parts) {
    const { position: P, normal: N, skinIndex: J, skinWeight: W } = g.attributes, at = new Uint32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.round(x * GRAIN), b = Math.round(y * GRAIN), d = Math.round(z * GRAIN);
      let top = 0; for (let k = 1; k < 4; k++) if (W.getComponent(i, k) > W.getComponent(i, top)) top = k;
      const j = J.getComponent(i, top);
      let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(d, 83492791) ^ Math.imul(j + 1, 40503)) & (size - 1), v;
      for (; (v = table[h]) >= 0; h = (h + 1) & (size - 1)) if (Math.round(pos[v * 3] * GRAIN) === a && Math.round(pos[v * 3 + 1] * GRAIN) === b && Math.round(pos[v * 3 + 2] * GRAIN) === d && bone[v * 4] === j) break;
      if (v < 0) {
        v = table[h] = n++;
        pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
        if (N) { own[v * 3] = N.getX(i); own[v * 3 + 1] = N.getY(i); own[v * 3 + 2] = N.getZ(i); }
        // the strongest bone comes first: it is also part of the key of the vertex
        for (let k = 0; k < 4; k++) { const q = k === 0 ? top : k === top ? 0 : k; bone[v * 4 + k] = J.getComponent(i, q); weight[v * 4 + k] = W.getComponent(i, q); }
        paint(i, c); for (let k = 0; k < 4; k++) ink[v * 4 + k] = Math.round(Math.min(1, Math.max(0, c[k])) * 255);
      }
      at[i] = v;
    }
    const I = g.index, m = I ? I.count : P.count;
    for (let i = 0; i + 2 < m; i += 3) {
      const a = at[I ? I.getX(i) : i], b = at[I ? I.getX(i + 1) : i + 1], d = at[I ? I.getX(i + 2) : i + 2];
      if (a !== b && b !== d && a !== d) { ix[t] = a; ix[t + 1] = b; ix[t + 2] = d; t += 3; }
    }
  }
  alisa(pos, nor, own, ix.subarray(0, t), n);
  const P3 = pos.slice(0, n * 3), want = Math.max(4, Math.round((t / 3) * ratio)) * 3;
  const [light] = MeshoptSimplifier.simplify(ix.slice(0, t), P3, 3, want, error / MeshoptSimplifier.getScale(P3, 3), ['Prune']);
  // only the vertices still in use
  const to = new Int32Array(n).fill(-1), out = new Uint32Array(light.length); let m = 0;
  for (let i = 0; i < light.length; i++) { const v = light[i]; if (to[v] < 0) to[v] = m++; out[i] = to[v]; }
  const pick = (src, k) => { const r = new src.constructor(m * k); for (let v = 0; v < n; v++) if (to[v] >= 0) for (let q = 0; q < k; q++) r[to[v] * k + q] = src[v * k + q]; return r; };
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.BufferAttribute(pick(pos, 3), 3));
  G.setAttribute('normal', new THREE.BufferAttribute(pick(nor, 3), 3));
  G.setAttribute('skinIndex', new THREE.BufferAttribute(pick(bone, 4), 4));
  G.setAttribute('skinWeight', new THREE.BufferAttribute(pick(weight, 4), 4));
  G.setAttribute('aTraco', new THREE.BufferAttribute(pick(ink, 4), 4, true));
  G.setIndex(new THREE.BufferAttribute(m > 65535 ? out : Uint16Array.from(out), 1));
  G.computeBoundingSphere();
  return G;
}

const blend = (a, b) => {
  const m = a.map((x, i) => (x + b[i]) / 2), w = new Map();
  for (const p of [a, b]) for (let k = 0; k < 4; k++) w.set(p[8 + k], (w.get(p[8 + k]) || 0) + p[12 + k]);
  const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((s, x) => s + x[1], 0) || 1;
  for (let k = 0; k < 4; k++) { m[8 + k] = top[k]?.[0] || 0; m[12 + k] = (top[k]?.[1] || 0) / sum; }
  return m;
};
/** The cloth that is left of a skinned mesh where its texture is not transparent: triangles across the cut are split in four, `deep` times. solid(u, v) → boolean. */
export function recorta(g, solid, deep = 3) {
  const { position: P, normal: N, uv: T, skinIndex: J, skinWeight: W } = g.attributes, V = [], out = [], halves = new Map(), I = g.index;
  for (let i = 0; i < P.count; i++) V.push([P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), T.getX(i), T.getY(i), ...[0, 1, 2, 3].map((k) => J.getComponent(i, k)), ...[0, 1, 2, 3].map((k) => W.getComponent(i, k))]);
  const half = (a, b) => { const k = a < b ? a * 1e7 + b : b * 1e7 + a; if (!halves.has(k)) { halves.set(k, V.length); V.push(blend(V[a], V[b])); } return halves.get(k); };
  const tri = (a, b, c, left) => {
    const p = V[a], q = V[b], r = V[c], at = (x, y, z) => (solid(p[6] * x + q[6] * y + r[6] * z, p[7] * x + q[7] * y + r[7] * z) ? 1 : 0), mid = at(1 / 3, 1 / 3, 1 / 3);
    const n = mid + at(1, 0, 0) + at(0, 1, 0) + at(0, 0, 1) + at(0.5, 0.5, 0) + at(0, 0.5, 0.5) + at(0.5, 0, 0.5);
    if (n === 7 || (!left && mid)) { out.push(a, b, c); return; }
    if (!n || !left) return;
    const d = half(a, b), e = half(b, c), f = half(c, a);
    tri(a, d, f, left - 1); tri(d, b, e, left - 1); tri(f, e, c, left - 1); tri(d, e, f, left - 1);
  };
  for (let i = 0, n = I ? I.count : P.count; i + 2 < n; i += 3) tri(I ? I.getX(i) : i, I ? I.getX(i + 1) : i + 1, I ? I.getX(i + 2) : i + 2, deep);
  const G = new THREE.BufferGeometry(), col = (from, k) => { const r = new Float32Array(V.length * k); V.forEach((v, i) => { for (let q = 0; q < k; q++) r[i * k + q] = v[from + q]; }); return new THREE.BufferAttribute(r, k); };
  for (const [name, from, k] of [['position', 0, 3], ['normal', 3, 3], ['uv', 6, 2], ['skinIndex', 8, 4], ['skinWeight', 12, 4]]) G.setAttribute(name, col(from, k));
  G.setIndex(out);
  return G;
}

/** Where the texture of a cut-out material is opaque, or null when it is everywhere. */
function pano(m) {
  const img = m.alphaTest > 0 && m.map?.image;
  if (!img?.width) return null;
  const c = document.createElement('canvas'), w = (c.width = Math.min(1024, img.width)), h = (c.height = Math.min(1024, img.height)), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  const D = x.getImageData(0, 0, w, h).data, cut = m.alphaTest * 255, wrap = (v, n) => Math.min(n - 1, Math.floor((v - Math.floor(v)) * n));
  for (let i = 3; i < D.length; i += 4) if (D[i] < cut) return (u, v) => D[(wrap(v, h) * w + wrap(u, w)) * 4 + 3] >= cut;
  return null;
}

/** Smooth normals of welded vertices, each face weighted by its angle there; a sheet whose two sides cancel keeps its own normal. */
function alisa(pos, nor, own, ix, n) {
  const e = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < ix.length; i += 3) {
    for (let k = 0; k < 3; k++) { // e = the three edges, each of length one
      const a = ix[i + k] * 3, b = ix[i + ((k + 1) % 3)] * 3, x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2], l = Math.hypot(x, y, z) || 1;
      e[k * 3] = x / l; e[k * 3 + 1] = y / l; e[k * 3 + 2] = z / l;
    }
    let x = e[1] * e[5] - e[2] * e[4], y = e[2] * e[3] - e[0] * e[5], z = e[0] * e[4] - e[1] * e[3]; const l = Math.hypot(x, y, z);
    if (l < 1e-9) continue;
    x /= l; y /= l; z /= l;
    for (let k = 0; k < 3; k++) {
      const q = ((k + 2) % 3) * 3, w = Math.acos(Math.min(1, Math.max(-1, -(e[k * 3] * e[q] + e[k * 3 + 1] * e[q + 1] + e[k * 3 + 2] * e[q + 2])))), v = ix[i + k] * 3;
      nor[v] += x * w; nor[v + 1] += y * w; nor[v + 2] += z * w;
    }
  }
  for (let v = 0; v < n * 3; v += 3) {
    const l = Math.hypot(nor[v], nor[v + 1], nor[v + 2]), s = l > 0.2 ? nor : own, k = l > 0.2 ? l : Math.hypot(own[v], own[v + 1], own[v + 2]) || 1;
    for (let q = 0; q < 3; q++) nor[v + q] = s[v + q] / k;
  }
}

/** Meshes cloned from one model bring a copy of the skeleton each: one is enough (one set of matrices and one texture per frame). */
export function umEsqueleto(root) {
  const seen = [];
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const same = seen.find((s) => s === o.skeleton || (s.bones.length === o.skeleton.bones.length && s.bones.every((b, i) => b === o.skeleton.bones[i]) && s.boneInverses.every((m, i) => m.equals(o.skeleton.boneInverses[i]))));
    if (!same) seen.push(o.skeleton); else if (same !== o.skeleton) o.skeleton = same;
  });
  return seen;
}

/** What the vertex and fragment shaders of a line need. `gone`: the uniform that dissolves the body (combat/skin.js). */
const VERT = `
  { vec3 nT = normalize(-transformedNormal); float dT = -mvPosition.z; // the shell shows its back faces: three turned the normal around
    float wT = clamp(uTraco.x * dT * 2.0 / (projectionMatrix[1][1] * 1080.0), uTraco.y, uTraco.z) * aTraco.a;
    mvPosition.xyz += nT * wT;
    mvPosition.xyz *= 1.0 + uTraco.w / max(dT, 0.2); // away along the ray: same place on the screen, never through the cloth in front of it
    gl_Position = projectionMatrix * mvPosition; }`;

export function tinta(L, { luz, some } = {}) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide }), kind = `traco${some ? '|some' : ''}`;
  const U = { uTraco: { value: new THREE.Vector4(L.width, L.min, L.max, L.back) }, uLuz: luz || { value: new THREE.Color(1, 1, 1) }, ...(some && some.U) };
  m.name = 'Traço'; m.shadowSide = THREE.DoubleSide; // capes and skirts are a single sheet
  if (!KEEP.has(kind)) KEEP.set(kind, m);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = `attribute vec4 aTraco; varying vec3 vTraco, vRest; uniform vec4 uTraco;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTraco = aTraco.rgb; vRest = position;').replace('#include <project_vertex>', `#include <project_vertex>${VERT}`)}`;
    s.fragmentShader = `varying vec3 vTraco, vRest; uniform vec3 uLuz;\n${some ? some.GLSL : ''}\n${s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight = vTraco * vTraco * uLuz;\n${some ? some.MAIN : ''}\n#include <opaque_fragment>`)}`;
  };
  m.customProgramCacheKey = () => kind;
  return m;
}
/** The shadow of a body that dissolves goes with it. */
function sombra(some) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, some.U);
    s.vertexShader = `varying vec3 vRest;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')}`;
    s.fragmentShader = `varying vec3 vRest;\n${some.GLSL}\n${s.fragmentShader.replace('void main() {', `void main() {\n${some.MAIN}`)}`;
  };
  m.customProgramCacheKey = () => 'traco|sombra';
  if (!KEEP.has('sombra')) KEEP.set('sombra', m);
  return m;
}
const KEEP = new Map(); // the first material of each kind is never thrown away: it holds the compiled shader

/** Numbers of the line of a body: those of everybody with its own on top. No `line` in the data, or false in either: no shell. */
export const traco = (all, own) => ((all || own) && all !== false && own !== false ? { ...LINE, ...all, ...own } : false);

const FEITAS = new WeakMap(); // first geometry of a model → shells already made, one per setting
const _c = new THREE.Color(), _i = new THREE.Color();

/** The meshes that make the body: skinned, opaque, on one skeleton. */
function corpo(root, inkOf) {
  const meshes = [];
  root.traverse((o) => { if (o.isSkinnedMesh && !o.userData.casca && ![o.material].flat()[0].transparent) meshes.push(o); });
  if (meshes.length && umEsqueleto(root).length > 1 && meshes.some((o) => o.skeleton !== meshes[0].skeleton)) console.warn('[contorno] corpo com mais de um esqueleto: só o primeiro ganha traço');
  return meshes.filter((o) => o.skeleton === meshes[0].skeleton && (!inkOf || inkOf(o)));
}

/** The shell of these meshes, made once per model and setting. */
function molde(mine, L, error, inkOf) {
  const key = JSON.stringify([L.color, L.tint, L.shade, L.ratio, L.error, error]), first = mine[0].geometry;
  if (!FEITAS.has(first)) FEITAS.set(first, new Map());
  const made = FEITAS.get(first);
  if (made.has(key)) return made.get(key);
  _i.set(L.color);
  made.set(key, casca(mine.map((o) => {
    const own = inkOf?.(o), C = o.geometry.attributes.color, w = own ? own.width : 1; _c.copy(own?.color || _i);
    const flat = [_c.r, _c.g, _c.b], k = own || !C ? 0 : L.tint;
    const cloth = own && pano([o.material].flat()[0]);
    // square roots, squared again in the shader: eight bits hold the dark colours
    return { geometry: cloth ? recorta(o.geometry, cloth) : o.geometry, ink: (i, out) => { for (let q = 0; q < 3; q++) out[q] = Math.sqrt(k ? flat[q] * (1 - k) + C.getComponent(i, q) * L.shade * k : flat[q]); out[3] = w; } };
  }), { ratio: L.ratio, error: L.error * error }));
  return made.get(key);
}

/** Makes the shell of a model while the game loads, so its first body appears without a hitch. */
export function prepara(root, L, { error = 1 } = {}) { const mine = L ? corpo(root) : []; if (mine.length) molde(mine, L, error); }

/**
 * Gives `root` its shell. L: numbers of the line (`traco`), or false for none. error: how much rounder than a person the body may get.
 * inkOf(mesh): { color, width 0..1 } of a mesh that brings its own line (the hero's), null to leave it out; default: ink mixed with the vertex colour.
 * material: line shared by many bodies. Returns the shell (a SkinnedMesh child of root) or null.
 */
export function contorno(root, L, { luz, some, inkOf, error = 1, material } = {}) {
  const mine = L ? corpo(root, inkOf) : [];
  if (!mine.length) return null;
  const shell = new THREE.SkinnedMesh(molde(mine, L, error, inkOf), material || tinta(L, { luz, some }));
  shell.name = 'traço'; shell.userData.casca = true; shell.castShadow = true; shell.frustumCulled = mine[0].frustumCulled;
  if (some) shell.customDepthMaterial = sombra(some);
  root.add(shell); shell.updateMatrixWorld(true); shell.bind(mine[0].skeleton, mine[0].bindMatrix);
  for (const o of mine) o.castShadow = false;
  return shell;
}

/**
 * The same for the VRM of the heroine, whose materials bring their own line: MToon draws each of those meshes twice, and twice again into
 * the shadow map. The shell keeps their colours and proportions; the face keeps its own line, because only that one follows the expressions.
 */
export function contornoVRM(root, L, luz) {
  if (!L) return null;
  const own = new Map(); let thick = 0;
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.castShadow = false; // the lashes and the light of the eyes too
    const list = [o.material].flat(), out = list.find((m) => m.isOutline), face = !!o.morphTargetInfluences?.length;
    if (out || !face) own.set(o, { color: out?.outlineColorFactor, width: out && !face ? out.outlineWidthFactor : 0 }); // the eyes are inside the head
    if (out && !face) { o.material = list[0]; thick = Math.max(thick, out.outlineWidthFactor); }
  });
  for (const v of own.values()) v.width = thick ? v.width / thick : 1;
  return contorno(root, L, { luz, inkOf: (o) => own.get(o) });
}

/** Lets go of the line of a body that left the world. */
export function solta(shell) {
  if (!shell) return;
  for (const m of [shell.material, shell.customDepthMaterial]) if (m && ![...KEEP.values()].includes(m)) m.dispose();
  shell.skeleton.dispose();
}
