import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { opt, deg } from '../design/loader.js';
import { partGeometry, partMatrix, expandParts } from '../render/parts.js';
import { clamp } from '../util/noise.js';
import { loadModel } from '../design/assets.js';
import { addWind, addNearFade } from '../render/materials.js';
import { makeFrame } from './frame.js';

const TOON_STEPS = (() => {
  const t = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();

/** Loads a GLB prefab and merges its meshes per material, with a height-based sway weight. */
async function buildModelPrefab(def) {
  let gltf;
  try { gltf = await loadModel(def.model); } catch (e) { console.error(`[design] prefab ignorado: ${e.message}`); return null; }
  if (!gltf) return null;
  const sceneRoot = gltf.scene;
  const holder = new THREE.Group();
  holder.add(sceneRoot);
  holder.rotation.y = deg(opt(def.rotation, 0));
  holder.scale.setScalar(opt(def.scale, 1));
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  const maxY = Math.max(0.01, box.max.y);
  const groups = new Map();
  sceneRoot.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    let g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const parts = mats.length > 1 && g.groups.length ? g.groups.map((gr) => ({ start: gr.start, count: gr.count, mat: mats[gr.materialIndex] })) : [{ mat: mats[0] }];
    for (const part of parts) {
      let pg = g;
      if (part.count !== undefined) {
        pg = g.index ? g.toNonIndexed() : g.clone();
        // keep only this group's triangles
        const src = g.index ? g : null;
        if (src) {
          const idx = src.index.array.slice(part.start, part.start + part.count);
          pg = src.clone(); pg.setIndex(Array.from(idx)); pg.clearGroups();
          pg = pg.toNonIndexed();
        }
      } else if (pg.index) pg = pg.toNonIndexed();
      const pos = pg.attributes.position;
      const sway = new Float32Array(pos.count);
      const sv = opt(def.sway, 0);
      for (let i = 0; i < pos.count; i++) sway[i] = sv * clamp(pos.getY(i) / maxY, 0, 1) ** 1.5;
      pg.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
      const key = part.mat.uuid;
      if (!groups.has(key)) groups.set(key, { mat: part.mat, geos: [] });
      groups.get(key).geos.push(pg);
    }
  });
  const out = [];
  for (const { mat, geos } of groups.values()) {
    // keep only attributes every geometry has
    const names = Object.keys(geos[0].attributes).filter((n) => geos.every((g) => g.attributes[n]));
    for (const g of geos) for (const n of Object.keys(g.attributes)) if (!names.includes(n)) g.deleteAttribute(n);
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    let m;
    if (opt(def.shading, 'toon') === 'toon') {
      m = new THREE.MeshToonMaterial({
        color: mat.color?.clone() || new THREE.Color(1, 1, 1), map: mat.map || null, normalMap: mat.normalMap || null,
        alphaMap: mat.alphaMap || null, alphaTest: mat.alphaTest || (mat.transparent && mat.map ? 0.5 : 0),
        transparent: false, side: mat.side, vertexColors: !!merged.attributes.color, gradientMap: TOON_STEPS,
        emissive: mat.emissive?.clone() || new THREE.Color(0), emissiveMap: mat.emissiveMap || null,
      });
    } else m = mat.clone();
    if (opt(def.sway, 0) > 0) addWind(m);
    out.push({ material: m, geometry: merged, sway: opt(def.sway, 0) > 0, external: true });
  }
  return { meshes: out, height: maxY };
}

/** Merges a prefab's parts into one geometry per material (+ per-vertex sway weight). */
function buildPrefab(def) {
  const byMat = new Map();
  let maxY = 0.001;
  const entries = expandParts(def.parts);
  const geos = entries.map(({ part, mirrored }) => {
    const raw = partGeometry(part);
    const g = raw.index ? raw.toNonIndexed() : raw;
    g.applyMatrix4(partMatrix(part, mirrored));
    g.computeBoundingBox();
    maxY = Math.max(maxY, g.boundingBox.max.y);
    return { g, part };
  });
  for (const { g, part } of geos) {
    const pos = g.attributes.position;
    const sway = new Float32Array(pos.count);
    const s = opt(part.sway, 0);
    for (let i = 0; i < pos.count; i++) sway[i] = s * clamp(pos.getY(i) / maxY, 0, 1);
    g.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'aSway'].includes(k)) g.deleteAttribute(k);
    if (!byMat.has(part.material)) byMat.set(part.material, { geos: [], sway: false });
    const e = byMat.get(part.material);
    e.geos.push(g);
    if (s > 0) e.sway = true;
  }
  const out = [];
  for (const [mat, e] of byMat) out.push({ material: mat, geometry: mergeGeometries(e.geos), sway: e.sway });
  return { meshes: out, height: maxY };
}

