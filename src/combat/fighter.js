/**
 * An enemy in the world: an Actor (life, poise, move clock) with a body, animations, a Brain and steering.
 * Everything it can do is data: `moves`, `ai`, `parts` and `phases` of design/game/enemies.json (SCHEMA §35).
 * M = EnemyManager: world queries, effects, sounds, projectiles and areas, the hero, turns.
 */
import { Inercia } from '../character/inercia.js';
import { Footing } from '../character/footing.js';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { opt } from '../util/opt.js';
import { Actor, FLASH } from './actor.js';
import { Brain } from './brain.js';
import { inShape, reachOf, angleTo } from './moves.js';
import { separate, around } from './steer.js';
import { Senses } from './senses.js';
import { threatens } from './duel.js';
import { Skin } from './skin.js';
import { contorno, prepara, solta, traco } from '../render/contorno.js';
import { globalUniforms } from '../render/materials.js';
import { Tinta } from './tinta.js';

const RAD = Math.PI / 180;
/** Share of an attack clip that belongs to telegraph and active; the clips in design/blender are baked this way. */
export const CLIP = [0.45, 0.65];
const LIGHT_KNOCK = 9;           // from this speed on a common enemy leaves the ground
const BIRTH = 0.8;               // s a body takes to appear out of the ink
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _p = new THREE.Vector3(), _dir = [0, 0, 0];

/** How rough the ink line of a kind may be, in units of its model: the bigger the body, the rougher (SCHEMA §52). */
const roughness = (D) => Math.max(1, opt(D.height, 1.7) / 1.7) / opt(D.scale, 1);
/** Work done once per kind while the game loads. */
export const prepareBody = (gltf, D, look) => prepara(gltf.scene, traco(look.line, D.look?.line), { error: roughness(D) });

export class Fighter {
  /** small: { scale, hp, poise, damage, breakTime } multiplies the stats of the catalog; with `tinta` it is one of those that swallowed a name (SCHEMA §48). */
  constructor(M, def, design, gltf, moves, x, y, z, camp, small) {
    this.M = M; this.def = def; this.camp = camp; this.small = small;
    this.ink = small?.tinta ? new Tinta(this, small.tinta, M.tinta) : null;
    const D = design, k = small?.scale ?? 1;
    this.D = D; this.ai = D.ai || {}; this.moves = moves;
    this.height = opt(D.height, def.height) * k; this.radius = opt(D.radius, def.radius) * k;
    this.actor = new Actor({ hp: Math.round(def.hp * (small?.hp ?? 1)), poise: def.poise * (small?.poise ?? 1), armor: def.armor, parts: D.parts, phases: D.phases, boss: def.boss, staggerTime: this.ai.staggerTime, breakTime: small?.breakTime ?? this.ai.breakTime, exposed: M.look.exposed });
    this.senses = new Senses({ ...M.look.senses, ...this.ai.senses }); this.sightT = Math.random() * 0.2; this.clear = false; this.wonder = 0;
    this.born = 0; this.bornT = 0;                      // 1 = still ink, 0 = whole
    this.brain = new Brain(moves, this.ai);
    this.pos = new THREE.Vector3(x, y, z); this.home = this.pos.clone();
    this.yaw = Math.random() * 6.28;
    this.alt = 0; this.rise = 0;                        // height above the floor, vertical speed when thrown
    this.knock = new THREE.Vector3();
    this.idleT = Math.random() * 3; this.wander = false;
    this.pace = 1; this.side = Math.random() < 0.5 ? 1 : -1; this.sideT = 0; this.probeT = Math.random() * 0.2; this.detour = 0;
    this.buff = 0; this.hot = 0; this.gone = 0; this.fled = !!this.ink; this.evadeT = 2; this.revived = !!small; this.slotYaw = null;
    this.flight = this.ai.flight ? { t: opt(this.ai.flight.ground, 10) * 0.5, up: false, k: 0 } : null;
    this.struck = false; this.ticked = 0; this.marks = [];
    this.land = new THREE.Vector3(); this.from = new THREE.Vector3(); this.leap = null;
    this.buildBody(gltf, k);
    this.play('idle');
    this.sync(0);
  }

  // what the rest of the game reads
  get state() { return this.actor.state; }
  get hp() { return this.actor.hp; }
  get maxHp() { return this.actor.maxHp; }
  get dead() { return this.actor.dead; }
  get engaged() { return this.actor.engaged; }
  get boss() { return !!(this.def.boss || this.camp?.boss); }
  get tough() { return this.def.boss || this.ai.heavy || !!this.ink; }
  /** Under the ink: cannot be touched, seen or aimed at. */
  get away() { return !!this.ink?.away; }
  /** Out of the fight and knowing nothing: a blow now is a surprise. */
  get unaware() { return !this.engaged && !this.dead && !this.boss && !this.ink && this.senses.level < 0.85; }
  /** Comes out of the ink instead of being there (pieces of a slime, those without a name). */
  appear() { this.born = 1; this.bornT = 0; }

