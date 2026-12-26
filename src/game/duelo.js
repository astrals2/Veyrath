/**
 * The duel in the world (SCHEMA §47): the perfect dodge, the slow clock, being thrown to the ground, a broken guard, the finishing
 * blow on an enemy that stands open, how far the hero is heard and what her face shows. The rules are pure, in src/combat/duel.js;
 * numbers in design/game/feel.json → combat, strength in catalog.js → PLAYER.
 */
import * as THREE from 'three';
import { DODGE, END, FINISH, Flow, Fall, crossing } from '../combat/duel.js';
import { NOISE } from '../combat/senses.js';
import { FINISH_VIEW, finishView } from '../player/shots.js';
import { dampAngle } from '../util/noise.js';
import { PLAYER } from './catalog.js';

const CUTS = /^(slash\d+|iai|charged|dashcut|air|azul|danca|solar|arremate)$/;
const _v = new THREE.Vector3(), _d = [0, 0, 0];

export class Duelo {
  constructor(game) {
    this.g = game;
    const C = game.design.feel?.combat || {};
    this.C = { dodge: { ...DODGE, ...C.dodge }, end: { ...END, ...C.end }, finish: { ...FINISH, ...C.finish }, view: { rush: { ...FINISH_VIEW.rush, ...C.finish?.rush }, pose: { ...FINISH_VIEW.pose, ...C.finish?.pose } }, noise: { ...NOISE, ...C.noise } };
    this.flow = new Flow();
    this.fall = new Fall(C.fall);
    this.ease = 1;         // difficulty: the perfect dodge stays open this much longer
    this.since = 9;        // s since the last perfect dodge
    this.dashAge = 9;      // s since the dodge started
    this.counter = 0;      // s left to answer it
    this.pain = 0;         // s the face still shows the last blow
    this.turn = null;      // { yaw, t }: the body turns to where the blow came from
    this.near = null;      // enemy that can be finished now
    this.deed = null;      // the finishing blow going on
    this.loud = 0; this.loudT = 0;
    this.views = [0, 1].map(() => ({ pos: [0, 0, 0], look: [0, 0, 0], fov: 40, time: 0.22, back: 0.55 }));
    this.views[1].cut = true;
    game.player.on('dash', () => this.dashed());
    game.player.on('land', ({ hard }) => this.noise(this.C.noise.land * (hard ? 1.5 : 0.7), 0.25));
  }

  /** Nothing reaches her: on the ground, or in the middle of the finishing blow. */
  get safe() { return this.fall.on || (!!this.deed && this.g.sword?.finishing); }
  say(ev, opts) { this.g.audio.event(ev, opts); }
  chest(e, out) { return out.set(e.pos.x, e.pos.y + e.alt + e.height * 0.6, e.pos.z); }

  // ------------------------------------------------------------------ perfect dodge
  dashed() {
    this.dashAge = 0;
    this.noise(this.C.noise.dash, 0.3);
    const threat = this.g.enemies.menace(this.g.player.pos, this.C.dodge.window * this.ease);
    if (threat) this.perfect(threat);
  }
  /** A blow went through the dash. */
  dodged(tick, threat) { if (!tick && this.dashAge <= this.C.dodge.window * this.ease) this.perfect(threat); return 'dodge'; }

  /** Dodged at the last instant: the world slows down and the next blow is worth more. */
  perfect(threat) {
    const g = this.g, D = this.C.dodge;
    if (threat) { if (threat.actor) threat.struck = true; else threat.missed = true; } // that blow is over, however long it takes in slow time
    if (this.since < D.every) return;
    this.since = 0;
    this.flow.slowTo(D.slow, D.time, D.out, { tone: 1 });
    g.actor.invuln = Math.max(g.actor.invuln, D.safe);
    g.focus.add(PLAYER.focus.dodge);
    this.counter = D.counter;
    g.vfx.emit('perfectDodge', _v.copy(g.player.pos).setY(g.player.pos.y + 1));
    this.say('perfectDodge'); g.vibrar('dodge');
    g.ui.word('Esquiva perfeita', 'dodge');
    g.dicas.fez('esquivou');
  }
  /** Strength of the hero's next blow. */
  get power() { return this.counter > 0 ? this.C.dodge.power : 1; }
  /** That blow landed. */
  answered(e) {
    this.counter = 0;
    this.g.vfx.emit('counter', this.chest(e, _v));
    this.say('counter');
    this.g.ui.word('Contra-ataque', 'counter');
  }

