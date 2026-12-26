/**
 * When the sword is drawn, swung, charged, used to guard and put away. Pure (tested in Node): which moves exist
 * and their timings come from design/character/weapon.json (SCHEMA §25-26); a missing move is simply not offered.
 * states: sheathed -> iai|draw -> slashN / charge / charged / air / dashcut / block / deflect -> ready -> sheathe
 * and what a blow does to her with the sword in hand (golpeada, golpeadaTras, guardaQuebrada) and the finishing blow (arremate), SCHEMA §47
 */
const CHAIN = /^(slash\d+|iai|dashcut|air|charged|azul|danca|solar|draw|arremate)$/; // moves a buffered press may follow
const REEL = /^(golpeada|golpeadaTras|guardaQuebrada)$/;                        // staggered: a press waits for `cancel`

export class SwordState {
  constructor(cfg) {
    this.cfg = cfg;
    this.ease = 1; // difficulty: the deflect stays open this much longer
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
    this.spent = false;      // the guard was broken: the button has to be let go before it works again
    this.pending = [];
  }
  get drawn() { return this.state !== 'sheathed'; }
  get attacking() { return CHAIN.test(this.state) || this.state === 'charge'; }
  has(name) { return !!this.cfg.moves[name]; }
  get reeling() { return REEL.test(this.state); }
  get finishing() { return this.state === 'arremate'; }

  start(state) {
    this.state = state;
    this.t = 0;
    this.fresh = true; // what happens at 0 s fires on the first frame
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
    if (this.state === 'charge' || this.state === 'block') return;
    if (this.attacking || this.reeling) { this.queued = true; return; }
    const special = ctx.air ? 'air' : ctx.dash ? 'dashcut' : null;
    if (special && this.has(special)) { this.combo = -1; this.queued = false; this.start(special); }
    else if (this.state === 'ready') this.slash();
    else if (this.state === 'deflect') this.queued = true;
    else if (this.has('iai')) { this.combo = -1; this.queued = false; this.start('iai'); } // cuts out of the sheath
    else { this.queued = true; this.combo = -1; this.start('draw'); }
  }

  /** A special (azul, danca, solar) starts from any state except another special; the caller pays for it. */
  special(name) {
    if (!this.has(name) || this.inSpecial) return false;
    this.combo = -1; this.queued = false; this.idle = 0;
    this.start(name);
    return true;
  }
  get inSpecial() { return /^(azul|danca|solar)$/.test(this.state); }

  /** A blow knocks the sword aside. False when there is no clip for it or the sword is not out. */
  reel(name) {
    if (!this.has(name) || !this.drawn || this.state === 'sheathe') return false;
    this.combo = -1; this.queued = false; this.idle = 0;
    if (name === 'guardaQuebrada') { this.guarding = false; this.spent = true; }
    this.start(name);
    return true;
  }
  /** The finishing blow, from any state. */
  finish() {
    if (!this.has('arremate')) return false;
    this.combo = -1; this.queued = false; this.idle = 0; this.guarding = false;
    this.start('arremate');
    return true;
  }

  /** Sword in hand and kept there (writing a name). */
  empunhar() {
    this.queued = false; this.idle = 0;
    if (this.state === 'sheathed' || this.state === 'sheathe') this.start('draw');
    else if (this.state !== 'ready' && this.state !== 'draw') this.ready();
  }

  /** Dodge: leaves the current move at once. */
  cancel() { if (this.drawn && this.state !== 'ready') { this.queued = false; this.ready(); } }

  /** Defend button. on: she can and wants to guard now; held: the button is really down (a broken guard waits for it to go up). */
  block(on, held = on) {
    if (this.spent) { if (!held) this.spent = false; return; }
    if (on === this.guarding || (on && this.finishing)) return;
    this.guarding = on;
    if (on) {
      this.guardAge = 0;
      this.queued = false;
      if (this.has('block') && !this.inSpecial) this.start('block');
    } else if (this.state === 'block') this.ready();
  }

  /** An attack lands while guarding: 'deflect' (inside the window), 'block' or null. A breath (stream) is only blocked. */
  guard(stream = false) {
    if (!this.guarding) return null;
    if (!stream && this.guardAge <= (this.cfg.deflectWindow ?? 0.18) * this.ease) {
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
      this.start('charge');
    }
    if (this.state === 'ready') {
      this.idle += dt;
      if (this.idle >= this.cfg.sheatheAfter) this.start('sheathe');
    } else if (this.state !== 'sheathed') {
      const m = this.cfg.moves[this.state], prev = this.fresh ? -1 : this.t;
      this.fresh = false;
      this.t += dt;
      const crossed = (at) => at !== undefined && prev < at && this.t >= at;
      [m.hit].flat().forEach((at, i, all) => { if (crossed(at)) this.pending.push({ type: 'hit', move: this.state, combo: this.combo, index: i, last: i === all.length - 1 }); });
      if (crossed(m.lunge?.t)) this.pending.push({ ...m.lunge, type: 'lunge' });
      if (this.state === 'charge') {
        if (!held) { this.combo = -1; this.start('charged'); }
      } else if (this.state !== 'block') { // block holds its last pose while the button is down
        if (this.queued && CHAIN.test(this.state) && this.state !== 'draw' && this.t >= (m.cancel ?? m.duration)) this.slash();
        else if (this.queued && this.reeling && this.t >= (m.cancel ?? m.duration)) this.slash();
        else if (moving && !held && (m.hit !== undefined || this.reeling) && this.t >= (m.cancel ?? m.duration)) this.ready();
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
