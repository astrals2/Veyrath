/** Rocks and trunks: static cylinders in a uniform grid. Hero, enemies, NPCs and projectiles all ask here. */
export class Colliders {
  constructor(cell = 8) {
    this.cell = cell;
    this.grid = new Map();
  }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  add(x, z, r, y0, y1) {
    const c = { x, z, r, y0, y1 }, m = r + 1.2; // listed also where a wide body next to it has its centre
    const i0 = Math.floor((x - m) / this.cell), i1 = Math.floor((x + m) / this.cell);
    const j0 = Math.floor((z - m) / this.cell), j1 = Math.floor((z + m) / this.cell);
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
  /** Is this point inside a rock or trunk? */
  inside(x, y, z) {
    const list = this.grid.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    return !!list?.some((c) => y < c.y1 && y > c.y0 && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r);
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
