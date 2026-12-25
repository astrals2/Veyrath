import * as THREE from 'three';
import { opt } from '../design/loader.js';

const M = 192;          // cells per side
const DT = 1 / 60;      // fixed step of the wave equation
const half = THREE.DataUtils.toHalfFloat;

/**
 * Interactive water: a height field (wave equation) plus foam on a world-locked toroidal grid that follows the
 * player. Cells never move, so waves stay put while the window slides; newly entered cells start calm.
 * GPU side: RG half-float texture (height in meters, foam 0..1), repeat-wrapped by world position.
 */
export class WaterField {
  constructor(water = {}, terrain) {
    const C = water.interaction || {};
    this.range = opt(C.range, 24);
    this.cell = this.range / M;
    this.c2 = (opt(C.speed, 2.2) * DT / this.cell) ** 2;
    this.damp = Math.exp(-opt(C.damping, 0.9) * DT);
    this.strength = opt(C.strength, 1);
    this.foamK = opt(C.foam, 1);
    this.foamDamp = Math.exp(-DT / opt(C.foamLife, 2.2));
    this.terrain = terrain;
    this.level = opt(water.level, 0);
    this.h = new Float32Array(M * M);
    this.v = new Float32Array(M * M);
    this.f = new Float32Array(M * M);
    this.wet = new Float32Array(M * M); // 0 on land .. 1 in water deeper than 30 cm
    this.data = new Uint16Array(M * M * 2);
    const t = this.texture = new THREE.DataTexture(this.data, M, M, THREE.RGFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    this.center = new THREE.Vector2(1e6, 1e6);
    this.ci = this.cj = null;
    this.acc = 0;
    this.awake = 0; // seconds of simulation left before sleeping
  }

  enter(i, j) {
    const k = (((j % M) + M) % M) * M + (((i % M) + M) % M);
    this.h[k] = this.v[k] = this.f[k] = 0;
    const d = this.level - this.terrain.heightAt((i + 0.5) * this.cell, (j + 0.5) * this.cell);
    this.wet[k] = Math.min(1, Math.max(0, d / 0.3));
  }

  /** Slides the window so it stays centred on (x, z). */
  follow(x, z) {
    const ci = Math.floor(x / this.cell), cj = Math.floor(z / this.cell), H = M / 2;
    if (this.ci === null || Math.abs(ci - this.ci) >= M || Math.abs(cj - this.cj) >= M) {
      for (let j = cj - H; j < cj + H; j++) for (let i = ci - H; i < ci + H; i++) this.enter(i, j);
    } else {
      const i0 = this.ci, j0 = this.cj;
      for (let i = Math.min(ci, i0); i < Math.max(ci, i0); i++) { const q = ci > i0 ? i + H : i - H; for (let j = cj - H; j < cj + H; j++) this.enter(q, j); }
      for (let j = Math.min(cj, j0); j < Math.max(cj, j0); j++) { const q = cj > j0 ? j + H : j - H; for (let i = ci - H; i < ci + H; i++) this.enter(i, q); }
    }
    this.ci = ci; this.cj = cj;
    this.center.set((ci + 0.5) * this.cell, (cj + 0.5) * this.cell);
  }

  each(x, z, r, fn) {
    if (this.ci === null) return;
    const s = this.cell, H = M / 2 - 2;
    const i0 = Math.max(this.ci - H, Math.floor((x - r) / s)), i1 = Math.min(this.ci + H, Math.ceil((x + r) / s));
    const j0 = Math.max(this.cj - H, Math.floor((z - r) / s)), j1 = Math.min(this.cj + H, Math.ceil((z + r) / s));
    let water = false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot((i + 0.5) * s - x, (j + 0.5) * s - z) / r;
      if (d >= 1) continue;
      const k = (((j % M) + M) % M) * M + (((i % M) + M) % M);
      if (this.wet[k] > 0) { water = true; fn(k, d, (i + 0.5) * s - x, (j + 0.5) * s - z); }
    }
    if (water) this.awake = 6; // rain on dry land leaves the simulation asleep
  }

