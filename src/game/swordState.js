/**
 * When the sword is drawn, swung, charged, used to guard and put away. Pure (tested in Node): which moves exist
 * and their timings come from design/character/weapon.json (SCHEMA §25-26); a missing move is simply not offered.
 * states: sheathed -> iai|draw -> slashN / charge / charged / air / dashcut / block / deflect / tackle -> ready -> sheathe
 *
 * Greatsword charge (SCHEMA §35): `moves.charge.levels` = seconds of holding to reach each level. The defend button
 * during a charge throws a `tackle` (shoulder charge); still holding attack after it, the charge resumes at the level
 * it had. SCHEMA §37: attack while guarding = `spin`; attack during a deflect = `counter`; `chain('special')` draws first
 * when needed; `flourish` plays once while `calm` and nothing happens. `chargeLevel` is the level the last `charged` was released at (1 without levels).
 */
const CHAIN = /^(slash\d+|iai|dashcut|air|charged|draw|spin|counter|special)$/; // moves a buffered press may follow

export class SwordState {
  constructor(cfg) {
    this.cfg = cfg;
    this.combos = Object.keys(cfg.moves).filter((n) => /^slash\d+$/.test(n)).sort();
    this.reset();
  }
  reset() {
    this.state = 'sheathed';
    this.t = 0;
    this.combo = -1;
    this.queued = false;
    this.idle = 0;
    this.held = 0;
    this.guarding = false;
    this.guardAge = Infinity;
    this.pending = [];
    this.charged = 0;    // s of charge held, kept through a tackle
    this.chargeLevel = 0;
    this.next = null;    // move that follows the draw (chain)
    this.calm = false;   // set by the game: nobody to fight around, standing still
    this.shown = false;  // the flourish was already played since the last attack
  }
  get drawn() { return this.state !== 'sheathed'; }
  get attacking() { return CHAIN.test(this.state) || this.state === 'charge' || this.state === 'tackle'; }
  get levels() { return this.cfg.moves.charge?.levels || []; }
  /** Charge level reached after `s` seconds of holding (0 before the first). */
  levelAt(s) { return this.levels.filter((x) => s >= x).length; }
  has(name) { return !!this.cfg.moves[name]; }

  start(state) {
    this.state = state;
    this.t = 0;
    this.pending.push({ type: 'move', name: state });
  }

  slash() {
    this.combo = this.combo >= 0 && this.idle < this.cfg.comboReset ? (this.combo + 1) % this.combos.length : 0;
    this.queued = false;
    this.idle = 0;
    this.start(this.combos[this.combo]);
  }

  /** Attack button. A press during a move is buffered. ctx: {air, dash} picks the special moves. */
  press(ctx = {}) {
    this.held = 0;
    if (this.state !== 'ready') this.idle = 0;
    this.shown = false;
    if (this.state === 'block' && this.has('spin')) { this.combo = -1; this.queued = false; this.start('spin'); return; }
    if (this.state === 'charge' || this.state === 'block') return;
    if (this.attacking) { this.queued = true; return; }
    const special = ctx.air ? 'air' : ctx.dash ? 'dashcut' : null;
    if (special && this.has(special)) { this.combo = -1; this.queued = false; this.start(special); }
    else if (this.state === 'ready' || this.state === 'flourish') this.slash();
    else if (this.state === 'deflect') this.queued = true;
    else if (this.has('iai')) { this.combo = -1; this.queued = false; this.start('iai'); } // cuts out of the sheath
    else { this.queued = true; this.combo = -1; this.start('draw'); }
  }

  /** Starts `name` now, or right after drawing the sword. */
  chain(name) {
    this.combo = -1; this.queued = false; this.idle = 0; this.shown = false;
    if (this.drawn || !this.has('draw')) this.start(name);
    else { this.next = name; this.start('draw'); }
  }

  /** A hit throws the hero off: whatever the sword was doing is lost. */
  interrupt() {
    if (!this.drawn) return;
    this.queued = false; this.next = null; this.combo = -1; this.charged = 0;
    this.ready();
  }

