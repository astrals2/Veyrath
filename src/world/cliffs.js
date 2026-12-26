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
import { copies, indexed, instanced, lodReady } from './lod.js';
import { still } from '../util/parado.js';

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
    node.traverse((o) => { if (o.isMesh) meshes.push({ geometry: o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)), material: toon(o.material, cfg.wall) }); });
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
      if (cfg.far) part.lights ||= copies(part.solid, cfg.far);
      const { meshes, lod } = instanced(part.solid, part.lights, part.material, matrices, null, { far: cfg.far, castShadow: true });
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
  return still(group);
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

/**
 * Toon rock painted in world space over its own texture, so that a wall of copies reads as one cliff: beds of stone that run from rock to
 * rock, broad stains between two tones, moss only in patches, and less of the repeated detail far away. `wall`: cliffs.json (SCHEMA §28).
 */
function toon(s, wall) {
  const mat = new THREE.MeshToonMaterial({ color: s.color?.clone(), map: s.map || null, normalMap: s.normalMap || null, vertexColors: s.vertexColors });
  if (!wall || !s.map) return mat;
  const tones = (wall.tones || ['#ffffff', '#ffffff']).map((c) => new THREE.Color(c)), far = wall.fade || [40, 140];
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uToneA: { value: tones[0] }, uToneB: { value: tones[1] },
      uWall: { value: new THREE.Vector4(opt(wall.beds, 0.2), opt(wall.bedHeight, 2.4), opt(wall.stain, 0.2), opt(wall.moss, 1)) },
      uWallFar: { value: new THREE.Vector3(far[0], far[1], opt(wall.calm, 0.5)) },
    });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vRock = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
      #else
        vRock = (modelMatrix * vec4(position, 1.0)).xyz;
      #endif`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRock; uniform vec3 uToneA, uToneB, uWallFar; uniform vec4 uWall;
      float rHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float rNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(rHash(i), rHash(i + vec2(1, 0)), f.x), mix(rHash(i + vec2(0, 1)), rHash(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // moss (greener than the stone) survives only in broad patches
        float moss = smoothstep(0.02, 0.12, c.g - c.b), patchy = smoothstep(0.52, 0.7, rNoise(vRock.xz * 0.05 + vRock.y * 0.03));
        c = mix(c, vec3(l) * vec3(0.98, 0.99, 1.03), moss * (1.0 - patchy) * uWall.w);
        // the repeated grain gives way to the average with distance
        float calm = smoothstep(uWallFar.x, uWallFar.y, distance(vRock, cameraPosition)) * uWallFar.z;
        vec3 mean = textureLod(map, vMapUv, 9.0).rgb; float lm = dot(mean, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c, mix(vec3(lm), c, 0.45), calm);
        // beds: long, slightly tilted, uneven in thickness, continuous from one rock to the next
        float along = dot(vRock.xz, vec2(0.8, 0.6)), y = (vRock.y + along * 0.07 + rNoise(vRock.xz * 0.06) * 3.2) / uWall.y;
        float bed = mix(rHash(vec2(floor(y), 3.0)), rHash(vec2(floor(y) + 1.0, 3.0)), smoothstep(0.78, 1.0, fract(y))) - 0.5;
        float seam = smoothstep(0.0, 0.07, fract(y)) * smoothstep(0.0, 0.05, 1.0 - fract(y));
        float stain = rNoise(vRock.xz * 0.032 + vRock.y * 0.05 + 11.0) * 0.65 + rNoise(vRock.xz * 0.13 - vRock.y * 0.16) * 0.35;
        c *= mix(uToneA, uToneB, smoothstep(0.25, 0.75, stain)) * (1.0 + bed * 2.0 * uWall.x) * mix(1.0 - uWall.x, 1.0, seam) * (1.0 + (stain - 0.5) * 2.0 * uWall.z);
        diffuseColor.rgb = c;
      }`);
  };
  mat.customProgramCacheKey = () => 'paredao1';
  return mat;
}
