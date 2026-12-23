/**
 * Enemies: bodies (designer model or debug placeholder), AI, projectiles and spawning (roaming groups around the
 * player plus fixed camps/bosses at the location anchors). Stats come from catalog.js.
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadModel } from '../design/assets.js';
import { opt } from '../design/loader.js';
import { ENEMIES, GROUPS, CAMP_BY_TYPE, BOSS_BY_ANCHOR } from './catalog.js';
import { tierAt, pickWeighted, damageTaken } from './rules.js';

const MAX_ROAMING = 6;          // groups alive around the player
const SPAWN_RING = [40, 80];    // m from the player
const DESPAWN = 130;
const CAMP_RANGE = 75;
const CAMP_RESPAWN = 180, BOSS_RESPAWN = 600; // s
const HOVER = 4.5;              // flyer height (m)
const LEASH = 40;

const GEO = {
  capsule: new THREE.CapsuleGeometry(0.5, 1, 6, 14),
  blob: new THREE.SphereGeometry(0.5, 18, 14),
  ring: new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2),
  shot: new THREE.SphereGeometry(1, 10, 8),
};
const RING_MAT = new THREE.MeshBasicMaterial({ color: '#ff4040', transparent: true, opacity: 0.7, depthWrite: false });
const SHOT_MAT = new THREE.MeshBasicMaterial({ color: '#ff00ff' }); // debug: the designer has not given this enemy a `shot`
const STAGGER = 1.4, BOSS_STAGGER = 2.4; // s off balance when the poise breaks
const TRAIL_EVERY = 0.05; // s between two trail particles of a shot

export class EnemyManager {
  constructor({ scene, terrain, collision, locations, design, spawnPoint, random = true, onDeath, onHurtPlayer, onCampCleared, vfx, audio }) {
    Object.assign(this, { scene, terrain, collision, locations, spawnPoint, random, onDeath, onHurtPlayer, onCampCleared, vfx, audio });
    this.design = design.enemies || {};
    this.group = new THREE.Group();
    this.group.name = 'enemies';
    scene.add(this.group);
    this.list = [];
    this.shots = [];
    this.models = {};
    this.shotLooks = {};
    this.materials = {};
    this.spawnTimer = 1;
    this.roaming = new Set();
    this.camps = [];
    this.buildCamps();
  }

  /** Loads every model the designer declared, so spawning stays synchronous. */
  async load() {
    await Promise.all(Object.entries(this.design.enemies || {}).map(async ([id, d]) => {
      if (!d.model || !ENEMIES[id]) return;
      try { this.models[id] = await loadModel(d.model); } catch (e) { console.error(`[design] inimigo ${id}: ${e.message}`); }
    }));
    // projectile looks (SCHEMA §35): a .glb or a glowing sphere
    await Promise.all(Object.entries(this.design.enemies || {}).map(async ([id, d]) => {
      const S = d.shot;
      if (!S) return;
      let model = null;
      if (S.model) try { model = (await loadModel(S.model))?.scene || null; } catch (e) { console.error(`[design] tiro de ${id}: ${e.message}`); }
      const color = new THREE.Color(S.color || '#ff00ff').multiplyScalar(opt(S.glow, 1));
      this.shotLooks[id] = { model, size: opt(S.size, 0.2), material: new THREE.MeshBasicMaterial({ color, toneMapped: opt(S.glow, 1) <= 1 }), trail: S.trail || null, spin: opt(S.spin, 0) };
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
        this.camps.push({ loc: an.loc.id, boss: true, slots: [{ type, pos: an.pos }], alive: [], wait: 0, active: false });
      }
    }
    for (const [loc, anchors] of byLoc) {
      const types = CAMP_BY_TYPE[anchors[0].loc.type] || CAMP_BY_TYPE.default;
      this.camps.push({ loc, boss: false, slots: anchors.map((a, i) => ({ type: types[i % types.length], pos: a.pos })), alive: [], wait: 0, active: false });
    }
  }

  /** Locations that have a clearable camp. */
  get campLocations() { return this.camps.filter((c) => !c.boss).map((c) => c.loc); }

  ground(x, z, y) {
    const t = this.terrain.heightAt(x, z);
    return this.collision.bvh ? Math.max(t, this.collision.floorAt(x, z, y + 0.8, 30)) : t;
  }

  material(color) {
    return (this.materials[color] ||= new THREE.MeshToonMaterial({ color }));
  }

  spawn(type, x, y, z, camp = null) {
    const def = ENEMIES[type];
    const d = this.design.enemies?.[type] || {};
    const height = opt(d.height, def.height), radius = opt(d.radius, def.radius);
    const e = {
      def, camp, height, radius, hp: def.hp, pos: new THREE.Vector3(x, y, z), home: new THREE.Vector3(x, y, z), yaw: Math.random() * 6.28,
      state: 'idle', t: Math.random() * 2, alt: def.behavior === 'flyer' ? HOVER : 0, shotsFired: 0, grounded: 0, flash: 0, anim: null,
      poise: def.poise, rush: null,
      knock: new THREE.Vector3(), object: new THREE.Group(),
    };
    const gltf = this.models[type];
    if (gltf) {
      const m = cloneSkinned(gltf.scene);
      m.scale.setScalar(opt(d.scale, 1));
      m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = !o.isSkinnedMesh; } });
      e.object.add(m);
      if (gltf.animations?.length) {
        e.mixer = new THREE.AnimationMixer(m);
        e.actions = {};
        for (const [role, name] of Object.entries(d.animations || {})) {
          const clip = THREE.AnimationClip.findByName(gltf.animations, name);
          if (clip) e.actions[role] = e.mixer.clipAction(clip);
          else console.warn(`[design] inimigo ${type}: clipe "${name}" não existe`);
        }
      }
    } else {
      const blob = def.debug.shape === 'blob';
      const m = new THREE.Mesh(GEO[def.debug.shape] || GEO.capsule, this.material(def.debug.color));
      if (blob) m.scale.set(radius * 2.2, height, radius * 2.2); else m.scale.set(radius * 2, height / 2, radius * 2);
      m.position.y = height / 2;
      m.castShadow = true;
      // a nose, so the facing is readable
      const nose = new THREE.Mesh(GEO.blob, this.material('#222222'));
      nose.scale.set(0.16, 0.16 * (m.scale.x / m.scale.y), 0.16);
      nose.position.set(0, 0.2, 0.5);
      m.add(nose);
      e.object.add(m);
      e.body = m;
    }
    e.ring = new THREE.Mesh(GEO.ring, RING_MAT);
    e.ring.visible = false;
    this.group.add(e.object, e.ring);
    this.list.push(e);
    this.play(e, 'idle');
    this.place(e, 0);
    return e;
  }

  play(e, role, once = false) {
    if (!e.actions) return;
    const a = e.actions[role] || e.actions[role === 'fly' ? 'move' : 'idle'];
    if (!a || (a === e.anim && !once)) return;
    e.anim?.fadeOut(0.15);
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    a.clampWhenFinished = once;
    a.fadeIn(0.15).play();
    e.anim = a;
  }

  remove(e) {
    this.group.remove(e.object, e.ring);
    e.mixer?.stopAllAction();
    const i = this.list.indexOf(e);
    if (i >= 0) this.list.splice(i, 1);
  }

  clearAll() {
    for (const e of [...this.list]) this.remove(e);
    for (const s of this.shots) this.group.remove(s.mesh);
    this.shots.length = 0;
    this.roaming.clear();
    for (const c of this.camps) { c.alive.length = 0; c.active = false; }
  }

  /**
   * Damage from the player. Returns the damage dealt (0 = could not be hit).
   * knock: speed (m/s) given to a common enemy; it slides about knock / 8 metres. poise: stance damage; when the
   * enemy's poise runs out it staggers, even in the middle of a wind-up or a rush, bosses included.
   */
  hit(e, raw, dirX, dirZ, knock = 4, poise = 10) {
    if (e.state === 'dead' || e.alt > 2.2) return 0;
    const dmg = damageTaken(raw, e.def.armor);
    e.hp -= dmg;
    e.flash = 0.12;
    const push = e.def.boss ? 0.6 : knock;
    e.knock.set(dirX * push, 0, dirZ * push);
    this.vfx?.emit('enemyHit', _v.copy(e.pos).setY(e.pos.y + e.height * 0.6));
    this.audio?.event('enemyHit');
    e.poise -= poise;
    if (e.hp <= 0) {
      e.state = 'dead'; e.t = 0.9; e.ring.visible = false; e.rush = null;
      this.play(e, 'death', true);
      this.vfx?.emit('enemyDeath', _v);
      this.audio?.event('enemyDeath');
      this.onDeath?.(e);
    } else if (e.poise <= 0) {
      e.poise = e.def.poise;
      this.stagger(e, e.def.boss ? BOSS_STAGGER : STAGGER);
      this.vfx?.emit('stagger', _v.copy(e.pos).setY(e.pos.y + e.height * 0.8));
      this.audio?.event('stagger');
    } else {
      if (!e.def.boss && e.state !== 'windup' && e.state !== 'rush') { e.state = 'hurt'; e.t = 0.25; this.play(e, 'hit', true); }
      else if (e.state === 'idle' || e.state === 'wander') e.state = 'chase';
    }
    return dmg;
  }

  shoot(e, player) {
    const from = _v.copy(e.pos).setY(e.pos.y + e.alt + e.height * 0.7);
    const big = e.def.behavior === 'flyer' && e.def.boss;
    const n = big && e.def.hp > 1000 ? 3 : 1;
    const look = this.shotLooks[e.def.id];
    for (let i = 0; i < n; i++) {
      let mesh;
      if (look?.model) { mesh = look.model.clone(true); mesh.scale.setScalar(look.size); }
      else { mesh = new THREE.Mesh(GEO.shot, look?.material || SHOT_MAT); mesh.scale.setScalar(look ? look.size : big ? 0.45 : 0.14); }
      mesh.position.copy(from);
      const vel = _w.copy(player.pos).setY(player.pos.y + 1).sub(from).normalize().multiplyScalar(e.def.shotSpeed * (big ? 0.8 : 1)).clone();
      vel.applyAxisAngle(_up, (i - (n - 1) / 2) * 0.22);
      this.group.add(mesh);
      this.shots.push({ mesh, vel, life: 2.5 * Math.max(1, 20 / e.def.shotSpeed), damage: e.def.damage, radius: big ? 0.9 : 0.5, homing: e.def.homing, look, puff: 0 });
    }
  }

  /** Off balance for a moment (deflected attack, broken poise): drops a wind-up or a rush. */
  stagger(e, seconds) {
    if (!e || e.state === 'dead') return;
    e.state = 'hurt'; e.t = seconds; e.rush = null;
    this.play(e, e.actions?.stagger ? 'stagger' : 'hit', true);
  }

  update(dt, player) {
    if (dt <= 0) return;
    this.updateSpawning(dt, player);
    for (let i = this.list.length - 1; i >= 0; i--) this.updateEnemy(this.list[i], dt, player);
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const p = s.mesh.position;
      if (s.homing) { // turns towards the player at `homing` rad/s, same speed
        const speed = s.vel.length();
        _w.copy(player.pos).setY(player.pos.y + 1).sub(p).normalize().multiplyScalar(speed);
        s.vel.lerp(_w, Math.min(1, s.homing * dt)).setLength(speed);
      }
      p.addScaledVector(s.vel, dt);
      s.life -= dt;
      if (s.look) {
        if (s.look.spin) s.mesh.rotation.z += s.look.spin * dt;
        s.mesh.lookAt(_v.copy(p).add(s.vel));
        if (s.look.trail && (s.puff -= dt) <= 0) { s.puff = TRAIL_EVERY; this.vfx?.emit(s.look.trail, p, [-s.vel.x, -s.vel.y, -s.vel.z]); }
      }
      const hit = Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < s.radius && Math.abs(p.y - player.pos.y - 0.9) < 1.2;
      if (hit) this.onHurtPlayer?.(s.damage, p);
      if (hit || s.life <= 0 || p.y < this.terrain.heightAt(p.x, p.z)) {
        if (hit || s.life > 0) this.vfx?.emit('shotHit', p);
        this.group.remove(s.mesh); this.shots.splice(i, 1);
      }
    }
  }

  updateEnemy(e, dt, player) {
    const def = e.def;
    if (e.freeze > 0) { e.freeze -= dt; dt *= 0.06; } // hit-stop: the one that was hit stops with the blade
    e.t -= dt;
    e.mixer?.update(dt);
    if (e.state === 'dead') {
      e.alt = Math.max(0, e.alt - 8 * dt);
      if (e.t < 0.5) e.object.scale.setScalar(Math.max(0.01, e.t / 0.5));
      this.place(e, dt);
      if (e.t <= 0) this.remove(e);
      return;
    }
    const dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z;
    const dist = Math.hypot(dx, dz), dy = Math.abs(player.pos.y - e.pos.y);
    const toPlayer = Math.atan2(dx, dz);
    const fromHome = Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z);
    const flyer = def.behavior === 'flyer';
    // flyers alternate: three volleys in the air, then a while on the ground (the melee window)
    if (flyer) {
      e.grounded -= dt;
      if (e.shotsFired >= 3 && e.state !== 'windup') { e.shotsFired = 0; e.grounded = 7; }
      const target = e.grounded > 0 ? 0 : HOVER;
      e.alt += Math.max(-5 * dt, Math.min(5 * dt, target - e.alt));
    }
    const ranged = def.behavior === 'ranged' || def.behavior === 'caster' || (flyer && e.alt > 2.2);
    const reach = ranged ? def.range : Math.min(def.range, 3) + e.radius;
    let move = 0, speed = def.speed, face = null;

    switch (e.state) {
      case 'idle':
      case 'wander':
        if (dist < def.aggro && dy < 8) { e.state = 'chase'; break; }
        if (e.t <= 0) {
          e.state = e.state === 'idle' ? 'wander' : 'idle';
          e.t = 1.5 + Math.random() * 3;
          e.yaw = fromHome > 6 ? Math.atan2(e.home.x - e.pos.x, e.home.z - e.pos.z) : Math.random() * 6.28;
        }
        if (e.state === 'wander') { move = 1; speed *= 0.35; face = e.yaw; }
        break;
      case 'chase':
        face = toPlayer;
        if (dist > def.aggro * 1.8 || fromHome > LEASH) { e.state = 'return'; break; }
        if (def.behavior === 'charger' && dist > reach + 1.5 && dist <= def.rushRange && dy < 2.5 && e.t <= 0) {
          e.state = 'windup'; e.t = def.windup; e.rush = { hit: false };
          this.play(e, 'attack', true);
        } else if (def.behavior === 'caster' && dist < def.range * 0.45) {
          face = toPlayer + Math.PI; move = 1; // backs away to keep the distance
        } else if (dist <= reach && (ranged || dy < 2.5)) {
          e.state = 'windup'; e.t = def.windup; e.rush = null;
          this.play(e, 'attack', true);
        } else move = 1;
        break;
      case 'rush': // straight line at rushSpeed, locked direction; hits once on contact
        face = e.yaw; move = 1; speed = def.rushSpeed;
        if (!e.rush.hit && dist < e.radius + 0.9 && dy < 2.5) { e.rush.hit = true; this.onHurtPlayer?.(def.damage, e.pos, e); }
        if (e.t <= 0) { e.state = 'recover'; e.t = def.cooldown; e.rush = null; }
        break;
      case 'return':
        face = Math.atan2(e.home.x - e.pos.x, e.home.z - e.pos.z);
        move = 1;
        e.hp = Math.min(def.hp, e.hp + def.hp * 0.3 * dt);
        if (fromHome < 2) { e.state = 'idle'; e.t = 2; }
        break;
      case 'windup':
        face = toPlayer;
        if (e.t <= 0 && e.rush) {
          // runs a bit past where the player stood
          e.state = 'rush'; e.t = Math.min(1.6, (dist + 3) / def.rushSpeed); e.yaw = toPlayer;
          this.play(e, e.actions?.rush ? 'rush' : 'run');
          break;
        }
        if (e.t <= 0) {
          if (ranged) { this.shoot(e, player); if (flyer) e.shotsFired++; }
          else if (dist <= reach + 0.5 && dy < 2.5) this.onHurtPlayer?.(def.damage, e.pos, e);
          e.state = 'recover'; e.t = def.cooldown;
        }
        break;
      case 'recover':
      case 'hurt':
        face = e.state === 'recover' ? toPlayer : null;
        if (e.t <= 0) e.state = 'chase';
        break;
    }

    if (face !== null && e.state !== 'rush') {
      const back = def.behavior === 'caster' && move && e.state === 'chase' && dist < def.range * 0.45;
      const want = back ? toPlayer : face; // backing away still looks at the player
      const d = Math.atan2(Math.sin(want - e.yaw), Math.cos(want - e.yaw));
      e.yaw += d * Math.min(1, dt * 8);
    }
    // movement: own locomotion + knockback, never into water, pushed out of walls
    let vx = e.knock.x, vz = e.knock.z;
    e.knock.multiplyScalar(Math.max(0, 1 - 8 * dt));
    if (move) { vx += Math.sin(face) * speed; vz += Math.cos(face) * speed; }
    // keep a little personal space between enemies
    for (const o of this.list) {
      if (o === e || o.state === 'dead') continue;
      const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, d = Math.hypot(ox, oz), min = e.radius + o.radius;
      if (d < min && d > 0.001) { vx += (ox / d) * (min - d) * 6; vz += (oz / d) * (min - d) * 6; }
    }
    if (vx || vz) {
      const nx = e.pos.x + vx * dt, nz = e.pos.z + vz * dt;
      const h = this.ground(nx, nz, e.pos.y);
      if (e.alt > 1 || (h > this.terrain.waterLevel - 0.2 && h - e.pos.y < 1)) {
        _v.set(nx, e.pos.y, nz);
        if (e.alt < 1) this.collision.pushOut(_v, e.radius, e.height);
        e.pos.x = _v.x; e.pos.z = _v.z;
      }
    }
    const floor = this.ground(e.pos.x, e.pos.z, e.pos.y);
    e.pos.y += Math.max(-12 * dt, floor - e.pos.y);

    if (e.state !== 'windup' && e.state !== 'hurt' && e.state !== 'rush' && !(e.state === 'recover' && e.anim?.isRunning())) this.play(e, e.alt > 1 ? 'fly' : move ? (speed > 3 ? 'run' : 'move') : 'idle');
    e.moving = move;
    e.ring.visible = e.state === 'windup' && !ranged && !e.rush;
    if (e.ring.visible) { e.ring.position.set(e.pos.x, e.pos.y + 0.06, e.pos.z); e.ring.scale.setScalar((reach + 0.2) * (1 - Math.max(0, e.t) / def.windup * 0.6)); }
    this.place(e, dt);
  }

  place(e, dt) {
    e.object.position.copy(e.pos);
    e.object.position.y += e.alt;
    e.object.rotation.y = e.yaw;
    if (!e.body) return;
    // placeholder motion: slimes hop, hits blink
    if (e.def.behavior === 'hop') {
      e.hop = (e.hop || 0) + (e.moving ? dt * 7 : dt * 2.5);
      const s = Math.abs(Math.sin(e.hop));
      e.body.position.y = e.height / 2 + (e.moving ? s * 0.45 : 0);
      e.body.scale.y = e.height * (0.85 + s * 0.3);
    }
    e.flash = Math.max(0, e.flash - dt);
    e.body.material = this.material(e.flash > 0 ? '#ffffff' : e.def.debug.color);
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
        } else if (!near && left.every((e) => e.state === 'idle' || e.state === 'wander')) {
          for (const e of left) this.remove(e);
          c.active = false; c.alive.length = 0;
        }
      } else if (near && c.wait <= 0 && this.random) {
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
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
