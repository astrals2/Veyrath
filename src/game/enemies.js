/**
 * Enemies in the world: loads the bodies, spawns roaming groups and the fixed camps / bosses, and gives the fighters
 * (src/combat/fighter.js) what they need: ground, walls, allies, turns to attack, projectiles, areas and effects.
 * Life and damage come from catalog.js; moves, behaviour and looks from design/game/enemies.json.
 */
import { Nav } from '../world/nav.js';
import * as THREE from 'three';
import { loadModel } from '../design/assets.js';
import { opt } from '../design/loader.js';
import { ENEMIES, ENEMY_DAMAGE, GROUPS, CAMP_BY_TYPE, BOSS_BY_ANCHOR } from './catalog.js';
import { tierAt, pickWeighted } from './rules.js';
import { Fighter, prepareBody } from '../combat/fighter.js';
import { cascaPronta } from '../render/contorno.js';
import { Turns } from '../combat/brain.js';
import { prepareMoves } from '../combat/moves.js';
import { ringSlots } from '../combat/steer.js';
import { Projectiles } from '../combat/projectiles.js';
import { Areas } from '../combat/areas.js';
import { flies, falls } from '../combat/duel.js';

const MAX_ROAMING = 6;          // groups alive around the player
const SPAWN_RING = [40, 80];    // m from the player
const DESPAWN = 130;
const CAMP_RANGE = 75;
const CAMP_RESPAWN = 180, BOSS_RESPAWN = 600; // s
const FAR = 70;                 // beyond this an idle enemy thinks 4 times slower

const GEO = { capsule: new THREE.CapsuleGeometry(0.5, 1, 6, 14), blob: new THREE.SphereGeometry(0.5, 18, 14) };
const HIT_FX = { sword: 'enemyHit', energy: 'energyHit', fire: 'fireHit' };

export class EnemyManager {
  /** tinta: design/game/borrados.json, those that swallowed a name (SCHEMA §48). `returned(id)`: is that name free already? */
  constructor({ scene, terrain, collision, rocks, locations, design, spawnPoint, random = true, onDeath, onHurtPlayer, onCampCleared, vfx, audio, orbit }) {
    Object.assign(this, { scene, terrain, collision, rocks, locations, spawnPoint, random, onDeath, onHurtPlayer, onCampCleared, vfx, audio, orbit });
    this.fx = vfx.fx;
    this.design = design.enemies || {};
    this.tinta = design.borrados || {};
    this.look = this.design.look || {};
    this.group = new THREE.Group();
    this.group.name = 'enemies';
    scene.add(this.group);
    this.list = [];
    this.models = {};
    this.materials = {};
    this.moves = Object.fromEntries(Object.keys(ENEMIES).map((id) => [id, prepareMoves(this.design.enemies?.[id]?.moves || FALLBACK, ENEMY_DAMAGE[id] || { golpe: ENEMIES[id].damage })]));
    this.turns = new Turns(opt(this.design.turns, 2));
    this.glare = 1; // how strong a body flashes when it is hit (option "menos clarões")
    this.projectiles = new Projectiles(this, this.design.projectiles);
    this.areas = new Areas(this);
    this.hero = { pos: new THREE.Vector3(), yaw: 0, alive: true, noise: 0 }; // noise: metres its steps are heard at
    this.nav = new Nav((x, z, y, wide) => this.stand(x, z, y, wide));
    this.heroMove = { name: null, age: 99 }; // the brains remember what the hero did last
    this.slotT = 0;
    this.spawnTimer = 1;
    this.roaming = new Set();
    this.camps = [];
    this.buildCamps();
    this.pools = (this.tinta.borrados || []).map((b) => ({ b, pos: new THREE.Vector3(b.posicao[0], terrain.heightAt(...b.posicao), b.posicao[1]), e: null, h: null, wait: 0, seen: false }));
  }

  /** Loads every model the design declares, so spawning stays synchronous. */
  async load() {
    await Promise.all(Object.entries(this.design.enemies || {}).map(async ([id, d]) => {
      if (!d.model || !ENEMIES[id]) return;
      try { const g = await loadModel(d.model); await cascaPronta; if (g) prepareBody(g, d, this.look); this.models[id] = g; } catch (e) { console.error(`[design] inimigo ${id}: ${e.message}`); }
    }));
  }