  buildBody(gltf, k) {
    this.object = new THREE.Group();
    const D = this.D;
    if (gltf) {
      const m = (this.model = cloneSkinned(gltf.scene));
      m.scale.setScalar(opt(D.scale, 1) * k);
      m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = !o.isSkinnedMesh; } });
      this.object.add(m);
      this.skin = new Skin(m, { ...this.M.look, ...D.look, ...(this.ink ? this.M.tinta.visual : null) });
      this.shell = contorno(m, traco(this.M.look.line, D.look?.line), { luz: globalUniforms.uLuz, some: this.skin.some, error: roughness(D) });
      this.bones = {};
      m.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
      if (gltf.animations?.length) {
        this.mixer = new THREE.AnimationMixer(m);
        this.actions = {};
        for (const [role, name] of Object.entries(D.animations || {})) {
          const clip = THREE.AnimationClip.findByName(gltf.animations, name);
          if (clip) this.actions[role] = this.mixer.clipAction(clip);
          else console.warn(`[design] inimigo ${this.def.id}: clipe "${name}" não existe`);
        }
        for (const mv of Object.values(this.moves)) {
          const clip = mv.clip && THREE.AnimationClip.findByName(gltf.animations, mv.clip);
          if (clip) this.actions[`move:${mv.name}`] = this.mixer.clipAction(clip);
        }
        const bones = Object.values(this.bones), tracks = (what) => { const has = new Set(gltf.animations.flatMap((c) => c.tracks.filter((t) => t.name.endsWith(what)).map((t) => t.name.slice(0, -what.length)))); return bones.filter((b) => has.has(b.name)); };
        this.soft = new Inercia(bones, this.bones.Root || bones[0], tracks('.scale'), tracks('.position'));
        this.chest = this.bones[opt(this.ai.chest, 'Peito')] || null;
      }
      this.footing = new Footing(this.object, (n) => this.bones[n], this.height, this.radius, D.stand);
    } else {
      this.body = this.M.placeholder(this);
      this.object.add(this.body);
    }
  }

  dispose() { this.clearMarks(); this.ink?.clear(); this.M.fx.stop(this.auraFx); this.mixer?.stopAllAction(); this.skin?.dispose(); solta(this.shell); }

  // ------------------------------------------------------------------ animation
  play(role, { once = false, fade = 0.15, scale = 1, restart = once } = {}) {
    if (!this.actions) return null;
    const a = this.actions[role] || this.actions[{ fly: 'move', glide: 'fly', stagger: 'hit', getup: 'idle', rest: 'idle', hitBack: 'hit', hitLeft: 'hit', hitRight: 'hit', deathBack: 'death', knockdown: 'death', takeoff: 'fly', land: 'idle', roar: 'attack' }[role] || 'idle'];
    if (!a) return null;
    if (a === this.anim && !restart) { a.timeScale = scale; return a; }
    // the new clip starts at once and the old pose fades into it (SCHEMA §46): two clips never blend
    const rest = this.actions.rest, lying = rest && this.ai.rise && this.anim !== a && (this.anim === rest || a === rest);
    if (this.anim !== a) this.anim?.stop();
    this.soft?.pede(lying ? this.ai.rise : fade * opt(this.M.look.inertia, 1.9)); // who rests lying down takes its time to get up
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    a.clampWhenFinished = once;
    a.timeScale = scale;
    a.setEffectiveWeight(1);
    a.play();
    this.anim = a;
    return a;
  }
  /** A one-shot stretched to `seconds`. */
  shot(role, seconds, fade = 0.08) { const a = this.play(role, { once: true, fade }); if (a) a.timeScale = a.getClip().duration / Math.max(0.05, seconds); return a; }
  /** The clip of a move: [0, .45] telegraph, [.45, .65] active, [.65, 1] recover, each stretched to its own time. */
  segment(i, seconds) {
    const a = this.anim;
    if (!a) return;
    const T = a.getClip().duration, cut = [0, ...CLIP, 1];
    a.time = cut[i] * T;
    a.timeScale = ((cut[i + 1] - cut[i]) * T) / Math.max(0.03, seconds);
  }

  /** World position of a bone (or of the chest). */
  bone(name, out = new THREE.Vector3()) {
    const b = name && this.bones?.[name];
    if (b) return b.getWorldPosition(out);
    return out.copy(this.pos).setY(this.pos.y + this.alt + this.height * 0.6);
  }
  /** Point `ahead` metres in front, on the floor. */
  ahead(d, out = new THREE.Vector3()) { return out.set(this.pos.x + Math.sin(this.yaw) * d, this.pos.y + this.alt, this.pos.z + Math.cos(this.yaw) * d); }

  // ------------------------------------------------------------------ moves
  begin(m) {
    const A = this.actor, M = this.M;
    A.tempo = this.tempo();
    A.start(m);
    this.struck = false; this.ticked = 0; this.leap = null;
    this.clearMarks();
    const a = this.play(this.actions?.[`move:${m.name}`] ? `move:${m.name}` : 'attack', { once: true, fade: m.chained ? 0.05 : 0.12 });
    if (a) this.segment(0, A.end);
    this.aim(m);
    this.warn(m, A.end);
    M.say(m.voice || 'enemyWindup', this);
    if (m.launch) this.threaten(m);
    if (m.charge) this.marks.push({ h: M.fx.play(m.charge, { pos: this.bone(m.bone, _v), hold: true, still: true, radius: m.chargeRadius }), bone: m.bone || true });
    for (const [a1, b1] of m.arcs || []) this.marks.push({ h: M.fx.play(m.arcFx || 'raioLaranja', { pos: this.bone(a1, _v), to: this.bone(b1, _w), hold: true }), bolt: [a1, b1] });
  }

  /** A guard does not hold this one: a red star in front of the head says so. */
  threaten(m) {
    const M = this.M, at = this.bone(m.bone || this.ai.glint, _v), a = Math.atan2(M.hero.pos.x - at.x, M.hero.pos.z - at.z), k = this.radius * 0.6;
    at.x += Math.sin(a) * k; at.z += Math.cos(a) * k;
    M.say('enemyDanger', this); M.vfx?.emit('enemyDanger', at);
  }

  tempo() {
    const p = this.D.phases?.[this.actor.phase];
    return opt(p?.tempo, 1) * (this.buff > 0 ? opt(this.M.look.buffTempo, 1.2) : 1);
  }

  /** Where a leap will land (locked when the telegraph starts, so the mark on the ground tells the truth). */
  aim(m) {
    const L = m.lunge, P = this.M.hero.pos;
    if (!L) return;
    const dx = P.x - this.pos.x, dz = P.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
    const go = L.aim ? Math.min(Math.abs(L.distance), Math.max(0.5, d - opt(L.short, 0))) : L.distance;
    this.land.set(this.pos.x + (dx / d) * go, 0, this.pos.z + (dz / d) * go);
  }

  warn(m, seconds) {
    const s = m.hit, M = this.M, name = m.warn || M.look.warn || 'avisoInimigo', yaw = this.yaw;
    if (m.markTarget) { // where the stone will fall
      this.target = (this.target || new THREE.Vector3()).copy(M.hero.pos);
      this.marks.push({ h: M.fx.play(M.look.warn || name, { pos: _p.copy(this.target).setY(this.target.y + 0.3), radius: m.markTarget, hold: true, fill: 0 }), fill: seconds, follow: true });
    }
    if (m.warn === false) return;
    if (m.warnLine) { // line of fire; a fan shows one line per arrow
      const [n, step] = m.warnFan || [1, 0];
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * step * RAD;
        this.marks.push({ h: M.fx.play(name, { pos: _p.copy(this.pos).setY(this.pos.y + 0.3), yaw: yaw + off, length: m.warnLine[0], width: m.warnLine[1], hold: true, fill: 0 }), fill: seconds, turn: true, off });
      }
      return;
    }
    if (!s) return;
    const at = m.lunge?.aim ? _p.copy(this.land).setY(this.pos.y + 1) : _p.copy(this.pos).setY(this.pos.y + 0.3);
    const o = { pos: at, yaw, hold: true, fill: 0 };
    if (s.shape === 'cone') Object.assign(o, { radius: s.range + (m.stream ? 0 : opt(m.lunge?.distance, 0)), angle: s.angle });
    else if (s.shape === 'line') Object.assign(o, { length: Math.max(s.length + opt(m.lunge?.distance, 0), opt(m.warnLength, 0)), width: s.width });
    else { o.radius = s.radius; if (s.ahead && !m.lunge?.aim) { at.x += Math.sin(yaw) * s.ahead; at.z += Math.cos(yaw) * s.ahead; } }
    this.marks.push({ h: M.fx.play(name, o), fill: seconds, turn: s.shape === 'cone' || s.shape === 'line' });
  }

  clearMarks(t = 0.12) { for (const k of this.marks) this.M.fx.stop(k.h, t); this.marks.length = 0; }

  updateMarks() {
    const u = this.state === 'windup' ? Math.min(1, this.actor.t / this.actor.end) : 1;
    for (const k of this.marks) {
      if (!k.h?.busy) continue;
      if (k.fill) { k.h.mat.uniforms.uFill.value = u; if (k.turn) this.M.fx.aim(k.h, this.yaw + (k.off || 0)); }
      if (k.follow && this.state === 'windup' && u < opt(this.actor.move.lock, 0.72) && k.h.pos.distanceToSquared(this.M.hero.pos) > 0.02) { this.target.copy(this.M.hero.pos); k.h.pos.copy(this.target); k.h.turn = 1; }
      if (k.bone) { this.bone(k.bone === true ? null : k.bone, k.h.pos); k.h.dir.set(Math.sin(this.yaw), opt(k.tilt, 0), Math.cos(this.yaw)).normalize(); }
      if (k.bolt) { this.bone(k.bolt[0], k.h.mat.uniforms.uA.value); this.bone(k.bolt[1], k.h.mat.uniforms.uB.value); }
    }
  }

  onActive(m) {
    const M = this.M;
    this.clearMarks(m.hit?.shape === 'wave' ? 0.3 : 0.12);
    this.segment(1, this.actor.end);
    M.say(m.sound || 'enemySwing', this);
    if (m.lunge) {
      if (!m.lunge.aim) this.land.set(this.pos.x + Math.sin(this.yaw) * m.lunge.distance, 0, this.pos.z + Math.cos(this.yaw) * m.lunge.distance);
      this.from.copy(this.pos); this.leap = m.lunge; this.leapK = 0; this.leapAlt = this.alt;
    }
    if (m.stream) this.marks.push({ h: M.fx.play(m.stream, { pos: this.bone(m.bone, _v), hold: true, yaw: this.yaw }), bone: m.bone || true, tilt: opt(m.tilt, 0) });
    if (m.swing) M.fx.play(m.swing, { pos: _v.copy(this.pos).setY(this.pos.y + this.alt + this.height * opt(m.swingAt, 0.5)), yaw: this.yaw, radius: reachOf(m.hit), angle: m.hit?.angle, roll: m.roll, still: true });
    if (m.projectile) M.shoot(this, m);
    if (m.rain) M.rain(this, m);
    if (m.shout) M.shout(this, m);
    if (m.burst && !m.lands) this.burst(m);
  }

  burst(m) {
    const at = this.ahead(opt(m.burstAt, m.hit?.ahead ?? 0), _v).setY(this.pos.y + 0.1);
    _dir[0] = Math.sin(this.yaw); _dir[1] = 0.4; _dir[2] = Math.cos(this.yaw);
    this.M.vfx?.emit(m.burst, at, _dir, 1, { radius: m.hit ? m.hit.radius ?? reachOf(m.hit) : undefined });
    if (m.shake) this.M.shake(m.shake, this.pos);
    if (m.zone) this.M.addZone(m.zone, at, this);
  }

  /** Damage of the current move, once per use (or every `tick` seconds). */
  strike(m, dt, u) {
    const s = m.hit, P = this.M.hero;
    if (!s) return;
    if (m.tick) { this.ticked -= dt; if (this.ticked > 0) return; } else if (this.struck) return;
    const lift = P.pos.y - this.pos.y;
    if (lift < -2.5 || !inShape(s, this.pos.x, this.pos.z, this.yaw, P.pos.x, P.pos.z, 0.35, Math.max(0, lift), u)) return;
    if (m.tick) this.ticked = m.tick; else this.struck = true;
    this.M.onHurtPlayer?.(m.tick ? m.damage * m.tick : m.damage * (this.buff > 0 ? 1.25 : 1) * (this.small?.damage ?? 1), this.pos, this, m);
  }

  onRecover(m) {
    this.segment(2, this.actor.end);
    this.ink?.echo(m);
    this.clearMarks(m.stream ? 0.25 : 0.1);
    if (m.lands) { this.strike(m, 0, 1); this.burst(m); this.M.say(m.landSound || 'enemySlam', this); }
    this.leap = null;
  }

  onEnd(m, state) {
    if (this.opened) { this.opened = false; this.brain.rest = Math.max(this.brain.rest, 0.5); this.M.onRecovered?.(this); }
    const next = m?.next && state === 'recover' && this.moves[m.next];
    if (next && this.dist < next.range[1] + 1.5) { next.chained = true; this.begin(next); return; }
    this.M.turns.release(this);
    const [a, b] = this.ai.rest || [0.5, 1.2];
    if (state === 'recover') this.brain.rest = (a + Math.random() * (b - a)) * opt(this.D.phases?.[this.actor.phase]?.rest, 1);
  }

  /** Would the blow it is preparing (or giving) reach `pos` within `t` seconds? */
  menace(pos, t) {
    const A = this.actor, m = A.move;
    if (!m || this.struck || (A.state !== 'windup' && A.state !== 'active')) return false;
    const up = A.state === 'windup', left = up ? A.end - A.t : 0;
    if (left > t) return false;
    let land = null;
    if (m.lunge) land = !up || m.lunge.aim ? this.land : _w.set(this.pos.x + Math.sin(this.yaw) * m.lunge.distance, 0, this.pos.z + Math.cos(this.yaw) * m.lunge.distance);
    return threatens(m, left, up ? 0 : A.t, up || !land ? this.pos : this.from, land, this.yaw, pos.x, pos.z, t, Math.max(0, pos.y - this.pos.y));
  }

  // ------------------------------------------------------------------ being hit
  /** hit: { damage, poise, heavy, dx, dz, knock, tick } (dx, dz: way the blow pushes). Returns the Actor's answer. */
  hurt(hit) {
    const A = this.actor, was = A.state;
    if ((was === 'knockdown' && this.downed) || this.away) return null; // lying bones wait for their moment
    const angle = Math.abs(angleTo(this.yaw, Math.atan2(-hit.dx, -hit.dz))) / RAD;
    const secret = !hit.tick && this.unaware, K = this.M.look.surprise;
    const r = A.hurt(secret ? { ...hit, angle, damage: hit.damage * opt(K?.damage, 2), poise: (hit.poise ?? 10) * opt(K?.poise, 2) } : { ...hit, angle });
    if (!r) return null;
    r.surprise = secret && !r.blocked;
    if (secret && !r.killed) this.alert();
    this.wakeUp();
    if (r.blocked) { this.knock.set(hit.dx * 1.5, 0, hit.dz * 1.5); this.shot('block', 0.25); return r; }
    const from = angleTo(this.yaw, Math.atan2(-hit.dx, -hit.dz)); // where the blow comes from: > 0 is its left side
    this.from180 = Math.abs(from) > 1.75;
    if (!hit.tick) this.jolt(hit);
    const push = hit.tick ? 0 : hit.knock * (this.def.boss ? 0.08 : this.ai.heavy ? 0.04 : this.ink ? 0.35 : 1);
    if (push) this.knock.set(hit.dx * push, 0, hit.dz * push);
    if (r.broke) this.breakPart(r.broke);
    this.ink?.struck(r);
    if (r.phase !== null) this.onPhase(r.phase);
    if (r.killed) { this.die(hit, was === 'knockdown' || (was === 'getup' && this.anim?.time < this.anim?.getClip().duration * 0.55)); return r; }
    const interrupted = r.staggered || !['windup', 'active'].includes(was);
    if (r.staggered) { this.drop(); this.shot('stagger', A.end); this.M.say(this.ai.staggerSound || 'enemyStagger', this); this.opened = r.broken; }
    if (!this.tough && !hit.tick && hit.knock >= LIGHT_KNOCK && !this.flight) { // thrown off its feet
      this.drop(); this.rise = 2.2 + hit.knock * 0.16; A.set('knockdown', 0.9); this.shot('knockdown', 0.5); this.M.say('enemyKnockdown', this);
    } else if (interrupted && !r.staggered && !this.tough && !hit.tick && was !== 'flee') { this.drop(); A.set('hurt', 0.24); this.shot(this.from180 ? 'hitBack' : Math.abs(from) < 0.87 ? 'hit' : from > 0 ? 'hitLeft' : 'hitRight', 0.24, 0.04); if (this.ai.hurtSound) this.M.say(this.ai.hurtSound, this); }
    if (this.ai.callOnHit && !this.called) { this.called = true; this.calls = true; }
    return r;
  }

  /** Every blow shakes the chest away from it, even when the body is too heavy to flinch or in the middle of a move. */
  jolt(hit) {
    const J = this.M.look.jolt;
    if (!J || !this.chest) return;
    const yaw = Math.atan2(hit.dx, hit.dz) - this.yaw, k = (this.tough ? opt(J.heavy, 5) : opt(J.light, 9)) * (hit.heavy ? 1.6 : 1) * RAD;
    this.joltX = Math.cos(yaw) * k; this.joltZ = -Math.sin(yaw) * k; this.joltT = 0;
  }

  /** Lets go of an interrupted move. */
  drop() { this.clearMarks(0.08); this.leap = null; this.M.turns.release(this); if (!this.flight) this.alt = Math.max(0, this.alt); }

  breakPart(part) {
    const b = part.bone && this.bones?.[part.bone];
    if (b) { this.hidden = [...(this.hidden || []), b]; this.M.vfx?.emit(part.burst || 'shieldBreak', b.getWorldPosition(_v)); }
    this.M.say(part.sound || 'shieldBreak', this);
    if (part.retreat) { this.retreat = part.retreat; }
  }

  onPhase(i) {
    const p = this.D.phases[i];
    for (const name of p.hide || []) if (this.bones?.[name]) { (this.hidden ||= []).push(this.bones[name]); this.M.vfx?.emit(p.burst || 'shieldBreak', this.bones[name].getWorldPosition(_v)); }
    this.M.say(p.sound || 'roar', this);
    if (p.shake) this.M.shake(p.shake, this.pos);
    if (p.aura) { this.M.fx.stop(this.auraFx); this.auraFx = this.M.fx.play(p.aura, { pos: this.pos, track: this.pos, hold: true, radius: this.radius * 1.3, height: this.height * 1.1 }); }
    this.M.onPhase?.(this, i);
    this.roar = !!p.roar;
  }

  die(hit, lying = false) {
    const A = this.actor, ai = this.ai;
    this.drop();
    this.M.fx.stop(this.auraFx);
    if (ai.revive && !this.revived && !hit.final) { // falls apart, and stands up once more
      this.revived = true; this.downed = true;
      A.set('knockdown', ai.revive.after); A.hp = 1;
      this.shot('death', 0.7);
      this.M.vfx?.emit('enemyDeath', this.bone(null, _v)); this.M.say(ai.revive.fall || 'enemyDeath', this);
      return;
    }
    this.deathT = opt(ai.deathTime, 1.5) + (this.ink ? 1 : 0); // killed while down: it stays down, only the jolt shows
    if (lying && this.actions?.knockdown) { const a = this.shot('knockdown', 0.5); if (a) a.time = Math.max(a.time, a.getClip().duration * 0.85); } else this.shot(this.from180 ? 'deathBack' : 'death', Math.min(this.deathT * 0.75, opt(ai.deathClip, 1.1)));
    this.M.say(ai.deathSound || 'enemyDeath', this);
    this.M.vfx?.emit(ai.deathBurst || 'enemyDeath', this.bone(null, _v), null, 1, { radius: this.radius * 2 });
    if (!this.tough && hit.knock && !lying) this.rise = 2 + Math.min(16, hit.knock) * 0.12;
    if (ai.explode) this.M.strikeAt({ pos: this.pos, follow: this, delay: ai.explode.delay, radius: ai.explode.radius, damage: this.moves[ai.explode.move]?.damage ?? 0, burst: ai.explode.burst, sound: ai.explode.sound, move: this.moves[ai.explode.move] });
    this.M.onDeath?.(this);
  }

  wakeUp() { if (!this.engaged && !this.dead) { this.actor.set('aggro'); this.senses.level = 1; } }

  // ------------------------------------------------------------------ frame
  update(dt, hero) {
    this.dt = dt;
    const A = this.actor, dx = hero.pos.x - this.pos.x, dz = hero.pos.z - this.pos.z;
    this.dist = Math.max(0, Math.hypot(dx, dz) - this.radius);
    this.toHero = Math.atan2(dx, dz); this.dy = hero.pos.y - this.pos.y;
    if (this.ink?.update(dt, hero)) { this.sync(dt); return true; }
    this.buff = Math.max(0, this.buff - dt);
    this.brain.update(dt);
    let want = null, speed = 0, face = null, turn = opt(this.ai.turn, 7);
    const ev = A.update(dt);
    if (ev) {
      if (ev.type === 'active') this.onActive(ev.move);
      else if (ev.type === 'recover') this.onRecover(ev.move);
      else if (ev.type === 'up') this.getUp();
      else if (ev.type === 'end') this.onEnd(ev.move, ev.state);
    }
    switch (A.state) {
      case 'dead': this.updateDead(dt); return this.gone < 1;
      case 'windup': {
        const m = A.move, u = A.t / A.end;
        if (u < opt(m.lock, 0.72)) { face = this.toHero; turn = m.track; }
        break;
      }
      case 'active': {
        const m = A.move, u = A.t / A.end;
        if (m.sweep) this.yaw += (m.sweep * RAD * dt) / A.end * this.side; // sweeps the breath across
        else if (m.steer) { face = this.toHero; turn = m.steer; }
        if (this.leap) this.fly(u);
        if (!m.lands) this.strike(m, dt, u);
        break;
      }
      case 'recover': if (this.leap) this.leap = null; break;
      case 'idle': case 'move': case 'return': { const r = this.roam(dt); [want, speed] = r; face = r[2] ?? want; break; }
      case 'flee': [want, speed] = this.runAway(dt); face = want; break;
      case 'aggro': case 'guard': [want, speed, face] = this.think(dt, hero); break;
    }
    if (this.dead) return true;
    if (this.alarm > 0) this.alarm -= dt;
    if (face !== null) { const d = angleTo(this.yaw, face); this.yaw += Math.sign(d) * Math.min(Math.abs(d), Math.abs(d) * Math.min(1, dt * turn) + dt * turn * 0.12); }
    if (this.flight) this.updateFlight(dt);
    this.walk(dt, want, speed);
    this.animate(want === null ? 0 : speed, face, want);
    this.updateMarks();
    this.hot += ((A.state === 'windup' ? 1 : A.state === 'active' ? 0.6 : this.buff > 0 ? 0.35 : opt(this.D.phases?.[A.phase]?.hot, 0)) - this.hot) * Math.min(1, dt * 7);
    this.sync(dt);
    return true;
  }

  // ------------------------------------------------------------------ scenes (SCHEMA §50)
  /** A clip the scene asked for: 'rest' and 'idle' stay, the others play once (`seconds`, or their own time) and go back to 'idle'. */
  gesto(role, seconds) {
    this.pose = role === 'rest' ? 'rest' : 'idle'; this.poseT = 0;
    if (role === 'rest' || role === 'idle') { this.play(role, { fade: 0.4 }); return; }
    const a = this.play(role, { once: true, fade: 0.25 });
    if (!a) return;
    this.poseT = seconds || a.getClip().duration;
    a.timeScale = a.getClip().duration / this.poseT;
  }
  /** One frame of a scene: no thoughts, no steps, no blows. Whoever lies on the ground stays there. */
  encenar(dt, hero) {
    const A = this.actor;
    if (this.dead) return this.update(dt, hero);
    this.dt = dt;
    const dx = hero.pos.x - this.pos.x, dz = hero.pos.z - this.pos.z;
    this.dist = Math.max(0, Math.hypot(dx, dz) - this.radius); this.toHero = Math.atan2(dx, dz); this.dy = hero.pos.y - this.pos.y;
    if (A.state !== 'knockdown' && A.state !== 'getup') {
      if (A.busy) { this.drop(); A.set('aggro'); }
      if (this.poseT > 0) this.poseT -= dt; else this.play(this.pose || (this.engaged || !this.actions?.rest ? 'idle' : 'rest'), { fade: 0.4 });
      if (this.engaged && this.pose !== 'rest') this.yaw += angleTo(this.yaw, this.toHero) * Math.min(1, dt * 3);
    }
    this.walk(dt, null, 0);
    this.hot += (opt(this.D.phases?.[A.phase]?.hot, 0) - this.hot) * Math.min(1, dt * 7);
    this.sync(dt);
    return true;
  }

  /** Rested at home: the fight starts over, unless the phases tore pieces off the body. */
  calmDown() {
    if (!this.D.phases || this.D.phases.some((p) => p.hide) || this.actor.hp < this.actor.maxHp) return;
    this.actor.phase = 0; this.M.fx.stop(this.auraFx); this.auraFx = null;
  }

  roam(dt) {
    const A = this.actor, home = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z), back = Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z);
    if (A.state === 'return') {
      A.hp = Math.min(A.maxHp, A.hp + A.maxHp * 0.3 * dt);
      if (home < 2) { A.set('idle'); this.senses.reset(); this.calmDown(); }
      return [this.chase(this.home.x, this.home.z), this.def.speed];
    }
    const felt = this.sense(dt);
    if (felt === 'sure') { this.notice(); return [null, 0]; }
    if (this.wonder > 0) { this.wonder -= dt; this.idleT = Math.max(this.idleT, 1); if (A.state !== 'idle') A.set('idle'); return [null, 0, this.toHero]; } // stops and looks that way
    this.idleT -= dt;
    if (this.idleT <= 0) {
      this.wander = !this.wander; this.idleT = (1.5 + Math.random() * 3.5) * (this.wander ? 1 : opt(this.ai.still, 1));
      this.wanderYaw = home > 6 ? back : Math.random() * 6.28;
      A.set(this.wander ? 'move' : 'idle');
    }
    return this.wander ? [this.wanderYaw, this.def.speed * 0.35] : [null, 0];
  }

  /** Eyes and ears of an enemy at rest (SCHEMA §47). Bosses wait for the hero: they know at once. */
  sense(dt) {
    const H = this.M.hero, S = this.senses, far = this.def.aggro;
    if (!H.alive || Math.abs(this.dy) >= 8 || this.dist > far * 1.2) { S.update(dt, 1e3, far, false, 0); return null; }
    if (this.boss) return this.dist < far ? 'sure' : null;
    if ((this.sightT -= dt) <= 0) { this.sightT = 0.18 + Math.random() * 0.06; this.clear = S.inView(this.yaw, this.toHero) && (this.M.sees?.(this) ?? true); }
    const r = S.update(dt, this.dist, far, this.clear, H.noise || 0);
    if (r === 'doubt') { this.wonder = 1.4 + Math.random(); this.M.say('enemyDoubt', this); }
    return r;
  }

  /** First sight of the hero: the whole group wakes up, one of them howls. */
  notice() {
    this.actor.set('aggro'); this.senses.level = 1; this.alarm = 0.9;
    this.brain.rest = Math.max(opt(this.ai.rise, 0), 0.3 + Math.random() * 0.6);
    this.M.say('enemyNotice', this);
    this.alert();
  }
  /** Friends around hear about it. */
  alert() { for (const o of this.M.allies(this, 12)) if (!o.engaged) { o.wakeUp(); o.brain.rest = 0.8 + Math.random(); } }

  runAway(dt) {
    const away = this.toHero + Math.PI + this.side * 0.35;
    if (this.actor.t > this.actor.end - 0.05) { this.brain.rest = 0; }
    return [around(away, (y) => this.free(y), this.side).yaw, this.def.speed * opt(this.ai.fleeSpeed, 1.15)];
  }

  think(dt, hero) {
    const A = this.actor, ai = this.ai, M = this.M;
    const home = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
    if (!hero.alive || this.dist > this.def.aggro * 1.8 || home > opt(ai.leash, 40)) { M.turns.release(this); A.set('return'); return [null, 0, null]; }
    if (this.flight && !this.flight.up && this.alt > 0.3) return [null, 0, this.toHero]; // on its way down
    if (ai.fleeAt && !this.fled && A.hp / A.maxHp < ai.fleeAt) { this.fled = true; M.turns.release(this); A.set('flee', opt(ai.fleeTime, 8)); M.say('enemyFlee', this); return [null, 0, null]; }
    if (this.retreat) { const t = this.retreat; this.retreat = 0; M.turns.release(this); A.set('flee', t); return [null, 0, null]; }
    if (this.roar) { this.roar = false; const r = this.brain.named(ai.roar || 'rugido'); if (r) { this.begin(r); return [null, 0, null]; } }
    if (this.calls) { this.calls = false; const m = this.brain.named(ai.callOnHit); if (m && M.hasAlly(this, 25)) { this.begin(this.brain.take(m)); return [null, 0, null]; } }
    this.evadeT -= dt;
    if (ai.evade && this.evadeT <= 0 && this.dist < ai.evade.near) { this.evadeT = opt(ai.evade.every, 5); A.set('flee', ai.evade.time); M.turns.release(this); return [null, 0, null]; }

    const c = { dist: this.dist, phase: A.phase, air: this.alt > 2, allies: ai.needsAllies !== false && M.hasAlly(this, 14), shield: !!A.parts.find((p) => p.type === 'shield' && !p.broken) };
    this.brain.memory.move = M.heroMove.name; this.brain.memory.age = M.heroMove.age;
    const flying = this.flight && Math.abs(this.alt - (this.flight.up ? this.flight.k : 0)) > 0.6;
    if (!flying && Math.abs(angleTo(this.yaw, this.toHero)) < 0.9 && this.brain.rest <= 0 && this.brain.moves.some((m) => this.brain.usable(m, c)) && (Math.abs(this.dy) < 3 || this.def.behavior !== 'melee')) {
      if (M.turns.ask(this, this.tough || this.def.behavior === 'ranged')) {
        const m = this.brain.pick(c);
        if (m) { m.chained = false; this.begin(m); return [null, 0, null]; }
        M.turns.release(this);
      }
    }
    // position
    const face = this.toHero;
    let speed = this.def.speed * opt(this.D.phases?.[A.phase]?.speed, 1) * (this.buff > 0 ? 1.25 : 1);
    const keep = ai.keep;
    if (keep) { // archers: stay in the band
      if (this.dist < keep[0]) return [this.around(this.toHero + Math.PI), speed, face];
      if (this.dist > keep[1]) return [this.chase(hero.pos.x, hero.pos.z), speed, face];
      return this.strafe(dt, speed * 0.45, face);
    }
    const range = this.brain.want(c), reach = range ? range[1] * 0.85 : 0;
    const myTurn = this.tough || M.turns.holders.has(this) || M.turns.holders.size < M.turns.max;
    if (myTurn && reach > 0 && this.brain.rest < 0.5) {
      if (this.dist > reach) return [this.chase(hero.pos.x, hero.pos.z), speed, face];
      return this.dist < range[0] ? [this.around(this.toHero + Math.PI), speed * 0.7, face] : [null, 0, face];
    }
    // waits its turn on the ring, or gives the hero some room between attacks
    const ring = opt(ai.ring, 3.4), slot = this.slotYaw;
    if (slot !== null) {
      const r = ring + this.radius, gx = hero.pos.x + Math.sin(slot) * r - this.pos.x, gz = hero.pos.z + Math.cos(slot) * r - this.pos.z, d = Math.hypot(gx, gz);
      if (d < 0.6) return this.strafe(dt, speed * 0.3, face);
      return [this.chase(this.pos.x + gx, this.pos.z + gz), speed * Math.min(1, 0.35 + d * 0.35), d > 4 ? Math.atan2(gx, gz) : face];
    }
    if (this.dist < ring * 0.7 && !this.tough) return [this.around(this.toHero + Math.PI), speed * 0.5, face];
    if (this.dist > ring * 1.3) return [this.chase(hero.pos.x, hero.pos.z), speed * 0.8, face];
    return this.strafe(dt, speed * (this.tough ? 0.25 : 0.4), face);
  }

  strafe(dt, speed, face) {
    if ((this.sideT -= dt) <= 0) { this.sideT = 1.5 + Math.random() * 2.5; if (Math.random() < 0.5) this.side = -this.side; }
    const yaw = this.toHero + (Math.PI / 2) * this.side;
    if (!this.free(yaw)) { this.side = -this.side; return [null, 0, face]; }
    return [yaw, speed, face];
  }

  free(yaw) { return this.M.open(this, yaw, 2.2 + this.radius); }
  /** Heading that goes around walls and water; probes a few times a second. */
  /** Chase: around fences and houses by the plan of Nav; without one, by the first free heading. */
  chase(x, z) {
    const yaw = this.alt > 1 ? null : this.M.nav.heading(this, x, z, this.dt);
    return yaw === null ? this.around(Math.atan2(x - this.pos.x, z - this.pos.z)) : yaw;
  }

  around(yaw) {
    if ((this.probeT -= this.dt) <= 0) { this.probeT = 0.16; const r = around(yaw, (y) => this.free(y), this.side); this.detour = angleTo(yaw, r.yaw); this.side = r.side; }
    return yaw + this.detour;
  }

  /** Leap, charge or dive: covers the ground between take off and landing during the active time. */
  fly(u) {
    const L = this.leap, k = L.dash ? u : u * u * (3 - 2 * u), d = k - this.leapK; // by steps from where the body is, so that a wall holds it
    this.leapK = k;
    this.M.moveBody(this, this.pos.x + (this.land.x - this.from.x) * d, this.pos.z + (this.land.z - this.from.z) * d);
    if (L.dive) this.alt = this.leapAlt * (1 - u * u);
    else this.alt = opt(L.height, 0) * 4 * u * (1 - u) + (this.leapAlt && !this.flight ? 0 : this.leapAlt);
    if (L.trail) this.M.vfx?.stream(L.trail, this.pos, this.dt, true);
  }

  updateFlight(dt) {
    const F = this.flight, C = this.ai.flight, A = this.actor;
    F.k = C.height;
    if (A.busy && A.state !== 'recover') { if (A.state === 'stagger' && this.alt > 0) this.alt = Math.max(0, this.alt - 9 * dt); if (A.state === 'active' && A.move?.lunge?.dive && A.t >= A.end * 0.98) { F.up = false; F.t = C.ground; } return; }
    if (this.engaged) F.t -= dt;
    else if (F.up && A.state !== 'return') { F.up = false; F.t = C.ground; } // back home: comes down
    if (F.t <= 0 && A.state === 'aggro') {
      F.up = !F.up && A.phase + 1 >= opt(C.phase, 1);
      F.t = F.up ? C.air : C.ground;
      this.shot(F.up ? 'takeoff' : 'land', 0.9); this.lockAnim = 0.85;
      this.M.say(F.up ? 'takeoff' : 'landing', this);
      if (F.up) this.M.vfx?.emit('dragonGust', _v.copy(this.pos), null, 1, { radius: this.radius * 2 });
    }
    const goal = F.up ? C.height : 0, was = this.alt;
    this.alt += Math.max(-6 * dt, Math.min(5 * dt, goal - this.alt));
    if (was > 0.05 && this.alt <= 0.05 && !F.up) { this.alt = 0; this.M.vfx?.emit('dragonGust', _v.copy(this.pos), null, 1, { radius: this.radius * 2 }); this.M.shake(0.35, this.pos); }
  }

  getUp() {
    if (this.downed) { this.downed = false; this.actor.hp = Math.round(this.maxHp * opt(this.ai.revive.hp, 0.5)); this.M.vfx?.emit(this.ai.revive.burst || 'revive', _v.copy(this.pos), null, 1, { radius: 1.6 }); this.M.say(this.ai.revive.sound || 'revive', this); }
    this.shot('getup', this.actor.end);
  }

  walk(dt, yaw, speed) {
    const V = _push; V.x = this.knock.x; V.z = this.knock.z;
    this.knock.multiplyScalar(Math.max(0, 1 - (this.alt > 0 && !this.flight ? 1.6 : 8) * dt));
    if (this.ai.hop && yaw !== null) speed *= this.hopPace();
    if (yaw !== null) { V.x += Math.sin(yaw) * speed * this.M.slowOf(this); V.z += Math.cos(yaw) * speed * this.M.slowOf(this); }
    if (this.state !== 'active') separate(this, this.M.list, V);
    if (V.x || V.z) this.M.moveBody(this, this.pos.x + V.x * dt, this.pos.z + V.z * dt);
    const floor = this.M.ground(this.pos.x, this.pos.z, this.pos.y);
    this.pos.y += Math.max(-12 * dt, floor - this.pos.y);
    if (!this.flight && !this.leap && (this.alt > 0 || this.rise > 0)) { // thrown by a blow
      this.rise -= 20 * dt; this.alt = Math.max(0, this.alt + this.rise * dt);
      if (this.alt === 0) { if (this.rise < -4) this.M.vfx?.emit('bodyFall', _v.copy(this.pos)); this.rise = 0; }
    }
  }
  /** Slimes only move while they are off the ground: same phase as the Move clip. */
  hopPace() { const a = this.anim; if (!a) return 1; return Math.max(0, Math.sin((a.time / a.getClip().duration) * Math.PI * 2 - 0.42)) * 2.6; }

  animate(speed, face, want) {
    const A = this.actor;
    this.lockAnim = Math.max(0, (this.lockAnim || 0) - this.dt);
    if (A.busy || this.lockAnim > 0) return;
    if (this.anim && this.anim === this.actions?.block && this.anim.isRunning()) return;
    if (this.alt > 1) { this.play(speed > 0.5 ? 'fly' : this.actions?.glide && Math.sin(A.t * 0.7) > 0.6 ? 'glide' : 'fly', { fade: 0.3 }); return; }
    if (speed < 0.15) { this.play(!this.engaged && !(this.wonder > 0) && this.actions?.rest ? 'rest' : 'idle', { fade: this.engaged ? 0.16 : 0.3 }); return; }
    const run = speed > opt(this.ai.runFrom, 3), back = want !== null && Math.abs(angleTo(this.yaw, want)) > 1.9;
    const stride = run ? this.ai.runStride : this.ai.stride;           // m/s at which the clip does not slide
    this.play(run && !back ? 'run' : 'move', { fade: 0.18, scale: (back ? -1 : 1) * (stride ? Math.max(0.5, Math.min(1.8, speed / stride)) : 1) });
  }

  updateDead(dt) {
    const t = this.actor.t, T = this.deathT;
    if (this.flight) { this.rise -= 16 * dt; this.alt = Math.max(0, this.alt + this.rise * dt); if (!this.alt) this.rise = 0; }
    this.walk(dt, null, 0);
    this.gone = Math.max(0, (t - T * 0.6) / (T * 0.4)); this.born = 0;
    if (this.ai.fallBurst && !this.fallen && t >= T * 0.55) { this.fallen = true; this.M.vfx?.emit(this.ai.fallBurst, _v.copy(this.pos).setY(this.pos.y + this.height * 0.2), null, 1, { radius: this.radius * 2 }); this.M.say(this.ai.fallSound || 'explosion', this); this.M.shake(0.8, this.pos); }
    if (this.gone > (this.shell ? 0.9 : 0.3) && !this.unshadowed) { this.unshadowed = true; this.object.traverse((o) => { o.castShadow = false; }); }
    this.sync(dt);
  }

  sync(dt) {
    const o = this.object, A = this.actor;
    o.position.set(this.pos.x, this.pos.y + this.alt, this.pos.z);
    o.rotation.y = this.yaw;
    if (this.ink) { const s = this.ink.sunk; o.position.y -= s * (this.height + 0.3); o.visible = s < 0.995; this.skin?.ink(this.ink.cover, dt); }
    if (dt && this.mixer) {
      this.soft.antes(); this.mixer.update(dt); this.soft.depois(); this.soft.update(dt);
      if (this.joltT < 1 && this.chest) {
        this.joltT += dt;
        const J = this.M.look.jolt, e = Math.exp(-this.joltT * opt(J.fade, 11)) * Math.sin(Math.min(1, this.joltT / 0.035) * Math.PI / 2) * Math.cos(this.joltT * opt(J.shake, 16));
        this.chest.quaternion.premultiply(_jq.setFromEuler(_je.set(this.joltX * e, 0, this.joltZ * e)));
      }
    }
    if (dt && this.footing) {
      const low = this.alt < 0.05 && this.dist < 60, flat = low && (A.dead || A.state === 'knockdown' || A.state === 'getup');
      this.footing.update(dt, this.pos, this.yaw, this.M, low && !flat && !this.away, flat);
    }
    if (this.hidden) for (const b of this.hidden) b.scale.setScalar(0.001);
    if (this.born > 0) this.born = Math.max(0, 1 - (this.bornT += dt) / BIRTH);
    const flash = (A.flash / FLASH) * opt(this.M.glare, 1);
    this.skin?.set(flash, Math.max(this.gone, this.born), this.hot * opt(this.D.hot, 1), 1 + this.hot * opt(this.D.brasa, 1.5));
    if (this.body) this.M.paintPlaceholder(this, flash > 0);
  }
}
const _push = { x: 0, z: 0 }, _jq = new THREE.Quaternion(), _je = new THREE.Euler();
