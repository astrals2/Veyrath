/** Focus (0-100): what the specials cost. Numbers in PLAYER.focus of src/game/catalog.js. Pure (tested in Node). */
export class Focus {
  constructor(cfg) { this.cfg = cfg; this.value = 0; }
  get max() { return this.cfg.max; }
  get full() { return this.value >= this.max; }
  add(n) { this.value = Math.max(0, Math.min(this.max, this.value + n)); }
  hit(boss) { this.add(boss ? this.cfg.bossHit : this.cfg.hit); }
  guard(dt) { this.add(this.cfg.guard * dt); }
  can(special) { return this.value >= (this.cfg.cost[special] ?? Infinity); }
  spend(special) {
    if (!this.can(special)) return false;
    this.value -= this.cfg.cost[special];
    return true;
  }
}