  buildCamps() {
    const byLoc = new Map();
    for (const an of this.locations.anchors) {
      if (an.kind === 'enemy') {
        if (!byLoc.has(an.loc.id)) byLoc.set(an.loc.id, []);
        byLoc.get(an.loc.id).push(an);
      } else if (an.kind === 'boss') {
        const type = BOSS_BY_ANCHOR[an.a.id] || BOSS_BY_ANCHOR.default;
        this.camps.push({ loc: an.loc.id, boss: true, id: an.a.id, slots: [{ type, pos: an.pos }], alive: [], wait: 0, active: false });
      }
    }
    for (const [loc, anchors] of byLoc) {
      const types = CAMP_BY_TYPE[anchors[0].loc.type] || CAMP_BY_TYPE.default;
      this.camps.push({ loc, boss: false, slots: anchors.map((a, i) => ({ type: types[i % types.length], pos: a.pos })), alive: [], wait: 0, active: false });
    }
  }

  /** Locations that have a clearable camp. */
  get campLocations() { return this.camps.filter((c) => !c.boss).map((c) => c.loc); }

  // ------------------------------------------------------------------ what the fighters ask
  ground(x, z, y) {
    const t = this.terrain.heightAt(x, z);
    return this.collision.bvh ? Math.max(t, this.collision.floorAt(x, z, y + 0.8, 30)) : t;
  }

  /** Is the way open in this direction? (walls, water, cliffs) */
  open(e, yaw, d) {
    const x = e.pos.x + Math.sin(yaw) * d, z = e.pos.z + Math.cos(yaw) * d;
    if (e.alt > 1) return true;
    if (this.rocks?.inside(x, e.pos.y + 0.5, z)) return false;
    const h = this.ground(x, z, e.pos.y); // decks and bridges count
    if (h < this.terrain.waterLevel - 0.1 || h - e.pos.y > d * 1.1) return false;
    return this.collision.raycast(_v.copy(e.pos).setY(e.pos.y + Math.min(1, e.height * 0.6)), _w.set(Math.sin(yaw), 0, Math.cos(yaw)), d) >= d;
  }

  /** Floor of someone standing at (x, z) who comes from height y, or null (wall, rock, water, cliff): what Nav walks on. */
  stand(x, z, y, wide) {
    const h = this.ground(x, z, y), r = wide || 0.55; // a little over the body: what stands between two cells also counts
    if (h < this.terrain.waterLevel - 0.1 || h - y > 0.42 || y - h > 0.9) return null;
    if (this.collision.touches(x, h, z, r, wide ? wide * 1.8 : 1.4)) return null;
    if (this.rocks) { this.rocks.resolve(x, z, r, h, _v); if (Math.hypot(_v.x - x, _v.z - z) > 0.06) return null; }
    return h;
  }

  /** Moves a body, never into water nor through walls, rocks and trunks. In the air too: whoever leaps into a rock would land inside it. */
  moveBody(e, nx, nz) {
    const h = this.ground(nx, nz, e.pos.y);
    if (e.alt <= 1 && !(h > this.terrain.waterLevel - 0.2 && h - e.pos.y < 1)) return false;
    _v.set(nx, e.pos.y, nz);
    this.collision.pushOut(_v, e.radius, e.height);
    if (this.rocks) this.rocks.resolve(_v.x, _v.z, Math.min(e.radius, 1.2), e.pos.y, _v); // rocks and trunks
    e.pos.x = _v.x; e.pos.z = _v.z;
    return true;
  }

