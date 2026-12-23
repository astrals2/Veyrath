/**
 * Lighter copies of instanced geometry, made while the world loads, and the split of each batch between near (full)
 * and far (light). Used by Props and Cliffs; `"far": { "distance": m, "ratio": 0..1 }` in props.json / cliffs.json (SCHEMA §37).
 */
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { opt } from '../design/loader.js';

export const lodReady = MeshoptSimplifier.ready;

/** Indexed copy: the same picture with fewer vertices to transform. */
export function indexed(geometry) { return geometry.index ? geometry : mergeVertices(geometry, 1e-5); }

/** Pieces that share no vertex position: a leaf card is one piece. Returns [piece of each triangle, number of pieces]. */
function pieces(I, P) {
  const root = new Int32Array(P.count), at = new Map();
  for (let i = 0; i < P.count; i++) {
    const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`, f = at.get(k);
    if (f === undefined) at.set(k, i);
    root[i] = f === undefined ? i : f;
  }
  const find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (let t = 0; t < I.length; t += 3) for (const o of [1, 2]) { const a = find(I[t]), b = find(I[t + o]); if (a !== b) root[b] = a; }
  const ids = new Map(), out = new Int32Array(I.length / 3);
  for (let t = 0; t < I.length; t += 3) { const r = find(I[t]); if (!ids.has(r)) ids.set(r, ids.size); out[t / 3] = ids.get(r); }
  return [out, ids.size];
}

/** Keeps `ratio` of the leaves and grows them so the crown stays as full. */
function thin(g, of, n, ratio) {
  const I = g.index.array, P = g.attributes.position, keep = [], centre = Array.from({ length: n }, () => [0, 0, 0, 0]);
  const stays = (p) => Math.floor((p + 1) * ratio) > Math.floor(p * ratio), grow = Math.min(2, Math.sqrt(1 / ratio));
  for (let t = 0; t < I.length; t++) { const p = of[(t / 3) | 0], c = centre[p]; if (!stays(p)) continue; keep.push(I[t]); c[0] += P.getX(I[t]); c[1] += P.getY(I[t]); c[2] += P.getZ(I[t]); c[3]++; }
  const out = new THREE.BufferGeometry(), pos = P.clone(), done = new Uint8Array(P.count);
  for (let t = 0; t < I.length; t++) {
    const i = I[t], p = of[(t / 3) | 0]; if (done[i] || !stays(p)) continue;
    const c = centre[p]; done[i] = 1;
    pos.setXYZ(i, ...[P.getX(i), P.getY(i), P.getZ(i)].map((v, k) => c[k] / c[3] + (v - c[k] / c[3]) * grow));
  }
  for (const k of Object.keys(g.attributes)) out.setAttribute(k, k === 'position' ? pos : g.attributes[k]);
  out.setIndex(keep);
  return out;
}

/** A copy with about `ratio` of the triangles. Vertex data is shared with the original whenever it can be. */
export function lighter(geometry, ratio) {
  const g = indexed(geometry), I = new Uint32Array(g.index.array), P = g.attributes.position;
  const [of, n] = pieces(I, P);
  if (n > 40 && I.length / 3 / n < 12) return thin(g, of, n, ratio);
  const pos = new Float32Array(P.count * 3), nor = new Float32Array(P.count * 3), N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) { pos.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3); if (N) nor.set([N.getX(i), N.getY(i), N.getZ(i)], i * 3); }
  const want = Math.max(12, Math.floor((I.length / 3) * ratio)) * 3;
  let [ix] = MeshoptSimplifier.simplifyWithAttributes(I, pos, 3, nor, 3, [0.2, 0.2, 0.2], null, want, 0.08, ['Permissive', 'Prune']);
  if (ix.length > want * 1.6) [ix] = MeshoptSimplifier.simplifySloppy(I, pos, 3, null, want, 0.12);
  if (ix.length < 12) return g;
  const out = new THREE.BufferGeometry();
  for (const k of Object.keys(g.attributes)) out.setAttribute(k, g.attributes[k]);
  out.setIndex(new THREE.BufferAttribute(P.count > 65535 ? ix : new Uint16Array(ix), 1));
  return out;
}

const HYST = 2.5; // m: an instance on the border does not flicker between the two
const _c = new THREE.Vector3();

/** One batch drawn as two InstancedMesh: `full` near the camera, `light` beyond far.distance. */
export class LodBatch {
  constructor(full, light, matrices, colors, distance) {
    Object.assign(this, { full, light, matrices, colors, distance, near: new Uint8Array(matrices.length).fill(1), last: new THREE.Vector3(1e9, 0, 0) });
    this.sphere = full.boundingSphere;
    light.boundingSphere = this.sphere;
    light.count = 0; light.visible = false;
  }

  /** Called with the camera position while the batch is in range. */
  update(cam) {
    const d = cam.distanceTo(this.sphere.center), r = this.sphere.radius;
    if (this.last.distanceToSquared(cam) < 4) return;
    this.last.copy(cam);
    const all = d + r < this.distance - HYST ? 1 : d - r > this.distance + HYST ? 0 : -1;
    let changed = false;
    this.near.forEach((was, i) => {
      let now = all;
      if (all < 0) { const e = this.matrices[i].elements; now = _c.set(e[12], e[13], e[14]).distanceTo(cam) < this.distance + (was ? HYST : -HYST) ? 1 : 0; }
      if (now !== was) { this.near[i] = now; changed = true; }
    });
    if (!changed) return;
    let a = 0, b = 0;
    this.matrices.forEach((m, i) => {
      const [mesh, k] = this.near[i] ? [this.full, a++] : [this.light, b++];
      mesh.setMatrixAt(k, m); if (this.colors) mesh.setColorAt(k, this.colors[i]);
    });
    for (const [mesh, n] of [[this.full, a], [this.light, b]]) {
      mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  show(v) { this.full.visible = v && this.full.count > 0; this.light.visible = v && this.light.count > 0; }
}

/** Builds the batch (and its light half when `far` asks for one). Returns { meshes, lod }. */
export function instanced(geometry, light, material, matrices, colors, { far, castShadow }) {
  const make = (g) => {
    const mesh = new THREE.InstancedMesh(g, material, matrices.length);
    mesh.castShadow = castShadow; mesh.receiveShadow = true;
    matrices.forEach((m, i) => { mesh.setMatrixAt(i, m); if (colors) mesh.setColorAt(i, colors[i]); });
    return mesh;
  };
  const full = make(geometry); full.computeBoundingSphere();
  if (!light) return { meshes: [full], lod: null };
  const b = make(light);
  return { meshes: [full, b], lod: new LodBatch(full, b, matrices, colors, opt(far.distance, 45)) };
}
