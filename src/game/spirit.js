/** Blue-fire resource and states (pure): energy, skill cooldown, ultimate and the awakened state. */
export const SPIRIT = {
  max: 100,
  regen: 2.5,          // energy per second
  perHit: 7,           // energy per enemy hit by the blade
  skillCost: 30,
  skillCooldown: 4,
  awakenTime: 14,
  awakenPower: 1.35,   // damage multiplier while awakened
  skillDamage: 1.4,    // × attack power
  awakenWaveDamage: 0.45,
  eruptionDamage: 3.4,
  eruptionRadius: 7,
  waveSpeed: 20,
  waveLife: 0.7,
  waveWidth: 1.9,
};

export class Spirit {
  constructor(cfg = SPIRIT) {
    this.cfg = cfg;
    this.energy = cfg.max * 0.5;
    this.cooldown = 0;
    this.awakened = 0; // seconds left
  }
  get ready() { return this.energy >= this.cfg.max && this.awakened <= 0; }
  get power() { return this.awakened > 0 ? this.cfg.awakenPower : 1; }

  update(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.awakened > 0) this.awakened = Math.max(0, this.awakened - dt);
    else this.energy = Math.min(this.cfg.max, this.energy + this.cfg.regen * dt);
  }
  hit(n = 1) { if (this.awakened <= 0) this.energy = Math.min(this.cfg.max, this.energy + this.cfg.perHit * n); }
  /** True when the skill can be paid now; pays it. Free of cost while awakened. */
  skill() {
    const cost = this.awakened > 0 ? 0 : this.cfg.skillCost;
    if (this.cooldown > 0 || this.energy < cost) return false;
    this.energy -= cost;
    this.cooldown = this.awakened > 0 ? this.cfg.skillCooldown / 2 : this.cfg.skillCooldown;
    return true;
  }
  ultimate() {
    if (!this.ready) return false;
    this.energy = 0;
    this.awakened = this.cfg.awakenTime;
    this.cooldown = 0;
    return true;
  }
  reset() { this.awakened = 0; this.cooldown = 0; this.energy = this.cfg.max * 0.5; }
}