  slowOf(e) { return this.areas.slowAt(e.pos, 'enemy'); }
  /** Living friends of the same kin (ai.kin) within r metres. */
  allies(e, r) { return this.list.filter((o) => o !== e && !o.dead && opt(o.ai.kin, o.def.id) === opt(e.ai.kin, e.def.id) && o.pos.distanceToSquared(e.pos) < r * r); }
  hasAlly(e, r) {
    const kin = opt(e.ai.kin, e.def.id);
    for (const o of this.list) if (o !== e && !o.dead && opt(o.ai.kin, o.def.id) === kin && o.pos.distanceToSquared(e.pos) < r * r) return true;
    return false;
  }
  /** Clear line from the eyes of an enemy to the hero's chest. */
  sees(e) {
    _v.copy(e.pos).setY(e.pos.y + e.alt + e.height * 0.8); _w.copy(this.hero.pos).setY(this.hero.pos.y + 1.1).sub(_v);
    const d = _w.length();
    if (d < 1) return true;
    _w.divideScalar(d);
    if (this.collision.bvh && this.collision.raycast(_v, _w, d) < d - 0.4) return false;
    for (let k = 2; k < d - 1; k += 2) { // hills and rocks
      const x = _v.x + _w.x * k, y = _v.y + _w.y * k, z = _v.z + _w.z * k;
      if (this.terrain.heightAt(x, z) > y || this.rocks?.inside(x, y, z)) return false;
    }
    return true;
  }
  /** Is something about to hit whoever stands at `pos` in the next `t` seconds? Returns the threat (enemy, projectile, blast) or null. */
  menace(pos, t) {
    for (const e of this.list) if (!e.dead && e.dist < 16 && e.menace(pos, t)) return e;
    for (const p of this.projectiles.list) if (p.team === 'enemy' && flies(p, pos.x, pos.y, pos.z, t)) return p;
    for (const s of this.areas.strikes) if (falls(s, pos.x, pos.z, t)) return s;
    return null;
  }
  say(ev, e, volume = 1) { const d = e.pos.distanceTo(this.hero.pos); if (d < 45) this.audio?.event(ev, { volume, pos: e.pos }); }
  shake(k, pos) { if (this.orbit) this.orbit.shake = Math.max(this.orbit.shake, k * Math.max(0, 1 - pos.distanceTo(this.hero.pos) / 28)); }

  shoot(e, m) { this.projectiles.fire(e, m, this.hero.pos); }
  addZone(z, pos, e) { this.areas.puddle({ ...z, pos, team: 'enemy', damage: this.moves[e.def.id][z.move]?.damage }); }
  strikeAt(o) { this.areas.strike(o); }
  /** Blasts that fall around the hero, each with its own warning on the ground. */
  rain(e, m) {
    const R = m.rain;
    for (let i = 0; i < R.count; i++) {
      const a = Math.random() * 6.28, d = i ? Math.sqrt(Math.random()) * R.spread : 0;
      const x = this.hero.pos.x + Math.cos(a) * d, z = this.hero.pos.z + Math.sin(a) * d;
      this.areas.strike({ pos: _v.set(x, this.ground(x, z, this.hero.pos.y), z).clone(), wait: i * R.every, delay: R.delay, radius: R.radius, damage: m.damage, burst: R.burst, sound: R.sound, warn: R.warn, source: e, move: m });
    }
  }
  /** War cry: wakes the kin, strengthens it, or both. */
  shout(e, m) {
    for (const o of this.allies(e, m.shout.radius)) {
      if (!o.engaged) { o.actor.set('aggro'); o.brain.rest = 0.6; }
      if (m.shout.buff) { o.buff = m.shout.buff; this.vfx.emit(m.shout.effect || 'warCry', _v.copy(o.pos), null, 1, { radius: o.radius * 1.5, life: m.shout.buff }); }
    }
    if (m.shout.self) { e.buff = m.shout.buff; }
    this.vfx.emit(m.shout.burst || 'shoutWave', _v.copy(e.pos).setY(e.pos.y + 0.1), null, 1, { radius: Math.min(9, m.shout.radius) });
  }

  // ------------------------------------------------------------------ bodies
  material(color) { return (this.materials[color] ||= new THREE.MeshToonMaterial({ color })); }
  placeholder(e) {
    const D = e.def.debug, blob = D.shape === 'blob', m = new THREE.Mesh(GEO[D.shape] || GEO.capsule, this.material(D.color));
    if (blob) m.scale.set(e.radius * 2.2, e.height, e.radius * 2.2); else m.scale.set(e.radius * 2, e.height / 2, e.radius * 2);
    m.position.y = e.height / 2;
    m.castShadow = true;
    const nose = new THREE.Mesh(GEO.blob, this.material('#222222')); // so the facing is readable
    nose.scale.set(0.16, 0.16 * (m.scale.x / m.scale.y), 0.16); nose.position.set(0, 0.2, 0.5);
    m.add(nose);
    return m;
  }
  paintPlaceholder(e, flash) { e.body.material = this.material(flash ? '#ffffff' : e.def.debug.color); e.body.visible = e.gone < 0.9; }

