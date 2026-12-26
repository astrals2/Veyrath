/**
 * Lighter copies of instanced geometry, made while the world loads, and the split of each batch between near (full)
 * and far (one or more light copies). Used by Props and Cliffs; `"far": { "distance": m, "ratio": 0..1 }`, or a list of them, in
 * props.json / cliffs.json (SCHEMA §37).
 */
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { opt } from '../util/opt.js';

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
  const stays = (p) => Math.floor((p + 1) * ratio) > Math.floor(p * ratio), grow = Math.min(3, Math.sqrt(1 / ratio));
  for (let t = 0; t < I.length; t++) { const p = of[(t / 3) | 0], c = centre[p]; if (!stays(p)) continue; keep.push(I[t]); c[0] += P.getX(I[t]); c[1] += P.getY(I[t]); c[2] += P.getZ(I[t]); c[3]++; }
  const out = new THREE.BufferGeometry(), pos = P.clone(), done = new Uint8Array(P.count);
  for (let t = 0; t < I.length; t++) {
    const i = I[t], p = of[(t / 3) | 0]; if (done[i] || !stays(p)) continue;
    const c = centre[p]; done[i] = 1;
    pos.setXYZ(i, ...[P.getX(i), P.getY(i), P.getZ(i)].map((v, k) => c[k] / c[3] + (v - c[k] / c[3]) * grow));
  }
  for (const k of Object.keys(g.attributes)) out.setAttribute(k, k === 'position' ? pos : g.attributes[k]);
  out.setIndex(keep);
  out.userData.leaves = true;
  return out;
}

const steps = (far) => [far].flat().filter(Boolean);
/** One lighter copy per step of `far`, from the nearest to the farthest. */
export const copies = (geometry, far) => steps(far).map((s) => lighter(geometry, opt(s.ratio, 0.3)));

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

const HYST = 2.5; // m: an instance on the border does not flicker between two copies
const _c = new THREE.Vector3();

/** One batch drawn as several InstancedMesh: meshes[0] whole, near the camera; meshes[k] beyond from[k] metres. */
export class LodBatch {
  constructor(meshes, from, matrices, colors) {
    Object.assign(this, { meshes, from, matrices, colors, step: new Uint8Array(matrices.length), n: meshes.map((_, k) => (k ? 0 : matrices.length)), last: new THREE.Vector3(1e9, 0, 0) });
    this.sphere = meshes[0].boundingSphere;
    for (const m of meshes.slice(1)) { m.boundingSphere = this.sphere; m.count = 0; m.visible = false; }
  }

  /** The copy for something `d` metres away that was drawn with copy `was`. */
  at(d, was) { let k = 0; while (k + 1 < this.from.length && d > this.from[k + 1] + (was > k ? -HYST : HYST)) k++; return k; }

  /** Called with the camera position while the batch is in range. */
  update(cam) {
    const d = cam.distanceTo(this.sphere.center), r = this.sphere.radius;
    if (this.last.distanceToSquared(cam) < 4) return;
    this.last.copy(cam);
    const low = this.at(d - r, 0), all = low === this.at(d + r, 255) ? low : -1;
    let changed = false;
    this.step.forEach((was, i) => {
      let now = all;
      if (all < 0) { const e = this.matrices[i].elements; now = this.at(_c.set(e[12], e[13], e[14]).distanceTo(cam), was); }
      if (now !== was) { this.step[i] = now; changed = true; }
    });
    if (!changed) return;
    this.n.fill(0);
    this.matrices.forEach((m, i) => { const s = this.step[i], k = this.n[s]++; this.meshes[s].setMatrixAt(k, m); if (this.colors) this.meshes[s].setColorAt(k, this.colors[i]); });
    this.meshes.forEach((mesh, s) => {
      mesh.count = this.n[s]; mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }
  show(v) { for (const m of this.meshes) m.visible = v && m.count > 0; }
}

/** Builds the batch and its light copies (`copies`). Returns { meshes, lod }. */
export function instanced(geometry, lights, material, matrices, colors, { far, castShadow }) {
  const make = (g) => {
    const mesh = new THREE.InstancedMesh(g, material, matrices.length);
    mesh.castShadow = castShadow; mesh.receiveShadow = true;
    matrices.forEach((m, i) => { mesh.setMatrixAt(i, m); if (colors) mesh.setColorAt(i, colors[i]); });
    return mesh;
  };
  const full = make(geometry); full.computeBoundingSphere();
  if (!lights?.length) return { meshes: [full], lod: null };
  const meshes = [full, ...lights.map(make)];
  return { meshes, lod: new LodBatch(meshes, [0, ...steps(far).map((s, i) => opt(s.distance, 45 * (i + 1)))], matrices, colors) };
}
