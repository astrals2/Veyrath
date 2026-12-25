/**
 * What an enemy at rest notices (pure, tested; SCHEMA §47): eyes with a cone and a clear line, ears that hear steps, and a suspicion
 * that fills before it becomes sure. Numbers: enemies.json → look.senses, overridden by ai.senses of each enemy.
 */
import { angleTo } from './moves.js';

export const SENSES = { cone: 150, near: 2.2, quick: 0.18, slow: 1.3, hear: 1, doubt: 0.35, decay: 0.3, wary: 6 };
/** Metres at which each way of moving is heard. */
export const NOISE = { still: 0, walk: 1.6, run: 7, sprint: 11, attack: 13, swim: 3, land: 9, dash: 8 };

export class Senses {
  constructor(cfg) { this.C = { ...SENSES, ...cfg }; this.level = 0; this.calm = 0; }
  get doubting() { return this.level >= this.C.doubt; }

  /** Is the direction of the target inside the cone of the eyes? */
  inView(yaw, to) { return Math.abs(angleTo(yaw, to)) <= (this.C.cone * Math.PI) / 360; }

  /**
   * dist: metres to the target; sight: how far it sees; seen: in the cone with a clear line; noise: metres the steps carry.
   * Returns 'sure' (it attacks), 'doubt' (the moment it starts to wonder), 'calm' (gave up) or null.
   */
  update(dt, dist, sight, seen, noise) {
    const C = this.C, was = this.level;
    let rate = 0;
    if (seen && dist < sight) {
      const k = Math.min(1, Math.max(0, (dist - C.near) / Math.max(0.1, sight - C.near)));
      rate = 1 / (C.quick + (C.slow - C.quick) * k * k); // face to face it knows at once
    }
    const heard = noise * C.hear;
    if (dist < heard) rate = Math.max(rate, 0.45 + 1.6 * (1 - dist / heard)); // a noise makes it turn; seeing makes it sure
    if (dist < 0.7) rate = Math.max(rate, 4); // bumped into
    if (rate > 0) {
      const top = seen || dist < 0.7 ? 1 : Math.max(was, 0.92); // sound alone never makes it sure
      this.level = Math.min(top, was + rate * dt); this.calm = C.wary;
    } else if ((this.calm -= dt) < C.wary - 1) this.level = Math.max(0, was - C.decay * dt);
    if (this.level >= 1) return 'sure';
    if (was < C.doubt && this.level >= C.doubt) return 'doubt';
    if (was >= C.doubt && this.level < C.doubt) return 'calm';
    return null;
  }
  reset() { this.level = 0; this.calm = 0; }
}