  // ------------------------------------------------------------------ what a blow does to her: (x, z) is the way it pushes
  push(x, z, P) { if (P && this.g.player.grounded) this.g.player.drive = { x, z, t: 0, T: P.duration, d: Math.abs(P.distance) }; }
  face(yaw) { this.turn = { yaw, t: 0.14 }; }

  /** Loses her balance: with the sword in hand the sword goes aside, without it the body folds. */
  reeled(front, x, z) {
    const g = this.g, name = front ? 'golpeada' : 'golpeadaTras';
    g.endCast(); this.face(front ? Math.atan2(-x, -z) : Math.atan2(x, z));
    if (g.sword?.reel(name)) return this.push(x, z, g.design.weapon.moves[name].lunge);
    g.sword?.cancel();
    if (!g.player.grounded) return;
    const role = front ? 'hurt' : 'hurtBack';
    g.animator.react?.(role); this.push(x, z, g.animator.roles?.[role]?.push);
  }

  /** The guard held the blow, but not its weight. */
  guardBroken(x, z) {
    const g = this.g, M = g.design.weapon.moves.guardaQuebrada;
    g.actor.set('stagger', M?.cancel ?? 0.7);
    this.face(Math.atan2(-x, -z));
    if (g.sword.reel('guardaQuebrada')) this.push(x, z, M.lunge); else g.sword.cancel();
    this.say('guardBreak');
    g.vfx.emit('guardBreak', _v.copy(g.player.pos).setY(g.player.pos.y + 1.1), [-x, 0.4, -z]);
    g.ui.word('Guarda quebrada', 'bad');
  }

  /** Off her feet. A dodge or a jump pressed on the ground gets her up at once. */
  thrown(x, z) {
    const g = this.g, p = g.player, total = g.animator.seconds?.('getup');
    g.sword?.cancel(); g.endCast(); g.plunge = null;
    if (!total) return this.reeled(true, x, z);
    this.fall.total = total; this.fall.start();
    g.actor.set('stagger');
    this.face(Math.atan2(-x, -z));
    g.animator.react('knockdown');
    if (p.grounded) this.push(x, z, g.animator.roles.knockdown.push); else { p.vel.x = x * 5; p.vel.z = z * 5; }
    this.say('playerThrown');
    this.dusted = false;
  }

  /** A blow that does not break her balance still shakes the trunk. */
  flinched(x, z, k) {
    const yaw = this.g.player.yaw, s = Math.sin(yaw), c = Math.cos(yaw);
    this.g.animator.life?.flinch(x * c - z * s, x * s + z * c, k);
  }

  // ------------------------------------------------------------------ the enemy stands open
  opened(e) {
    const g = this.g, at = this.chest(e, _v);
    g.vfx.emit('postureBreak', at, null, 1, { radius: e.radius * 2.4 });
    this.say('postureBreak', { pos: e.pos });
    g.ui.damage(at.x, at.y + e.height * 0.3, at.z, 'postura quebrada', 'broken');
    g.landed(0.1);
    if (g.orbit) g.orbit.shake = Math.max(g.orbit.shake, 0.4);
  }

