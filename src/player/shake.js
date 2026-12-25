/**
 * Camera shake (pure, tested): smooth noise that grows with the square of the shock, plus a springy push along the direction of a blow.
 * Numbers: feel.json → camera.shake (SCHEMA §6).
 */
export const SHAKE = { move: 0.06, turn: 0.8, roll: 1, rate: 15, fade: 2.4, kick: 1, spring: 210, damping: 16 };

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise in -1..1. */
export function wobble(t, seed) {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f), a = hash(i + seed * 57.3), b = hash(i + 1 + seed * 57.3);
  return (a + (b - a) * u) * 2 - 1;
}

export class Shake {
  constructor(cfg) { this.C = { ...SHAKE, ...cfg }; this.power = 0; this.level = 0; this.scale = 1; this.t = 0; this.side = this.up = this.vSide = this.vUp = 0; this.out = { x: 0, y: 0, yaw: 0, pitch: 0, roll: 0 }; }
  /** A blow: side (+ right) and up in view space, k ~1 = a strong hit. */
  kick(side, up, k = 1) { const K = this.C.kick * k * 22; this.vSide += side * K; this.vUp += up * K; }

  /** Offsets of this frame: x, y in metres; yaw, pitch, roll in degrees. */
  update(dt) {
    const C = this.C, o = this.out;
    this.t += dt * C.rate; this.power = Math.max(0, this.power - dt * C.fade);
    // spring in small steps: stable at any frame rate
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.vSide += (-this.side * C.spring - this.vSide * C.damping) * h; this.side += this.vSide * h;
      this.vUp += (-this.up * C.spring - this.vUp * C.damping) * h; this.up += this.vUp * h;
    }
    const p = Math.min(1, this.power), k = this.scale;
    this.level = Math.min(p * p, this.level + dt * 14); // rises over a few frames: a shock, not a jump of the picture
    const a = this.level * k;
    o.x = wobble(this.t, 1) * C.move * a; o.y = wobble(this.t, 2) * C.move * a;
    o.yaw = wobble(this.t, 3) * C.turn * a - this.side * k; o.pitch = wobble(this.t, 4) * C.turn * a + this.up * k; o.roll = wobble(this.t * 0.8, 5) * C.roll * a - this.side * 0.8 * k;
    return o;
  }
}
