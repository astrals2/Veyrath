/**
 * Rock meshes over the steep slopes, so cliffs are not flat heightfield walls (design/world/cliffs.json, SCHEMA §28).
 * A `COL_<variant>` node becomes climbable collision for every copy of that variant.
 */
import * as THREE from 'three';
import { loadModel } from '../design/assets.js';
import { opt, pick } from '../design/loader.js';
import { mulberry32 } from '../util/noise.js';

const CELL = 128; // m: one instanced batch per cell, so off-screen cliffs are culled

export async function buildCliffs(cfg, terrain, collision) {
  const group = new THREE.Group();
  group.name = 'cliffs';
  if (!cfg?.model) return group;
  const gltf = await loadModel(cfg.model);
  if (!gltf) return group;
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
    return { meshes, col };
  }).filter((v) => v.meshes.length);
  if (!variants.length) return group;

  const rng = mulberry32(opt(cfg.seed, 7));
  const spacing = Math.max(2, opt(cfg.spacing, 5)), max = opt(cfg.maxInstances, 900);
  const spots = [];
  const half = terrain.half * 0.97;
  for (let x = -half; x < half; x += spacing) {
    for (let z = -half; z < half; z += spacing) {
      const px = x + (rng() - 0.5) * spacing * 0.8, pz = z + (rng() - 0.5) * spacing * 0.8;
      const r = [rng(), rng(), rng()];
      if (terrain.slopeAt(px, pz) < opt(cfg.minSlope, 0.45)) continue;
      const y = terrain.heightAt(px, pz);
      if (y < terrain.waterLevel - 1.5 || collision.blocked(px, pz, 3)) continue;
      spots.push({ x: px, y, z: pz, r });
    }
  }
  while (spots.length > max) spots.splice(Math.floor(rng() * spots.length), 1); // thin evenly

  const batches = new Map();
  const tris = [];
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), p = new THREE.Vector3(), v = new THREE.Vector3();
  for (const s of spots) {
    const i = Math.floor(s.r[0] * variants.length);
    terrain.normalAt(s.x, s.z, n);
    q.setFromAxisAngle(up, Math.atan2(n.x, n.z) + (s.r[1] - 0.5) * 0.7);
    const scale = pick(cfg.scale || [0.8, 1.6], () => s.r[2]);
    p.set(s.x, s.y, s.z).addScaledVector(n, -opt(cfg.embed, 0.6) * scale);
    const m = new THREE.Matrix4().compose(p, q, new THREE.Vector3(scale, scale, scale));
    const key = `${i}|${Math.floor(s.x / CELL)}|${Math.floor(s.z / CELL)}`;
    if (!batches.has(key)) batches.set(key, { variant: variants[i], matrices: [] });
    batches.get(key).matrices.push(m);
    for (const g of variants[i].col) {
      const a = g.attributes.position;
      for (let k = 0; k < a.count; k++) { v.fromBufferAttribute(a, k).applyMatrix4(m); tris.push(v.x, v.y, v.z); }
    }
  }
  for (const { variant, matrices } of batches.values()) {
    for (const part of variant.meshes) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
  collision.extend(tris);
  return group;
}

function toon(s) {
  return new THREE.MeshToonMaterial({ color: s.color?.clone(), map: s.map || null, normalMap: s.normalMap || null, vertexColors: s.vertexColors });
}
