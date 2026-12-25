import * as THREE from 'three';
import { opt, deg } from '../design/loader.js';

const M = 512, CELL = 0.03;     // 15.4 m window, 3 cm cells
const BLOCK = 16, NB = M / BLOCK; // recovery works on blocks of cells
const half = THREE.DataUtils.toHalfFloat;
const wrap = (i) => ((i % M) + M) % M;

/**
 * Deformable sand around the player: footprints and craters carved in a world-locked toroidal height field.
 * Displaced sand piles up as a rim, and anything steeper than the angle of repose avalanches (downhill first on
 * dunes). Wind fills the marks slowly, water at once. GPU side: R half-float texture, meters.
 */
export class SandField {
  constructor(map, terrain) {
    const S = map.terrain?.sand || {};
    this.depth = opt(S.depth, 0.05);
    this.len = opt(S.footLength, 0.26) / 2; this.wid = opt(S.footWidth, 0.12) / 2;
    this.rim = opt(S.rim, 0.5);
    this.tan = Math.tan(deg(opt(S.repose, 32)));
    this.recover = opt(S.recover, 60);
    this.shade = opt(S.shade, 1);
    this.terrain = terrain;
    this.size = M * CELL;
    this.cell = CELL;
    this.h = new Float32Array(M * M);
    this.data = new Uint16Array(M * M);
    const t = this.texture = new THREE.DataTexture(this.data, M, M, THREE.RedFormat, THREE.HalfFloatType);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    this.center = new THREE.Vector2(1e6, 1e6);
    this.ci = this.cj = null;
    this.active = [];                       // areas still avalanching
    this.marked = new Uint8Array(NB * NB);  // blocks holding any mark
    this.cursor = 0; this.rows = 0;
    this.dirty = false;
  }

  /** Every block under a box of cells will be healed by the wind later. */
  mark(i0, i1, j0, j1) {
    for (let j = Math.floor(j0 / BLOCK); j <= Math.floor(j1 / BLOCK); j++) for (let i = Math.floor(i0 / BLOCK); i <= Math.floor(i1 / BLOCK); i++) this.marked[(((j % NB) + NB) % NB) * NB + (((i % NB) + NB) % NB)] = 1;
  }

