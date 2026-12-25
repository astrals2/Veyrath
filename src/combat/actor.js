/**
 * What fights: life, poise, armour by part and the state machine of a move. The hero, every enemy and the bosses use
 * this same class. Pure (tested in Node): bodies, effects and sounds react to the events it returns.
 * states: idle, move, aggro, windup, active, recover, stagger, hurt, knockdown, getup, dead + the AI's own (flee, return, guard)
 */
export const BUSY = new Set(['windup', 'active', 'recover', 'stagger', 'hurt', 'knockdown', 'getup', 'dead']);
export const ENGAGED = new Set(['aggro', 'windup', 'active', 'recover', 'stagger', 'hurt', 'knockdown', 'getup', 'flee', 'guard']);
const POISE_DELAY = 2, POISE_REFILL = 3; // s without being hit, s to refill
export const FLASH = 0.09;               // s the flash of a hit takes to fade

export class Actor {
  /**
   * cfg: { hp, poise, armor, parts, phases, invuln, staggerTime, breakTime, exposed, boss }
   * breakTime: seconds it stands open when the poise runs out (then it can be finished); exposed: damage multiplier meanwhile
   * parts: [{ id, type: 'shield'|'weak', arc: [from, to] degrees from the front, mult, when: [states], stun, every (s between stuns), hits }]
   */
  constructor(cfg) {
    this.cfg = cfg;
    this.maxHp = this.hp = cfg.hp;
    this.maxPoise = this.poise = cfg.poise ?? 30;
    this.parts = (cfg.parts || []).map((p) => ({ ...p, left: p.hits ?? Infinity, broken: false, wait: 0 }));
    this.phase = 0;
    this.invuln = 0;
    this.flash = 0;
    this.sinceHit = 99;
    this.tempo = 1;        // attack speed (fury, war cry)
    this.broken = false;   // open after losing the poise: takes more damage and can be finished (SCHEMA §47)
    this.set('idle');
  }

  get dead() { return this.state === 'dead'; }
  get busy() { return BUSY.has(this.state); }
  get engaged() { return ENGAGED.has(this.state); }
  get attacking() { return this.state === 'windup' || this.state === 'active'; }
  get armor() { return this.cfg.phases?.[this.phase]?.armor ?? this.cfg.armor ?? 0; }

  /** Enters a state; `time` = seconds until it ends by itself (Infinity: until something changes it). */
  set(state, time = Infinity) {
    this.state = state; this.t = 0; this.end = time;
    if (state !== 'windup' && state !== 'active' && state !== 'recover') this.move = null;
    this.broken = false;
    return this;
  }

  start(move) { this.set('windup', move.telegraph / this.tempo); this.move = move; }

  /** Advances the clock. Returns the transitions: {type: 'active'|'recover'|'end'|'up', move, state}. */
  update(dt) {
    this.t += dt; this.sinceHit += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.flash = Math.max(0, this.flash - dt);
    for (const p of this.parts) p.wait -= dt;
    if (this.sinceHit > POISE_DELAY) this.poise = Math.min(this.maxPoise, this.poise + (this.maxPoise / POISE_REFILL) * dt);
    if (this.t < this.end) return null;
    const m = this.move, was = this.state;
    if (was === 'windup') { this.state = 'active'; this.t = 0; this.end = m.active; return { type: 'active', move: m }; }
    if (was === 'active') { this.state = 'recover'; this.t = 0; this.end = m.recover / this.tempo; return { type: 'recover', move: m }; }
    if (this.broken) { this.poise = this.maxPoise; this.invuln = Math.max(this.invuln, 0.3); }
    if (was === 'knockdown') { this.set('getup', this.cfg.getup ?? 0.7); return { type: 'up' }; }
    this.set('aggro');
    return { type: 'end', move: m, state: was };
  }

  /** Stands open for `time` seconds. */
  open(time = this.cfg.breakTime) { this.set('stagger', time); this.poise = 0; this.broken = true; }
  /** A deflected blow costs it balance. True when that was the last of it. */
  shove(n) {
    if (this.dead || this.broken || !this.cfg.breakTime) return false;
    this.poise -= n; this.sinceHit = 0;
    if (this.poise > 0) return false;
    this.open();
    return true;
  }

  /** The part facing a hit that comes from `angle` degrees off the front, or null. */
  partAt(angle, type) {
    return this.parts.find((p) => p.type === type && !p.broken && angle >= p.arc[0] && angle <= p.arc[1] && (!p.when || p.when.includes(this.state))) || null;
  }

  /**
   * hit: { damage, poise, heavy, angle, tick, finish }  ->  { damage, blocked, broke, weak, staggered, broken, killed, phase } or null.
   * finish: the blow that ends a broken enemy; no armour, no shield.
   */
  hurt(hit) {
    if (this.dead || (this.invuln > 0 && !hit.tick && !hit.finish)) return null;
    const out = { damage: 0, blocked: false, broke: null, weak: null, staggered: false, broken: false, killed: false, phase: null };
    const shield = !hit.tick && !hit.finish && !this.broken && this.partAt(hit.angle ?? 0, 'shield');
    if (shield) {
      shield.left--;
      if (!hit.heavy && shield.left > 0) { out.blocked = true; this.invuln = 0.05; return out; }
      shield.broken = true;
      out.broke = shield;
    }
    const weak = this.partAt(hit.angle ?? 0, 'weak');
    const armor = hit.finish ? 0 : weak ? this.armor * 0.4 : this.armor;
    out.weak = weak;
    out.damage = Math.max(1, Math.round(hit.damage * (hit.finish ? 1 : weak?.mult ?? 1) * (this.broken && !hit.finish ? this.cfg.exposed ?? 1.2 : 1) * (1 - armor)));
    this.hp = Math.max(0, this.hp - out.damage);
    this.sinceHit = 0;
    this.flash = FLASH;
    this.invuln = hit.tick ? 0 : this.cfg.invuln ?? 0.05;
    if (this.hp <= 0) { this.set('dead'); out.killed = true; return out; }
    const phases = this.cfg.phases;
    if (phases) {
      let n = this.phase;
      while (n + 1 < phases.length && this.hp / this.maxHp <= phases[n + 1].below) n++;
      if (n !== this.phase) { this.phase = n; out.phase = n; }
    }
    if (hit.finish) { this.set('stagger', this.cfg.staggerTime ?? 0.9); this.poise = this.maxPoise; out.staggered = true; return out; }
    if (this.broken) return out; // already open: nothing else to lose
    this.poise -= (hit.poise ?? 10) * (weak ? 1.6 : 1);
    const stunned = weak?.stun && weak.wait <= 0 && !['stagger', 'knockdown'].includes(this.state);
    if (out.broke || stunned || this.poise <= 0) {
      const spent = stunned || this.poise <= 0;
      this.poise = this.maxPoise;
      out.staggered = true;
      if (stunned) weak.wait = (weak.every ?? 0) + weak.stun;
      if (this.cfg.breakTime && spent) { this.open(Math.max(this.cfg.breakTime, stunned ? weak.stun : 0)); out.broken = true; }
      else this.set('stagger', (stunned ? weak.stun : null) ?? this.cfg.staggerTime ?? 0.9);
    }
    return out;
  }
}