export class Props {
  /**
   * @param ground  optional (x, z) => y: floor height including structures (location props without "y")
   * @param blocked optional (x, z) => bool: true inside structure footprints (scatter keeps clear)
   */
  constructor(design, terrain, materials, colliders, { ground = null, blocked = null } = {}) {
    this.design = design; this.materials = materials; this.lodMeshes = [];
    this.terrain = terrain;
    this.group = new THREE.Group();
    this.group.name = 'props';
    this.prefabs = {};
    const instances = new Map(); // prefab -> [{m, tint}]
    const add = (name, x, z, rotY, scale, tint = 0, alignNormal = null, y = null) => {
      const def = design.props[name];
      if (!def) { console.warn(`[design] prefab "${name}" não existe`); return; }
      if (y === null) y = terrain.heightAt(x, z) - opt(def.sinkDepth, 0.05) * scale;
      const q = new THREE.Quaternion().setFromAxisAngle(_up, rotY);
      if (alignNormal) q.premultiply(new THREE.Quaternion().setFromUnitVectors(_up, alignNormal));
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(scale, scale, scale));
      if (!instances.has(name)) instances.set(name, []);
      instances.get(name).push({ m, tint });
      if (def.collider) colliders.add(x, z, opt(def.collider.radius, 0.5) * scale, y, y + opt(def.collider.height, 2) * scale);
    };

    for (const p of design.map.placed || []) {
      add(p.prefab, p.position[0], p.position[1], deg(opt(p.rotation, 0)), opt(p.scale, 1));
    }
    // props of locations (relative to the location frame)
    for (const L of design.locations?.locations || []) {
      if (!L.props?.length || !L.position) continue;
      const f = makeFrame(L.position, L.rotation);
      const base = terrain.locationBase.get(L.id) ?? terrain.heightAt(L.position[0], L.position[1]);
      for (const pr of L.props) {
        const [x, z] = f.point(pr.position[0], pr.position[1]);
        const y = pr.y !== undefined ? base + pr.y : ground ? ground(x, z) : null;
        add(pr.prefab, x, z, f.yaw + deg(opt(pr.rotation, 0)), opt(pr.scale, 1), 0, null, y);
      }
    }

