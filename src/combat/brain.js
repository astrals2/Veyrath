/**
 * Decisions of the enemies: which move, who may attack now, when to run. Pure (tested in Node).
 * Priority: own reactions (flee, protect, answer to a shout) -> a move that fits the distance -> position.
 */
export class Brain {
  constructor(moves, ai = {}, rnd = Math.random) {
    this.moves = Object.values(moves);
    this.ai = ai;
    this.rnd = rnd;
    this.cool = {};         // seconds left per move
    this.rest = 0;          // seconds before any move
    this.plan = null; this.planT = 0;
    this.last = null;       // own last move, half as likely again
    this.memory = { move: null, age: 99 }; // the hero's last action: slash1.., charge, block, dash, potion
    this.used = new Set();
  }

  remember(move) { this.memory.move = move; this.memory.age = 0; }

  update(dt) {
    this.rest = Math.max(0, this.rest - dt); this.planT -= dt;
    this.memory.age += dt;
    for (const k in this.cool) this.cool[k] -= dt;
  }

  /** Could be used if the distance were right. */
  ready(m, c) {
    if ((this.cool[m.name] ?? 0) > 0 || m.weight <= 0) return false;
    if (c.phase + 1 < (m.phase ?? 1) || c.phase + 1 > (m.until ?? 9)) return false;
    if (!!m.air !== !!c.air) return false;
    if (m.once && this.used.has(m.name)) return false;
    if (m.needs === 'allies' && !c.allies) return false;
    if (m.needs === 'shield' && !c.shield) return false;
    return true;
  }
  usable(m, c) { return this.ready(m, c) && c.dist >= m.range[0] && c.dist <= m.range[1]; }

  weight(m) {
    let w = m.weight;
    if (m === this.last) w *= 0.45;
    if (m.answers && this.memory.age < 1.2 && m.answers.some((a) => this.memory.move?.startsWith(a))) w *= 4;
    return w;
  }

  draw(list) {
    let r = this.rnd() * list.reduce((s, m) => s + this.weight(m), 0);
    for (const m of list) if ((r -= this.weight(m)) <= 0) return m;
    return list.at(-1);
  }

  /** The move it is walking up to: chosen before the distance, so short and long moves both get their turn. */
  intend(c) {
    if (this.plan && this.ready(this.plan, c) && this.planT > 0) return this.plan;
    const list = this.moves.filter((m) => !m.react && this.ready(m, c));
    this.plan = list.length ? this.draw(list) : null; this.planT = 3;
    return this.plan;
  }

  /** c: { dist, phase (0-based), air, allies, shield } -> move or null */
  pick(c) {
    if (this.rest > 0) return null;
    const react = this.moves.filter((m) => m.react && this.usable(m, c)); // somebody came too close
    if (react.length) return this.take(this.draw(react));
    const plan = this.intend(c);
    if (plan && this.usable(plan, c)) return this.take(plan);
    // on its way to the plan: only answers what the hero has just done
    const quick = this.moves.filter((m) => m.answers && this.usable(m, c) && this.weight(m) > m.weight);
    return quick.length && this.rnd() < 0.5 ? this.take(this.draw(quick)) : null;
  }

  take(m, haste = 1) {
    this.cool[m.name] = m.cooldown * haste;
    this.last = m;
    this.used.add(m.name);
    this.plan = null;
    return m;
  }

  named(name) { return this.moves.find((m) => m.name === name) || null; }

  /** Distance to keep for the planned move: [closest, farthest]. */
  want(c) { return this.intend(c)?.range ?? null; }
}

/** Only a few enemies swing at the same time; the others circle. Bosses do not take a turn from anyone. */
export class Turns {
  constructor(max = 2) { this.max = max; this.holders = new Set(); }
  ask(who, boss = false) {
    if (boss || this.holders.has(who)) return true;
    if (this.holders.size >= this.max) return false;
    this.holders.add(who);
    return true;
  }
  release(who) { this.holders.delete(who); }
}
