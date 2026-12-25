/**
 * One foot of the hero on the ground (pure; tested in Node). The pose says where the foot wants to be; a sole that touched stays
 * where it touched. Heights are read in the pose's own plane (`base`, the height of her feet): what the ground does under this
 * foot is added later, so the same rule holds on flat ground, stairs and slopes.
 */
import { opt } from '../util/opt.js';
import { clamp, damp } from '../util/noise.js';

export const SOLE = [0.144, 0.06]; // ankle and toe height of a planted foot
const TOUCH = 0.014, LEAVE = 0.028, STEP = 0.15, REACH = 0.34, EDGE = 0.7;

export class Sole {
  constructor() { this.g = undefined; this.tilt = this.roll = 0; this.px = this.pz = 0; this.reset(); }
  reset() { this.on = false; this.x = this.z = this.dx = this.dz = 0; this.step = this.up = this.high = this.rise = this.load = 0; }

  /**
   * ankle, toes: points of the pose in the world. The slide left by blends, starts and landings goes into the leg, up to `footLock` m.
   * Past that, or when the pose leaves in a hurry, the foot takes a short step (up, over, down) to where the pose wants it.
   * cfg: { footLock, footBrush }; turning: she is turning round; free: there is no ground to hold on to.
   */
  update(ankle, toes, base, dt, cfg, turning, free) {
    const h = Math.min(ankle.y - base - SOLE[0], toes.y - base - SOLE[1]), low = !free && h < (this.on ? LEAVE : TOUCH);
    const pace = dt > 0 ? Math.hypot(ankle.x - this.px, ankle.z - this.pz) / dt : 0, hurry = opt(cfg.footBrush, 4);
    this.px = ankle.x; this.pz = ankle.z;
    this.load = free ? 0 : 1 - clamp((h - TOUCH) / 0.12, 0, 1); // how much of her weight this foot can carry
    this.rise = free ? 0 : clamp(Math.max(SOLE[1] - 0.004 - toes.y + base, SOLE[0] - 0.034 - ankle.y + base), 0, 0.12); // a sole never sinks
    if (this.step > 0) return this.walk(ankle, low, dt);
    // turning round, a sole that brushes the ground while still travelling is not standing: it is lifted, not locked
    if (low && !this.on && turning && pace > hurry) { this.up = 0.025; return this.ease(dt); }
    this.up = 0;
    if (!low) { this.on = false; return this.ease(dt); }
    if (!this.on) { this.on = true; this.x = ankle.x + this.dx; this.z = ankle.z + this.dz; }
    this.dx = this.x - ankle.x; this.dz = this.z - ankle.z;
    const d = Math.hypot(this.dx, this.dz);
    if (d > opt(cfg.footLock, 0.12) || (d > 0.03 && pace > hurry)) { this.on = false; this.step = 1; this.high = 0.045; }
  }
  ease(dt) { this.dx = damp(this.dx, 0, 14, dt); this.dz = damp(this.dz, 0, 14, dt); }
  /** The step leaves slowly the point where the foot stood and arrives with the pose, however fast that one is going. */
  walk(ankle, low, dt) {
    this.step = Math.max(0, this.step - dt / STEP);
    const u = this.step * this.step * (3 - 2 * this.step), x = this.x - ankle.x, z = this.z - ankle.z, d = Math.hypot(x, z), k = d * u > REACH ? REACH / d : u;
    this.dx = x * k; this.dz = z * k;
    this.high = Math.max(this.high, clamp(0.02 + 0.16 * d, 0.045, 0.09));
    this.up = low ? Math.min(1, 6 * (1 - this.step), 5 * this.step) * this.high : damp(this.up, 0, 14, dt); // leaves the ground before it travels
    if (this.step === 0 && low) { this.on = true; this.x = ankle.x; this.z = ankle.z; this.up = 0; } // and holds where it lands
  }

  /**
   * Height and slope of the ground under the sole. ground(x, z) => m; tx, tz: from the ankle to the toes. A height difference too
   * steep for a foot is the edge of a step: the sole goes on the higher side of it.
   */
  feel(ground, x, z, tx, tz, base, dt) {
    const len = Math.max(0.05, Math.hypot(tx, tz)), a = ground(x, z), t = ground(x + tx, z + tz), s = ground(x - (tz / len) * 0.07, z + (tx / len) * 0.07);
    const kt = (t - a) / len, ks = (s - a) / 0.07, g = Math.abs(kt) > EDGE ? Math.max(a, t) : a;
    // followed in the world, not from her hips: the body rising on a slope does not drag the sole along
    this.g = this.g === undefined || Math.abs(this.g - g) > 0.6 ? g : damp(this.g, g, 40, dt);
    this.tilt = damp(this.tilt, Math.abs(kt) > EDGE ? 0 : Math.atan(kt) * this.load, 20, dt);
    this.roll = damp(this.roll, Math.abs(ks) > EDGE ? 0 : Math.atan(ks) * this.load, 20, dt);
    return this.g - base;
  }
}