  follow(x, z) {
    const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL), H = M / 2;
    if (this.ci === ci && this.cj === cj) return;
    const any = this.marked.some((b) => b);
    if (any) {
      if (this.ci === null || Math.abs(ci - this.ci) >= M || Math.abs(cj - this.cj) >= M) { this.h.fill(0); this.marked.fill(0); this.active.length = 0; }
      else {
        for (let i = Math.min(ci, this.ci); i < Math.max(ci, this.ci); i++) { const q = wrap(ci > this.ci ? i + H : i - H); for (let j = 0; j < M; j++) this.h[j * M + q] = 0; }
        for (let j = Math.min(cj, this.cj); j < Math.max(cj, this.cj); j++) { const q = wrap(cj > this.cj ? j + H : j - H) * M; this.h.fill(0, q, q + M); }
      }
      this.dirty = true;
    }
    this.ci = ci; this.cj = cj;
    this.center.set((ci + 0.5) * CELL, (cj + 0.5) * CELL);
  }

  /** Runs fn over the cells of a box; the area then settles for a while under the angle of repose. */
  carve(x, z, r, fn, frames = 24) {
    if (this.ci === null) return;
    const H = M / 2 - 2;
    const i0 = Math.max(this.ci - H, Math.floor((x - r) / CELL)), i1 = Math.min(this.ci + H, Math.ceil((x + r) / CELL));
    const j0 = Math.max(this.cj - H, Math.floor((z - r) / CELL)), j1 = Math.min(this.cj + H, Math.ceil((z + r) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = wrap(j) * M + wrap(i);
      this.h[k] = fn((i + 0.5) * CELL - x, (j + 0.5) * CELL - z, this.h[k]);
    }
    const T = this.terrain, e = 0.5;
    this.active.push({
      i0: i0 - 4, i1: i1 + 4, j0: j0 - 4, j1: j1 + 4, n: frames,
      gx: (T.heightAt(x + e, z) - T.heightAt(x - e, z)) * CELL, gz: (T.heightAt(x, z + e) - T.heightAt(x, z - e)) * CELL,
    });
    if (this.active.length > 8) this.active.shift();
    this.dirty = true;
  }

  /** Footprint: sole with a deeper heel and ball, sand pushed out to the rim (more behind when running). */
  foot(x, z, yaw, press = 1) {
    const s = Math.sin(yaw), c = Math.cos(yaw), L = this.len, W = this.wid, D = this.depth * press;
    this.carve(x, z, L * 2, (dx, dz, h) => {
      const u = (dx * s + dz * c) / L, v = (dx * c - dz * s) / W;
      const waist = 1 - 0.28 * Math.exp(-((u + 0.15) ** 2) * 9); // narrower under the arch
      const d = Math.sqrt(u * u + (v / waist) ** 2);
      if (d < 1) {
        const p = Math.min(1, (1 - d) * 4) * (0.78 + 0.22 * Math.cos(u * 4.4));
        return Math.min(h, -D * p);
      }
      const ring = Math.exp(-((d - 1.28) ** 2) * 14) * D * this.rim;
      return h + ring * (u < 0 ? 1 + Math.min(press, 1.5) * 0.4 : 0.7) * (0.75 + 0.5 * Math.random());
    });
  }

  /** Round crater (landing, sliding body). */
  crater(x, z, r, press = 1) {
    const D = this.depth * press;
    this.carve(x, z, r * 1.8, (dx, dz, h) => {
      const d = Math.hypot(dx, dz) / r;
      return h - D * Math.exp(-d * d * 2.2) * (h < -0.12 ? 0 : 1) + D * this.rim * Math.exp(-((d - 1.25) ** 2) * 16) * (0.6 + 0.8 * Math.random());
    }, 40);
  }

  update(dt) {
    if (this.active.length) {
      for (const a of this.active) { this.avalanche(a); a.n--; }
      this.active = this.active.filter((a) => a.n > 0);
      this.dirty = true;
    }
    // recovery: a few block rows per call, the whole window every half second at any frame rate
    this.rows = Math.min(NB, this.rows + (NB * dt) / 0.5);
    for (; this.rows >= 1; this.rows--) { this.recoverRow(this.cursor, 0.5); this.cursor = (this.cursor + 1) % NB; }
    if (!this.dirty) return;
    this.dirty = false;
    for (let k = 0; k < this.h.length; k++) this.data[k] = this.h[k] === 0 ? 0 : half(this.h[k]);
    this.texture.needsUpdate = true;
  }

  /** One relaxation pass: sand moves to lower neighbours while the step exceeds the angle of repose. */
  avalanche(a) {
    const h = this.h, lim = this.tan * CELL;
    this.mark(a.i0, a.i1, a.j0, a.j1);
    const move = (k, q, g) => {
      const d = h[k] - h[q] - g; // g = rise of the dune from k to q
      if (d > lim) { const m = (d - lim) * 0.22; h[k] -= m; h[q] += m; } else if (d < -lim) { const m = (-d - lim) * 0.22; h[k] += m; h[q] -= m; }
    };
    // the slope of the dune only matters where the sand is already disturbed
    for (let j = a.j0; j < a.j1; j++) for (let i = a.i0; i < a.i1; i++) {
      const k = wrap(j) * M + wrap(i), r = wrap(j) * M + wrap(i + 1), b = wrap(j + 1) * M + wrap(i);
      if (h[k] !== 0 || h[r] !== 0) move(k, r, Math.max(-lim * 0.85, Math.min(lim * 0.85, a.gx)));
      if (h[k] !== 0 || h[b] !== 0) move(k, b, Math.max(-lim * 0.85, Math.min(lim * 0.85, a.gz)));
    }
  }

  recoverRow(bj, dt) {
    if (this.ci === null) return;
    const T = this.terrain, H = M / 2;
    for (let bi = 0; bi < NB; bi++) {
      if (!this.marked[bj * NB + bi]) continue;
      // world position of this block inside the current window
      const i0 = this.ci - H + wrap(bi * BLOCK - (this.ci - H)), j0 = this.cj - H + wrap(bj * BLOCK - (this.cj - H));
      const y = T.heightAt((i0 + BLOCK / 2) * CELL, (j0 + BLOCK / 2) * CELL) - T.waterLevel;
      const life = y < 0.12 ? 0.8 : y < 0.35 ? 8 : this.recover;
      const k = Math.exp(-dt / life);
      let top = 0;
      for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) {
        const q = (bj * BLOCK + j) * M + bi * BLOCK + i;
        this.h[q] *= k;
        top = Math.max(top, Math.abs(this.h[q]));
      }
      if (top < 0.0008) {
        for (let j = 0; j < BLOCK; j++) { const q = (bj * BLOCK + j) * M + bi * BLOCK; this.h.fill(0, q, q + BLOCK); }
        this.marked[bj * NB + bi] = 0;
      }
      this.dirty = true;
    }
  }
}