  /** Defend button down / up. */
  block(on) {
    if (on === this.guarding) return;
    this.guarding = on;
    if (on) {
      this.guardAge = 0;
      this.queued = false;
      if (this.state === 'charge' && this.has('tackle')) this.start('tackle'); // keeps this.charged
      else if (this.state !== 'tackle' && this.has('block')) this.start('block');
    } else if (this.state === 'block') this.ready();
  }

  /** An attack lands while guarding: 'deflect' (inside the window), 'block' or null. */
  guard() {
    if (!this.guarding) return null;
    if (this.guardAge <= (this.cfg.deflectWindow ?? 0.18)) {
      if (this.has('deflect')) this.start('deflect');
      return 'deflect';
    }
    return 'block';
  }

  ready() { this.state = 'ready'; this.t = 0; this.idle = 0; }

  /** Events since the last call: {type:'move', name} | {type:'hit', move, combo} | {type:'lunge', ...lunge}.
   * `moving`: the player wants to walk away, which ends a finished cut early instead of waiting for its recovery. */
  update(dt, held = false, moving = false) {
    this.guardAge += dt;
    this.held = held ? this.held + dt : 0;
    // holding the attack button turns the swing into a charge
    if (held && this.held >= (this.cfg.chargeTime ?? 0.45) && this.has('charge') && this.has('charged') && /^(slash\d+|iai|ready)$/.test(this.state)) {
      this.queued = false;
      this.charged = 0;
      this.start('charge');
    }
    if (this.state === 'ready') {
      this.idle += dt;
      if (this.idle >= this.cfg.sheatheAfter) this.start('sheathe');
      else if (this.calm && !this.shown && this.has('flourish') && this.idle >= (this.cfg.flourishAfter ?? 2.2)) { this.shown = true; this.start('flourish'); }
    } else if (this.state !== 'sheathed') {
      const m = this.cfg.moves[this.state], prev = this.t;
      this.t += dt;
      const crossed = (at) => at !== undefined && prev < at && this.t >= at;
      for (const at of [m.hit].flat()) if (crossed(at)) this.pending.push({ type: 'hit', move: this.state, combo: this.combo });
      // one frame early, with the time still missing: the body moves in the next frame, together with the planted feet
      for (const L of [m.lunge].flat()) if (L && crossed(Math.max(1e-4, L.t - dt))) this.pending.push({ ...L, type: 'lunge', from: this.t - L.t });
      if (this.state === 'charge') {
        const before = this.levelAt(this.charged);
        this.charged += dt;
        const now = this.levelAt(this.charged);
        if (now > before) this.pending.push({ type: 'chargeLevel', level: now });
        if (!held) { this.combo = -1; this.chargeLevel = this.levels.length ? Math.max(1, now) : 1; this.start('charged'); }
      } else if (this.state === 'draw' && this.next && this.t >= (m.cancel ?? m.duration)) {
        const name = this.next;
        this.next = null;
        this.start(name);
      } else if (this.state === 'deflect' && this.queued && this.has('counter') && this.t >= (m.cancel ?? 0)) {
        this.queued = false; this.combo = -1;
        this.start('counter');
      } else if (this.state === 'flourish') {
        if (moving) this.ready();
        else if (this.t >= m.duration) { this.ready(); this.idle = Math.max(0, this.cfg.sheatheAfter - 1.4); }
      } else if (this.state === 'tackle' && held && this.has('charge') && this.t >= (m.cancel ?? m.duration)) {
        this.start('charge'); // resumes at the level it had
      } else if (this.state === 'tackle' && (this.t >= m.duration || (this.t >= (m.cancel ?? m.duration) && (moving || this.guarding || this.queued)))) {
        if (this.queued) this.slash();
        else if (this.guarding && this.has('block')) this.start('block');
        else this.ready();
      } else if (this.state !== 'block') { // block holds its last pose while the button is down
        if (this.queued && CHAIN.test(this.state) && this.state !== 'draw' && this.t >= (m.cancel ?? m.duration)) this.slash();
        else if (moving && !held && m.hit !== undefined && this.t >= (m.cancel ?? m.duration)) this.ready();
        else if (this.t >= m.duration) {
          if (this.state === 'sheathe') { this.reset(); return []; }
          if (this.queued) this.slash();
          else if (this.guarding && this.has('block')) this.start('block');
          else this.ready();
        }
      }
    }
    const out = this.pending;
    this.pending = [];
    return out;
  }
}
