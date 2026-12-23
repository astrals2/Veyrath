import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Static triangle collision for structures (castles, temples, stairs…), one BVH for the whole world.
 * The player is a vertical capsule: walls push it sideways, floors/steps are found with downward rays.
 */
export class StaticCollision {
  constructor() {
    this.parts = [];
    this.bvh = null;
    this.boxes = []; // world AABBs of everything added (cheap broad checks, scatter exclusion)
  }

  /** Adds a mesh's triangles in world space. */
  addMesh(mesh) {
    const src = mesh.geometry;
    if (!src?.attributes?.position) return;
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', src.attributes.position.clone());
    if (src.index) g.setIndex(src.index.clone());
    g.applyMatrix4(mesh.matrixWorld);
    if (g.index) g = g.toNonIndexed();
    g.computeBoundingBox();
    this.boxes.push(g.boundingBox.clone());
    this.parts.push(g);
  }

  build() {
    if (!this.parts.length) return;
    const merged = mergeGeometries(this.parts, false);
    this.parts = [];
    if (!merged) return;
    this.bvh = new MeshBVH(merged, { maxLeafSize: 12 });
    this.geometry = merged; // kept for the map (drawTopDown); MeshBVH adds an index to it
    this.triangles = merged.attributes.position.count / 3;
  }

  /** Adds world-space triangles (Float32Array) to the already built world and rebuilds the BVH. */
  extend(tris) {
    if (!tris.length) return;
    const extra = new THREE.BufferGeometry();
    extra.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
    const base = this.geometry ? this.geometry.toNonIndexed() : null;
    this.parts = base ? [base, extra] : [extra];
    this.build();
  }

  /**
   * Adds groups of world-space triangles that can be switched off later (doors, a missing deck). Must be the last addition:
   * another `extend` would shuffle the vertices. Returns one handle per group for `setSolid`.
   */
  addSwitchable(groups) {
    const all = groups.flat(), before = this.triangles || 0;
    this.extend(all);
    let at = before * 3;
    return groups.map((g) => { const n = g.length / 3, h = { at, n, y: g.filter((_, i) => i % 3 === 1), on: true }; at += n; return h; });
  }
  setSolid(h, on) {
    if (!h || h.on === on) return;
    h.on = on;
    const P = this.geometry.attributes.position;
    for (let i = 0; i < h.n; i++) P.setY(h.at + i, h.y[i] - (on ? 0 : 5000));
    this.bvh.refit();
  }

  /** True when (x, z) is inside any structure footprint (expanded by margin). */
  blocked(x, z, margin = 1) {
    for (const b of this.boxes) {
      if (x > b.min.x - margin && x < b.max.x + margin && z > b.min.z - margin && z < b.max.z + margin) return true;
    }
    return false;
  }

