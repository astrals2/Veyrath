/** Glue of the gameplay systems: combat, enemies, loot, economy, NPC dialogs, quests, puzzles, chests, saving. */
import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { ENEMIES, PLAYER, SHOP, MERCHANTS, NPC_GREETINGS } from './catalog.js';
import { rollCoins } from './rules.js';
import { Actor } from '../combat/actor.js';
import { Focus } from '../combat/focus.js';
import { inShape } from '../combat/moves.js';
import { Wallet } from './economy.js';
import { QuestBoard } from './quests.js';
import { SequencePuzzle } from './puzzles.js';
import { EnemyManager } from './enemies.js';
import { Npcs } from './npcs.js';
import { GameUI } from '../ui/gameui.js';
import { SwordState } from './swordState.js';
import { createWeapon } from '../character/weapon.js';
import { FIGHT, frameFight } from '../combat/framing.js';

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
    this.ui.onClose = () => { this.modal = false; this.onModal(false); };
    this.modal = false;

    this.enemies = new EnemyManager({
      scene: this.scene, terrain: this.terrain, collision: this.collision, rocks: this.player.colliders, locations: this.locations, design: this.design,
      spawnPoint: this.spawnPoint, random: this.random, vfx: this.vfx, audio: this.audio, orbit: this.orbit,
      onDeath: (e) => this.onKill(e), onHurtPlayer: (...a) => this.hurt(...a), onCampCleared: (loc) => this.progress('camp', loc),
    });
    this.npcs = new Npcs({ scene: this.scene, locations: this.locations, design: this.design, world: this.enemies, vfx: this.vfx, audio: this.audio, onStrike: (n, e, H) => this.helped(n, e, H) });

    const locs = this.locations.list.map((L) => ({ id: L.id, name: L.name }));
    this.puzzleAnchors = {};
    for (const a of this.locations.anchors) if (a.kind === 'puzzle') (this.puzzleAnchors[a.loc.id] ||= []).push(a.a.id);
    this.puzzles = {};
    this.quests = new QuestBoard(this.save.quests, {
      enemies: Object.values(ENEMIES), locations: locs, puzzles: Object.keys(this.puzzleAnchors).filter((k) => this.puzzleAnchors[k].length > 1),
      camps: this.enemies.campLocations, npcs: this.npcs.list,
    }, Math.random, persist);

    // the hero fights with the same Actor as the enemies: life, poise, invulnerability
    this.actor = new Actor({ hp: this.maxHp, poise: PLAYER.poise, invuln: 0.6, staggerTime: 0.45 });
    this.focus = new Focus(PLAYER.focus);
    this.bladeLine = (a, b) => { this.weapon.bladePoint(0, a); this.weapon.bladePoint(1, b); };
    this.fightCam = { ...FIGHT, ...this.design.feel?.camera?.fight };
    this.hitStop = 0; this.guardT = 0; this.plunge = null;
    this.enemies.onDeflected = (e, dmg, dx, dz) => this.damage(e, { damage: dmg, dx, dz, knock: 6, poise: 30, kind: 'sword', reach: 9 });
    this.combo = 0; this.attackT = 0; this.sinceAttack = 9; this.hitIn = -1; this.calm = 99; this.dead = 0; this.saveT = 10;
    this.sinceDash = 9; this.combatT = 0;
    this.baseStamina = this.player.staminaMax;
    this.applyUpgrades();

    const chain = this.locations.onInteract;
    this.locations.onInteract = (ev) => { chain?.(ev); this.interact(ev); };
  }

  async load() {
    await Promise.all([this.enemies.load(), this.npcs.load()]);
    try { this.weapon = await createWeapon(this.design.weapon, this.hero); } catch (e) { console.error(`[design] arma: ${e.message}`); }
    if (this.weapon) {
      this.sword = new SwordState(this.design.weapon);
      this.weapon.onStow = () => this.sword.reset();
      this.weapon.onFire = (kind, pos, dt, level, palette) => {
        const warm = palette === 'fogo';
        if (kind === 'ignite') { this.vfx.emit('swordIgnite', pos); this.audio.event('swordIgnite'); }
        else this.vfx.stream(`${kind === 'cut' ? 'slash' : 'sword'}${warm ? 'Ember' : 'Frost'}`, pos, dt * level, true);
      };
    }
    // &spawn=slime_red,goblin : group in front of the player (testing)
    const list = new URLSearchParams(location.search).get('spawn')?.split(',').filter((t) => ENEMIES[t]);
    if (list?.length) this.enemies.spawnGroup(list, this.player.pos.x + Math.sin(this.player.yaw) * 7, this.player.pos.z + Math.cos(this.player.yaw) * 7);
  }

  persist() { try { localStorage.setItem(STORE, JSON.stringify(this.save)); } catch { /* private mode */ } }

  get maxHp() { return PLAYER.hp + this.wallet.count('hp') * 20; }
  get hp() { return this.actor.hp; }
  set hp(v) { this.actor.maxHp = this.maxHp; this.actor.hp = Math.max(0, Math.min(this.maxHp, v)); }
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
    if (this.dead > 0 || this.actor.state === 'stagger' || p.swimming || p.climbing || p.gliding || p.boating) return;
    // draw / next slash / special, timed by the animation
    if (this.sword) return this.sword.press({ air: !p.grounded && p.airTime > 0.15, dash: this.sinceDash < 0.35 });
    if (this.attackT > 0 || p.dashing) return;
    this.combo = this.sinceAttack < PLAYER.comboReset ? (this.combo + 1) % PLAYER.comboTime.length : 0;
    this.attackT = PLAYER.comboTime[this.combo];
    this.sinceAttack = 0;
    this.hitIn = PLAYER.hitAt;
    this.swing();
  }

  /** Faces the closest enemy within `reach`. */
  aimAssist(reach) {
    const p = this.player;
    let best = null, bd = reach;
    for (const e of this.enemies.list) {
      if (e.dead || e.alt > 4) continue;
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) - e.radius;
      if (d < bd && Math.abs(e.pos.y - p.pos.y) < 3) { bd = d; best = e; }
    }
    if (best) p.yaw = Math.atan2(best.pos.x - p.pos.x, best.pos.z - p.pos.z);
  }

  /** Start of a swing: aim assist, sound and effects. */
  swing(move) {
    const p = this.player;
    this.aimAssist(PLAYER.range + 1.5);
    this.animator.attack?.(this.combo);
    this.audio.event(move === 'charged' ? 'chargedAttack' : 'attack');
    if (!this.design.weapon?.moves[move]?.swing) this.vfx.emit({ iai: 'iai', charged: 'charged', air: 'airSlash' }[move] || `attack${this.combo + 1}`, _at(p, 1), [Math.sin(p.yaw), 0, Math.cos(p.yaw)]);
  }

  /** One of the three specials: costs focus. */
  special(name) {
    const p = this.player;
    if (!this.sword || this.dead > 0 || !p.grounded || p.swimming || p.climbing || p.gliding || p.boating || p.dashing) return;
    if (!this.focus.can(name)) { this.audio.event('noFocus'); this.ui.focusShake?.(); return; }
    if (this.sword.special(name)) { this.focus.spend(name); this.enemies.heroMove = { name: 'special', age: 0 }; }
  }

  updateSword(dt, active) {
    if (!this.sword) return;
    const p = this.player, W = this.weapon, moving = p.speed > 0.6, S = this.sword;
    const canFight = active && this.dead <= 0 && this.actor.state !== 'stagger' && !p.swimming && !p.climbing && !p.gliding && !p.boating;
    if (p.justDashed) { S.cancel(); this.endCast(); this.enemies.heroMove = { name: 'dash', age: 0 }; }
    if (canFight && this.input.held('block') && !S.guarding) this.enemies.heroMove = { name: 'block', age: 0 };
    S.block(canFight && this.input.held('block'));
    // a sheathe that only exists as a full-body clip waits for the hero to stand still
    if (moving && S.state === 'ready' && W.clips.has('sheathe') && !this.design.weapon.moves.sheathe.keys) S.idle = Math.min(S.idle, this.design.weapon.sheatheAfter - 0.1);
    const ax = this.input.axes(), away = active && Math.hypot(ax.x, ax.y) > 0.3;
    for (const ev of S.update(this.hitStop > 0 ? dt * 0.05 : dt, canFight && this.input.held('attack'), away)) {
      if (ev.type === 'move') {
        W.play(ev.name);
        this.endCast();
        this.enemies.heroMove = { name: ev.name, age: 0 };
        if (/^slash/.test(ev.name)) { this.combo = S.combo; this.swing(ev.name); }
        else if (/^(iai|charged|dashcut)$/.test(ev.name)) { this.combo = 0; this.swing(ev.name); }
        else if (ev.name === 'air') { this.combo = 0; this.swing(ev.name); this.startPlunge(); }
        else if (S.inSpecial) this.cast(ev.name);
        else if (ev.name === 'draw' || ev.name === 'sheathe') this.audio.event(ev.name === 'draw' ? 'swordDraw' : 'swordSheathe');
        else if (ev.name === 'charge') { this.audio.event('charge'); this.cast('charge'); }
      } else if (ev.type === 'hit') this.strike(ev.move, ev.index, ev.last);
      else if (ev.type === 'lunge' && p.grounded && ev.distance !== undefined) this.step(ev);
      else if (ev.type === 'lunge' && p.grounded) {
        p.vel.x += Math.sin(p.yaw) * ev.speed;
        p.vel.z += Math.cos(p.yaw) * ev.speed;
      }
    }
    W.sync(S.state, S.t);
    W.power = this.focus.value / this.focus.max;
    this.updateCast();
    this.updatePlunge(dt);
    // attacks and guard root the hero; a full-body clip would otherwise slide
    const st = S.state;
    p.moveScale = this.actor.state === 'stagger' || st === 'block' || st === 'charge' || st === 'deflect' || S.inSpecial ? 0 : W.an.move && st !== 'draw' && st !== 'sheathe' ? 0.12 : 1;
    p.dashCancel = this.actor.state !== 'stagger' && !(S.inSpecial && S.t > (this.design.weapon.moves[st].safe ?? 0.2) && S.t < this.design.weapon.moves[st].cancel);
  }

  /** Energy gathering on the body and the blade while a special (or the charged cut) prepares. */
  cast(name) {
    const m = this.design.weapon.moves[name], C = m.cast;
    if (name !== 'charge') { this.aimAssist(5); this.audio.event(name); }
    if (!C) return;
    this.casting = { until: C.until ?? m.duration, list: (C.effects || []).map((n) => { const h = this.vfx.fx.play(n, { pos: this.player.pos, track: this.player.pos, hold: true, line: this.bladeLine }); return { h, id: h?.id }; }) };
  }
  updateCast() {
    const C = this.casting;
    if (!C) return;
    if (this.sword.t >= C.until) this.endCast();
  }
  endCast() { for (const e of this.casting?.list || []) if (e.h?.id === e.id) this.vfx.fx.stop(e.h, 0.18); this.casting = null; }

  /** Air attack: the hero hangs for an instant, then falls spinning and lands in embers. */
  startPlunge() {
    const m = this.design.weapon.moves.air, P = m.plunge;
    if (!P) return;
    this.player.vel.y = Math.max(this.player.vel.y, P.hop);
    this.plunge = { t: 0, P };
    const h = this.vfx.fx.play(P.effect, { pos: this.player.pos, track: this.player.pos, hold: true });
    this.casting = { until: 9, list: [{ h, id: h?.id }] };
  }
  updatePlunge(dt) {
    const L = this.plunge, p = this.player;
    if (!L) return;
    L.t += dt;
    if (this.sword.state !== 'air' || p.swimming || L.t > 3) { this.plunge = null; return this.endCast(); }
    const [from, to] = L.P.loop;
    if (L.t > L.P.hang && !p.grounded) p.vel.y = Math.min(p.vel.y, -L.P.speed);
    if (!p.grounded && this.sword.t > to) this.sword.t -= to - from; // one turn after another until the ground
    if (p.grounded && L.t > 0.05) { this.plunge = null; this.endCast(); if (this.sword.t < to) this.sword.t = to; if (L.t > L.P.hang) this.strike('impacto', 0, true); }
  }

  /** Attack step of a fixed distance, cut short in front of the enemy so the blade, not the body, reaches it. */
  step({ distance, duration = 0.15 }) {
    const p = this.player, sx = Math.sin(p.yaw), sz = Math.cos(p.yaw);
    let d = distance;
    for (const e of this.enemies.list) {
      if (e.dead) continue;
      const ex = e.pos.x - p.pos.x, ez = e.pos.z - p.pos.z, ahead = ex * sx + ez * sz;
      if (ahead > 0 && Math.abs(ex * sz - ez * sx) < e.radius + 0.4) d = Math.min(d, Math.max(0, ahead - e.radius - 0.9));
    }
    p.drive = { x: sx, z: sz, t: 0, T: duration, d };
  }

  /** One blow of the hero: hit shape, power and effects of the move (`moves` of weapon.json). */
  strike(move, index = 0, last = true) {
    const p = this.player, M = move === 'impacto' ? this.design.weapon.moves.air?.plunge : this.design.weapon?.moves[move];
    const pick = (v, d) => opt(Array.isArray(v) && typeof v[0] !== 'number' ? v[Math.min(index, v.length - 1)] : v, d);
    const num = (v, d) => opt(Array.isArray(v) ? v[Math.min(index, v.length - 1)] : v, d);
    const box = pick(M?.box) || { shape: 'cone', range: PLAYER.range, angle: PLAYER.arc };
    const sx = Math.sin(p.yaw), sz = Math.cos(p.yaw), dir = [sx, 0.6, sz], ahead = num(M?.burstAt, 1.2), burst = pick(M?.burst);
    if (burst) this.vfx.emit(burst, _at(p, 0.6).add(_v.set(sx * ahead, 0, sz * ahead)), dir, 1, box.radius ? { radius: box.radius } : null);
    if (M?.swing && num(M.swing)) this.vfx.emit(num(M.swing), _at(p, 1), [sx, 0, sz]);
    if (move !== 'impacto' && this.sword?.inSpecial) this.audio.event(`${move}Hit`);
    if (move === 'impacto') this.audio.event('airImpact');
    const raw = this.attackPower * num(PLAYER.moveDamage[move], PLAYER.comboDamage[Math.min(this.combo, PLAYER.comboDamage.length - 1)]);
    const hit = { damage: raw, poise: num(M?.poise, 14), heavy: !!M?.heavy, knock: num(M?.knock, 6), kind: M?.kind || 'sword', reach: M?.reach };
    this.gained = false;
    let landed = false;
    const struck = [];
    for (const e of [...this.enemies.list]) {
      if (Math.abs(e.pos.y - p.pos.y) > 3) continue;
      if (!inShape(box, p.pos.x, p.pos.z, p.yaw, e.pos.x, e.pos.z, e.radius)) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
      if (this.damage(e, { ...hit, dx: dx / d, dz: dz / d })) { landed = true; struck.push(e); }
    }
    if (M?.wave) this.releaseWave(M, hit, struck);
    if (landed) this.landed(num(M?.hitStop, opt(this.design.weapon?.hitStop, 0)));
    const shake = num(M?.shake, 0);
    if (this.orbit && shake && (landed || burst)) this.orbit.shake = Math.max(this.orbit.shake, shake);
  }

  /** Damage on one enemy: number, focus. True when it connected (a shield counts: the blade bites). */
  damage(e, hit) {
    const r = this.enemies.hit(e, hit);
    if (!r) return false;
    if (!r.blocked) {
      this.ui.damage(e.pos.x, e.pos.y + e.alt + e.height, e.pos.z, r.damage, r.weak ? 'weak' : hit.heavy ? 'heavy' : hit.kind);
      if (!this.sword?.inSpecial && !this.gained) { this.focus.hit(e.boss); this.gained = true; } // once per blow, however many it reaches
    } else { this.ui.damage(e.pos.x, e.pos.y + e.height, e.pos.z, 'bloqueado', 'blocked'); if (!hit.heavy) this.audio.event('block'); }
    return true;
  }
  landed(stop) { this.hitStop = Math.max(this.hitStop, stop); this.punch = this.fightCam.hitTime; }

  /** Camera for the fight: back and up for big ones, wider for a breath or a charge, closer when the blade lands. */
  frame(dt) {
    if (!this.orbit) return;
    const C = this.fightCam, p = this.player.pos;
    let foe = this.bossNow && this.bossNow.engaged && this.bossNow.pos.distanceTo(p) < C.range * 2 ? this.bossNow : null, near = C.range;
    if (!foe) for (const e of this.enemies.list) { const d = e.pos.distanceTo(p); if (e.engaged && !e.dead && d < near) { near = d; foe = e; } }
    this.punch = Math.max(0, (this.punch || 0) - dt);
    Object.assign(_foe, foe ? { height: foe.height, alt: foe.alt, boss: foe.boss, move: ['windup', 'active'].includes(foe.actor.state) ? foe.actor.move : null } : null);
    this.orbit.fight = frameFight(C, foe && _foe, this.punch > 0);
    this.orbit.fightRate = this.punch > 0 ? C.hitRate : C.rate;
  }

  /** Energy half moon that leaves the blade and travels (Lâmina Azul, last cut of the combo). */
  releaseWave(M, hit, struck) {
    const W = M.wave, p = this.player, dir = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)), pos = _at(p, opt(W.lift, 0.9)).addScaledVector(dir, 0.8);
    const h = this.vfx.fx.play(W.effect, { pos, yaw: p.yaw, still: true, life: W.distance / W.speed + 0.12, radius: W.radius });
    const id = h?.id, ground = h?.pos && pos.y - p.pos.y;
    const wave = this.enemies.projectiles.add({
      kind: 'onda', team: 'hero', pos, vel: dir.multiplyScalar(W.speed), gravity: 0, radius: W.radius * 0.8, life: W.distance / W.speed, pierce: true, ghost: true,
      onMove: (q, dt) => {
        q.pos.y = this.enemies.ground(q.pos.x, q.pos.z, q.pos.y) + ground;
        if (h?.id === id) h.pos.copy(q.pos);
        if (W.stream) this.vfx.stream(W.stream, q.pos, dt, true);
      },
      onHit: (e, q) => { const d = q.vel.length(); if (this.damage(e, { ...hit, damage: hit.damage * opt(W.power, 1), kind: 'energy', reach: 5, dx: q.vel.x / d, dz: q.vel.z / d })) this.landed(opt(M.hitStop, 0.08)); },
    });
    for (const e of struck) wave.hits.add(e); // the blade already cut them
  }

  /** A blow reaches the hero. Returns 'dodge', 'deflect', 'block', 'hit' or null. */
  hurt(dmg, from, attacker, move, projectile) {
    const p = this.player, A = this.actor;
    if (this.dead > 0) return null;
    if (p.dashing) return 'dodge'; // dashing dodges everything
    const tick = !!move?.tick;
    if (A.invuln > 0 && !tick) return null;
    // the guard only covers the front
    const facing = Math.cos(Math.atan2(from.x - p.pos.x, from.z - p.pos.z) - p.yaw) > 0.1;
    const guard = facing ? this.sword?.guard(tick) : null, front = [Math.sin(p.yaw), 0, Math.cos(p.yaw)];
    if (guard === 'deflect') {
      A.invuln = 0.25;
      this.guardT = 1;
      this.hitStop = Math.max(this.hitStop, 0.06);
      this.audio.event('deflect');
      this.vfx.emit('deflect', _at(p, 1.1).add(_v.set(front[0] * 0.5, 0, front[2] * 0.5)), front);
      if (attacker && !projectile) this.enemies.stagger(attacker, 1.4);
      return 'deflect';
    }
    if (guard === 'block') {
      dmg *= 1 - PLAYER.blockReduction;
      this.guardT = 1;
      if (!tick || this.blockT <= 0) { this.blockT = 0.3; this.audio.event('block'); this.vfx.emit('block', _at(p, 1.1), front); }
    }
    A.maxHp = this.maxHp;
    const r = A.hurt({ damage: dmg, poise: guard ? 0 : opt(move?.poise, 20), tick });
    if (!r) return null;
    this.calm = 0;
    const dx = p.pos.x - from.x, dz = p.pos.z - from.z, d = Math.hypot(dx, dz) || 1, push = tick ? 0.6 : (guard ? 0.4 : 1) * opt(move?.knock, 5);
    p.vel.x += (dx / d) * push; p.vel.z += (dz / d) * push;
    if (r.staggered) { this.sword?.cancel(); this.endCast(); if (!r.killed && p.grounded) this.animator.react?.(facing ? 'hurt' : 'hurtBack'); }
    if (!tick || (this.hurtT = (this.hurtT || 0) - 1) <= 0) {
      this.hurtT = 2;
      this.ui.hurt();
      if (guard !== 'block') { this.audio.event('playerHurt'); this.vfx.emit(move?.element === 'fire' ? 'playerBurn' : 'playerHurt', _at(p, 1)); }
      if (this.orbit) this.orbit.shake = Math.max(this.orbit.shake, guard ? 0.25 : 0.5);
    }
    if (r.killed) {
      this.dead = 3;
      this.sword?.cancel(); this.endCast();
      this.weapon?.stow(); this.animator.react?.('death');
      this.ui.banner('Você caiu', 'voltando ao último ponto seguro…');
      this.audio.event('playerDeath');
    }
    return guard || 'hit';
  }

  respawn() {
    const p = this.player.pos;
    const wp = this.locations.waypoints.filter((w) => w.active)
      .sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p))[0];
    this.enemies.clearAll();
    this.actor.set('idle'); this.actor.poise = PLAYER.poise;
    this.weapon?.stow();
    this.animator.react?.(null);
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
    if (e.boss) this.ui.banner(e.def.name, 'derrotado');
    if (e.noloot) return;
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

  /** A guard lends a hand: small blow, no reward for the hero beyond the help. */
  helped(n, e, H) {
    const dx = e.pos.x - n.pos.x, dz = e.pos.z - n.pos.z, d = Math.hypot(dx, dz) || 1;
    const r = this.enemies.hit(e, { damage: H.damage, poise: H.poise, dx: dx / d, dz: dz / d, knock: 2, kind: 'sword', reach: 2 });
    if (r) this.ui.damage(e.pos.x, e.pos.y + e.alt + e.height, e.pos.z, r.damage, 'sword');
  }

  talk(npc) {
    if (!npc) return;
    this.progress('talk', npc.id);
    this.npcs.talk(npc);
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
      if (e.def.id === q.target && !e.dead && d < bd) { best = e; bd = d; }
    }
    return best && at(best.pos.x, best.pos.z, '!');
  }

  markers() { return this.save.quests.active.map((q) => this.targetOf(q)).filter(Boolean); }

  /** Exploration, combat or boss theme (sounds.json → music). */
  updateMusic(dt) {
    let fight = false, boss = false;
    for (const e of this.enemies.list) {
      if (!e.engaged || e.pos.distanceToSquared(this.player.pos) > 1600) continue;
      fight = true;
      if (e.boss) boss = true;
    }
    if (fight) { this.combatT = 5; this.bossFight = boss; } else this.combatT -= dt;
    this.audio.music(this.combatT > 0 ? (this.bossFight ? 'boss' : 'combat') : 'explore');
  }

  specialKeys() { return (this.keyLabels ||= {}, ['azul', 'danca', 'solar'].map((n) => [n, this.input.label(n)])); }

  /** The boss in the fight: stays on the bar until it dies or the hero is 60 m away. */
  boss() {
    const p = this.player.pos;
    let b = this.bossNow;
    if (b && (b.dead || !this.enemies.list.includes(b) || b.pos.distanceTo(p) > 60)) b = null;
    if (!b) for (const e of this.enemies.list) if (e.boss && e.engaged && !e.dead && e.pos.distanceTo(p) < 60 && (!b || e.pos.distanceToSquared(p) < b.pos.distanceToSquared(p))) b = e;
    return (this.bossNow = b);
  }

  // ------------------------------------------------------------------ frame
  update(dt, active) {
    const p = this.player;
    if (dt > 0) {
      this.quests.tick(dt);
      this.attackT -= dt; this.sinceAttack += dt; this.calm += dt;
      this.hitStop = Math.max(0, this.hitStop - dt); // the blade bites for a moment when it lands; enemies freeze with it
      const gdt = this.hitStop > 0 ? dt * 0.05 : dt;
      if (this.dead <= 0) { if (this.actor.update(dt)?.type === 'end') this.actor.set('idle'); }
      this.blockT = (this.blockT || 0) - dt; this.guardT -= dt;
      if (this.guardT > 0 && this.sword?.guarding) this.focus.guard(dt);
      this.sinceDash = p.dashing ? 0 : this.sinceDash + dt;
      if (active && this.input.tapped('attack')) this.attack();
      if (active) for (const n of ['azul', 'danca', 'solar']) if (this.input.tapped(n)) this.special(n);
      if (active && this.input.tapped('potion')) this.potion();
      if (this.hitIn > 0 && (this.hitIn -= dt) <= 0) this.strike();
      this.updateSword(dt, active);
      this.updateMusic(dt);
      if (this.dead > 0) {
        p.vel.set(0, p.vel.y, 0);
        if ((this.dead -= dt) <= 0) this.respawn();
      } else if (this.calm > PLAYER.regenDelay) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * PLAYER.regen * dt);
      p.slow = this.enemies.areas.slowAt(p.pos, 'hero');
      this.enemies.update(gdt, p, this.dead <= 0);
      this.npcs.update(dt, p.pos);
      this.frame(dt);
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
      potionKey: this.input.label('potion'), focus: this.focus.value, focusMax: this.focus.max, costs: PLAYER.focus.cost, specialKeys: this.specialKeys(), boss: this.boss(), enemies: this.enemies.list, npcs: this.npcs.list, playerPos: p.pos,
      tracker: this.save.quests.active.map((q) => {
        const t = this.targetOf(q), d = this.quests.describe(q);
        const status = q.status === 'ready' ? 'entregar' : q.status === 'failed' ? 'falhou' : q.type === 'race' ? `${Math.max(0, Math.ceil(q.deadline - this.save.quests.time))} s`
          : `${q.progress}/${q.count}`;
        return { title: d.title, status, distance: t ? opt(Math.round(Math.hypot(t.x - p.pos.x, t.z - p.pos.z)), 0) : null };
      }),
    });
  }
}

const _v = new THREE.Vector3(), _foe = {};
const _at = (player, h) => player.pos.clone().setY(player.pos.y + h);
