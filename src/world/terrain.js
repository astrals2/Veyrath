import * as THREE from 'three';
import { opt, deg } from '../design/loader.js';
import { createNoise2D, fbm, clamp, lerp, smoothstep, mulberry32 } from '../util/noise.js';
import { makeFrame, IDENTITY_FRAME } from './frame.js';
import { still } from '../util/parado.js';

export const SURFACE = { grass: 0, rock: 1, sand: 2, dirt: 3, snow: 4 };
const SURFACE_NAMES = ['grass', 'rock', 'sand', 'dirt', 'snow'];
const COLOR_LAYERS = ['grass', 'dirt', 'rock', 'sand', 'snow']; // order of the color texture array
const CHUNK_CELLS = 64;
const MAX_CELLS = 2048;
const MAX_REGIONS = 8;

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1e-6;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  const cx = ax + dx * t - px, cz = az + dz * t - pz;
  _seg.d = Math.sqrt(cx * cx + cz * cz);
  _seg.t = t;
  return _seg;
}
const _seg = { d: 0, t: 0 };

/** Signed distance to a polygon (negative inside). */
function polyDist(px, pz, poly) {
  let inside = false, best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
    best = Math.min(best, segDist(px, pz, xi, zi, xj, zj).d);
  }
  return inside ? -best : best;
}

/** Closed Catmull-Rom curve through the points, sampled as a polygon. */
function smoothLoop(pts, per = 8) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3)));
    }
  }
  return out;
}
const bounds = (poly) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of poly) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); }
  return b;
};

/**
 * Heightfield + surface fields for the whole map (CPU), with GPU data textures for the chunked renderer.
 * Generation is per-shape over each shape's bounding box, so big maps with many shapes stay fast.
 */
/** C2-continuous 0..1 ramp (smoother terrain normals at shape borders). */
function smootherstep(x) { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); }

export class Terrain {
  constructor(map, locations = []) {
    this.map = map;
    const t = map.terrain || {};
    this.size = opt(map.size, 200);
    this.half = this.size / 2;
    const cellSize = map.cellSize ?? (map.resolution ? this.size / (Math.min(256, map.resolution) - 1) : 1);
    let cells = Math.max(8, Math.round(this.size / cellSize));
    this.chunkCells = Math.min(CHUNK_CELLS, cells);
    cells = Math.min(MAX_CELLS, Math.ceil(cells / this.chunkCells) * this.chunkCells);
    this.cells = cells;
    this.N = this.res = cells + 1;
    this.step = this.size / cells;
    this.waterLevel = opt(map.water?.level, -1000);
    this.viewDistance = opt(map.viewDistance, 600);
    const N = this.N;
    const seed = opt(map.seed, 1);
    const noise = createNoise2D(seed);
    this.noise = noise;
    this.colorNoise = createNoise2D(seed + 77);
    this.covered = new Uint8Array(N * N); // 1 = under a structure floor (no grass), see settle()

    // ---- height: noise -> global shapes -> edge falloff -> location shapes
    const H = (this.heights = new Float32Array(N * N));
    const base = opt(t.baseHeight, 0);
    const layers = t.noise || [];
    for (let j = 0; j < N; j++) {
      const z = -this.half + j * this.step;
      for (let i = 0; i < N; i++) {
        const x = -this.half + i * this.step;
        let h = base;
        for (const L of layers) {
          const f = opt(L.frequency, 0.01);
          h += fbm(noise, x * f + (L.offset?.[0] || 0), z * f + (L.offset?.[1] || 0), opt(L.octaves, 4), !!L.ridged) * opt(L.amplitude, 0);
        }
        H[j * N + i] = h;
      }
    }
    for (const s of t.shapes || []) this.applyShape(s, IDENTITY_FRAME, 0);
    const ef = t.edgeFalloff;
    if (ef) {
      // circle (default) or square (rounded corners) falloff to the sea floor; noise makes the coastline irregular
      const st = opt(ef.start, 0.75), eh = opt(ef.height, -5), wob = opt(ef.noise, 0), square = ef.shape === 'square';
      const end = Math.min(1, opt(ef.end, square ? 0.96 : 1));
      const P = 6;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = -this.half + i * this.step, z = -this.half + j * this.step;
        let rr = square
          ? Math.pow(Math.pow(Math.abs(x) / this.half, P) + Math.pow(Math.abs(z) / this.half, P), 1 / P)
          : Math.hypot(x, z) / this.half;
        if (wob) rr += wob * fbm(noise, x * 0.006 + 91.7, z * 0.006 - 37.3, 3);
        if (rr > st) H[j * N + i] = lerp(H[j * N + i], eh, smoothstep(st, end, rr));
      }
    }
    this.locationBase = new Map();
    const paints = (t.paint || []).map((p) => ({ p, frame: IDENTITY_FRAME }));
    this.paths = (t.paths || []).map((p) => ({ ...p, points: p.points }));
    for (const L of locations) {
      if (!L?.position) continue;
      const frame = makeFrame(L.position, L.rotation);
      const b = L.baseHeight ?? this.heightAt(L.position[0], L.position[1]);
      this.locationBase.set(L.id, b);
      for (const s of L.terrain || []) this.applyShape(s, frame, b);
      for (const p of L.paint || []) paints.push({ p, frame });
      for (const p of L.paths || []) this.paths.push({ ...p, points: p.points.map(([x, z]) => frame.point(x, z)) });
    }

