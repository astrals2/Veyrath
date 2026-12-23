/**
 * Short walks around fences, houses, rocks and water for whoever is not the hero. The world is static, so each cell is
 * tested once and remembered. Pure: `probe(x, z, y, wide)` answers the floor height of a standing body, or null.
 * `wide` is the clearance of a big body in metres, 0 for everybody else.
 */
const CELL = 0.6, STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
const LAYER = 0.5, FORGET = 60000;

export class Nav {
  /** limit: cells one search may open; perFrame: searches started between two calls of tick(). */
  constructor(probe, { limit = 700, perFrame = 1 } = {}) {
    Object.assign(this, { probe, limit, perFrame, left: perFrame, cells: new Map(), searches: 0 });
  }
  tick() { this.left = this.perFrame; }

  /** Floor of the cell for a body that comes from height y; null = nobody stands there. */
  floor(i, j, y, wide) {
    if (this.avoid?.has(`${i},${j}`)) return null;
    const k = `${i},${j},${Math.round(y / LAYER)},${wide}`;
    let h = this.cells.get(k);
    if (h === undefined) {
      if (this.cells.size > FORGET) this.cells.clear();
      h = this.probe(i * CELL, j * CELL, y, wide); this.cells.set(k, h);
    }
    return h !== null && h - y < 0.42 && y - h < 0.9 ? h : null;
  }

  /** Can a body walk straight from a to b? All four cells around the line must be free, so shoulders do not catch on corners. */
  clear(ax, az, y, bx, bz, wide) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (CELL * 0.6));
    for (let s = 1; s <= n; s++) {
      const u = (ax + ((bx - ax) * s) / n) / CELL, v = (az + ((bz - az) * s) / n) / CELL, i = Math.floor(u), j = Math.floor(v), I = u - i, J = v - j;
      let next = null;
      for (const [di, dj, k] of [[0, 0, (1 - I) * (1 - J)], [1, 0, I * (1 - J)], [0, 1, (1 - I) * J], [1, 1, I * J]]) {
        if (k < 0.04) continue;
        const h = this.floor(i + di, j + dj, y, wide);
        if (h === null) return false;
        if (next === null || h > next) next = h;
      }
      y = next;
    }
    return true;
  }

  /** A* on the grid. Returns the corners [{x, z}] up to the goal, or up to the closest place it reached; null = no use. */
  find(ax, az, y, bx, bz, wide) {
    this.searches++;
    const si = Math.round(ax / CELL), sj = Math.round(az / CELL), gi = Math.round(bx / CELL), gj = Math.round(bz / CELL);
    const far = (i, j) => { const a = Math.abs(i - gi), b = Math.abs(j - gj); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    const start = { i: si, j: sj, y, g: 0, f: far(si, sj), from: null, done: false }, seen = new Map([[`${si},${sj}`, start]]), heap = [start];
    let best = start, bestH = start.f, opened = 0;
    while (heap.length && opened++ < this.limit) {
      const c = pop(heap);
      if (c.done) continue;
      c.done = true;
      const h = far(c.i, c.j);
      if (h < bestH) { best = c; bestH = h; }
      if (h < 1.5) break;
      for (const [di, dj, w] of STEPS) {
        const i = c.i + di, j = c.j + dj, k = `${i},${j}`, o = seen.get(k), g = c.g + w;
        if (o && (o.done || o.g <= g)) continue;
        const fl = this.floor(i, j, c.y, wide);
        if (fl === null) continue;
        if (di && dj && (this.floor(c.i + di, c.j, c.y, wide) === null || this.floor(c.i, c.j + dj, c.y, wide) === null)) continue; // no cutting corners
        const n = { i, j, y: fl, g, f: g + far(i, j) * 1.05, from: c, done: false };
        seen.set(k, n); push(heap, n);
      }
    }
    if (best === start || start.f - bestH < 1) return null;
    const cells = [];
    for (let c = best; c.from; c = c.from) cells.push(c);
    cells.reverse();
    // keep only the corners
    const out = [];
    let x = ax, z = az, h = y;
    for (let k = 0; k < cells.length; k++) {
      const n = cells[k + 1];
      if (n && this.clear(x, z, h, n.i * CELL, n.j * CELL, wide)) continue;
      const c = cells[k]; x = c.i * CELL; z = c.j * CELL; h = c.y; out.push({ x, z });
    }
    out.whole = bestH < 1.5;
    return out;
  }

  /** Heading (radians) towards (tx, tz), around what is in the way; null = the straight line will do. Keeps its plan in body.route. */
  heading(body, tx, tz, dt) {
    const r = (body.route ||= { t: Math.random() * 0.3, path: null, k: 0, x: 0, z: 0, age: 0 }), p = body.pos, wide = body.radius > 0.7 ? Math.ceil(body.radius * 10 + 1) / 10 : 0;
    r.age += dt;
    // stuck on a plan (a post thinner than a cell): this body stays away from that spot for a while and plans again
    if (r.path && (r.still = (r.still || 0) + dt) > 0.7) {
      if (Math.hypot(p.x - r.lx, p.z - r.lz) < 0.3 && r.path[r.k]) {
        const c = r.path[r.k], a = Math.atan2(c.x - p.x, c.z - p.z), u = Math.round((p.x + Math.sin(a) * CELL) / CELL), v = Math.round((p.z + Math.cos(a) * CELL) / CELL);
        (r.avoid ||= new Set()).add(`${u},${v}`); r.until = 8; r.path = null; r.t = 0;
      }
      r.still = 0; r.lx = p.x; r.lz = p.z;
    }
    if (r.avoid && (r.until -= dt) <= 0) r.avoid = null;
    this.avoid = r.avoid;
    if ((r.t -= dt) <= 0) {
      if (Math.hypot(tx - p.x, tz - p.z) < 1.2 || this.clear(p.x, p.z, p.y, tx, tz, wide)) { r.path = null; r.t = 0.25; } else if (r.path?.whole && r.k >= r.path.length) { r.path = null; r.t = 0.6; } else if (!r.path || r.k >= r.path.length || r.age > 2.5 || Math.hypot(tx - r.x, tz - r.z) > 2) {
        if (this.left > 0) { this.left--; r.path = this.find(p.x, p.z, p.y, tx, tz, wide); r.k = 0; r.x = tx; r.z = tz; r.age = 0; r.t = r.path ? 0.25 : 1; }
      } else r.t = 0.25;
      if (r.path) while (r.k + 1 < r.path.length && this.clear(p.x, p.z, p.y, r.path[r.k + 1].x, r.path[r.k + 1].z, wide)) r.k++;
    }
    this.avoid = null;
    if (!r.path) return null;
    while (r.k < r.path.length && Math.hypot(r.path[r.k].x - p.x, r.path[r.k].z - p.z) < CELL * 0.6) r.k++;
    const c = r.path[r.k];
    return c ? Math.atan2(c.x - p.x, c.z - p.z) : null;
  }
}

function push(h, n) {
  let i = h.push(n) - 1;
  while (i > 0) { const p = (i - 1) >> 1; if (h[p].f <= n.f) break; h[i] = h[p]; i = p; }
  h[i] = n;
}
function pop(h) {
  const top = h[0], n = h.pop();
  if (!h.length) return top;
  let i = 0;
  for (;;) {
    let c = i * 2 + 1;
    if (c >= h.length) break;
    if (c + 1 < h.length && h[c + 1].f < h[c].f) c++;
    if (h[c].f >= n.f) break;
    h[i] = h[c]; i = c;
  }
  h[i] = n;
  return top;
}