  /** small: { scale, hp, poise, damage } for the pieces of a split slime, or a body the ink made stronger (`tinta`). */
  spawn(type, x, y, z, camp = null, small = null) {
    let D = this.design.enemies?.[type] || {};
    const cut = camp?.boss && D.phases ? this.phaseCut?.(camp.id) || 0 : 0; // its name was written: the last phases are gone
    if (cut) D = { ...D, phases: D.phases.slice(0, Math.max(1, D.phases.length - cut)) };
    const e = new Fighter(this, ENEMIES[type], D, this.models[type], this.moves[type], x, y, z, camp, small);
    e.titulo = (camp?.boss && this.trueName?.(camp.id)) || e.def.name;
    this.group.add(e.object);
    this.list.push(e);
    return e;
  }

  remove(e) {
    this.group.remove(e.object);
    e.dispose();
    this.turns.release(e);
    const i = this.list.indexOf(e);
    if (i >= 0) this.list.splice(i, 1);
  }

  clearAll() {
    for (const e of [...this.list]) this.remove(e);
    this.projectiles.clear(); this.areas.clear();
    this.roaming.clear();
    for (const k of this.pools) k.e = null;
    for (const c of this.camps) { c.alive.length = 0; c.active = false; }
  }

  /**
   * Damage from the hero. hit: { damage, poise, heavy, dx, dz, knock, kind: 'sword'|'energy'|'fire', reach }
   * Returns the Actor's answer ({damage, blocked, ...}) or null when it could not be hit.
   */
  hit(e, hit) {
    if (e.dead || e.alt > opt(hit.reach, 2.2) + (e.flight ? 0 : 3)) return null;
    const r = e.hurt(hit);
    if (!r) return null;
    const at = _v.copy(e.pos).setY(e.pos.y + e.alt + e.height * (e.height > 3 ? 0.35 : 0.6)); at.x -= hit.dx * e.radius * 0.6; at.z -= hit.dz * e.radius * 0.6;
    _d[0] = hit.dx; _d[1] = 0.5; _d[2] = hit.dz;
    this.vfx.emit(r.blocked ? 'block' : HIT_FX[hit.kind] || 'enemyHit', at, _d, hit.heavy ? 1.5 : 1);
    this.audio?.event(r.blocked ? 'block' : e.ai.hitSound || 'enemyHit');
    if (r.weak) this.vfx.emit('weakHit', at, _d);
    if (r.killed && e.ai.split && !e.small) {
      const S = e.ai.split;
      for (let i = 0; i < S.count; i++) {
        const a = Math.atan2(hit.dx, hit.dz) + (i / (S.count - 1 || 1) - 0.5) * 2.2, m = this.spawn(e.def.id, e.pos.x + Math.sin(a) * 0.5, e.pos.y, e.pos.z + Math.cos(a) * 0.5, e.camp, S);
        m.knock.set(Math.sin(a) * 6, 0, Math.cos(a) * 6); m.rise = 5; m.alt = 0.1; m.noloot = true; m.wakeUp(); m.brain.rest = 1.1; m.appear();
        e.camp?.alive.push(m);
      }
    }
    return r;
  }

  /** Deflected attack: the enemy loses its balance for a moment, or for good when its poise is spent. True when it stands open. */
  stagger(e, seconds, poise = 0) {
    if (!e || e.dead) return false;
    e.drop();
    const open = e.actor.shove(poise) || e.actor.broken;
    if (!open) e.actor.set('stagger', e.def.boss ? seconds * 0.6 : seconds);
    e.opened = open;
    e.shot('stagger', e.actor.end);
    return open;
  }

  // ------------------------------------------------------------------ frame
  /** A scene begins or ends (SCHEMA §50): what was in the air vanishes, nobody moves, and afterwards they all take a breath. */
  encenar(on, breath = 0.8) {
    this.cena = on;
    if (on) { this.projectiles.clear(); this.areas.clear(); }
    for (const e of this.list) { e.pose = null; e.poseT = 0; if (!on && e.engaged) e.brain.rest = Math.max(e.brain.rest, breath); }
  }

