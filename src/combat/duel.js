/**
 * Rules of the duel (pure, tested; SCHEMA §47): the perfect dodge, the clock of the world that slows down, being thrown to the
 * ground, and the finishing blow on a broken enemy. Numbers: feel.json → combat.
 */
import { inShape } from './moves.js';

export const DODGE = { window: 0.28, slow: 0.22, time: 0.95, out: 0.5, safe: 0.35, every: 0.7, counter: 1.8, power: 1.5 };
export const FALL = { down: 0.86, lie: 0.5, rush: 1.7, up: 0.75, safe: 0.45 };
export const FINISH = { range: 3.4, past: 2.2, slow: 0.16, time: 0.4, out: 0.4 };
export const END = { slow: 0.2, time: 0.22, bossTime: 0.75, out: 0.55 };
const BODY = 0.35;

/**
 * Would this blow reach (x, z) within `t` seconds?
 * left: seconds until it starts to hurt (0 = already does); going: seconds it has been hurting; from / land: ends of a leap (land null = stands still).
 */
export function threatens(m, left, going, from, land, yaw, x, z, t, lift = 0) {
  const s = m.hit;
  if (!s || m.tick || left > t) return false;
  const span = Math.max(1e-3, m.active), u0 = Math.min(1, going / span), u1 = Math.min(1, (going + t - left) / span);
  if (s.shape === 'wave') { // the ring sweeps from where it is now to where it will be
    const d = Math.hypot(x - from.x, z - from.z), a = s.inner ?? 0, w = (s.width ?? 1) / 2 + BODY, r = (u) => a + (s.radius - a) * u;
    return lift <= (s.height ?? 0.7) && d >= r(u0) - w && d <= r(u1) + w;
  }
  if (m.lands) return u1 >= 1 && inShape(s, (land || from).x, (land || from).z, yaw, x, z, BODY, lift); // only the landing hurts
  for (let i = 0; i <= 4; i++) {
    const k = land ? u0 + (u1 - u0) * (i / 4) : 0;
    if (inShape(s, land ? from.x + (land.x - from.x) * k : from.x, land ? from.z + (land.z - from.z) * k : from.z, yaw, x, z, BODY, lift)) return true;
    if (!land) return false;
  }
  return false;
}

/** Will this projectile pass through a body standing at (x, y, z) within `t` seconds? */
export function flies(p, x, y, z, t) {
  const rx = x - p.pos.x, rz = z - p.pos.z, v2 = p.vel.x * p.vel.x + p.vel.z * p.vel.z;
  if (v2 < 1e-3) return false;
  const near = Math.max(0, Math.min(t, (rx * p.vel.x + rz * p.vel.z) / v2)); // closest approach
  if (Math.hypot(rx - p.vel.x * near, rz - p.vel.z * near) > (p.blast || p.radius) + BODY) return false;
  const h = p.pos.y + p.vel.y * near - 0.5 * (p.gravity || 0) * near * near - y;
  return h > -0.6 && h < 2.2;
}

/** Will this announced blast fall on (x, z) within `t` seconds? */
export const falls = (s, x, z, t) => (s.wait || 0) <= 0 && s.delay - s.t <= t && Math.hypot(x - s.pos.x, z - s.pos.z) < s.radius + BODY;

const soft = (x) => x * x * (3 - 2 * x);
/** How fast time runs: `world` for everything but the hero, `hero` for the hero. Counts in real seconds. */
export class Flow {
  constructor() { this.world = this.hero = 1; this.slow = 1; this.left = this.back = 0; this.out = 1; this.all = false; this.mood = 0; this.tone = 0; }

  /** Slows to `slow` for `time` s and comes back over `out` s. all: the hero slows down too. tone: how much the picture shows it (0..1). */
  slowTo(slow, time, out = 0.4, { all = false, tone = 0 } = {}) {
    if (this.left > 0 && this.slow < slow && !all) return; // a stronger one is still on
    this.slow = slow; this.left = time; this.out = Math.max(1e-3, out); this.back = this.out; this.all = all; this.tone = tone;
  }

  update(dt) {
    if (this.left > 0) { this.left -= dt; this.world = this.slow; this.mood += (this.tone - this.mood) * Math.min(1, dt * 14); }
    else if (this.back > 0) { this.back = Math.max(0, this.back - dt); this.world = this.slow + (1 - this.slow) * soft(1 - this.back / this.out); this.mood = Math.min(this.mood, this.tone * (this.back / this.out)); }
    else { this.world = 1; this.mood = 0; this.all = false; }
    this.hero = this.all ? this.world : 1;
    return this.world;
  }
  stop() { this.left = this.back = 0; this.world = this.hero = 1; this.mood = 0; this.all = false; }
}

/** Thrown to the ground: flies and slides, lies, gets up. A dodge or a jump pressed on the ground gets up at once. */
export class Fall {
  constructor(cfg) { this.C = { ...FALL, ...cfg }; this.phase = null; this.t = 0; }
  get on() { return this.phase !== null; }
  start() { this.phase = 'down'; this.t = 0; this.asked = false; }
  stop() { this.phase = null; }

  /** Returns 'up' (starts to rise; `speed` of the clip), 'end' or null. */
  update(dt, wants) {
    const C = this.C;
    if (!this.phase) return null;
    this.t += dt;
    if (wants && this.phase === 'down' && this.t > C.down * 0.45) this.asked = true;
    if (this.phase === 'down') {
      if (this.t < C.down || !(this.asked || wants || this.t >= C.down + C.lie)) return null;
      this.speed = this.asked || wants ? C.rush : 1;
      this.phase = 'up'; this.t = 0;
      return 'up';
    }
    if (this.t * this.speed < C.up * this.total) return null;
    this.phase = null;
    return 'end';
  }
  /** Seconds the getup clip takes at its own speed (set by whoever plays it). */
  total = 1.42;
}

/**
 * Where a finishing blow takes the hero: through the enemy, `past` m beyond its body; when something is in the way it stops in front.
 * free: metres the hero can walk in that direction. Returns { distance, through }.
 */
export function crossing(dist, radius, free, C = FINISH) {
  const through = dist + radius + C.past;
  return through <= free ? { distance: through, through: true } : { distance: Math.max(0, Math.min(free, dist - radius - 0.8)), through: false };
}
