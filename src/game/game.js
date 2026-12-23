/** Glue of the gameplay systems: combat, enemies, loot, economy, NPC dialogs, quests, puzzles, chests, saving. */
import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { ENEMIES, PLAYER, SHOP, MERCHANTS, NPC_GREETINGS } from './catalog.js';
import { rollCoins, inArc } from './rules.js';
import { Wallet } from './economy.js';
import { QuestBoard } from './quests.js';
import { SequencePuzzle } from './puzzles.js';
import { EnemyManager } from './enemies.js';
import { Npcs } from './npcs.js';
import { GameUI } from '../ui/gameui.js';
import { SwordState } from './swordState.js';
import { createWeapon } from '../character/weapon.js';
import { Spirit, SPIRIT } from './spirit.js';
import { SpiritFire } from '../vfx/spiritFire.js';

const STORE = 'gn.game.v1';

export class Game {
  constructor(ctx) {
    Object.assign(this, ctx); // design, scene, camera, hud, hudRoot, hero, animator, player, terrain, collision, locations, vfx, audio, input, spawnPoint, random, onModal, onRespawn
    let save;
    try { save = JSON.parse(localStorage.getItem(STORE)); } catch { /* corrupt or private mode */ }
    this.save = save || {};
    this.save.wallet ||= {}; this.save.quests ||= {}; this.save.chests ||= []; this.save.puzzles ||= {};
    const persist = () => this.persist();
    this.wallet = new Wallet(this.save.wallet, persist);
    this.ui = new GameUI(this.hudRoot, this.design);
    this.ui.onClose = () => { this.modal = false; this.onModal(false); if (this.npcs) this.npcs.talking = null; };
    this.modal = false;

    this.enemies = new EnemyManager({
      scene: this.scene, terrain: this.terrain, collision: this.collision, locations: this.locations, design: this.design,
      spawnPoint: this.spawnPoint, random: this.random, vfx: this.vfx, audio: this.audio,
      onDeath: (e) => this.onKill(e), onHurtPlayer: (dmg, from, attacker) => this.hurt(dmg, from, attacker), onCampCleared: (loc) => this.progress('camp', loc),
    });
    this.npcs = new Npcs({ scene: this.scene, locations: this.locations, design: this.design });

    const locs = this.locations.list.map((L) => ({ id: L.id, name: L.name }));
    this.puzzleAnchors = {};
    for (const a of this.locations.anchors) if (a.kind === 'puzzle') (this.puzzleAnchors[a.loc.id] ||= []).push(a.a.id);
    this.puzzles = {};
    this.quests = new QuestBoard(this.save.quests, {
      enemies: Object.values(ENEMIES), locations: locs, puzzles: Object.keys(this.puzzleAnchors).filter((k) => this.puzzleAnchors[k].length > 1),
      camps: this.enemies.campLocations, npcs: this.npcs.list,
    }, Math.random, persist);

    this.hp = this.maxHp;
    this.combo = 0; this.attackT = 0; this.sinceAttack = 9; this.hitIn = -1; this.invuln = 0; this.calm = 99; this.dead = 0; this.saveT = 10;
    this.sinceDash = 9; this.combatT = 0;
    this.baseStamina = this.player.staminaMax;
    this.applyUpgrades();
    this.spirit = new Spirit();
    this.fire = new SpiritFire(this.design.vfx.spirit, this.scene);
    this.waves = [];
    this.pendingCast = null;
    this.dashPuff = 0;
    this.hurtT = 0;
    this.stun = 0;         // s without control after a blow
    this.down = null;      // { t, rise }: knocked down, gets up at `rise`

    const chain = this.locations.onInteract;
    this.locations.onInteract = (ev) => { chain?.(ev); this.interact(ev); };
  }

  async load() {
    await Promise.all([this.enemies.load(), this.npcs.load()]);
    try { this.weapon = await createWeapon(this.design.weapon, this.hero); } catch (e) { console.error(`[design] arma: ${e.message}`); }
    if (this.weapon) {
      this.sword = new SwordState(this.design.weapon);
      this.weapon.onStow = () => { this.sword.reset(); this.pendingCast = null; };
      this.weapon.onFire = (kind, pos, dt, level) => {
        if (kind === 'ignite') { this.vfx.emit('swordIgnite', pos); this.audio.event('swordIgnite'); }
        else this.vfx.stream(kind === 'cut' ? 'slashEmber' : 'swordEmber', pos, dt * level, true);
      };
    }
    // &spawn=slime_red,goblin : group in front of the player (testing)
    const list = new URLSearchParams(location.search).get('spawn')?.split(',').filter((t) => ENEMIES[t]);
    if (list?.length) this.enemies.spawnGroup(list, this.player.pos.x + Math.sin(this.player.yaw) * 7, this.player.pos.z + Math.cos(this.player.yaw) * 7);
  }

  persist() { try { localStorage.setItem(STORE, JSON.stringify(this.save)); } catch { /* private mode */ } }

  get maxHp() { return PLAYER.hp + this.wallet.count('hp') * 20; }
  get attackPower() { return PLAYER.attack + this.wallet.count('attack') * 5; }
  applyUpgrades() {
    this.player.staminaMax = this.baseStamina + this.wallet.count('stamina') * 15;
  }

  earn(n, source) {
    this.wallet.earn(n);
    this.ui.drop(n, source);
    this.audio.event('coin');
  }

