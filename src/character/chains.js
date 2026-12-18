import * as THREE from 'three';
import { opt, vec3 } from '../design/loader.js';
import { mirrorBone } from '../render/parts.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _side = new THREE.Vector3();
const _chest = new THREE.Vector3(), _n = new THREE.Vector3(), _d = new THREE.Vector3();
const TUBE_SIDES = 6;

/** Verlet chain attached to a bone, rendered as a dynamic ribbon or tube in world space. */
class Chain {
  constructor(def, bone, chestBone, materials, mirrored) {
    this.def = def;
    this.bone = bone;
    this.chest = chestBone;
    this.n = Math.max(2, Math.min(16, Math.round(opt(def.segments, 6))));
    this.segLen = opt(def.length, 0.4) / this.n;
    const p = vec3(def.position);
    const d = vec3(def.direction, [0, -1, 0]);
    const nn = vec3(def.normal, [0, 0, 1]);
    const mx = mirrored ? -1 : 1;
    this.localRoot = new THREE.Vector3(p[0] * mx, p[1], p[2]);
    this.localDir = new THREE.Vector3(d[0] * mx, d[1], d[2]).normalize();
    this.localNormal = new THREE.Vector3(nn[0] * mx, nn[1], nn[2]).normalize();
    this.stiffness = opt(def.stiffness, 0.5);
    this.damping = opt(def.damping, 0.15);
    this.gravity = opt(def.gravity, 1);
    this.drag = opt(def.drag, 1);
    this.collide = opt(def.collideRadius, 0.12);
    this.width = opt(def.width, 0.08);
    this.widthEnd = opt(def.widthEnd, this.width);
    this.tube = def.shape === 'tube';
    this.pos = Array.from({ length: this.n + 1 }, () => new THREE.Vector3());
    this.prev = Array.from({ length: this.n + 1 }, () => new THREE.Vector3());
    this.rest = Array.from({ length: this.n + 1 }, () => new THREE.Vector3());
    this.initialized = false;

    const ring = this.tube ? TUBE_SIDES : 2;
    const verts = (this.n + 1) * ring;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < this.n; i++) {
      if (this.tube) {
        for (let s = 0; s < ring; s++) {
          const a = i * ring + s, b = i * ring + ((s + 1) % ring), c = a + ring, e = b + ring;
          idx.push(a, c, b, b, c, e);
        }
      } else {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    if (this.tube) { // cap the tip
      const tip = this.n * ring;
      for (let s = 1; s < ring - 1; s++) idx.push(tip, tip + s + 1, tip + s);
    }
    geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.geo = geo;
    const matName = def.material;
    const surf = materials.surface(matName);
    if (!this.tube) surf.side = THREE.DoubleSide;
    this.mesh = new THREE.Mesh(geo, surf);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    const o = materials.outline(matName);
    if (o) {
      this.outline = new THREE.Mesh(geo, this.tube ? o : o.clone());
      if (!this.tube) this.outline.material.side = THREE.BackSide;
      this.outline.frustumCulled = false;
      if (!this.tube) this.outline.visible = false; // ribbons are double-sided: hull outline would cover them
    }
  }

  computeRest() {
    this.bone.updateWorldMatrix(true, false);
    this.bone.getWorldQuaternion(_q);
    this.rest[0].copy(this.localRoot).applyMatrix4(this.bone.matrixWorld);
    _d.copy(this.localDir).applyQuaternion(_q);
    for (let i = 1; i <= this.n; i++) this.rest[i].copy(this.rest[i - 1]).addScaledVector(_d, this.segLen);
  }

  update(dt, wind) {
    this.computeRest();
    if (!this.initialized) {
      for (let i = 0; i <= this.n; i++) { this.pos[i].copy(this.rest[i]); this.prev[i].copy(this.rest[i]); }
      this.initialized = true;
    }
    const g = -9.8 * this.gravity * dt * dt;
    this.chest.getWorldPosition(_chest);
    _chest.y += 0.05;
    this.pos[0].copy(this.rest[0]);
    this.prev[0].copy(this.rest[0]);
    const keep = 1 - this.damping;
    for (let i = 1; i <= this.n; i++) {
      const p = this.pos[i], q = this.prev[i];
      _v.subVectors(p, q).multiplyScalar(keep);
      q.copy(p);
      p.add(_v);
      p.y += g;
      if (wind) p.addScaledVector(wind, this.drag * dt * dt);
      // pull toward rest shape: stronger near the root
      const k = this.stiffness * this.stiffness * 0.5 * (1 - (i / (this.n + 1)) * 0.6);
      p.lerp(this.rest[i], k);
    }
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 1; i <= this.n; i++) {
        const a = this.pos[i - 1], b = this.pos[i];
        _v.subVectors(b, a);
        const len = _v.length() || 1e-6;
        b.copy(a).addScaledVector(_v, this.segLen / len);
        // keep out of the body
        _w.subVectors(b, _chest);
        const dd = _w.length();
        if (dd < this.collide) b.copy(_chest).addScaledVector(_w, this.collide / (dd || 1e-6));
      }
    }
    this.writeGeometry();
  }

  writeGeometry() {
    const pos = this.geo.attributes.position.array;
    const nrm = this.geo.attributes.normal.array;
    _n.copy(this.localNormal).applyQuaternion(_q);
    for (let i = 0; i <= this.n; i++) {
      const t = i / this.n;
      const w = (this.width + (this.widthEnd - this.width) * t) * 0.5;
      const a = this.pos[Math.max(0, i - 1)], b = this.pos[Math.min(this.n, i + 1)];
      _d.subVectors(b, a).normalize();
      if (this.tube) {
        _side.crossVectors(_d, _n).normalize();
        _w.crossVectors(_side, _d).normalize();
        for (let s = 0; s < TUBE_SIDES; s++) {
          const ang = (s / TUBE_SIDES) * Math.PI * 2;
          const cx = Math.cos(ang), cy = Math.sin(ang);
          const nx = _side.x * cx + _w.x * cy, ny = _side.y * cx + _w.y * cy, nz = _side.z * cx + _w.z * cy;
          const k = (i * TUBE_SIDES + s) * 3;
          const ww = i === this.n ? w * 0.4 : w;
          pos[k] = this.pos[i].x + nx * ww; pos[k + 1] = this.pos[i].y + ny * ww; pos[k + 2] = this.pos[i].z + nz * ww;
          nrm[k] = nx; nrm[k + 1] = ny; nrm[k + 2] = nz;
        }
      } else {
        _side.crossVectors(_d, _n).normalize();
        _w.crossVectors(_side, _d).normalize(); // face normal
        const k = i * 6;
        pos[k] = this.pos[i].x - _side.x * w; pos[k + 1] = this.pos[i].y - _side.y * w; pos[k + 2] = this.pos[i].z - _side.z * w;
        pos[k + 3] = this.pos[i].x + _side.x * w; pos[k + 4] = this.pos[i].y + _side.y * w; pos[k + 5] = this.pos[i].z + _side.z * w;
        nrm[k] = nrm[k + 3] = _w.x; nrm[k + 1] = nrm[k + 4] = _w.y; nrm[k + 2] = nrm[k + 5] = _w.z;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }

  reset() { this.initialized = false; }
}

export class Chains {
  constructor(hero, character, scene) {
    this.list = [];
    for (const def of hero.chains || []) {
      const variants = def.mirror ? [false, true] : [false];
      for (const mirrored of variants) {
        const boneName = mirrored ? mirrorBone(def.bone) : def.bone;
        const bone = character.bones[boneName];
        if (!bone) continue;
        const c = new Chain(def, bone, character.bones.chest, character.materials, mirrored);
        scene.add(c.mesh);
        if (c.outline) scene.add(c.outline);
        this.list.push(c);
      }
    }
  }
  update(dt, wind) {
    // fixed substeps for stability
    const steps = Math.min(4, Math.max(1, Math.ceil(dt / (1 / 120))));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) for (const c of this.list) c.update(h, wind);
  }
  reset() { for (const c of this.list) c.reset(); }
}