  /** Who the attack button would finish: open, close and on the same floor. */
  choose() {
    const g = this.g, p = g.player, reach = this.C.finish.range;
    if (!g.sword?.has('arremate') || g.sword.finishing || !p.grounded || p.swimming || p.climbing || p.boating || g.actor.state === 'stagger') return null;
    let best = null, bd = Infinity;
    for (const e of g.enemies.list) {
      if (e.dead || !e.actor.broken || e.alt > 1.5 || Math.abs(e.pos.y - p.pos.y) > 1.6) continue;
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) - e.radius - (e === g.mira.alvo ? 1 : 0);
      if (d < reach && d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /** Metres that can be walked from the hero along (x, z), up to `far`. */
  room(x, z, far) {
    const M = this.g.enemies, p = this.g.player.pos; let y = p.y;
    for (let d = 0.4; d < far + 0.4; d += 0.4) { const h = M.stand(p.x + x * d, p.z + z * d, y); if (h === null) return Math.max(0, d - 0.7); y = h; }
    return far;
  }

  /** Attack button. True when it starts the finishing blow. */
  finish() {
    const g = this.g, e = this.near = this.choose(), p = g.player, C = this.C.finish;
    if (!e) return false;
    const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1, x = dx / d, z = dz / d;
    const way = crossing(d, e.radius, this.room(x, z, d + e.radius + C.past), C);
    if (!g.sword.finish()) return false;
    g.endCast(); g.plunge = null; this.turn = null; p.drive = null; this.counter = 0;
    p.yaw = Math.atan2(x, z);
    e.actor.end = Math.max(e.actor.end, e.actor.t + g.design.weapon.moves.arremate.duration); // it stays open until the blade says otherwise
    e.held = true;
    // the camera takes the side it is already on
    const side = g.orbit && Math.sin(g.orbit.yaw) * -z + Math.cos(g.orbit.yaw) * x < 0 ? -1 : 1;
    this.deed = { e, x, z, way, side, from: p.pos.clone(), stage: -1 };
    this.say('finisher');
    g.dicas.fez('arrematou');
    return true;
  }
  /** The rush through the enemy. */
  cross({ duration }) {
    const D = this.deed, g = this.g, C = this.C.finish, p = g.player;
    if (!D) return;
    p.drive = { x: D.x, z: D.z, t: 0, T: duration, d: D.way.distance };
    this.flow.slowTo(C.slow, C.time, C.out, { all: true, tone: 0.75 });
    const swing = g.design.weapon.moves.arremate.swing;
    if (swing) g.vfx.emit(swing, _v.copy(p.pos).setY(p.pos.y + 1), [D.x, 0, D.z]);
    this.say('finisherCut');
    this.streak = 0.3;
  }
  /** The wound opens. */
  wound() {
    const D = this.deed, g = this.g, e = D?.e;
    if (!e || e.dead || !g.enemies.list.includes(e)) return;
    const M = g.design.weapon.moves.arremate, share = PLAYER.finishShare[e.def.boss ? 1 : 0];
    const at = this.chest(e, _v).clone();
    const way = D.way.through ? -0.25 : 1; // she stands behind it: it falls back the way she came from, not over her
    if (!g.damage(e, { damage: Math.max(g.attackPower * PLAYER.moveDamage.arremate, e.maxHp * share), finish: true, heavy: true, poise: 0, knock: M.knock * Math.abs(way), kind: M.kind, reach: 9, dx: D.x * Math.sign(way), dz: D.z * Math.sign(way) })) return;
    e.held = false;
    _d[0] = D.x; _d[1] = 0.5; _d[2] = D.z;
    g.vfx.emit(M.burst, at, _d, 1, { radius: Math.max(1.6, e.radius * 2.4) });
    this.say('finisherHit'); g.vibrar('finish');
    g.focus.add(PLAYER.focus.finish);
    g.landed(M.hitStop);
    if (g.orbit) g.orbit.shake = Math.max(g.orbit.shake, M.shake ?? 0.6);
  }
  updateFinish() {
    const D = this.deed, g = this.g, S = g.sword;
    if (!D) return;
    const m = g.design.weapon.moves.arremate, out = !S.finishing || S.t > m.cancel - 0.12;
    if (out) {
      if (g.orbit && this.views.includes(g.orbit.shot)) g.orbit.shot = null;
      if (!S.finishing) { D.e.held = false; this.deed = null; }
      return;
    }
    const stage = D.way.through && S.t > m.lunge.t + m.lunge.duration + 0.03 ? 1 : 0;
    if (stage === D.stage || !g.orbit) return;
    D.stage = stage;
    const V = finishView(stage ? 'pose' : 'rush', D, D.e, this.C.view, this.views[stage], g.camera?.aspect);
    g.orbit.clear(V, 1.2);
    g.orbit.shot = V;
    if (stage) g.orbit.yaw = Math.atan2(V.pos[0] - V.look[0], V.pos[2] - V.look[2]); // the player's camera takes over from where this one stands, the enemy still in view
  }

  // ------------------------------------------------------------------ frame
  /** Someone fell: the last one of a fight, or a boss, falls slowly. */
  fell(e) {
    const E = this.C.end, last = !this.g.enemies.list.some((o) => o !== e && !o.dead && o.engaged && o.pos.distanceToSquared(this.g.player.pos) < 625);
    if (e.boss || e.ink) this.flow.slowTo(E.slow, E.bossTime, E.out, { all: true, tone: 0.6 });
    else if (last && this.g.combatT > 0 && !e.noloot) this.flow.slowTo(E.slow + 0.12, E.time, E.out, { all: true, tone: 0.25 });
  }

  noise(m, t) { if (m >= this.loud || this.loudT <= 0) { this.loud = m; this.loudT = t; } }
  /** Metres at which her steps are heard now. */
  hearing(dt) {
    const p = this.g.player, N = this.C.noise;
    this.loudT -= dt;
    const v = p.speed, now = p.swimming ? (v > 0.3 ? N.swim : 0) : !p.grounded ? 0 : p.sprinting && v > 4 ? N.sprint : v > 2.4 ? N.run : v > 0.3 ? N.walk : N.still;
    if (CUTS.test(this.g.sword?.state)) this.noise(N.attack, 0.2);
    return this.loudT > 0 ? Math.max(now, this.loud) : now;
  }

  /** dt: real seconds; own: seconds of the hero's clock. */
  update(dt, own, active) {
    const g = this.g, p = g.player, A = g.actor, F = this.fall;
    this.since += dt; this.dashAge += own; this.counter = Math.max(0, this.counter - dt); this.pain -= dt; this.streak = (this.streak || 0) - dt;
    if (g.dead > 0) { F.stop(); this.turn = null; }
    if (F.on) {
      A.invuln = Math.max(A.invuln, 0.1);
      if (!this.dusted && F.phase === 'down' && F.t > F.C.down * 0.55) { this.dusted = true; g.vfx.emit('bodyFall', _v.copy(p.pos)); this.say('playerLands'); if (g.orbit) g.orbit.shake = Math.max(g.orbit.shake, 0.35); }
      const ev = F.update(own, active && (g.input.tapped('sprint') || g.input.tapped('jump')));
      if (ev === 'up') { g.animator.react('getup', F.speed); this.say('playerUp'); }
      else if (ev === 'end') { A.set('idle'); A.invuln = F.C.safe; g.animator.react(null); }
    }
    if (this.turn) { p.yaw = dampAngle(p.yaw, this.turn.yaw, 26, own); if ((this.turn.t -= own) <= 0) this.turn = null; }
    p.stunned = A.state === 'stagger';
    this.updateFinish();
    this.near = active ? this.choose() : null;
    g.enemies.hero.noise = this.hearing(own);
    this.expression();
  }

  /** What her face shows (hero.json → model.moods). */
  expression() {
    const g = this.g, L = g.animator.life, S = g.sword;
    if (!L) return;
    L.mood = g.dead > 0 ? 'out' : this.pain > 0 ? 'hurt' : this.fall.on ? 'down'
      : CUTS.test(S?.state) ? 'strike' : S?.guarding || S?.state === 'charge' ? 'brace'
      : g.combatT > 4 ? 'fight' : g.modal && g.npcs.speaker ? 'smile' : L.effort > 0.55 ? 'tired' : g.hp < g.maxHp * 0.3 ? 'weary' : g.combatT > 0 ? 'awake' : 'calm';
  }
}