    const limit = terrain.half * 0.98;
    (design.map.scatter || []).forEach((sc, idx) => {
      const rng = terrain.rng(1000 + idx);
      const minD = Math.max(0.05, opt(sc.minDistance, 1));
      const grid = new Map(); // spatial hash for the min-distance test
      const key = (i, j) => i * 73856093 ^ j * 19349663;
      const near = (x, z) => {
        const i = Math.floor(x / minD), j = Math.floor(z / minD);
        for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
          const list = grid.get(key(i + di, j + dj));
          if (list) for (let n = 0; n < list.length; n += 2) if ((list[n] - x) ** 2 + (list[n + 1] - z) ** 2 < minD * minD) return true;
        }
        return false;
      };
      const target = opt(sc.count, 0);
      const region = sc.region;
      const spawn = design.map.spawn?.position;
      const hasCollider = !!design.props[sc.prefab]?.collider;
      let placed = 0, tries = 0;
      while (placed < target && tries < target * 30) {
        tries++;
        let x, z;
        if (sc.area) {
          const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * sc.area.radius;
          x = sc.area.x + Math.cos(a) * r; z = sc.area.z + Math.sin(a) * r;
        } else {
          x = (rng() * 2 - 1) * limit; z = (rng() * 2 - 1) * limit;
        }
        const scaleR = rng(), tintR = rng(), rotR = rng();
        if (Math.abs(x) > limit || Math.abs(z) > limit) continue;
        if (region !== undefined && terrain.regionWeight(region, x, z) < 0.5) continue;
        const h = terrain.heightAt(x, z);
        if (h < opt(sc.minHeight, terrain.waterLevel + 0.3) || h > opt(sc.maxHeight, 1e9)) continue;
        if (terrain.slopeAt(x, z) > opt(sc.maxSlope, 1)) continue;
        if (sc.avoidPaths !== false && terrain.paths.length && terrain.pathDistance(x, z) < 0.6) continue;
        if (blocked && blocked(x, z)) continue;
        if (near(x, z)) continue;
        if (spawn && hasCollider && Math.hypot(x - spawn[0], z - spawn[1]) < 2.5) continue;
        const k = key(Math.floor(x / minD), Math.floor(z / minD));
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(x, z);
        placed++;
        const scale = sc.scale ? sc.scale[0] + (sc.scale[1] - sc.scale[0]) * scaleR : 1;
        const tint = (tintR * 2 - 1) * opt(sc.tint, 0);
        add(sc.prefab, x, z, rotR * Math.PI * 2, scale, tint, sc.alignToSlope ? terrain.normalAt(x, z) : null);
      }
    });

    this.instances = instances;
  }

  async build(onPrefab) {
    const { design, materials, instances } = this;
    const color = new THREE.Color();
    const viewDist = this.terrain.viewDistance;
    for (const [name, all] of instances) {
      const def = design.props[name];
      const built = def.model ? await buildModelPrefab(def) : buildPrefab(def);
      onPrefab?.(name);
      if (!built) continue;
      this.prefabs[name] = built;
      // every prefab is split in spatial cells so far / off-screen cells are skipped
      const lod = opt(def.lodDistance, def.collider ? viewDist : 60);
      const cellSize = clamp(lod / 3, 24, 128);
      const cells = new Map();
      for (const it of all) {
        const k = `${Math.floor(it.m.elements[12] / cellSize)},${Math.floor(it.m.elements[14] / cellSize)}`;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(it);
      }
      for (const list of cells.values()) for (const { material, geometry, sway, external } of built.meshes) {
        const surf = addNearFade(external ? material : materials.surface(material, { sway }));
        const mesh = new THREE.InstancedMesh(geometry, surf, list.length);
        mesh.castShadow = opt(def.castShadow, true);
        mesh.receiveShadow = true;
        list.forEach(({ m, tint }, i) => {
          mesh.setMatrixAt(i, m);
          mesh.setColorAt(i, color.setScalar(1 + tint));
        });
        mesh.computeBoundingSphere();
        this.group.add(mesh);
        mesh.userData.lod = lod;
        this.lodMeshes.push(mesh);
        const outlineMat = external ? null : materials.outline(material, { sway, instanced: true });
        if (outlineMat) {
          const o = new THREE.InstancedMesh(geometry, outlineMat, list.length);
          o.instanceMatrix = mesh.instanceMatrix;
          o.computeBoundingSphere();
          o.userData.lod = Math.min(lod, 80);
          this.group.add(o);
          this.lodMeshes.push(o);
        }
      }
    }
  }

  /** Cells farther than their prefab's lodDistance are hidden. */
  update(camPos) {
    for (const m of this.lodMeshes) {
      const c = m.boundingSphere.center, r = m.userData.lod + m.boundingSphere.radius;
      m.visible = c.distanceToSquared(camPos) < r * r;
    }
  }
}
const _up = new THREE.Vector3(0, 1, 0);

/** Static cylinder colliders in a uniform grid. */
export class Colliders {
  constructor(cell = 8) {
    this.cell = cell;
    this.grid = new Map();
  }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  add(x, z, r, y0, y1) {
    const c = { x, z, r, y0, y1 };
    const i0 = Math.floor((x - r) / this.cell), i1 = Math.floor((x + r) / this.cell);
    const j0 = Math.floor((z - r) / this.cell), j1 = Math.floor((z + r) / this.cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = this.key(i, j);
      if (!this.grid.has(k)) this.grid.set(k, []);
      this.grid.get(k).push(c);
    }
  }
  /** Pushes a circle (x,z,radius) at height y out of colliders. Returns corrected {x,z}. */
  resolve(x, z, radius, y, out) {
    out.x = x; out.z = z;
    const list = this.grid.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (!list) return out;
    for (const c of list) {
      if (y > c.y1 || y + 1.6 < c.y0) continue;
      const dx = out.x - c.x, dz = out.z - c.z;
      const min = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min) {
        const d = Math.sqrt(d2) || 1e-4;
        out.x = c.x + (dx / d) * min;
        out.z = c.z + (dz / d) * min;
      }
    }
    return out;
  }
  /** Top of a collider under (x,z), for standing on rocks/ruins. */
  topAt(x, z, radius, feetY) {
    const list = this.grid.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    let top = -Infinity;
    if (!list) return top;
    for (const c of list) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < c.r + radius * 0.3 && feetY >= c.y1 - 0.35) top = Math.max(top, c.y1);
    }
    return top;
  }
}
