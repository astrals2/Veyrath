/**
 * The ink on a body that swallowed a name (SCHEMA §48): how much of it covers the body, how it comes out of its pool, and the
 * powers it lends to any enemy. Numbers in design/game/borrados.json; e = Fighter, e.M = EnemyManager.
 *   respingo  blots open under the feet of the hero
 *   eco       the blow just given is given once more, where it was
 *   mergulho  after some blows it sinks, and comes up behind the hero
 */
import * as THREE from 'three';
import { opt } from '../util/opt.js';
import { inShape } from './moves.js';

export const PODERES = ['respingo', 'eco', 'mergulho'];
const BIRTH = 0.9;       // s to come out of the pool for the first time
const LET_GO = 0.45;     // share of the death during which the ink leaves the body
const between = ([a, b]) => a + Math.random() * (b - a);
const _v = new THREE.Vector3();

export class Tinta {
  constructor(e, b, C = {}) {
    this.e = e; this.b = b; this.C = C;
    this.has = new Set((b.poderes || []).filter((p) => C[p]));
    this.cover = 1;                       // 1 whole; 0 the body is itself again
    this.sunk = 0;                        // 0 standing; 1 under the pool
    this.dive = null;                     // { t, birth | out }
    this.hits = 0; this.rest = 0;         // blows taken since the last dive, seconds until it may sink again
    this.blotT = this.has.has('respingo') ? between(C.respingo.cada) * 0.6 : Infinity; this.left = 0; this.nextT = 0;
    this.echoes = [];
    this.freed = false;
  }
  /** Under the ink: nothing touches it, nothing aims at it. */
  get away() { return !!this.dive; }

  /** Comes out of the pool where it was waiting. */
  rise() { this.sunk = 1; this.dive = { t: 0, birth: true }; this.splash(1); }

  splash(k = 1) {
    const e = this.e, M = e.M, r = e.radius * 1.6 + 0.6;
    if (this.C.poca) M.fx.play(this.C.poca.efeito, { pos: _v.copy(e.pos), radius: r, life: 1.3 });
    M.vfx?.emit('inkBirth', _v.copy(e.pos).setY(e.pos.y + 0.1), null, k, { radius: r });
  }

  // ------------------------------------------------------------------ frame
  /** Returns true while the body is under the ink: the fighter does nothing else. */
  update(dt, hero) {
    const e = this.e, A = e.actor;
    if (A.dead) { this.letGo(); return false; }
    this.updateEchoes(dt, hero);
    this.rest -= dt;
    if (this.dive) { this.sink(dt, hero); return !!this.dive; }
    if (!e.engaged || !hero.alive) return false;
    if (this.wants && !A.busy) { this.goUnder(); return true; }
    if (this.has.has('respingo') && A.state !== 'stagger') this.updateBlots(dt, hero);
    return false;
  }

  updateBlots(dt, hero) {
    const R = this.C.respingo;
    if (this.left > 0) { if ((this.nextT -= dt) <= 0) { this.left--; this.nextT = R.passo; this.blot(hero); } }
    else if ((this.blotT -= dt) <= 0 && this.e.dist < 16) { this.blotT = between(R.cada); this.left = opt(this.b.respingos, R.quantos); this.nextT = 0; this.e.M.say('tintaChama', this.e); }
  }
  blot(hero) {
    const R = this.C.respingo, e = this.e, H = hero.pos, damage = R.dano * e.def.damage * opt(e.small?.damage, 1);
    e.M.strikeAt({
      pos: new THREE.Vector3(H.x, e.M.ground(H.x, H.z, H.y), H.z), delay: R.atraso, radius: R.raio, damage, warn: this.C.aviso, burst: R.estouro, sound: R.som, shake: 0.2, zone: R.zona,
      source: e, move: { name: 'respingo', damage, poise: R.postura },
    });
  }