  update(dt, player, alive = true) {
    if (dt <= 0) return;
    this.hero.pos.copy(player.pos); this.hero.yaw = player.yaw; this.hero.alive = alive;
    if (this.cena) { for (let i = this.list.length - 1; i >= 0; i--) if (!this.list[i].encenar(dt, this.hero)) this.remove(this.list[i]); return; }
    this.heroMove.age += dt;
    this.nav.tick();
    this.updateSpawning(dt, player);
    this.updatePools(dt, player);
    if ((this.slotT -= dt) <= 0) { // who stands where around the hero
      this.slotT = 0.5;
      const ring = this.list.filter((e) => e.state === 'aggro' && !e.tough && !e.ai.keep && !this.turns.holders.has(e));
      const slots = ring.length > 1 ? ringSlots(ring, player.pos.x, player.pos.z) : null;
      for (const e of this.list) e.slotYaw = slots?.get(e) ?? null;
    }
    this.tick = (this.tick || 0) + 1;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i], far = !e.engaged && !e.dead && e.pos.distanceToSquared(player.pos) > FAR * FAR;
      if (far && (this.tick + i) % 4) continue;
      if (!e.update(far ? dt * 4 : dt, this.hero)) this.remove(e);
    }
    this.projectiles.update(dt);
    this.areas.update(dt);
  }

  safe(x, z) {
    if (Math.hypot(x - this.spawnPoint[0], z - this.spawnPoint[1]) < 45) return true;
    for (const L of this.locations.list) if (Math.hypot(x - L.position[0], z - L.position[1]) < L.radius + 8) return true;
    return false;
  }

  /** A dry, walkable, open point on the ring around (px, pz), or null. */
  randomPoint(px, pz) {
    const a = Math.random() * Math.PI * 2, r = SPAWN_RING[0] + Math.random() * (SPAWN_RING[1] - SPAWN_RING[0]);
    const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
    if (Math.abs(x) > this.terrain.half * 0.9 || Math.abs(z) > this.terrain.half * 0.9) return null;
    if (this.terrain.heightAt(x, z) < this.terrain.waterLevel + 0.4 || this.terrain.slopeAt(x, z) > 0.35) return null;
    if (this.collision.blocked(x, z, 2) || this.safe(x, z)) return null;
    return { x, z };
  }

  spawnGroup(members, x, z) {
    return members.map((type, i) => {
      const a = (i / members.length) * Math.PI * 2, r = members.length > 1 ? 2.2 : 0;
      const ex = x + Math.cos(a) * r, ez = z + Math.sin(a) * r;
      return this.spawn(type, ex, this.terrain.heightAt(ex, ez), ez);
    });
  }

  /** The named boss forgets the fight: it comes back without what the name took from it. */
  resetBoss(id) {
    const c = this.camps.find((q) => q.id === id);
    if (!c) return;
    for (const e of c.alive) if (this.list.includes(e)) this.remove(e);
    c.alive.length = 0; c.active = false; c.wait = 0;
  }
  /** Calls a boss to the fight at once. */
  summon(id) {
    const c = this.camps.find((q) => q.id === id);
    if (!c) return;
    if (!c.active) {
      c.wait = 0; c.active = true; c.alive = c.slots.map((s) => this.spawn(s.type, s.pos.x, s.pos.y, s.pos.z, c));
      for (const e of c.alive) { // out of the ink, looking at whoever called
        e.appear(); e.yaw = Math.atan2(this.hero.pos.x - e.pos.x, this.hero.pos.z - e.pos.z); e.sync(0);
        this.vfx?.emit('inkBirth', _v.copy(e.pos).setY(e.pos.y + 0.1), null, 1.6, { radius: e.radius * 1.6 + 1 });
      }
    }
    for (const e of c.alive) e.wakeUp();
  }

  // ------------------------------------------------------------------ those that swallowed a name (SCHEMA §48)
  /** Each one waits as a pool of ink; it stands up when the hero comes near, and goes back when she leaves. */
  updatePools(dt, player) {
    const T = this.tinta, P = player.pos;
    for (const k of this.pools) {
      const d = Math.hypot(k.pos.x - P.x, k.pos.z - P.z);
      if (k.e) {
        if (!this.list.includes(k.e)) { k.e = null; k.wait = 3; }
        else if (!k.e.engaged && !k.e.dead && d > T.acorda + 14) { this.remove(k.e); k.e = null; k.wait = 1; }
        continue;
      }
      const here = this.random && d < T.mostra && !this.returned?.(k.b.id);
      if (k.h && k.h.id !== k.hid) k.h = null; // the mesh was taken by another effect
      if (here !== !!k.h) {
        this.fx.stop(k.h, 0.6);
        k.h = here ? this.fx.play(T.poca.efeito, { pos: _v.copy(k.pos), radius: T.poca.raio, hold: true }) : null;
        k.hid = k.h?.id;
      }
      if (!here) continue;
      if (T.poca.gotas && d < 60) this.vfx.streamPreset(T.poca.gotas, k.pos, dt, 1, k);
      if (d < 32 && (k.voice = (k.voice || 0) - dt) <= 0) { k.voice = 4.5 + Math.random() * 3; this.say('tintaMurmura', k); }
      if (!k.seen && d < 38) { k.seen = true; this.onPool?.(k.b); }
      if ((k.wait -= dt) <= 0 && d < T.acorda && this.hero.alive && Math.abs(P.y - k.pos.y) < 6) this.standUp(k);
    }
  }
  standUp(k) {
    const { b, pos } = k, T = this.tinta, e = this.spawn(b.tipo, pos.x, pos.y, pos.z, null, { ...T.corpo, ...b.corpo, tinta: b });
    e.titulo = b.nome;
    e.yaw = Math.atan2(this.hero.pos.x - pos.x, this.hero.pos.z - pos.z);
    e.wakeUp(); e.brain.rest = 0.9;
    e.ink.rise(); e.sync(0);
    this.fx.stop(k.h, 1.4); k.h = null; k.e = e;
    this.say('tintaAcorda', e); this.shake(0.35, pos);
    this.onStandUp?.(b, e);
    return e;
  }

  updateSpawning(dt, player) {
    const px = player.pos.x, pz = player.pos.z;
    for (const c of this.camps) {
      const near = c.slots.some((s) => Math.hypot(s.pos.x - px, s.pos.z - pz) < CAMP_RANGE);
      c.wait -= dt;
      if (c.active) {
        const left = c.alive.filter((e) => e.state !== 'dead' && this.list.includes(e));
        if (!left.length) {
          c.active = false; c.alive.length = 0; c.wait = c.boss ? BOSS_RESPAWN : CAMP_RESPAWN;
          if (!c.boss) this.onCampCleared?.(c.loc);
        } else if (!near && left.every((e) => !e.engaged)) {
          for (const e of left) this.remove(e);
          c.active = false; c.alive.length = 0;
        }
      } else if (near && c.wait <= 0 && this.random && !(c.boss && this.gone?.(c.id))) { // a defeated boss stays defeated (Game.gone)
        c.active = true;
        c.alive = c.slots.map((s) => this.spawn(s.type, s.pos.x, s.pos.y, s.pos.z, c));
      }
    }
    for (const g of this.roaming) {
      const alive = g.filter((e) => this.list.includes(e));
      if (!alive.length) this.roaming.delete(g);
      else if (alive.every((e) => Math.hypot(e.pos.x - px, e.pos.z - pz) > DESPAWN)) { for (const e of alive) this.remove(e); this.roaming.delete(g); }
    }
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0 || !this.random || this.roaming.size >= MAX_ROAMING) return;
    this.spawnTimer = 2 + Math.random() * 3;
    const p = this.randomPoint(px, pz);
    if (!p) return;
    const tier = tierAt(Math.hypot(p.x - this.spawnPoint[0], p.z - this.spawnPoint[1]));
    const dragonAlive = this.list.some((e) => e.def.id.startsWith('dragon'));
    const table = GROUPS[tier].filter((g) => !dragonAlive || !g.members.some((m) => m.startsWith('dragon')));
    this.roaming.add(this.spawnGroup(pickWeighted(table).members, p.x, p.z));
  }
}
/** An enemy without `moves` in the JSON still has one plain blow. */
const FALLBACK = { golpe: { telegraph: 0.6, active: 0.15, recover: 0.9, range: [0, 2], hit: { shape: 'cone', range: 2, angle: 90 } } };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = [0, 0, 0];
