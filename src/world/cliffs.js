/**
 * Rock meshes over the steep slopes, so cliffs are not flat heightfield walls (design/world/cliffs.json, SCHEMA §28).
 * A `COL_<variant>` node becomes climbable collision for every copy of that variant.
 */
import * as THREE from 'three';
import { loadModel } from '../design/assets.js';
import { deg, opt, pick } from '../design/loader.js';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cliffSpots, crestHeight } from './cliffSpots.js';
import { indexed, instanced, lighter, lodReady } from './lod.js';

const ROCK_CELL = 32; // m: lookup grid of `surfaceHit`
const CELL = 128; // m: one instanced batch per cell, so off-screen cliffs are culled

export async function buildCliffs(cfg, terrain, collision) {
  const group = new THREE.Group();
  group.name = 'cliffs';
  if (!cfg?.model) return group;
  const gltf = await loadModel(cfg.model);
  if (!gltf) return group;
  await lodReady;
  gltf.scene.updateMatrixWorld(true);
  const variants = gltf.scene.children.filter((n) => !n.name.startsWith('COL_')).map((node) => {
    const inv = node.matrixWorld.clone().invert();
    const meshes = [], col = [];
    node.traverse((o) => { if (o.isMesh) meshes.push({ geometry: o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)), material: toon(o.material) }); });
    const proxy = gltf.scene.getObjectByName(`COL_${node.name}`);
    proxy?.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      col.push(g.applyMatrix4(proxy.matrixWorld.clone().invert().multiply(o.matrixWorld)));
    });
    const box = new THREE.Box3();
    for (const { geometry } of meshes) { geometry.computeBoundingBox(); box.union(geometry.boundingBox); }
    return { meshes, col, box, bvh: shape(meshes) };
  }).filter((v) => v.meshes.length);
  if (!variants.length) return group;

  const spots = cliffSpots(cfg, terrain, (x, z) => collision.blocked(x, z, 3));

  const rocks = new Map(); // lookup cell -> rocks whose bounding sphere reaches it
  const batches = new Map();
  const tris = [];
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), p = new THREE.Vector3(), v = new THREE.Vector3();
  for (const s of spots) {
    const i = Math.floor(s.r[0] * variants.length);
    terrain.normalAt(s.x, s.z, n);
    q.setFromAxisAngle(up, Math.atan2(n.x, n.z) + (s.r[1] - 0.5) * 2 * deg(opt(cfg.yawJitter, 20)));
    const scale = pick(cfg.scale || [0.8, 1.6], () => s.r[2]);
    p.set(s.x, s.y, s.z).addScaledVector(n, -opt(cfg.embed, 0.6) * scale);
    const { box } = variants[i];
    const crest = crestHeight(terrain, s.x, s.z, n, (box.max.x - box.min.x) * scale, -box.min.z * scale);
    p.y = Math.min(p.y, crest + opt(cfg.crest, 0.5) - box.max.y * scale);
    const m = new THREE.Matrix4().compose(p, q, new THREE.Vector3(scale, scale, scale));
    addRock(rocks, variants[i], m, scale);
    const key = `${i}|${Math.floor(s.x / CELL)}|${Math.floor(s.z / CELL)}`;
    if (!batches.has(key)) batches.set(key, { variant: variants[i], matrices: [] });
    batches.get(key).matrices.push(m);
    for (const g of variants[i].col) {
      const a = g.attributes.position;
      for (let k = 0; k < a.count; k++) { v.fromBufferAttribute(a, k).applyMatrix4(m); tris.push(v.x, v.y, v.z); }
    }
  }
  const lods = [];
  for (const { variant, matrices } of batches.values()) {
    for (const part of variant.meshes) {
      part.solid ||= indexed(part.geometry);
      if (cfg.far) part.light ||= lighter(part.solid, opt(cfg.far.ratio, 0.3));
      const { meshes, lod } = instanced(part.solid, part.light, part.material, matrices, null, { far: cfg.far, castShadow: true });
      group.add(...meshes);
      if (lod) lods.push(lod);
    }
  }
  collision.extend(tris);
  group.userData.lods = lods;
  group.userData.update = (cam) => { for (const b of lods) b.update(cam); };
  group.userData.surfaceHit = (origin, dir, far) => surfaceHit(rocks, origin, dir, far);
  // true where a rock stands over the ground: nothing grows inside it
  group.userData.covers = (x, z) => {
    const y = terrain.heightAt(x, z), hit = surfaceHit(rocks, p.set(x, y + 50, z), v.set(0, -1, 0), 50);
    return !!hit && hit.point.y > y + 0.1;
  };
  for (const rock of new Set([...rocks.values()].flat())) {
    const { center: c, radius: r } = rock.sphere; // no blade of grass through the stone
    terrain.cover(c.x - r, c.z - r, c.x + r, c.z + r, (x, y, z) => {
      _ray.origin.set(x, c.y + r, z); _ray.direction.set(0, -1, 0); _ray.applyMatrix4(rock.inverse);
      return !!rock.bvh.raycastFirst(_ray, THREE.FrontSide, 0, Math.max(0.01, c.y + r - y) / rock.scale);
    });
  }
  return group;
}

/** The visible triangles of a variant, for exact hand and foot holds (the `COL_` proxy is only an envelope). */
function shape(meshes) {
  const parts = meshes.map(({ geometry }) => {
    const g = new THREE.BufferGeometry().setAttribute('position', geometry.attributes.position.clone());
    if (geometry.index) g.setIndex(geometry.index.clone());
    return g.index ? g.toNonIndexed() : g;
  });
  return parts.length ? new MeshBVH(mergeGeometries(parts, false)) : null;
}

function addRock(rocks, variant, matrix, scale) {
  const sphere = variant.box.getBoundingSphere(new THREE.Sphere()).applyMatrix4(matrix);
  const rock = { bvh: variant.bvh, matrix, inverse: matrix.clone().invert(), scale, sphere };
  const cell = (v) => Math.floor(v / ROCK_CELL);
  for (let x = cell(sphere.center.x - sphere.radius); x <= cell(sphere.center.x + sphere.radius); x++) {
    for (let z = cell(sphere.center.z - sphere.radius); z <= cell(sphere.center.z + sphere.radius); z++) {
      const key = `${x}|${z}`;
      if (!rocks.has(key)) rocks.set(key, []);
      rocks.get(key).push(rock);
    }
  }
}

const _ray = new THREE.Ray(), _hit = new THREE.Vector3();
/** First visible rock face along a short ray: { distance, point } or null. */
function surfaceHit(rocks, origin, dir, far) {
  let best = null;
  for (const r of rocks.get(`${Math.floor(origin.x / ROCK_CELL)}|${Math.floor(origin.z / ROCK_CELL)}`) || []) {
    if (r.sphere.center.distanceTo(origin) > r.sphere.radius + far) continue;
    _ray.origin.copy(origin); _ray.direction.copy(dir);
    _ray.applyMatrix4(r.inverse); // keeps the direction normalised
    const hit = r.bvh.raycastFirst(_ray, THREE.FrontSide, 0, (best ? best.distance : far) / r.scale);
    if (!hit) continue;
    _hit.copy(hit.point).applyMatrix4(r.matrix);
    best = { distance: hit.distance * r.scale, point: _hit.clone() };
  }
  return best;
}

function toon(s) {
  return new THREE.MeshToonMaterial({ color: s.color?.clone(), map: s.map || null, normalMap: s.normalMap || null, vertexColors: s.vertexColors });
}