    this.buildPathField();
    this.buildPaintField(paints);
    this.buildRegions(map.regions || []);
    this.buildSurface(t);
  }

  // ---------------------------------------------------------------- shapes
  /** Calls fn(k, x, z) for every vertex inside the world-space box. */
  forBox(x0, z0, x1, z1, fn) {
    const N = this.N, s = this.step, h = this.half;
    const i0 = clamp(Math.floor((x0 + h) / s), 0, N - 1), i1 = clamp(Math.ceil((x1 + h) / s), 0, N - 1);
    const j0 = clamp(Math.floor((z0 + h) / s), 0, N - 1), j1 = clamp(Math.ceil((z1 + h) / s), 0, N - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * N + i, -h + i * s, -h + j * s);
  }

  applyShape(s, frame, baseH) {
    const H = this.heights;
    const abs = (h) => baseH + opt(h, 0); // absolute heights are relative to the location base
    const bl = opt(s.blend, 6);
    switch (s.type) {
      case 'hill': case 'crater': case 'flatten': case 'plateau': {
        const [cx, cz] = frame.point(opt(s.x, 0), opt(s.z, 0));
        const r = opt(s.radius, 10), fo = Math.max(0.01, opt(s.falloff, 0.5)), sh = opt(s.height, 0);
        const target = abs(sh);
        this.forBox(cx - r, cz - r, cx + r, cz + r, (k, x, z) => {
          const d = Math.hypot(x - cx, z - cz);
          if (d >= r) return;
          const w = smoothstep(0, fo, 1 - d / r);
          if (s.type === 'hill') H[k] += sh * w;
          else if (s.type === 'crater') H[k] += -sh * w + sh * 0.35 * Math.sin(Math.PI * clamp(d / r, 0, 1)) * (1 - w);
          else if (s.type === 'flatten') H[k] = lerp(H[k], target, w);
          else H[k] = lerp(H[k], Math.max(H[k], target), w);
        });
        break;
      }
      case 'ridge': case 'channel': {
        const pts = (s.points || []).map(([x, z]) => frame.point(x, z));
        if (pts.length < 2) return;
        const core = opt(s.width, 10) / 2, R = core + bl;
        const target = abs(s.height);
        // distance to the whole polyline, then one application per vertex
        const dist = new Map();
        for (let q = 0; q < pts.length - 1; q++) {
          const [ax, az] = pts[q], [bx, bz] = pts[q + 1];
          this.forBox(Math.min(ax, bx) - R, Math.min(az, bz) - R, Math.max(ax, bx) + R, Math.max(az, bz) + R, (k, x, z) => {
            const d = segDist(x, z, ax, az, bx, bz).d;
            if (d < R && !(dist.get(k) <= d)) dist.set(k, d);
          });
        }
        for (const [k, d] of dist) {
          if (s.type === 'ridge') H[k] += opt(s.height, 0) * (1 - smoothstep(core * 0.35, R, d));
          else H[k] = lerp(H[k], Math.min(H[k], target), 1 - smoothstep(core, R, d));
        }
        break;
      }
      case 'rect': {
        const [cx, cz] = frame.point(opt(s.x, 0), opt(s.z, 0));
        const a = frame.yaw + deg(opt(s.rotation, 0)), c = Math.cos(a), sn = Math.sin(a);
        const hw = opt(s.width, 10) / 2, hd = opt(s.depth, 10) / 2, R = Math.hypot(hw, hd) + bl;
        const target = abs(s.height);
        // rounded corners (sharp corners make creases where the platform meets slopes or the sea)
        const rc = clamp(opt(s.cornerRadius, Math.min(hw, hd) * 0.35), 0, Math.min(hw, hd));
        this.forBox(cx - R, cz - R, cx + R, cz + R, (k, x, z) => {
          const dx = x - cx, dz = z - cz;
          const lx = c * dx - sn * dz, lz = sn * dx + c * dz;
          const qx = Math.max(Math.abs(lx) - (hw - rc), 0), qz = Math.max(Math.abs(lz) - (hd - rc), 0);
          const d = Math.hypot(qx, qz) - rc;
          const w = d <= 0 ? 1 : bl > 0 ? 1 - smootherstep(d / bl) : 0;
          if (w > 0) H[k] = lerp(H[k], target, w);
        });
        break;
      }
      case 'ramp': {
        if (!s.from || !s.to) return;
        const [ax, az] = frame.point(s.from[0], s.from[1]), [bx, bz] = frame.point(s.to[0], s.to[1]);
        const ha = abs(s.from[2]), hb = abs(s.to[2]);
        const hw = opt(s.width, 4) / 2, R = hw + bl;
        this.forBox(Math.min(ax, bx) - R, Math.min(az, bz) - R, Math.max(ax, bx) + R, Math.max(az, bz) + R, (k, x, z) => {
          const { d, t } = segDist(x, z, ax, az, bx, bz);
          const e = d - hw;
          const w = e <= 0 ? 1 : bl > 0 ? 1 - smootherstep(e / bl) : 0;
          if (w > 0) H[k] = lerp(H[k], lerp(ha, hb, t), w);
        });
        break;
      }
      case 'area': {
        if ((s.points || []).length < 3) return;
        const poly = smoothLoop(s.points.map(([x, z]) => frame.point(x, z)));
        const en = opt(s.edgeNoise, 0), es = Math.max(1, opt(s.edgeScale, 18)), rl = opt(s.relief, 0), rs = Math.max(1, opt(s.reliefScale, 14));
        const [x0, z0, x1, z1] = bounds(poly), R = bl + en, target = abs(s.height);
        this.forBox(x0 - R, z0 - R, x1 + R, z1 + R, (k, x, z) => {
          let d = polyDist(x, z, poly);
          if (en) d += en * fbm(this.noise, x / es + 31.4, z / es - 12.7, 3);
          const w = d <= 0 ? 1 : bl > 0 ? 1 - smootherstep(d / bl) : 0;
          if (w <= 0) return;
          const r = rl ? rl * fbm(this.noise, x / rs - 7.3, z / rs + 55.1, 2) : 0;
          H[k] = lerp(H[k], target + r, w);
        });
        break;
      }
      default:
        console.warn(`[design] shape desconhecido "${s.type}"`);
    }
  }

  // ---------------------------------------------------------------- fields
  buildPathField() {
    const N = this.N;
    this.pathDist = new Float32Array(N * N).fill(1e9);
    this.pathId = new Uint8Array(N * N);
    this.paths.slice(0, 254).forEach((p, pi) => {
      const pts = p.points, hw = opt(p.width, 2) / 2, R = hw + 2;
      for (let q = 0; q < pts.length - 1; q++) {
        const [ax, az] = pts[q], [bx, bz] = pts[q + 1];
        this.forBox(Math.min(ax, bx) - R, Math.min(az, bz) - R, Math.max(ax, bx) + R, Math.max(az, bz) + R, (k, x, z) => {
          const d = segDist(x, z, ax, az, bx, bz).d - hw;
          if (d < this.pathDist[k]) { this.pathDist[k] = d; this.pathId[k] = pi + 1; }
        });
      }
    });
  }

  /** Painted floors: last entry wins; weight fades over its blend border. */
  buildPaintField(list) {
    const N = this.N;
    this.paintW = new Uint8Array(N * N);
    this.paintId = new Uint8Array(N * N);
    this.paints = list.slice(0, 255).map(({ p }) => ({ layer: COLOR_LAYERS.indexOf(p.surface), surface: p.surface, color: p.color ? new THREE.Color(p.color) : null }));
    list.slice(0, 255).forEach(({ p, frame }, pi) => {
      let poly;
      if (p.rect) {
        const r = p.rect, a = deg(opt(r.rotation, 0)), c = Math.cos(a), s = Math.sin(a), hw = r.width / 2, hd = r.depth / 2;
        poly = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => frame.point(opt(r.x, 0) + x * c + z * s, opt(r.z, 0) - x * s + z * c));
      } else if (p.points?.length >= 3) poly = p.points.map(([x, z]) => frame.point(x, z));
      else return;
      if (this.paints[pi].layer < 0) return;
      const bl = Math.max(0.01, opt(p.blend, 0.6)), [x0, z0, x1, z1] = bounds(poly);
      this.forBox(x0 - bl, z0 - bl, x1 + bl, z1 + bl, (k, x, z) => {
        const w = 1 - smoothstep(0, bl, polyDist(x, z, poly));
        if (w * 255 >= this.paintW[k] || w > 0.5) { this.paintW[k] = Math.round(w * 255); this.paintId[k] = pi + 1; }
      });
    });
  }

  /**
   * Lowers the terrain under structure floors that would be coplanar with it or pierced by it (no flicker, no
   * ground showing through). tris = Float32Array of world-space floor triangles. Returns the vertices moved.
   */
  settle(tris, { above = 0.5, below = 0.06, drop = 0.1 } = {}) {
    const H = this.heights, target = new Map(), m = this.step * 0.5;
    // irregular offsets: plank floors have gaps at regular spacings that a regular pattern can hit every time
    const off = [[0, 0], [0.26, 0.22], [-0.34, 0.14], [0.92, 0.42], [-0.92, -0.38], [0.38, 0.92], [-0.42, -0.92]].map(([a, b]) => [a * m, b * m]);
    for (let i = 0; i < tris.length; i += 9) {
      const ax = tris[i], ay = tris[i + 1], az = tris[i + 2], bx = tris[i + 3], by = tris[i + 4], bz = tris[i + 5], cx = tris[i + 6], cy = tris[i + 7], cz = tris[i + 8];
      const D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(D) < 1e-9) continue;
      this.forBox(Math.min(ax, bx, cx) - m, Math.min(az, bz, cz) - m, Math.max(ax, bx, cx) + m, Math.max(az, bz, cz) + m, (k, x, z) => {
        for (const [ox, oz] of off) {
          const u = ((bz - cz) * (x + ox - cx) + (cx - bx) * (z + oz - cz)) / D, v = ((cz - az) * (x + ox - cx) + (ax - cx) * (z + oz - cz)) / D;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const y = u * ay + v * by + (1 - u - v) * cy, d = y - H[k];
          if (d > -above && d < 0.6) this.covered[k] = 1;
          if (d > -above && d < below && !(target.get(k) <= y - drop)) target.set(k, y - drop);
          break;
        }
      });
    }
    for (const [k, y] of target) H[k] = y;
    return target.size;
  }
  /** Marks the gentle ground (where grass could grow) under something: over(x, y, z) answers for each point of the box. */
  cover(x0, z0, x1, z1, over) {
    this.forBox(x0, z0, x1, z1, (k, x, z) => { if (!this.covered[k] && this.slopeAt(x, z) < 0.35 && over(x, this.heights[k], z)) this.covered[k] = 1; });
  }
  /** No grass in a disc (scenery that must be read: src/world/cenario.js). */
  clearDisc(x, z, r) { this.forBox(x - r, z - r, x + r, z + r, (k, px, pz) => { if ((px - x) ** 2 + (pz - z) ** 2 < r * r) this.covered[k] = 1; }); }

  isCovered(x, z) { return this.covered[this.vertexIndex(x, z)] === 1; }

  buildRegions(regions) {
    const N = this.N;
    this.regions = regions.slice(0, MAX_REGIONS);
    this.regionIndex = new Map(this.regions.map((r, i) => [r.id, i]));
    const R = this.regions.length;
    this.regionW = new Uint8Array(N * N * MAX_REGIONS);
    if (!R) return;
    const sum = new Float32Array(N * N);
    const W = new Float32Array(N * N * MAX_REGIONS);
    this.regions.forEach((r, ri) => {
      const bl = Math.max(0.01, opt(r.blend, 30));
      let x0, z0, x1, z1, sd;
      if (r.polygon?.length >= 3) {
        x0 = Math.min(...r.polygon.map((p) => p[0])); x1 = Math.max(...r.polygon.map((p) => p[0]));
        z0 = Math.min(...r.polygon.map((p) => p[1])); z1 = Math.max(...r.polygon.map((p) => p[1]));
        sd = (x, z) => polyDist(x, z, r.polygon);
      } else if (r.circle) {
        const { x: cx = 0, z: cz = 0, radius = 50 } = r.circle;
        x0 = cx - radius; x1 = cx + radius; z0 = cz - radius; z1 = cz + radius;
        sd = (x, z) => Math.hypot(x - cx, z - cz) - radius;
      } else return;
      this.forBox(x0 - bl, z0 - bl, x1 + bl, z1 + bl, (k, x, z) => {
        const w = 1 - smoothstep(-bl / 2, bl / 2, sd(x, z));
        if (w <= 0) return;
        W[k * MAX_REGIONS + ri] = w;
        sum[k] += w;
      });
    });
    for (let k = 0; k < N * N; k++) {
      const n = sum[k] > 1 ? 1 / sum[k] : 1;
      for (let r = 0; r < R; r++) this.regionW[k * MAX_REGIONS + r] = Math.round(W[k * MAX_REGIONS + r] * n * 255);
    }
  }

  /** Region weights (0..1) at the nearest vertex; returns a reused array of MAX_REGIONS. */
  regionWeights(x, z, out = _rw) {
    const k = this.vertexIndex(x, z) * MAX_REGIONS;
    for (let r = 0; r < MAX_REGIONS; r++) out[r] = this.regionW[k + r] / 255;
    return out;
  }
  regionWeight(id, x, z) {
    const ri = this.regionIndex.get(id);
    return ri === undefined ? 0 : this.regionW[this.vertexIndex(x, z) * MAX_REGIONS + ri] / 255;
  }

  /** Per-vertex layer colors (regions blended in), splat weights, normals and surface type. */
  buildSurface(t) {
    const N = this.N, NN = N * N;
    const c = t.colors || {};
    const col = (v, d) => new THREE.Color(v || d);
    const baseC = {
      grass: col(c.grass, '#888888'), grassDry: col(c.grassDry, '#888888'), dirt: col(c.dirt, '#777777'),
      rock: col(c.rock, '#666666'), sand: col(c.sand, '#999999'), snow: col(c.snow, '#bbbbbb'),
    };
    this.layerColors = baseC;
    const regC = this.regions.map((r) => {
      const o = {};
      for (const k of Object.keys(baseC)) o[k] = r.colors?.[k] ? new THREE.Color(r.colors[k]) : baseC[k];
      return o;
    });
    this.regionColors = regC;
    const pathC = this.paths.map((p) => (p.color ? new THREE.Color(p.color) : null));
    const rockSlope = opt(c.rockSlope, 0.55), sandH = opt(c.sandHeight, 0.6), snowH = opt(c.snowHeight, 1e9);
    const sandBl = opt(c.sandBlend, sandH * 0.4), sandN = opt(c.sandNoise, 0);
    const variation = opt(c.variation, 0.1);

    this.surface = new Uint8Array(NN);
    // data layers: 0 normal, 1 splat (grass, dirt, rock, sand), 2 (snow, -, -, -)
    const data = new Uint8Array(NN * 4 * 3);
    // color layers (sRGB bytes): grass (dry pre-mixed), dirt (path color pre-mixed), rock, sand, snow
    const cols = new Uint8Array(NN * 4 * COLOR_LAYERS.length);
    const H = this.heights, s2 = 2 * this.step;
    const tmp = new THREE.Color(), tmp2 = new THREE.Color();
    const blend = { grass: new THREE.Color(), grassDry: new THREE.Color(), dirt: new THREE.Color(), rock: new THREE.Color(), sand: new THREE.Color(), snow: new THREE.Color() };
    const R = this.regions.length;
    const put = (layer, k, color, f) => {
      tmp2.copy(color).multiplyScalar(f).convertLinearToSRGB();
      const o = (layer * NN + k) * 4;
      cols[o] = clamp(tmp2.r * 255, 0, 255); cols[o + 1] = clamp(tmp2.g * 255, 0, 255); cols[o + 2] = clamp(tmp2.b * 255, 0, 255); cols[o + 3] = 255;
    };
    const w = [0, 0, 0, 0];
    const mixW = (idx, amt) => { for (let q = 0; q < 4; q++) w[q] *= 1 - amt; w[idx] += amt; };
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = j * N + i;
        const x = -this.half + i * this.step, z = -this.half + j * this.step;
        const y = H[k];
        // normal from central differences
        const hl = H[j * N + Math.max(0, i - 1)], hr = H[j * N + Math.min(N - 1, i + 1)];
        const hd = H[Math.max(0, j - 1) * N + i], hu = H[Math.min(N - 1, j + 1) * N + i];
        let nx = hl - hr, ny = s2, nz = hd - hu;
        const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
        const slope = 1 - ny;
        // region-blended layer colors
        let rs = 0;
        for (const key in blend) blend[key].setRGB(0, 0, 0);
        for (let r = 0; r < R; r++) {
          const rw = this.regionW[k * MAX_REGIONS + r] / 255;
          if (rw <= 0) continue;
          rs += rw;
          for (const key in blend) blend[key].r += regC[r][key].r * rw, blend[key].g += regC[r][key].g * rw, blend[key].b += regC[r][key].b * rw;
        }
        const bw = 1 - Math.min(1, rs);
        for (const key in blend) blend[key].r += baseC[key].r * bw, blend[key].g += baseC[key].g * bw, blend[key].b += baseC[key].b * bw;

        const n1 = this.colorNoise(x * 0.04, z * 0.04) * 0.5 + 0.5;
        const n2 = this.colorNoise(x * 0.3 + 50, z * 0.3) * 0.5 + 0.5;
        const dry = smoothstep(0.45, 0.8, n1);
        const vf = 1 + (n2 - 0.5) * variation;
        let surf = SURFACE.grass;
        w[0] = 1; w[1] = w[2] = w[3] = 0;
        const pd = this.pathDist[k];
        const pathW = 1 - smoothstep(-0.6, 0.5, pd);
        const path = this.pathId[k] ? this.paths[this.pathId[k] - 1] : null;
        if (pathW > 0) { mixW(1, pathW); if (pathW > 0.5) surf = SURFACE[path?.surface || 'dirt'] ?? SURFACE.dirt; }
        // noisy border between sand and grass (never below the waterline band, where it is always sand)
        const sandTop = this.waterLevel + sandH + (sandN ? sandN * fbm(this.noise, x * 0.07 + 3.1, z * 0.07 - 8.6, 3) : 0);
        const sandW = 1 - smoothstep(sandTop - sandBl, sandTop, y);
        if (sandW > 0) { mixW(3, sandW); if (sandW > 0.5) surf = SURFACE.sand; }
        const rockW = smoothstep(rockSlope - 0.08, rockSlope + 0.05, slope);
        if (rockW > 0) { mixW(2, rockW); if (rockW > 0.5) surf = SURFACE.rock; }
        let snowW = smoothstep(snowH - 1.5, snowH + 1.5, y + (n2 - 0.5) * 2);
        if (snowW > 0.5) surf = SURFACE.snow;
        // painted floors go over everything else
        const pw = this.paintW[k] / 255, pa = pw > 0 ? this.paints[this.paintId[k] - 1] : null;
        if (pa) {
          if (pa.surface === 'snow') snowW = Math.max(snowW, pw);
          else { mixW(pa.layer, pw); snowW *= 1 - pw; }
          if (pw > 0.5) surf = SURFACE[pa.surface];
        }
        this.surface[k] = surf;

        let o = k * 4;
        data[o] = (nx * 0.5 + 0.5) * 255; data[o + 1] = (ny * 0.5 + 0.5) * 255; data[o + 2] = (nz * 0.5 + 0.5) * 255; data[o + 3] = 255;
        o = (NN + k) * 4;
        data[o] = w[0] * 255; data[o + 1] = w[1] * 255; data[o + 2] = w[2] * 255; data[o + 3] = w[3] * 255;
        o = (2 * NN + k) * 4;
        data[o] = snowW * 255; data[o + 3] = 255;

        put(0, k, tmp.copy(blend.grass).lerp(blend.grassDry, dry), vf);
        const pc = path && pd < 1.5 ? pathC[this.pathId[k] - 1] : null;
        put(1, k, pc || blend.dirt, vf);
        put(2, k, blend.rock, vf);
        put(3, k, blend.sand, vf);
        put(4, k, blend.snow, vf);
        if (pa?.color) put(pa.layer, k, pa.color, vf);
      }
    }
    this.dataLayers = data;
    this.colorLayers = cols;
  }

  // ---------------------------------------------------------------- queries
  vertexIndex(x, z) {
    const N = this.N;
    const i = clamp(Math.round((x + this.half) / this.step), 0, N - 1);
    const j = clamp(Math.round((z + this.half) / this.step), 0, N - 1);
    return j * N + i;
  }

  heightAt(x, z) {
    const N = this.N;
    const fx = clamp((x + this.half) / this.step, 0, N - 1.001);
    const fz = clamp((z + this.half) / this.step, 0, N - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz);
    const tx = fx - i, tz = fz - j;
    const h = this.heights;
    // same triangulation as the chunk meshes (diagonal from (i+1,j) to (i,j+1))
    const h00 = h[j * N + i], h10 = h[j * N + i + 1], h01 = h[(j + 1) * N + i], h11 = h[(j + 1) * N + i + 1];
    if (tx + tz <= 1) return h00 + (h10 - h00) * tx + (h01 - h00) * tz;
    return h11 + (h01 - h11) * (1 - tx) + (h10 - h11) * (1 - tz);
  }

  normalAt(x, z, out = new THREE.Vector3()) {
    const e = this.step;
    out.set(this.heightAt(x - e, z) - this.heightAt(x + e, z), 2 * e, this.heightAt(x, z - e) - this.heightAt(x, z + e));
    return out.normalize();
  }

  slopeAt(x, z) { return 1 - this.normalAt(x, z, _n).y; }
  surfaceAt(x, z) { return SURFACE_NAMES[this.surface[this.vertexIndex(x, z)]]; }
  pathDistance(x, z) { return this.pathDist[this.vertexIndex(x, z)]; }
  pathAt(x, z) {
    const k = this.vertexIndex(x, z);
    return this.pathDist[k] < 0 && this.pathId[k] ? this.paths[this.pathId[k] - 1] : null;
  }
  inside(x, z, margin = 0) { return Math.abs(x) <= this.half - margin && Math.abs(z) <= this.half - margin; }

  /** Linear (not sRGB) layer color at a point, for minimaps and debug. */
  colorAt(layer, x, z, out = new THREE.Color()) {
    const li = COLOR_LAYERS.indexOf(layer), k = this.vertexIndex(x, z), NN = this.N * this.N;
    const o = (li * NN + k) * 4, c = this.colorLayers;
    return out.setRGB(c[o] / 255, c[o + 1] / 255, c[o + 2] / 255, THREE.SRGBColorSpace);
  }

  /** Height texture (R32F, nearest) used by water depth and the chunk vertex shader. */
  heightTexture() {
    if (this._heightTex) return this._heightTex;
    const tex = new THREE.DataTexture(this.heights, this.N, this.N, THREE.RedFormat, THREE.FloatType);
    tex.magFilter = tex.minFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    return (this._heightTex = tex);
  }

  /** Normal + splat layers (linear) and layer colors (sRGB) as texture arrays, with mipmaps. */
  surfaceTextures() {
    if (this._surfTex) return this._surfTex;
    const mk = (bytes, layers, srgb) => {
      const t = new THREE.DataArrayTexture(bytes, this.N, this.N, layers);
      t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    return (this._surfTex = { data: mk(this.dataLayers, 3, false), colors: mk(this.colorLayers, COLOR_LAYERS.length, true) });
  }

  /** Top-down image of the map (sRGB canvas), for the map screen and minimap. */
  /**
   * Top-down illustrated map: layer colors (× the detail textures' mean color, see layerTints), soft hillshade,
   * contour lines, water with a depth gradient, coastal rings and a shoreline outline. Returns a canvas.
   */
  mapImage(px = 1024, { waterColor = '#3a6a8a', shading = 0.6, contour = 8 } = {}) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(px, px);
    const NN = this.N * this.N, d = this.dataLayers, c = this.colorLayers;
    const tints = this.layerTints || [[1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1], [1, 1, 1]];
    const wc = new THREE.Color(waterColor);
    const W = [wc.r * 255, wc.g * 255, wc.b * 255];
    const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const shallow = mixc(W, [235, 252, 250], 0.45), deep = mixc(W, [8, 20, 40], 0.3);
    const ring = mixc(W, [255, 255, 255], 0.55), coast = mixc(W, [10, 25, 45], 0.55);
    const L = new THREE.Vector3(-0.55, 0.7, -0.45).normalize();
    // heights per pixel first (contours and coast need the neighbours)
    const hp = new Float32Array(px * px), ks = new Int32Array(px * px);
    for (let py = 0; py < px; py++) for (let q = 0; q < px; q++) {
      const x = -this.half + ((q + 0.5) / px) * this.size, z = -this.half + ((py + 0.5) / px) * this.size;
      hp[py * px + q] = this.heightAt(x, z);
      ks[py * px + q] = this.vertexIndex(x, z);
    }
    const wl = this.waterLevel;
    const band = (h, step) => Math.floor(h / step);
    for (let py = 0; py < px; py++) {
      for (let q = 0; q < px; q++) {
        const i = py * px + q, k = ks[i], h = hp[i];
        const hR = hp[py * px + Math.min(px - 1, q + 1)], hD = hp[Math.min(px - 1, py + 1) * px + q];
        const hL = hp[py * px + Math.max(0, q - 1)], hU = hp[Math.max(0, py - 1) * px + q];
        let r, g, b;
        const depth = wl - h;
        if (depth > 0) {
          const t = Math.min(1, depth / 14);
          [r, g, b] = mixc(shallow, deep, t * t * (3 - 2 * t));
          // coastal rings (isobaths at 1 m and 2.6 m), lighter
          for (const iso of [1, 2.6]) {
            if ((wl - hR > iso) !== (depth > iso) || (wl - hD > iso) !== (depth > iso)) [r, g, b] = mixc([r, g, b], ring, iso < 2 ? 0.55 : 0.3);
          }
          // shoreline outline (water pixel touching land)
          if (hR >= wl || hD >= wl || hL >= wl || hU >= wl) [r, g, b] = mixc([r, g, b], coast, 0.75);
        } else {
          const sw = d[(NN + k) * 4] / 255, dw = d[(NN + k) * 4 + 1] / 255, rw = d[(NN + k) * 4 + 2] / 255, aw = d[(NN + k) * 4 + 3] / 255;
          const snow = d[(2 * NN + k) * 4] / 255;
          r = 0; g = 0; b = 0;
          const add = (layer, wt) => {
            const o = (layer * NN + k) * 4, T = tints[layer];
            r += c[o] * T[0] * wt; g += c[o + 1] * T[1] * wt; b += c[o + 2] * T[2] * wt;
          };
          const tot = Math.max(1e-3, sw + dw + rw + aw);
          add(0, sw / tot * (1 - snow)); add(1, dw / tot * (1 - snow)); add(2, rw / tot * (1 - snow)); add(3, aw / tot * (1 - snow)); add(4, snow);
          // soft hillshade + a little height tint, then a pastel lift (illustrated look)
          const nx = d[k * 4] / 127.5 - 1, ny = d[k * 4 + 1] / 127.5 - 1, nz = d[k * 4 + 2] / 127.5 - 1;
          const dl = nx * L.x + ny * L.y + nz * L.z;
          const lit = 1 + (0.72 + 0.5 * dl - 1) * shading + Math.min(0.08, Math.max(-0.05, (h - wl) / 900));
          r = r * lit * 0.9 + 255 * 0.1; g = g * lit * 0.9 + 255 * 0.1; b = b * lit * 0.9 + 255 * 0.1;
          // contour lines
          if (contour > 0 && (band(h, contour) !== band(hR, contour) || band(h, contour) !== band(hD, contour))) { r *= 0.88; g *= 0.88; b *= 0.9; }
          // wet sand right at the water
          if (h - wl < 0.35) { r *= 0.9; g *= 0.9; b *= 0.92; }
        }
        const o = i * 4;
        img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  /** Random generator seeded from the map. */
  rng(offset = 0) { return mulberry32(opt(this.map.seed, 1) * 31 + offset); }

  // ---------------------------------------------------------------- rendering
  /** Chunked LOD terrain: shared grid geometries displaced on the GPU, skirts hide LOD cracks. */
  buildRenderer(material, depthMaterial) {
    const group = new THREE.Group();
    group.name = 'terrain';
    const cc = this.chunkCells, nc = this.cells / cc, step = this.step;
    const lodGeos = [];
    for (let l = 0, seg = cc; seg >= 2 && l < 6; l++, seg >>= 1) lodGeos.push(gridGeometry(seg, (cc / seg) * step, step * (1 << l) * 1.5 + 0.5));
    this.chunks = [];
    for (let cj = 0; cj < nc; cj++) for (let ci = 0; ci < nc; ci++) {
      const x0 = -this.half + ci * cc * step, z0 = -this.half + cj * cc * step;
      let lo = Infinity, hi = -Infinity;
      for (let j = cj * cc; j <= (cj + 1) * cc; j++) for (let i = ci * cc; i <= (ci + 1) * cc; i++) {
        const h = this.heights[j * this.N + i]; if (h < lo) lo = h; if (h > hi) hi = h;
      }
      const ext = cc * step;
      const center = new THREE.Vector3(x0 + ext / 2, (lo + hi) / 2, z0 + ext / 2);
      const sphere = new THREE.Sphere(new THREE.Vector3(ext / 2, (lo + hi) / 2, ext / 2), Math.hypot(ext / 2, ext / 2, (hi - lo) / 2 + 2));
      const geos = lodGeos.map((g) => {
        const v = new THREE.BufferGeometry();
        v.setIndex(g.index); v.setAttribute('position', g.attributes.position); v.setAttribute('aSkirt', g.attributes.aSkirt);
        v.boundingSphere = sphere;
        v.boundingBox = new THREE.Box3(new THREE.Vector3(0, lo - 10, 0), new THREE.Vector3(ext, hi, ext));
        return v;
      });
      const mesh = new THREE.Mesh(geos[0], material);
      mesh.customDepthMaterial = depthMaterial;
      mesh.position.set(x0, 0, z0);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      group.add(mesh);
      this.chunks.push({ mesh, geos, center, lo, hi, ext, lod: 0 });
    }
    this.group = still(group);
    return group;
  }

  /** Picks each chunk's LOD from its distance to the camera; hides chunks beyond the view distance. */
  updateLOD(camPos) {
    if (!this.chunks) return;
    const vd = this.viewDistance;
    for (const c of this.chunks) {
      const dx = Math.max(Math.abs(camPos.x - c.center.x) - c.ext / 2, 0);
      const dz = Math.max(Math.abs(camPos.z - c.center.z) - c.ext / 2, 0);
      const dy = camPos.y > c.hi ? camPos.y - c.hi : camPos.y < c.lo ? c.lo - camPos.y : 0;
      const d = Math.hypot(dx, dz, dy * 0.5);
      c.mesh.visible = d < vd;
      if (!c.mesh.visible) continue;
      const lod = Math.min(c.geos.length - 1, d < 70 ? 0 : d < 150 ? 1 : d < 300 ? 2 : d < 550 ? 3 : 4);
      if (lod !== c.lod) { c.lod = lod; c.mesh.geometry = c.geos[lod]; }
    }
  }
}
const _n = new THREE.Vector3();
const _rw = new Array(MAX_REGIONS).fill(0);
export { COLOR_LAYERS, MAX_REGIONS };

/** Grid of seg×seg quads, spacing `spacing` meters, plus an outer skirt `skirt` meters deep. */
function gridGeometry(seg, spacing, skirt) {
  const n = seg + 1;
  const pos = [], sk = [], idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { pos.push(i * spacing, 0, j * spacing); sk.push(0); }
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
    const a = j * n + i, b = (j + 1) * n + i, c = j * n + i + 1, d = (j + 1) * n + i + 1;
    idx.push(a, b, c, d, c, b);
  }
  // perimeter (in order) and its skirt copies
  const ring = [];
  for (let i = 0; i < seg; i++) ring.push(i);
  for (let j = 0; j < seg; j++) ring.push(j * n + seg);
  for (let i = seg; i > 0; i--) ring.push(seg * n + i);
  for (let j = seg; j > 0; j--) ring.push(j * n);
  const first = pos.length / 3;
  for (const v of ring) { pos.push(pos[v * 3], 0, pos[v * 3 + 2]); sk.push(skirt); }
  for (let r = 0; r < ring.length; r++) {
    const t0 = ring[r], t1 = ring[(r + 1) % ring.length], s0 = first + r, s1 = first + ((r + 1) % ring.length);
    idx.push(t0, s0, t1, t1, s0, s1, t0, t1, s0, t1, s1, s0); // both windings: visible from any side
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aSkirt', new THREE.Float32BufferAttribute(sk, 1));
  g.setIndex(idx);
  return g;
}