  /**
   * Pushes a capsule (feet at pos, given radius/height) out of walls, horizontally only.
   * The bottom `step` meters are ignored so stairs and ramps are climbed by the floor probe instead.
   * Mutates pos.x/pos.z; returns true if it moved.
   */
  pushOut(pos, radius, height, step = 0.4) {
    if (!this.bvh) return false;
    _seg.start.set(pos.x, pos.y + step + radius, pos.z);
    _seg.end.set(pos.x, Math.max(pos.y + height - radius, pos.y + step + radius), pos.z);
    const sx = _seg.start.x, sz = _seg.start.z;
    for (let iter = 0; iter < 2; iter++) {
      _box.makeEmpty();
      _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end);
      _box.min.addScalar(-radius); _box.max.addScalar(radius);
      this.bvh.shapecast({
        intersectsBounds: (b) => b.intersectsBox(_box),
        intersectsTriangle: (tri) => {
          const d = tri.closestPointToSegment(_seg, _tp, _cp);
          if (d >= radius) return false;
          _dir.subVectors(_cp, _tp);
          const len = _dir.length();
          if (len < 1e-6) { tri.getNormal(_dir); } else _dir.divideScalar(len);
          const depth = radius - d;
          // horizontal share of the push (a floor-like contact barely moves the capsule sideways)
          _seg.start.x += _dir.x * depth; _seg.start.z += _dir.z * depth;
          _seg.end.x += _dir.x * depth; _seg.end.z += _dir.z * depth;
          return false;
        },
      });
    }
    const dx = _seg.start.x - sx, dz = _seg.start.z - sz;
    if (Math.abs(dx) < 1e-7 && Math.abs(dz) < 1e-7) return false;
    pos.x += dx; pos.z += dz;
    return true;
  }

  /** Does a wall touch a capsule standing here? (pushOut answers 0 when two walls squeeze it from both sides) */
  touches(x, y, z, radius, height, step = 0.4) {
    if (!this.bvh) return false;
    _seg.start.set(x, y + step + radius, z); _seg.end.set(x, Math.max(y + height - radius, y + step + radius), z);
    _box.makeEmpty(); _box.expandByPoint(_seg.start); _box.expandByPoint(_seg.end);
    _box.min.addScalar(-radius); _box.max.addScalar(radius);
    return this.bvh.shapecast({
      intersectsBounds: (b) => b.intersectsBox(_box),
      intersectsTriangle: (tri) => {
        const d = tri.closestPointToSegment(_seg, _tp, _cp);
        if (d >= radius) return false;
        if (d < 1e-3) { tri.getNormal(_dir); return Math.abs(_dir.y) < 0.94; } // the capsule's axis crosses the face
        return Math.hypot(_cp.x - _tp.x, _cp.z - _tp.z) > d * 0.35; // floors and ceilings do not hold it
      },
    });
  }

  /** Highest floor under (x, z) starting from fromY downward (within maxDrop); -Infinity if none. */
  floorAt(x, z, fromY, maxDrop = 1e4) {
    if (!this.bvh) return -Infinity;
    _ray.origin.set(x, fromY, z);
    _ray.direction.set(0, -1, 0);
    const hit = this.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, maxDrop);
    return hit ? hit.point.y : -Infinity;
  }

  /** Floor under a capsule footprint: center + 4 points at 60% radius (lets the player stand on edges). */
  floorUnder(x, z, fromY, radius, maxDrop) {
    if (!this.bvh) return -Infinity;
    let best = this.floorAt(x, z, fromY, maxDrop);
    const r = radius * 0.6;
    for (const [ox, oz] of OFFS) best = Math.max(best, this.floorAt(x + ox * r, z + oz * r, fromY, maxDrop));
    return best;
  }

  /** Distance to the first surface along a ray (Infinity if none within far). */
  /** Draws upward-facing collision triangles top-down (map image). toPx(x, z) -> [px, py]. */
  drawTopDown(ctx, toPx, color) {
    ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 0.6;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
    const g = this.geometry;
    if (!g) return;
    {
      const p = g.attributes.position, idx = g.index;
      const count = idx ? idx.count : p.count;
      const at = (i) => (idx ? idx.getX(i) : i);
      for (let i = 0; i + 2 < count; i += 3) {
        a.fromBufferAttribute(p, at(i)); b.fromBufferAttribute(p, at(i + 1)); c.fromBufferAttribute(p, at(i + 2));
        n.subVectors(b, a).cross(c.clone().sub(a));
        if (Math.abs(n.y) < 0.5 * n.length()) continue; // walls
        const [x0, y0] = toPx(a.x, a.z), [x1, y1] = toPx(b.x, b.z), [x2, y2] = toPx(c.x, c.z);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    }
  }

  /** Like raycast, returning { distance, point, normal } (normal facing the ray origin) or null. */
  raycastHit(origin, dir, far) {
    if (!this.bvh) return null;
    _ray.origin.copy(origin);
    _ray.direction.copy(dir);
    const hit = this.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, far);
    if (!hit?.face) return null;
    const normal = hit.face.normal.clone();
    if (normal.dot(dir) > 0) normal.negate();
    return { distance: hit.distance, point: hit.point.clone(), normal };
  }

  raycast(origin, dir, far) {
    if (!this.bvh) return Infinity;
    _ray.origin.copy(origin);
    _ray.direction.copy(dir);
    const hit = this.bvh.raycastFirst(_ray, THREE.DoubleSide, 0, far);
    return hit ? hit.distance : Infinity;
  }
}
const OFFS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const _seg = new THREE.Line3(), _box = new THREE.Box3();
const _tp = new THREE.Vector3(), _cp = new THREE.Vector3(), _dir = new THREE.Vector3();
const _ray = new THREE.Ray();