  // ------------------------------------------------------------------ combat
  attack() {
    const p = this.player;
    if (this.dead > 0 || this.stun > 0 || p.swimming || p.climbing || p.gliding || p.boating) return;
    // draw / next slash / special, timed by the animation
    if (this.sword) return this.sword.press({ air: !p.grounded && p.airTime > 0.15, dash: this.sinceDash < 0.35 });
    if (this.attackT > 0 || p.dashing) return;
    this.combo = this.sinceAttack < PLAYER.comboReset ? (this.combo + 1) % PLAYER.comboTime.length : 0;
    this.attackT = PLAYER.comboTime[this.combo];
    this.sinceAttack = 0;
    this.hitIn = PLAYER.hitAt;
    this.swing();
  }

  /** Combo damage multiplier: the last slash of the combo (the finisher) always gets the last value, however long the combo is. */
  comboMult() {
    const D = PLAYER.comboDamage, n = this.sword?.combos.length ?? D.length, c = Math.max(0, this.combo);
    return c >= n - 1 ? D[D.length - 1] : D[Math.min(c, D.length - 2)];
  }

  /** Start of a swing: aim assist, sound and effects. */
  swing(move) {
    const p = this.player;
    // aim assist: face the closest enemy within reach
    let best = null, bd = PLAYER.range + 1.5;
    for (const e of this.enemies.list) {
      if (e.state === 'dead' || e.alt > 2.2) continue;
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) - e.radius;
      if (d < bd && Math.abs(e.pos.y - p.pos.y) < 3) { bd = d; best = e; }
    }
    if (best) p.yaw = Math.atan2(best.pos.x - p.pos.x, best.pos.z - p.pos.z);
    this.animator.attack?.(this.combo);
    this.audio.event({ charged: 'chargedAttack', tackle: 'tackle', counter: 'chargedAttack', special: 'charge' }[move] || 'attack');
    const big = move === 'charged' ? 0.8 + 0.2 * Math.max(1, this.sword?.chargeLevel || 1) : 1; // bigger arc per charge level
    if (move === 'special') return; // its light is the fire of the cast and the crater
    this.vfx.emit({ iai: 'iai', charged: 'charged', air: 'airSlash', tackle: 'tackle', counter: 'iai', spin: 'attack2' }[move] || `attack${this.combo + 1}`, _at(p, 1), [Math.sin(p.yaw), 0, Math.cos(p.yaw)], big);
  }

  updateSword(dt, active) {
    if (!this.sword) return;
    const p = this.player, W = this.weapon, moving = p.speed > 0.6;
    const canFight = active && this.dead <= 0 && this.stun <= 0 && !p.swimming && !p.climbing && !p.gliding && !p.boating;
    this.sword.block(canFight && this.input.held('block'));
    // idle flourish: only when nothing is happening
    this.sword.calm = !moving && this.dead <= 0 && this.combatT <= 0 && this.stun <= 0 && !this.enemies.list.some((e) => e.state !== 'dead' && e.pos.distanceToSquared(p.pos) < 324);
    // a sheathe that only exists as a full-body clip waits for the hero to stand still
    if (moving && this.sword.state === 'ready' && W.clips.has('sheathe') && !this.design.weapon.moves.sheathe.keys) this.sword.idle = Math.min(this.sword.idle, this.design.weapon.sheatheAfter - 0.1);
    // hit-stop: the blade bites for a moment when it lands
    this.hitStop = Math.max(0, (this.hitStop || 0) - dt);
    p.driveRate = this.hitStop > 0 ? 0.05 : 1;
    const ax = this.input.axes(), away = active && Math.hypot(ax.x, ax.y) > 0.3;
    for (const ev of this.sword.update(this.hitStop > 0 ? dt * 0.05 : dt, canFight && this.input.held('attack'), away)) {
      if (ev.type === 'move') {
        W.play(ev.name);
        const M = this.design.weapon.moves[ev.name];
        if (ev.name === 'air' && M.slam && !p.grounded) p.vel.y = Math.min(p.vel.y, -opt(M.slam.fall, 18)); // plunging slam
        if (/^slash/.test(ev.name)) { this.combo = this.sword.combo; this.swing(ev.name); }
        else if (/^(iai|charged|air|dashcut|tackle|spin|counter|special)$/.test(ev.name)) { this.combo = 0; this.swing(ev.name); }
        else if (ev.name === 'draw' || ev.name === 'sheathe') this.audio.event(ev.name === 'draw' ? 'swordDraw' : 'swordSheathe');
        else if (ev.name === 'charge') this.audio.event('charge');
        if (ev.name === 'special') { this.fire.ring(p.pos, 2.4, 0.4); this.audio.event('spiritAwaken'); }
      } else if (ev.type === 'chargeLevel') {
        this.audio.event('chargeLevel', { pitch: 1 + 0.12 * (ev.level - 1) }); // each level a little higher
        this.vfx.emit(`chargeLevel${ev.level}`, _at(p, 1.1), [Math.sin(p.yaw), 0, Math.cos(p.yaw)]);
      } else if (ev.type === 'hit') {
        this.release(ev.move);
        // a slam waits for the ground (up to 1 s), then hits all around
        if (this.design.weapon.moves[ev.move]?.slam && !p.grounded) this.slam = { move: ev.move, t: 1 };
        else this.strike(ev.move);
      } else if (ev.type === 'lunge' && p.grounded && ev.distance !== undefined) this.step(ev);
      else if (ev.type === 'lunge' && p.grounded) {
        p.vel.x += Math.sin(p.yaw) * ev.speed;
        p.vel.z += Math.cos(p.yaw) * ev.speed;
      }
    }
    if (this.slam && (p.grounded || (this.slam.t -= dt) <= 0 || p.swimming)) { const m = this.slam.move; this.slam = null; if (!p.swimming) this.strike(m); }
    W.sync(this.sword.state, this.sword.t);
    if (this.orbit) this.orbit.actTo = cameraAt(this.design.weapon.moves[this.sword.state]?.camera, this.sword.t);
    // attacks and guard root the hero; a full-body clip would otherwise slide; a drawn greatsword slows the walk
    const st = this.sword.state;
    const M = this.design.weapon.moves[st];
    // after `cancel` the cut is over: a dodge may leave it
    const done = this.sword.attacking && M?.cancel !== undefined && this.sword.t >= M.cancel;
    p.moveScale = this.stun > 0 || this.dead > 0 ? 0 : done || st === 'flourish' ? 0.6 : st === 'block' || st === 'charge' || st === 'deflect' ? 0 : W.an.move && st !== 'ready' && st !== 'draw' && st !== 'sheathe' ? 0.12
      : st === 'ready' ? opt(this.design.weapon.carrySpeed, 1) : 1;
  }

  /** Attack step of a fixed distance, cut short in front of the enemy so the blade, not the body, reaches it. */
  step({ distance, duration = 0.15, from = 0 }) {
    const p = this.player, sx = Math.sin(p.yaw), sz = Math.cos(p.yaw);
    let d = distance;
    for (const e of this.enemies.list) {
      if (e.state === 'dead') continue;
      const ex = e.pos.x - p.pos.x, ez = e.pos.z - p.pos.z, ahead = ex * sx + ez * sz;
      if (ahead > 0 && Math.abs(ex * sz - ez * sx) < e.radius + 0.4) d = Math.min(d, Math.max(0, ahead - e.radius - 0.9));
    }
    p.drive = { x: sx, z: sz, t: from, T: duration, d };
  }

  strike(move) {
    const p = this.player, wide = move === 'charged', M = this.design.weapon?.moves[move];
    // charge level (1-3) of a released charge; 1 without levels
    const level = wide ? Math.max(1, this.sword?.chargeLevel || 1) : 1, levels = !!this.sword?.levels.length;
    const power = 0.8 + 0.2 * level; // effects, shake and hit-stop grow with the level
    const ahead = opt(M?.burstAt, 1.2);
    if (M?.burst) this.vfx.emit(M.burst, _at(p, 0.6).add(_v.set(Math.sin(p.yaw) * ahead, 0, Math.cos(p.yaw) * ahead)), [Math.sin(p.yaw), 0.6, Math.cos(p.yaw)], wide ? power : 1);
    let landed = false;
    const mult = wide && levels ? PLAYER.chargeDamage[level - 1] : PLAYER.moveDamage[move] ?? this.comboMult();
    const raw = this.attackPower * mult * this.spirit.power;
    const poise = wide ? (levels ? PLAYER.chargePoise[level - 1] : PLAYER.chargePoise[1]) : PLAYER.movePoise[/^slash/.test(move) ? 'slash' : move] ?? 10;
    const range = opt(M?.range, PLAYER.range + (wide ? 0.8 : 0)), arc = opt(M?.arc, wide ? 240 : PLAYER.arc);
    for (const e of [...this.enemies.list]) {
      if (Math.abs(e.pos.y - p.pos.y) > 3) continue;
      if (!inArc(p.pos.x, p.pos.z, p.yaw, e.pos.x, e.pos.z, range + e.radius, arc)) continue;
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) || 1;
      const dmg = this.enemies.hit(e, raw, (e.pos.x - p.pos.x) / d, (e.pos.z - p.pos.z) / d, M?.knock, poise);
      if (!dmg) continue;
      landed = true;
      e.freeze = opt(M?.hitStop, opt(this.design.weapon?.hitStop, 0)) * (wide ? power : 1);
      this.spirit.hit();
      this.fire.puff(_v.copy(e.pos).setY(e.pos.y + e.height * 0.3), 0.3 * power, 1.1 * power, 0.35);
      this.ui.damage(e.pos.x, e.pos.y + e.height, e.pos.z, dmg);
      if (this.weapon?.fire) this.vfx.emit('fireHit', _v.copy(e.pos).setY(e.pos.y + e.height * 0.55), [(e.pos.x - p.pos.x) / d, 0.5, (e.pos.z - p.pos.z) / d]);
    }
    if (landed) this.hitStop = opt(M?.hitStop, opt(this.design.weapon?.hitStop, 0)) * (wide ? power : 1);
    if (this.orbit && M?.shake && (landed || M.burst)) this.orbit.hit?.(M.shake * (landed ? 1 : 0.6), Math.sin(p.yaw), Math.cos(p.yaw));
    if (this.orbit && M?.shake && (landed || M.burst)) this.orbit.shake = Math.max(this.orbit.shake, Math.min(1, M.shake * (wide ? power : 1)));
  }

  // ------------------------------------------------------------------ blue fire (SCHEMA §36)
  /** Skill and ultimate are delivered by a sword move: the fire leaves the blade on its `hit` frame. */
  cast(kind) {
    const p = this.player, S = this.sword;
    if (!S || this.dead > 0 || p.swimming || p.climbing || p.gliding || p.boating || S.attacking || this.pendingCast) return false;
    if (kind === 'eruption' ? !this.spirit.ultimate() : !this.spirit.skill()) return false;
    const special = kind === 'eruption' && S.has('special');
    const move = special ? 'special' : !S.drawn && S.has('iai') ? 'iai' : kind === 'eruption' ? 'charged' : S.combos[Math.min(2, S.combos.length - 1)];
    this.pendingCast = kind;
    S.combo = -1; S.queued = false; S.idle = 0;
    if (kind === 'eruption') { S.chargeLevel = S.levels.length; this.ui.banner('Despertar', 'a chama azul responde'); }
    if (special) S.chain(move); else S.start(move);
    this.fire.ring(p.pos, kind === 'eruption' ? 2.4 : 1.2, 0.4); // anticipation
    this.audio.event(kind === 'eruption' ? 'spiritAwaken' : 'spiritCast');
    return true;
  }

  release(move) {
    const p = this.player, cast = this.pendingCast, awake = this.spirit.awakened > 0;
    this.pendingCast = null;
    if (cast === 'eruption') return this.erupt();
    if (cast === 'wave') this.launch(SPIRIT.skillDamage, 1.5);
    else if (awake && /^(slash|iai|charged)/.test(move)) this.launch(SPIRIT.awakenWaveDamage, 0.95);
    else if (move === 'charged' && (this.sword?.chargeLevel || 0) >= 3) this.launch(SPIRIT.skillDamage * 0.6, 1.2);
  }

  launch(damage, size) {
    const p = this.player;
    const from = _at(p, 0.95).add(_v.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)));
    this.fire.crescent(from, p.yaw, size, SPIRIT.waveSpeed, SPIRIT.waveLife, (Math.random() - 0.5) * 0.7);
    this.waves.push({ x: from.x, z: from.z, y: p.pos.y, sx: Math.sin(p.yaw), sz: Math.cos(p.yaw), t: 0, damage, width: SPIRIT.waveWidth * size / 1.5, hit: new Set() });
    this.audio.event('spiritWave');
  }

  erupt() {
    const p = this.player;
    this.fire.pillar(p.pos, SPIRIT.eruptionRadius * 0.6, 4.6);
    this.vfx.emit('spiritBurst', _at(p, 0.5));
    this.audio.event('spiritBurst');
    this.orbit.shake = 1;
    this.hitStop = 0.14;
    for (const e of [...this.enemies.list]) {
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      if (d > SPIRIT.eruptionRadius + e.radius || Math.abs(e.pos.y - p.pos.y) > 4) continue;
      this.strikeWith(e, SPIRIT.eruptionDamage, (e.pos.x - p.pos.x) / (d || 1), (e.pos.z - p.pos.z) / (d || 1), 11, 100);
    }
  }

  /** Elemental damage on one enemy, with number and impact fire. */
  strikeWith(e, mult, dx, dz, knock, poise) {
    const dmg = this.enemies.hit(e, this.attackPower * mult * this.spirit.power, dx, dz, knock, poise);
    if (!dmg) return;
    this.ui.damage(e.pos.x, e.pos.y + e.height, e.pos.z, dmg);
    _v.copy(e.pos).setY(e.pos.y + e.height * 0.3);
    this.fire.puff(_v, 0.45, 1.6, 0.45);
    this.vfx.emit('spiritHit', _v.setY(e.pos.y + e.height * 0.55), [dx, 0.5, dz]);
  }

  /** Waves in flight, body flames, dash fire, embers, light and heat haze. */
  updateSpirit(dt) {
    if (dt <= 0) return;
    const p = this.player, S = this.spirit, F = this.fire, sword = this.sword;
    S.update(dt);
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.t += dt;
      const step = SPIRIT.waveSpeed * dt;
      w.x += w.sx * step; w.z += w.sz * step;
      for (const e of [...this.enemies.list]) {
        if (w.hit.has(e) || e.state === 'dead' || Math.abs(e.pos.y - w.y) > 3) continue;
        const ex = e.pos.x - w.x, ez = e.pos.z - w.z;
        if (Math.abs(ex * w.sx + ez * w.sz) > e.radius + step || Math.abs(ex * w.sz - ez * w.sx) > e.radius + w.width / 2) continue;
        w.hit.add(e);
        this.strikeWith(e, w.damage, w.sx, w.sz, 6, 30);
      }
      if (w.t > SPIRIT.waveLife) this.waves.splice(i, 1);
    }
    const awake = S.awakened > 0, st = sword?.state || 'sheathed';
    let want = awake ? 0.9 : 0;
    if (this.pendingCast) want = 1;
    else if (st === 'charge' || st === 'tackle') want = Math.max(want, 0.45 + 0.18 * (sword.levelAt?.(sword.charged) || 0));
    else if (sword?.attacking) want = Math.max(want, 0.5);
    else if (sword?.drawn) want = Math.max(want, 0.24);
    const hidden = p.swimming || p.boating || this.dead > 0;
    if (hidden) want = 0;
    const lean = _lean.set(-p.vel.x * 0.05, 0, -p.vel.z * 0.05);
    const bone = (n) => this.hero.vrm?.humanoid.getRawBoneNode(n);
    for (const side of ['left', 'right']) {
      const hand = bone(`${side}Hand`), fore = bone(`${side}LowerArm`);
      if (!hand || !fore) continue;
      hand.getWorldPosition(_h); fore.getWorldPosition(_f);
      F.attach(`${side}Hand`, _h, 0.1, 0.42, want, dt, lean);
      F.attach(`${side}Arm`, _f.lerp(_h, 0.55), 0.075, 0.3, want * 0.6, dt, lean);
    }
    F.attach('aura', p.pos, 0.62, 2.45, awake && !hidden ? 0.55 : st === 'charge' ? 0.25 * want : 0, dt, lean, true);
    if (awake) {
      this.vfx.stream('spiritEmber', _at(p, 0.3), dt, true);
      for (const side of ['left', 'right']) { const foot = bone(`${side}Foot`); if (foot && p.speed > 3 && p.grounded && Math.random() < dt * 9) F.puff(foot.getWorldPosition(_h), 0.13, 0.5, 0.4); }
    }
    // the dodge leaves a trail of fire
    if (p.dashing && !hidden) {
      if ((this.dashPuff -= dt) <= 0) {
        this.dashPuff = 0.028;
        F.puff(_at(p, 0.15 + Math.random() * 0.3), 0.3, 1.15, 0.38);
        this.vfx.emit('spiritHit', _at(p, 0.7));
      }
    } else this.dashPuff = 0;
    // the two keepsakes burn all the time: the heroine reads as hers even standing still
    this.marks ||= [['ChamaBroche', 0.042, 0.17], ['ChamaLanterna', 0.024, 0.075]].map(([name, r, h]) => ({ name, r, h, node: this.hero.root.getObjectByName(name) })).filter((m) => m.node);
    for (const m of this.marks) F.attach(m.name, m.node.getWorldPosition(_h), m.r * (awake ? 1.5 : 1), m.h * (awake ? 1.6 : 1), p.swimming ? 0 : 0.85, dt, lean);
    const life = this.animator.life;
    if (life) {
      this.hurtT -= dt;
      const talking = this.npcs.talking;
      life.mood = this.hurtT > 0 || this.dead > 0 ? 'hurt' : awake ? 'awake' : sword?.attacking || this.combatT > 4 ? 'fight' : talking ? 'smile' : 'calm';
    }
    F.glow(_at(p, 0.15).addScaledVector(_lean.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)), -0.9), awake ? 0.7 : want > 0.45 ? want * 0.5 : 0);
    F.update(dt);
    this.updateHaze(awake ? 1 : want > 0.45 ? want : 0);
  }

  updateHaze(power) {
    const H = this.haze;
    if (!H) return;
    const put = (i, pos, radius, strength) => {
      const h = H.uHaze.value[i];
      _h.copy(pos).project(this.camera);
      const d = this.camera.position.distanceTo(pos);
      if (strength <= 0 || _h.z > 1) return h.set(0, 0, 0, 0);
      h.set(_h.x * 0.5 + 0.5, _h.y * 0.5 + 0.5, radius / (d * Math.tan((this.camera.fov * Math.PI) / 360) * 2), strength);
    };
    this.camera.updateMatrixWorld();
    put(0, _at(this.player, 1.9), 0.55, power * 0.0014);
    put(1, this.fire.light.position, 2.6, this.fire.flash * 0.009);
    H.uAspect.value = this.camera.aspect;
    H.uTime.value = this.fire.time;
  }

  hurt(dmg, from, attacker) {
    const p = this.player;
    if (this.dead > 0 || this.invuln > 0 || p.dashing) return; // dashing dodges
    // the guard only covers the front
    const facing = Math.cos(Math.atan2(from.x - p.pos.x, from.z - p.pos.z) - p.yaw) > 0.1;
    const guard = facing ? this.sword?.guard() : null;
    if (guard === 'deflect') {
      this.invuln = 0.25;
      this.audio.event('deflect');
      this.vfx.emit('deflect', _at(p, 1.1), [Math.sin(p.yaw), 0, Math.cos(p.yaw)]);
      this.enemies.stagger(attacker, 1.4);
      return;
    }
    if (guard === 'block') {
      dmg = Math.max(1, Math.round(dmg * (1 - PLAYER.blockReduction)));
      this.audio.event('block');
      this.vfx.emit('block', _at(p, 1.1), [Math.sin(p.yaw), 0, Math.cos(p.yaw)]);
    }
    // hyper armor (SCHEMA §35): inside the move's `armor` window the hit is softened and does not push the hero
    const A = this.sword && this.design.weapon.moves[this.sword.state]?.armor;
    const armored = !guard && A && this.sword.t >= A[0] && this.sword.t <= A[1];
    if (armored) {
      dmg = Math.max(1, Math.round(dmg * (1 - PLAYER.armorReduction)));
      this.audio.event('armorHit');
      this.vfx.emit('armorHit', _at(p, 1.1), [Math.sin(p.yaw), 0, Math.cos(p.yaw)]);
    }
    this.hp -= dmg;
    this.hurtT = 0.7;
    this.invuln = armored ? 0.3 : 0.6;
    this.calm = 0;
    const dx = p.pos.x - from.x, dz = p.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
    if (this.hp > 0 && !armored) this.flinch(dmg, dx / d, dz / d, guard, attacker);
    this.ui.hurt();
    this.audio.event('playerHurt');
    this.vfx.emit('playerHurt', _at(p, 1));
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = Math.max(3, this.react('death', dx / d, dz / d) + 0.9);
      this.ui.banner('Você caiu', 'voltando ao último ponto seguro…');
      this.audio.event('playerDeath');
    }
  }

  /** Whole-body reaction to a blow that pushes along (x, z). The clip's `push` moves the hero, so the feet stay planted. */
  react(role, x, z, facing = -1) {
    const p = this.player, secs = this.animator.react?.(role) || 0;
    this.sword?.interrupt(); this.pendingCast = null; this.slam = null;
    if (!secs) return 0;
    p.yaw = Math.atan2(x * facing, z * facing);
    const push = this.animator.roles[role].push;
    if (push && p.grounded) p.drive = { x, z, t: 0, T: push.duration, d: push.distance };
    return secs;
  }

  /** Not armored: a short stagger, or thrown to the ground by the heavy blows. */
  flinch(dmg, x, z, guard, attacker) {
    const p = this.player;
    this.orbit?.hit?.(guard ? 0.3 : 0.55, x, z);
    if (guard) { if (p.grounded) p.drive = { x, z, t: 0, T: 0.16, d: 0.3 }; return; }
    const heavy = dmg >= this.maxHp * PLAYER.knockdownAt || attacker?.def.boss || attacker?.state === 'rush';
    const front = Math.cos(Math.atan2(-x, -z) - p.yaw) > -0.2;
    const can = !p.swimming && !p.climbing && !p.gliding && !p.boating;
    const secs = can ? this.react(heavy ? 'knockdown' : front ? 'hurt' : 'hurtBack', x, z, heavy || front ? -1 : 1) : 0;
    if (!secs) { p.vel.x += x * 5; p.vel.z += z * 5; return; }
    if (heavy && this.animator.seconds('getup')) {
      this.down = { t: 0, rise: secs };
      this.stun = secs + PLAYER.riseAt;
      this.invuln = secs + this.animator.seconds('getup') + 0.25;
      if (this.orbit) this.orbit.shake = Math.max(this.orbit.shake, 0.6);
    } else this.stun = PLAYER.stunHurt;
  }

  updateReaction(dt) {
    const p = this.player, A = this.animator;
    this.stun = Math.max(0, this.stun - dt);
    if (this.down && (this.down.t += dt) >= this.down.rise) { this.down = null; if (this.dead <= 0) { A.react('getup'); this.stun = PLAYER.riseAt; } }
    // control is back: moving, dodging or fighting takes over from the end of the clip
    if (A.reaction && this.stun <= 0 && this.dead <= 0 && (p.speed > 0.6 || p.dashing || !p.grounded || this.sword?.attacking || this.sword?.guarding)) A.react(null);
  }

  respawn() {
    const p = this.player.pos;
    const wp = this.locations.waypoints.filter((w) => w.active)
      .sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))[0];
    this.enemies.clearAll();
    this.animator.react?.(null); this.stun = 0; this.down = null;
    this.weapon?.stow();
    this.spirit.reset();
    this.pendingCast = null;
    this.waves.length = 0;
    this.hp = this.maxHp;
    this.onRespawn(wp);
  }

  potion() {
    if (this.dead > 0 || this.hp >= this.maxHp || !this.save.wallet.potions) return;
    this.save.wallet.potions--;
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.6);
    this.audio.event('potion');
    this.vfx.emit('potion', _at(this.player, 0.5));
    this.persist();
  }

  onKill(e) {
    this.earn(rollCoins(e.def), e.def.name);
    this.vfx.emit('coinDrop', e.pos.clone().setY(e.pos.y + 0.6));
    this.progress('kill', e.def.id);
    const wanted = this.save.quests.active.some((q) => q.type === 'gather' && q.target === e.def.id && q.status === 'active');
    if (wanted && Math.random() < 0.7) { this.ui.drop(1, e.def.name, e.def.loot); this.progress('loot', e.def.id); }
  }

  // ------------------------------------------------------------------ quests / interaction
  progress(kind, target) {
    for (const q of this.quests.event(kind, target)) {
      const d = this.quests.describe(q);
      if (q.status === 'ready') { this.ui.banner('Missão cumprida', `${d.title} — volte para receber`); this.audio.event('questReady'); }
    }
  }

  interact(ev) {
    const id = `${ev.location}/${ev.anchor}`;
    if (ev.kind === 'npc') this.talk(this.npcs.list.find((n) => n.id === id));
    else if (ev.kind === 'puzzle') this.press(ev.location, ev.anchor);
    else if (ev.kind === 'chest') {
      if (this.save.chests.includes(id)) return this.ui.banner('Baú vazio', '');
      this.save.chests.push(id);
      this.earn(40 + Math.floor(Math.random() * 80), 'Baú');
    }
  }

  press(loc, anchor) {
    const ids = this.puzzleAnchors[loc];
    if (!ids || ids.length < 2) return;
    if ((this.save.puzzles[loc] || 0) > this.save.quests.time && !this.questFor('puzzle', loc)) return this.ui.banner('Os mecanismos descansam', 'volte mais tarde');
    const p = (this.puzzles[loc] ||= new SequencePuzzle(ids));
    const r = p.press(anchor);
    if (r === 'step') this.ui.banner('Um estalo…', `${p.step}/${p.order.length}`);
    else if (r === 'wrong') { this.ui.banner('Tudo volta ao começo', 'ordem errada'); this.audio.event('puzzleFail'); }
    else {
      this.audio.event('puzzleSolved');
      this.vfx.emit('puzzleSolved', _at(this.player, 1));
      this.ui.banner('Enigma resolvido!', '');
      delete this.puzzles[loc]; // a new order next time
      this.save.puzzles[loc] = this.save.quests.time + 600;
      this.earn(100, 'Enigma');
      this.progress('puzzle', loc);
    }
  }

  questFor(type, target) { return this.save.quests.active.find((q) => q.type === type && q.target === target && q.status === 'active'); }

  openPanel(title, text, options) {
    if (!this.modal) { this.modal = true; this.onModal(true); }
    this.ui.panel(title, text, options);
  }
  closePanel() { if (this.modal) this.ui.close(); }

  talk(npc) {
    if (!npc) return;
    this.npcs.talking = npc; // plays its `talk` clip while the dialog is open
    this.progress('talk', npc.id);
    const Q = this.quests, bye = { label: 'Até logo', fn: () => this.closePanel() };
    const greet = this.design.npcs?.npcs?.[npc.id]?.greeting || NPC_GREETINGS[[...npc.id].reduce((s, c) => s + c.charCodeAt(0), 0) % NPC_GREETINGS.length];
    const options = [];
    let text = greet;
    const mine = Q.activeOf(npc.id);
    if (mine) {
      const d = Q.describe(mine);
      if (mine.status === 'active') {
        text = `E então? ${d.text} (${mine.progress}/${mine.count})`;
        options.push({ label: 'Desistir da missão', fn: () => { Q.abandon(mine.id); this.talk(npc); } });
      } else {
        const done = Q.turnIn(npc.id);
        text = done.reward ? 'Excelente trabalho! Aqui está sua recompensa.' : 'O tempo acabou… fica para a próxima.';
        if (done.reward) this.earn(done.reward, npc.name);
      }
    } else {
      const q = Q.offer(npc.id);
      if (q) {
        const d = Q.describe(q);
        text = `${greet}\n\n${d.title}\n${d.text}\nRecompensa: ${q.reward} mikis`;
        options.push({
          label: 'Aceitar missão',
          fn: () => {
            if (!Q.accept(npc.id)) return this.openPanel(npc.name, 'Você já tem missões demais. Termine alguma antes.', [bye]);
            if (q.type === 'puzzle') delete this.puzzles[q.target];
            this.audio.event('questAccept');
            this.closePanel();
          },
        }, { label: 'Recusar', fn: () => { Q.decline(npc.id); this.closePanel(); } });
      }
    }
    if (npc.id === this.design.boats?.licenseNpc) {
      if (this.save.license) text += '\n\nSua licença está em dia. Os barcos do cais são seus para navegar.';
      else options.push({
        label: 'Pedir licença de barco',
        fn: () => {
          this.save.license = true;
          this.persist();
          this.audio.event('license');
          this.openPanel(npc.name, 'Pronto, a licença é sua. Chegue perto de um barco e aperte o botão de interagir.', [bye]);
        },
      });
    }
    if (MERCHANTS.includes(npc.id)) options.push({ label: 'Comprar', fn: () => this.shop(npc) });
    options.push(bye);
    this.openPanel(npc.name, text, options);
  }

  shop(npc, note = 'O que vai levar?') {
    const W = this.wallet;
    this.openPanel(npc.name, `${note}\nVocê tem ${W.mikis} mikis e ${this.save.wallet.potions} poções.`, [
      ...SHOP.map((it) => ({
        label: it.id !== 'potion' && W.count(it.id) >= it.max ? `${it.name} — esgotado` : `${it.name} — ${W.price(it)} mikis`,
        fn: () => {
          const ok = W.buy(it);
          if (ok) { this.applyUpgrades(); if (it.id === 'hp') this.hp = this.maxHp; this.audio.event('purchase'); }
          this.shop(npc, ok ? 'Bom negócio!' : 'Não vai dar.');
        },
      })),
      { label: 'Voltar', fn: () => this.talk(npc) },
    ]);
  }

  journal() {
    const Q = this.quests, active = this.save.quests.active;
    const text = active.length ? active.map((q) => {
      const d = Q.describe(q), giver = this.npcs.list.find((n) => n.id === q.giver)?.name;
      const state = q.status === 'ready' ? `pronta — volte a ${giver}` : q.status === 'failed' ? 'falhou' : `${q.progress}/${q.count}`;
      return `${d.title} (${state})\n${d.text} · ${q.reward} mikis · de ${giver}`;
    }).join('\n\n') : 'Nenhuma missão ativa. Procure moradores com "!".';
    this.openPanel(`Diário · ${this.save.quests.done} concluídas`, text, [{ label: 'Fechar', fn: () => this.closePanel() }]);
  }

  /** Keys handled before the other UI ones; true = swallow the frame. */
  handleKeys() {
    if (this.modal) {
      if (this.input.tapped('quests') || this.input.hit('Escape')) this.closePanel();
      for (let i = 0; i < 6; i++) if (this.input.hit(`Digit${i + 1}`)) { this.ui.choose(i); break; }
      return true;
    }
    if (this.input.tapped('quests')) { this.journal(); return true; }
    return false;
  }

  /** Where each active quest points to (world x, z), or null. */
  targetOf(q) {
    const at = (x, z, glyph) => ({ x, z, glyph, color: q.status === 'ready' ? '#ffd400' : '#40e0ff' });
    if (q.status !== 'active') { const n = this.npcs.list.find((x) => x.id === q.giver); return n && at(n.pos.x, n.pos.z, '?'); }
    if (q.type === 'deliver') { const n = this.npcs.list.find((x) => x.id === q.target); return n && at(n.pos.x, n.pos.z, '!'); }
    if (['visit', 'race', 'puzzle', 'camp'].includes(q.type)) {
      const L = this.locations.list.find((x) => x.id === q.target);
      return L && at(L.position[0], L.position[1], '!');
    }
    // hunting: the closest living target, if any is around
    let best = null, bd = Infinity;
    for (const e of this.enemies.list) {
      const d = e.pos.distanceToSquared(this.player.pos);
      if (e.def.id === q.target && e.state !== 'dead' && d < bd) { best = e; bd = d; }
    }
    return best && at(best.pos.x, best.pos.z, '!');
  }

  markers() { return this.save.quests.active.map((q) => this.targetOf(q)).filter(Boolean); }

  /** Exploration, combat or boss theme (sounds.json → music). */
  updateMusic(dt) {
    let fight = false, boss = false;
    for (const e of this.enemies.list) {
      if (!['chase', 'windup', 'recover', 'hurt'].includes(e.state) || e.pos.distanceToSquared(this.player.pos) > 1600) continue;
      fight = true;
      if (e.camp?.boss) boss = true;
    }
    if (fight) { this.combatT = 5; this.bossFight = boss; } else this.combatT -= dt;
    this.audio.music(this.combatT > 0 ? (this.bossFight ? 'boss' : 'combat') : 'explore');
  }

  // ------------------------------------------------------------------ frame
  update(dt, active) {
    const p = this.player;
    if (dt > 0) {
      this.quests.tick(dt);
      this.attackT -= dt; this.sinceAttack += dt; this.invuln -= dt; this.calm += dt;
      this.sinceDash = p.dashing ? 0 : this.sinceDash + dt;
      if (active && this.input.tapped('attack')) this.attack();
      if (active && this.input.tapped('potion')) this.potion();
      if (active && this.input.tapped('skill')) this.cast('wave');
      if (active && this.input.tapped('ultimate')) this.cast('eruption');
      if (this.hitIn > 0 && (this.hitIn -= dt) <= 0) this.strike();
      this.updateReaction(dt);
      this.updateSword(dt, active);
      this.updateMusic(dt);
      this.updateSpirit(dt);
      if (this.dead > 0) {
        p.vel.set(0, p.vel.y, 0);
        if ((this.dead -= dt) <= 0) this.respawn();
      } else if (this.calm > PLAYER.regenDelay) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * PLAYER.regen * dt);
      this.enemies.update(dt, p);
      this.npcs.update(dt, p.pos);
      const here = this.locations.current?.id;
      if (here) this.progress('visit', here);
      if ((this.saveT -= dt) <= 0) { this.saveT = 10; this.persist(); }
    }
    for (const n of this.npcs.list) {
      const q = this.quests.activeOf(n.id);
      n.mark = q ? (q.status === 'active' ? '…' : '?') : (this.save.quests.cooldown[n.id] || 0) > this.save.quests.time ? null : '!';
    }
    this.ui.update(dt, {
      camera: this.camera, hp: this.hp, maxHp: this.maxHp, mikis: this.wallet.mikis, potions: this.save.wallet.potions,
      potionKey: this.input.label('potion'),
      spirit: { energy: this.spirit.energy / SPIRIT.max, ready: this.spirit.ready, awake: this.spirit.awakened / SPIRIT.awakenTime, cool: this.spirit.cooldown, skillKey: this.input.label('skill'), ultKey: this.input.label('ultimate') }, enemies: this.enemies.list, npcs: this.npcs.list, playerPos: p.pos,
      tracker: this.save.quests.active.map((q) => {
        const t = this.targetOf(q), d = this.quests.describe(q);
        const status = q.status === 'ready' ? 'entregar' : q.status === 'failed' ? 'falhou' : q.type === 'race' ? `${Math.max(0, Math.ceil(q.deadline - this.save.quests.time))} s`
          : `${q.progress}/${q.count}`;
        return { title: d.title, status, distance: t ? opt(Math.round(Math.hypot(t.x - p.pos.x, t.z - p.pos.z)), 0) : null };
      }),
    });
  }
}

/** Camera offsets of a move at time t: keys { t, dist, yaw, pitch, height, fov, roll }, eased between them (SCHEMA §37). */
export function cameraAt(keys, t) {
  if (!keys?.length || t > keys[keys.length - 1].t) return null;
  let i = keys.findIndex((k) => k.t >= t);
  if (i < 1) return keys[0];
  const a = keys[i - 1], b = keys[i], u = (t - a.t) / (b.t - a.t), e = u * u * (3 - 2 * u), out = {};
  for (const k of ['dist', 'yaw', 'pitch', 'height', 'fov', 'roll']) out[k] = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * e;
  return out;
}

const _v = new THREE.Vector3(), _h = new THREE.Vector3(), _f = new THREE.Vector3(), _lean = new THREE.Vector3();
const _at = (player, h) => player.pos.clone().setY(player.pos.y + h);