  // ------------------------------------------------------------------ eco
  /** The move that has just ended will be given again, from where the body stands now. */
  echo(m) {
    if (!this.has.has('eco') || m.tick || m.stream || m.name === 'respingo') return;
    const e = this.e, E = this.C.eco, s = m.hit;
    if (m.projectile) { this.echoes.push({ t: E.atraso, m, shot: true }); return; }
    if (!s || s.shape === 'wave') return;
    const yaw = e.yaw, k = s.shape === 'sphere' ? opt(s.ahead, 0) : 0, pos = new THREE.Vector3(e.pos.x + Math.sin(yaw) * k, e.pos.y, e.pos.z + Math.cos(yaw) * k);
    const size = s.shape === 'cone' ? { radius: s.range, angle: s.angle } : s.shape === 'line' ? { length: s.length, width: s.width } : { radius: s.radius };
    this.echoes.push({
      t: E.atraso, T: E.atraso, m, yaw, pos, from: e.pos.clone(), size,
      h: e.M.fx.play(this.C.aviso || e.M.look.warn || 'avisoInimigo', { pos: _v.copy(pos).setY(pos.y + 0.3), yaw, hold: true, fill: 0, ...size }),
    });
  }
  updateEchoes(dt, hero) {
    const e = this.e, M = e.M, E = this.C.eco;
    for (let i = this.echoes.length - 1; i >= 0; i--) {
      const q = this.echoes[i];
      q.t -= dt;
      if (q.h?.busy) q.h.mat.uniforms.uFill.value = Math.min(1, 1 - q.t / q.T);
      if (q.t > 0) continue;
      this.echoes.splice(i, 1);
      if (q.shot) { if (!e.actor.busy) { M.shoot(e, q.m); M.say(E.som, e); } continue; }
      M.fx.stop(q.h, 0.1);
      const at = _v.copy(q.from).setY(q.from.y + e.height * 0.5), s = q.m.hit;
      if (s.shape === 'cone') M.fx.play(E.corte, { pos: at, yaw: q.yaw, radius: s.range, angle: s.angle, still: true });
      else M.vfx?.emit(E.estouro, _v.copy(q.pos).setY(q.pos.y + 0.1), null, 1, { radius: q.size.radius || s.length / 2 });
      M.say(E.som, e);
      const lift = hero.pos.y - q.from.y;
      if (hero.alive && lift > -2.5 && inShape(s, q.from.x, q.from.z, q.yaw, hero.pos.x, hero.pos.z, 0.35, Math.max(0, lift))) M.onHurtPlayer?.(q.m.damage * E.dano * opt(e.small?.damage, 1), q.from, null, { ...q.m, launch: false });
    }
  }

  // ------------------------------------------------------------------ mergulho
  /** r: the Actor's answer to a blow. */
  struck(r) {
    if (!this.has.has('mergulho') || r.blocked || r.killed) return;
    if (r.broken) { this.hits = 0; this.wants = false; return; } // open: this is the hero's moment
    if (++this.hits >= this.C.mergulho.golpes && this.rest <= 0) this.wants = true;
  }
  goUnder() {
    const e = this.e;
    this.wants = false; this.hits = 0; this.rest = this.C.mergulho.espera;
    e.drop(); e.actor.set('guard'); e.knock.set(0, 0, 0); e.play('idle');
    this.dive = { t: 0, out: false };
    this.splash(0.8);
    e.M.say('tintaMergulha', e);
  }
  sink(dt, hero) {
    const d = this.dive, e = this.e, D = this.C.mergulho;
    e.actor.flash = 0;
    d.t += dt;
    if (d.birth) {
      const u = Math.min(1, d.t / BIRTH);
      this.sunk = (1 - u) ** 3;
      if (u >= 1) this.dive = null;
      return;
    }
    if (d.t < D.desce) { this.sunk = (d.t / D.desce) ** 2; return; }
    if (d.t < D.desce + D.some) {
      this.sunk = 1;
      // half way under it chooses where to come up, and the pool shows the place before the body does
      if (!d.out && d.t >= D.desce + D.some * 0.3) { d.out = true; this.surface(hero); this.splash(1); e.M.say('tintaMergulha', e); }
      return;
    }
    const u = Math.min(1, (d.t - D.desce - D.some) / D.sobe);
    this.sunk = (1 - u) ** 2;
    if (u >= 1) { this.dive = null; e.actor.set('aggro'); e.brain.rest = 0.05; }
  }
  /** Behind the hero; whoever fights from afar comes up at its own distance. */
  surface(hero) {
    const e = this.e, M = e.M, D = this.C.mergulho, keep = e.ai.keep, r = keep ? keep[0] + 1.5 : D.atras + e.radius, back = opt(hero.yaw, 0) + Math.PI;
    const y = M.ground(hero.pos.x, hero.pos.z, hero.pos.y);
    for (const a of keep ? [1.3, -1.3, 2.1, -2.1, 0.4, -0.4, 2.8] : [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.4, -2.4]) {
      const x = hero.pos.x + Math.sin(back + a) * r, z = hero.pos.z + Math.cos(back + a) * r;
      if (Math.hypot(x - e.home.x, z - e.home.z) > opt(e.ai.leash, 40) - 4) continue;
      const h = M.stand ? M.stand(x, z, y, e.radius > 0.6 ? e.radius : 0) : y;
      if (h !== null) { e.pos.set(x, h, z); break; }
    }
    e.yaw = Math.atan2(hero.pos.x - e.pos.x, hero.pos.z - e.pos.z); e.alt = 0; e.rise = 0;
  }

  // ------------------------------------------------------------------ the end
  /** The ink runs off a dying body, and the name comes back when the last drop is gone. */
  letGo() {
    const e = this.e;
    if (this.echoes.length) this.clear();
    this.cover = Math.max(0, 1 - e.actor.t / (opt(e.deathT, 1.5) * LET_GO));
    if (this.cover > 0 || this.freed) return;
    this.freed = true;
    e.M.vfx?.emit('nomeVolta', e.bone(e.ai.chest || 'Peito', _v)); e.M.say('nomeVolta', e);
    e.M.onName?.(this.b, e);
  }
  clear() { for (const q of this.echoes) if (q.h) this.e.M.fx.stop(q.h, 0.1); this.echoes.length = 0; }
}