  /** Round impact: pushes the surface down in the middle and up around it (no net volume). amount in m/s. */
  impact(x, z, r, amount, foam = 0) {
    const a = amount * this.strength, f = foam * this.foamK;
    this.each(x, z, r, (k, d) => {
      const g = Math.exp(-d * d * 5);
      this.v[k] -= a * (g - 0.55 * Math.exp(-((d - 0.72) ** 2) * 30)) * this.wet[k];
      if (f) this.f[k] = Math.min(1, this.f[k] + f * (1 - d * d) * (0.55 + 0.45 * Math.random()) * this.wet[k]);
    });
  }

  /** Body moving through the surface: pile-up ahead, trough behind. (vx, vz) in m/s. */
  wake(x, z, vx, vz, r, dt, foam = 0) {
    const sp = Math.hypot(vx, vz);
    if (sp < 0.05) return;
    const ux = vx / sp, uz = vz / sp, a = Math.min(sp, 7) * 2.6 * dt * this.strength, f = foam * this.foamK * dt;
    this.each(x, z, r, (k, d, dx, dz) => {
      const g = Math.exp(-d * d * 3), along = (dx * ux + dz * uz) / r;
      this.v[k] += a * g * along * 2.2 * this.wet[k];
      if (f) this.f[k] = Math.min(1, this.f[k] + f * g * (along < 0.2 ? 1 : 0.4) * (0.4 + 0.6 * Math.random()) * this.wet[k]);
    });
  }

  /** Height (m) of the interactive waves at a point. */
  heightAt(x, z) {
    if (this.ci === null || !this.awake) return 0;
    const i = Math.floor(x / this.cell), j = Math.floor(z / this.cell);
    if (Math.abs(i - this.ci) > M / 2 - 2 || Math.abs(j - this.cj) > M / 2 - 2) return 0;
    return this.h[(((j % M) + M) % M) * M + (((i % M) + M) % M)];
  }

  update(dt) {
    if (this.awake <= 0) return;
    this.acc = Math.min(this.acc + dt, DT * 4);
    let ran = false;
    while (this.acc >= DT) { this.acc -= DT; this.step(); ran = true; }
    if (!ran) return;
    this.awake -= dt;
    const { h, f, data } = this;
    if (this.awake <= 0) { this.awake = 0; h.fill(0); f.fill(0); this.v.fill(0); }
    for (let k = 0, o = 0; k < h.length; k++) { data[o++] = half(h[k]); data[o++] = half(f[k]); }
    this.texture.needsUpdate = true;
  }

  step() {
    const { h, v, f, wet, c2, damp, foamDamp } = this;
    for (let j = 0; j < M; j++) {
      const row = j * M, up = (j ? j - 1 : M - 1) * M, dn = (j < M - 1 ? j + 1 : 0) * M;
      for (let i = 0; i < M; i++) {
        const k = row + i, l = row + (i ? i - 1 : M - 1), r = row + (i < M - 1 ? i + 1 : 0);
        v[k] = (v[k] + (h[l] + h[r] + h[up + i] + h[dn + i] - 4 * h[k]) * c2 / DT) * damp;
      }
    }
    // calm the outermost cells of the window: waves leave instead of wrapping around the torus
    const edge = M / 2, e0 = this.ci - edge, e1 = this.cj - edge;
    for (let q = 0; q < M; q++) for (let w = 0; w < 6; w++) {
      const m = w / 6;
      for (const s of [w, M - 1 - w]) {
        const i = (((e0 + s) % M) + M) % M, j = (((e1 + s) % M) + M) % M;
        v[q * M + i] *= m; h[q * M + i] *= m; v[j * M + q] *= m; h[j * M + q] *= m;
      }
    }
    for (let k = 0; k < h.length; k++) {
      // shallow water swallows the wave; a hard limit keeps piled-up impulses sane
      const a = (h[k] + v[k] * DT) * (0.9 + 0.1 * wet[k]);
      h[k] = a > 0.45 ? 0.45 : a < -0.45 ? -0.45 : a;
      f[k] *= foamDamp;
    }
  }
}
