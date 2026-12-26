/** Glue of the gameplay systems: combat, enemies, loot, economy, NPC dialogs, saving. The story is in aventura.js. */
import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { DIFFICULTY, ENEMIES, PLAYER, SHOP, MERCHANTS } from './catalog.js';
import { rollCoins } from './rules.js';
import { Actor } from '../combat/actor.js';
import { Focus } from '../combat/focus.js';
import { inShape } from '../combat/moves.js';
import { homeIn } from '../combat/steer.js';
import { Wallet } from './economy.js';
import { Aventura } from './aventura.js';
import { EnemyManager } from './enemies.js';
import { Npcs } from './npcs.js';
import { Mira } from './mira.js';
import { Cena } from './cena.js';
import { Duelo } from './duelo.js';
import { Dicas } from '../ui/dicas.js';
import { GameUI } from '../ui/gameui.js';
import { SwordState } from './swordState.js';
import { createWeapon } from '../character/weapon.js';
import { FIGHT, frameFight } from '../combat/framing.js';

const STORE = 'gn.game.v1', WORLD = 'gn.world.v1', BEFORE = '.antes'; // the journey before this one waits under the same names + BEFORE

export class Game {
  constructor(ctx) {
    Object.assign(this, ctx); // design, scene, camera, hud, hudRoot, hero, animator, player, terrain, collision, locations, vfx, audio, input, spawnPoint, random, onModal, onRespawn
    let save;
    try { save = JSON.parse(localStorage.getItem(STORE)); } catch { /* corrupt or private mode */ }
    this.save = save || {};
    this.save.wallet ||= {};
    delete this.save.quests; delete this.save.puzzles; delete this.save.chests; // saves from before the story
    const persist = () => this.persist();
    this.wallet = new Wallet(this.save.wallet, persist);
    this.ui = new GameUI(this.hudRoot, this.design);
    this.ui.onClose = () => { this.modal = false; this.onModal(false); };
    this.modal = false;
    this.dif = DIFFICULTY.equilibrado;

    this.enemies = new EnemyManager({
      scene: this.scene, terrain: this.terrain, collision: this.collision, rocks: this.player.colliders, locations: this.locations, design: this.design,
      spawnPoint: this.spawnPoint, random: this.random, vfx: this.vfx, audio: this.audio, orbit: this.orbit,
      onDeath: (e) => this.onKill(e), onHurtPlayer: (...a) => this.hurt(...a),
    });
    this.npcs = new Npcs({ scene: this.scene, locations: this.locations, design: this.design, world: this.enemies, vfx: this.vfx, audio: this.audio, onStrike: (n, e, H) => this.helped(n, e, H) });

    this.aventura = new Aventura(this);
    this.npcs.passing = (n) => this.aventura.dePassagem(n);
    this.enemies.gone = (id) => this.aventura.h.s.chefes.includes(id);
    this.enemies.trueName = (id) => this.aventura.h.nomeDoChefe(id) || this.design.interacoes?.chefes?.[id]?.nome; // once written, the bar shows who it was
    this.enemies.phaseCut = (id) => this.aventura.h.semFases(id);
    this.enemies.returned = (id) => this.aventura.h.marca(`nome-${id}`); // those that swallowed a name (SCHEMA §48)
    this.enemies.onPool = (b) => this.aventura.viuPoca(b);
    this.enemies.onStandUp = (b) => this.aventura.acordou(b);
    this.enemies.onName = (b) => this.aventura.nomeSolto(b);

    this.mira = new Mira(this);
    this.dicas = new Dicas(this.hudRoot, this.design.dicas, this.input, (this.save.dicas ||= {}), persist);
    this.dicas.onShow = () => this.audio.event('tip');
    this.borroes = []; // ink marks that burst a moment later (Vírgula)
    this.pontos = [];  // dots of ink still to leave the blade (Reticências)
    this.player.on('dash', () => this.dicas.fez('desviou'));
    this.player.on('jump', () => this.dicas.fez('pulou'));
    this.player.on('glideOpen', () => this.dicas.fez('planou'));
    this.player.on('glidePull', ({ pos }) => { this.vfx.emit('glidePull', pos); this.audio.event('glideOpen'); });

    // the hero fights with the same Actor as the enemies: life, poise, invulnerability
    this.actor = new Actor({ hp: this.maxHp, poise: PLAYER.poise, invuln: 0.6, staggerTime: 0.45 });
    this.focus = new Focus(PLAYER.focus);
    this.bladeLine = (a, b) => { this.weapon.bladePoint(0, a); this.weapon.bladePoint(1, b); };
    this.fightCam = { ...FIGHT, ...this.design.feel?.camera?.fight };
    this.hitStop = 0; this.guardT = 0; this.plunge = null;
    this.duelo = new Duelo(this);
    this.flow = this.duelo.flow; // clock of the world and of the hero, read by main.js
    this.cena = new Cena(this);
    this.enemies.onDeflected = (e, dmg, dx, dz) => this.damage(e, { damage: dmg, dx, dz, knock: 6, poise: 30, kind: 'sword', reach: 9 });
    this.combo = 0; this.attackT = 0; this.sinceAttack = 9; this.hitIn = -1; this.calm = 99; this.dead = 0; this.saveT = 10;
    this.sinceDash = 9; this.combatT = 0;
    this.baseStamina = this.player.staminaMax;
    this.marks = new Map();
    this.applyRewards();

    const chain = this.locations.onInteract;
    this.locations.onInteract = (ev) => { chain?.(ev); this.dicas.fez('interagiu'); this.interact(ev); };
    this.player.updraft = (pos) => this.cenario?.corrente(pos) || 0;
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

  persist() { if (this.fechado) return; try { localStorage.setItem(STORE, JSON.stringify(this.save)); } catch { /* private mode */ } }

  // ------------------------------------------------------------------ the journey: where it goes on, begin again
  /** Remembers where to begin next time: the last place where she stood safe. */
  marcarLugar() {
    const p = this.player, q = p.pos, n = (v) => Math.round(v * 100) / 100;
    if (this.dead > 0 || this.combatT > 0 || this.cena.ativa || this.aventura.ocupada || !p.grounded || p.swimming || p.climbing || p.mantling || p.gliding || p.sliding || p.boating || this.duelo.fall.on) return;
    this.save.lugar = { x: n(q.x), y: n(q.y), z: n(q.z), yaw: n(p.yaw) };
  }
  guardar() { this.marcarLugar(); this.persist(); }
  /** One line about the journey, for "Continuar"; null before it begins. */
  resumo() {
    const H = this.aventura.h, T = this.tempo, q = this.player.pos;
    if (!H.marca('prologo')) return null;
    const n = H.nomes.total + H.entregues, L = this.locations.list.filter((l) => this.locations.isDiscovered(l.id)).map((l) => [Math.hypot(l.position[0] - q.x, l.position[1] - q.z) - l.radius, l.name]).sort((a, b) => a[0] - b[0])[0];
    return [T && `Dia ${T.dia + 1}`, n ? `${n} ${n > 1 ? 'nomes devolvidos' : 'nome devolvido'}` : 'nenhum nome ainda', L && L[0] < 60 ? L[1] : ''].filter(Boolean).join(' · ');
  }
  get haAntes() { try { return !!localStorage.getItem(STORE + BEFORE); } catch { return false; } }
  /** Begins again. Nothing is lost: this journey takes the place of the one before, which comes back when `trazer`. Then the page loads anew. */
  novaViagem(trazer = false) {
    this.guardar();
    this.fechado = this.locations.fechado = true; // from here on nobody writes over what is being put away
    for (const k of [STORE, WORLD]) {
      const now = localStorage.getItem(k), old = localStorage.getItem(k + BEFORE), put = (key, v) => (v === null ? localStorage.removeItem(key) : localStorage.setItem(key, v));
      put(k + BEFORE, now); put(k, trazer ? old : null);
    }
    location.reload();
  }

  /** What the options change in the fight and in the talks (src/core/ajustes.js). */
  ajustar(V) {
    const D = (this.dif = DIFFICULTY[V.difficulty] || DIFFICULTY.equilibrado), E = this.enemies;
    E.turns.max = Math.max(1, opt(E.design.turns, 2) + D.turns);
    this.duelo.ease = D.window; if (this.sword) this.sword.ease = D.window;
    E.glare = this.vfx.fx.glare = V.calm ? 0.3 : 1;
    this.ui.imediato = V.instantText; this.ui.remede(); this.dicas.calada = !V.tips;
  }
  /** Shakes the gamepad: name in feel.json → rumble (SCHEMA §51). */
  vibrar(what) { const r = this.design.feel?.rumble?.[what]; if (r) this.input.rumble?.(...r); }

  get maxHp() { return PLAYER.hp + this.wallet.count('hp') * 20; }
  get hp() { return this.actor.hp; }
  set hp(v) { this.actor.maxHp = this.maxHp; this.actor.hp = Math.max(0, Math.min(this.maxHp, v)); }
  get attackPower() { return PLAYER.attack + this.wallet.count('attack') * 5; }
  applyUpgrades() {
    this.player.staminaMax = this.baseStamina + this.wallet.count('stamina') * 15 + (this.aventura?.h.s.folego || 0);
  }

  /** Puts on what the story gave: blade ink, glider cloth, breath. */
  applyRewards() {
    const blade = this.aventura.h.emUso('laminas'), fire = this.design.weapon?.fire;
    if (blade && fire) (fire.palettes ||= {})[blade.id] = { ...blade.paleta, emissive: blade.paleta.light };
    if (this.weapon) this.weapon.skin = blade?.id || null;
    const W = this.aventura.h.emUso('planador');
    this.player.wing = { queda: opt(W?.queda, 1), cansaco: opt(W?.cansaco, 1), impulso: opt(W?.impulso, 0) };
    this.glider?.tingir(W?.cor);
    this.applyUpgrades();
  }
  golpe(id) { return this.aventura.h.tem(id) ? this.aventura.h.recompensa(id) : null; }

  earn(n, source) {
    this.wallet.earn(n);
    this.ui.drop(n, source);
    this.audio.event('coin');
  }

  // ------------------------------------------------------------------ combat
  attack() {
    const p = this.player;
    if (this.dead > 0 || p.swimming || p.climbing || p.gliding || p.boating) return;
    if (this.actor.state === 'stagger') { if (this.sword?.reeling) this.sword.press(); return; } // the answer waits until she has her balance back
    this.dicas.fez('atacou');
    if (this.duelo.finish()) return; // an open enemy at hand
    // draw / next slash / special, timed by the animation
    if (this.sword) return this.sword.press({ air: !p.grounded && p.airTime > 0.15, dash: this.sinceDash < 0.35 || this.duelo.counter > 0 });
    if (this.attackT > 0 || p.dashing) return;
    this.combo = this.sinceAttack < PLAYER.comboReset ? (this.combo + 1) % PLAYER.comboTime.length : 0;
    this.attackT = PLAYER.comboTime[this.combo];
    this.sinceAttack = 0;
    this.hitIn = PLAYER.hitAt;
    this.swing();
  }

  /** Faces the closest enemy within `reach`. */
  aimAssist(reach) {
    const p = this.player, held = this.mira.alvo;
    if (held && held.pos.distanceTo(p.pos) < 12) { p.yaw = this.mira.yaw(); return; }
    let best = null, bd = reach;
    for (const e of this.enemies.list) {
      if (e.dead || e.away || e.alt > 4) continue;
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
    if (!this.sword || this.dead > 0 || this.actor.state === 'stagger' || this.sword.finishing || !p.grounded || p.swimming || p.climbing || p.gliding || p.boating || p.dashing) return;
    if (!this.focus.can(name)) { this.audio.event('noFocus'); this.ui.focusShake?.(); return; }
    if (this.sword.special(name)) { this.focus.spend(name); this.dicas.fez('especial'); this.enemies.heroMove = { name: 'special', age: 0 }; }
  }

  updateSword(dt, active) {
    if (!this.sword) return;
    const p = this.player, W = this.weapon, S = this.sword;
    const canFight = active && this.dead <= 0 && this.actor.state !== 'stagger' && !S.finishing && !p.swimming && !p.climbing && !p.gliding && !p.boating;
    if (p.justDashed) { S.cancel(); this.endCast(); this.enemies.heroMove = { name: 'dash', age: 0 }; }
    if (canFight && this.input.held('block') && !S.guarding) this.enemies.heroMove = { name: 'block', age: 0 };
    S.block(canFight && this.input.held('block'), active && this.input.held('block'));
    if (S.guarding) { this.dicas.fez('defendeu'); if (this.mira.alvo) p.yaw = this.mira.yaw(); }
    const ax = this.input.axes(), away = active && Math.hypot(ax.x, ax.y) > 0.3;
    for (const ev of S.update(this.hitStop > 0 ? dt * 0.05 : dt, canFight && this.input.held('attack'), away)) {
      if (ev.type === 'move') {
        W.play(ev.name);
        if (ev.name === 'charged') this.dicas.fez('carregou');
        this.endCast();
        this.enemies.heroMove = { name: ev.name, age: 0 };
        if (/^slash/.test(ev.name)) { this.combo = S.combo; this.swing(ev.name); }
        else if (/^(iai|charged|dashcut)$/.test(ev.name)) { this.combo = 0; this.swing(ev.name); }
        else if (ev.name === 'air') { this.combo = 0; this.swing(ev.name); this.startPlunge(); }
        else if (S.inSpecial) this.cast(ev.name);
        else if (ev.name === 'draw' || ev.name === 'sheathe') this.audio.event(ev.name === 'draw' ? 'swordDraw' : 'swordSheathe');
        else if (ev.name === 'charge') { this.audio.event('charge'); this.cast('charge'); }
      } else if (ev.type === 'hit') { if (ev.move === 'arremate') this.duelo.wound(); else this.strike(ev.move, ev.index, ev.last); }
      else if (ev.type === 'lunge' && S.finishing) this.duelo.cross(ev);
      else if (ev.type === 'lunge' && S.reeling) { /* the blow that hit her pushes (Duelo) */ }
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
    p.moveScale = this.actor.state === 'stagger' || st === 'block' || st === 'charge' || st === 'deflect' || S.inSpecial || S.finishing ? 0 : W.an.move && st !== 'draw' && st !== 'sheathe' ? 0.12 : 1;
    p.dashCancel = this.actor.state !== 'stagger' && !((S.finishing || (S.inSpecial && S.t > (this.design.weapon.moves[st].safe ?? 0.2))) && S.t < this.design.weapon.moves[st].cancel);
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

  /** Air attack: the hero hangs for an instant, then falls with the blade overhead and lands in embers. */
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
    // the cut starts `lead` s before the ground, so the blade and the feet arrive together
    const lead = opt(L.P.lead, 0), fall = p.grounded || (p.vel.y < -1 && (p.pos.y - p.groundHeight(p.pos.x, p.pos.z, p.pos.y)) / -p.vel.y < lead);
    if (fall && !L.cut) { L.cut = true; if (this.sword.t < to) this.sword.t = to; }
    if (!L.cut && this.sword.t > to) this.sword.t -= to - from; // holds the pose until then
    if (p.grounded && L.t > 0.05) { this.plunge = null; this.endCast(); if (this.sword.t < to + lead * 0.6) this.sword.t = to + lead * 0.6; if (L.t > L.P.hang) this.strike('impacto', 0, true); }
  }

  /** Attack step of a fixed distance, cut short in front of the enemy so the blade, not the body, reaches it. */
  step({ distance, duration = 0.15 }) {
    const p = this.player, sx = Math.sin(p.yaw), sz = Math.cos(p.yaw);
    let d = distance;
    for (const e of this.enemies.list) {
      if (e.dead || e.away) continue;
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
    const K = this.duelo.power; // answer to a perfect dodge
    const hit = { damage: raw * K, poise: num(M?.poise, 14) * K, heavy: !!M?.heavy, knock: num(M?.knock, 6), kind: M?.kind || 'sword', reach: M?.reach };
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
    landed = this.novos(move, hit, struck) || landed;
    if (landed && K > 1 && struck.length) { this.duelo.answered(struck[0]); this.reticencias(struck[0], hit); }
    if (landed) this.landed(num(M?.hitStop, opt(this.design.weapon?.hitStop, 0)));
    const shake = num(M?.shake, 0);
    if (landed && this.orbit) { // the view goes with the blade
      const w = this.weapon?.swing?.(_v), l = w ? Math.hypot(w.x, w.z) || 1 : 1;
      this.orbit.kick(w ? w.x / l : sx, w ? w.z / l : sz, 0.4 + shake);
    }
    if (this.orbit && shake && (landed || burst)) this.orbit.shake = Math.max(this.orbit.shake, shake);
  }

  /** What the blows learnt in the story add (recompensas.json → golpes). True when one of them reached somebody. */
  novos(move, hit, struck) {
    const p = this.player, onda = this.golpe('traco-longo')?.onda, anel = this.golpe('ponto-final')?.impacto, v = this.golpe('virgula')?.marca;
    if (onda && move === onda.move) this.releaseWave({ wave: onda, hitStop: 0.06 }, hit, struck);
    if (v && move === v.move) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw); this.borroes.push({ t: v.delay, v, hit, pos: new THREE.Vector3(p.pos.x + s * 1.3, p.pos.y, p.pos.z + c * 1.3) }); this.vfx.emit('virgulaMarca', this.borroes.at(-1).pos); }
    if (!anel || move !== 'impacto') return false;
    this.vfx.emit(anel.burst, _at(p, 0.1), null, 1, { radius: anel.radius });
    return this.estouro(p.pos, anel, hit, struck);
  }
  estouro(pos, A, hit, skip = []) {
    let any = false;
    for (const e of [...this.enemies.list]) {
      const dx = e.pos.x - pos.x, dz = e.pos.z - pos.z, d = Math.hypot(dx, dz) || 1;
      if (skip.includes(e) || Math.abs(e.pos.y - pos.y) > 3 || d > A.radius + e.radius) continue;
      if (this.damage(e, { ...hit, damage: hit.damage * A.power, poise: opt(A.poise, hit.poise), kind: 'energy', reach: 6, dx: dx / d, dz: dz / d })) any = true;
    }
    return any;
  }
  /** Reticências: the answer to a perfect dodge leaves dots of ink that go after whoever missed. */
  reticencias(e, hit) {
    const P = this.golpe('reticencias')?.pontos;
    if (P) for (let i = 0; i < P.count; i++) this.pontos.push({ t: P.after + i * P.every, e, P, hit, side: i - (P.count - 1) / 2 });
  }
  soltarPonto({ e, P, hit, side }) {
    const p = this.player, yaw = p.yaw + Math.PI + side * 0.9, vel = new THREE.Vector3(Math.sin(yaw), 0.8, Math.cos(yaw)).setLength(P.speed * 0.35);
    let foe = e;
    this.enemies.projectiles.add({
      kind: 'ponto', team: 'hero', ghost: true, pos: _at(p, 1.35), vel, gravity: 0, radius: 0.45, life: P.life, burst: P.burst,
      onMove: (q, dt) => { // turns towards the target, faster and faster
        if (foe.dead || foe.away) foe = this.enemies.list.find((o) => !o.dead && !o.away && o.engaged && o.pos.distanceToSquared(q.pos) < 200) || foe;
        if (foe.dead) return;
        homeIn(q.vel, q.pos, _v.set(foe.pos.x, foe.pos.y + foe.alt + foe.height * 0.55, foe.pos.z), q.age = (q.age || 0) + dt, dt, P.speed, P.turn);
      },
      onHit: (t, q) => { const d = Math.hypot(q.vel.x, q.vel.z) || 1; this.vfx.emit(P.burst, q.pos); this.damage(t, { ...hit, damage: hit.damage * P.power, poise: P.poise, heavy: false, knock: 1.5, kind: 'energy', reach: 9, dx: q.vel.x / d, dz: q.vel.z / d }); },
    });
    this.audio.event('ponto');
  }
  updateBorroes(dt) {
    for (let i = this.pontos.length - 1; i >= 0; i--) if ((this.pontos[i].t -= dt) <= 0) this.soltarPonto(this.pontos.splice(i, 1)[0]);
    for (let i = this.borroes.length - 1; i >= 0; i--) {
      const b = this.borroes[i];
      if ((b.t -= dt) > 0) continue;
      this.borroes.splice(i, 1);
      this.vfx.emit(b.v.burst, _v.copy(b.pos).setY(b.pos.y + 0.7), null, 1, { radius: b.v.radius });
      this.audio.event('attack');
      if (this.estouro(b.pos, b.v, b.hit)) this.landed(0.06);
    }
  }

  /** Damage on one enemy: number, focus. True when it connected (a shield counts: the blade bites). */
  damage(e, hit) {
    const r = this.enemies.hit(e, hit);
    if (!r) return false;
    if (!r.blocked) {
      this.ui.damage(e.pos.x, e.pos.y + e.alt + e.height, e.pos.z, r.damage, hit.finish ? 'finish' : r.weak ? 'weak' : hit.heavy ? 'heavy' : hit.kind);
      if (r.surprise) { this.dicas.fez('surpreendeu'); this.ui.word('Golpe surpresa', 'surprise'); this.audio.event('surprise'); this.vfx.emit('surprise', _v.set(e.pos.x, e.pos.y + e.alt + e.height * 0.7, e.pos.z)); this.landed(0.09); }
      if (r.broken) this.duelo.opened(e);
      if (!this.sword?.inSpecial && !this.gained) { this.focus.hit(e.boss); this.gained = true; } // once per blow, however many it reaches
    } else { this.ui.damage(e.pos.x, e.pos.y + e.height, e.pos.z, 'bloqueado', 'blocked'); if (!hit.heavy) this.audio.event('block'); }
    return true;
  }
  landed(stop) { this.hitStop = Math.max(this.hitStop, stop); this.punch = this.fightCam.hitTime; if (!this.sword?.finishing) this.vibrar(stop > 0.085 ? 'heavy' : 'hit'); }

  /** Camera for the fight: back and up for big ones, wider for a breath or a charge, closer when the blade lands. */
  frame(dt) {
    if (!this.orbit) return;
    const C = this.fightCam, p = this.player.pos;
    let foe = this.bossNow && this.bossNow.engaged && this.bossNow.pos.distanceTo(p) < C.range * 2 ? this.bossNow : null, near = C.range;
    if (!foe) for (const e of this.enemies.list) { const d = e.pos.distanceTo(p); if (e.engaged && !e.dead && d < near) { near = d; foe = e; } }
    this.punch = Math.max(0, (this.punch || 0) - dt);
    if (foe) {
      const a = Math.atan2(foe.pos.x - p.x, foe.pos.z - p.z) - this.orbit.yaw - Math.PI, off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); // 0 = straight ahead, behind the hero
      Object.assign(_foe, { height: foe.height, alt: foe.alt, boss: foe.boss, move: ['windup', 'active'].includes(foe.actor.state) ? foe.actor.move : null, hidden: foe.height > 2.6 ? 0 : Math.max(0, 1 - off / 0.45) });
    }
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
    const p = this.player, A = this.actor, D = this.duelo, tick = !!move?.tick;
    if (this.dead > 0 || D.safe || this.cena.ativa) return null;
    dmg *= this.dif.hurt;
    if (p.dashing) return D.dodged(tick, projectile || attacker); // dashing dodges everything
    if (A.invuln > 0 && !tick) return null;
    // the guard only covers the front
    const facing = Math.cos(Math.atan2(from.x - p.pos.x, from.z - p.pos.z) - p.yaw) > 0.1;
    const guard = facing ? this.sword?.guard(tick) : null, front = [Math.sin(p.yaw), 0, Math.cos(p.yaw)];
    if (guard === 'deflect') {
      A.invuln = 0.25;
      this.guardT = 1;
      this.hitStop = Math.max(this.hitStop, 0.06);
      this.audio.event('deflect'); this.vibrar('deflect');
      this.vfx.emit('deflect', _at(p, 1.1).add(_v.set(front[0] * 0.5, 0, front[2] * 0.5)), front);
      if (attacker && !projectile && this.enemies.stagger(attacker, 1.4, PLAYER.deflectPoise)) D.opened(attacker);
      return 'deflect';
    }
    const heavy = !!move?.launch && !tick && !p.swimming && !p.climbing && !p.gliding && !p.boating, broken = heavy && guard === 'block'; // too much for a guard
    if (guard === 'block') {
      dmg *= 1 - PLAYER.blockReduction * (broken ? PLAYER.brokenGuard : 1);
      this.guardT = 1;
      if (!tick || this.blockT <= 0) { this.blockT = 0.3; this.audio.event('block'); this.vfx.emit('block', _at(p, 1.1), front); }
    }
    A.maxHp = this.maxHp;
    const r = A.hurt({ damage: dmg, poise: guard ? 0 : opt(move?.poise, 20), tick });
    if (!r) return null;
    this.calm = 0;
    const dx = p.pos.x - from.x, dz = p.pos.z - from.z, d = Math.hypot(dx, dz) || 1, push = tick ? 0.6 : (guard ? 0.4 : 1) * opt(move?.knock, 5);
    if (!tick) D.pain = guard ? 0.25 : 0.7;
    if (r.killed) { p.vel.x += (dx / d) * push; p.vel.z += (dz / d) * push; }
    else if (heavy && !guard) D.thrown(dx / d, dz / d);
    else if (broken) D.guardBroken(dx / d, dz / d);
    else if (r.staggered) D.reeled(facing, dx / d, dz / d);
    else { p.vel.x += (dx / d) * push; p.vel.z += (dz / d) * push; if (!tick) D.flinched(dx / d, dz / d, guard ? 0.45 : 1); }
    if (!tick || (this.hurtT = (this.hurtT || 0) - 1) <= 0) {
      this.hurtT = 2;
      this.ui.hurt(); this.vibrar(r.killed ? 'death' : guard ? 'block' : 'hurt');
      if (guard !== 'block') { this.audio.event('playerHurt'); this.vfx.emit(move?.element === 'fire' ? 'playerBurn' : 'playerHurt', _at(p, 1)); }
      if (this.orbit) { this.orbit.shake = Math.max(this.orbit.shake, guard ? 0.25 : 0.5); this.orbit.kick(dx / d, dz / d, guard ? 0.5 : 1.1); }
    }
    if (r.killed) {
      this.dead = 3;
      this.flow.slowTo(0.3, 0.7, 0.7, { all: true, tone: 0.9 });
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
    this.dicas.fez('bebeu');
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.6);
    this.audio.event('potion');
    this.vfx.emit('potion', _at(this.player, 0.5));
    this.persist();
  }

  onKill(e) {
    this.duelo.fell(e);
    if (e.ink) this.aventura.h.soltar(e.ink.b.id);
    else if (e.boss) this.ui.banner(e.titulo || e.def.name, 'derrotado');
    if (e.noloot) return;
    this.earn(Math.round(rollCoins(e.def) * opt(e.small?.mikis, 1)), e.ink ? 'Borrado' : e.def.name);
    this.vfx.emit('coinDrop', e.pos.clone().setY(e.pos.y + 0.6));
    if (e.camp?.boss) this.aventura.venceu(e.camp.id);
  }

  // ------------------------------------------------------------------ interaction
  interact(ev) {
    if (ev.kind === 'npc') this.talk(this.npcs.list.find((n) => n.id === `${ev.location}/${ev.anchor}`));
    else this.aventura.tocar(ev);
  }

  /** kind: 'fala' (someone speaks: the text comes out at that pace), 'conto' (the same, and only what is between quotes has a voice), 'loja'. */
  openPanel(title, text, options, kind) {
    if (!this.modal) { this.modal = true; this.onModal(true); }
    this.ui.panel(title, text, options, kind, !this.random, !!this.npcs.speaker);
  }
  /** Real seconds, while a panel is open: the text runs, with the voice and the gestures of who speaks. */
  conversa(dt) {
    const f = this.ui.flui(dt), n = this.npcs.speaker;
    if (f?.tom && n) this.npcs.silaba(n, f.tom);
    this.npcs.updateTalk(dt, this.player.pos, f && (f.voz ? 'fala' : 'conta'));
  }
  /** Is somebody talking, in a panel or in a scene? The music steps back. */
  get falando() { return this.modal ? !!this.npcs.speaker : this.cena.ativa && this.cena.falando; }
  closePanel() { if (this.modal) this.ui.close(); }

  /** A guard lends a hand: small blow, no reward for the hero beyond the help. */
  helped(n, e, H) {
    const dx = e.pos.x - n.pos.x, dz = e.pos.z - n.pos.z, d = Math.hypot(dx, dz) || 1;
    const r = this.enemies.hit(e, { damage: H.damage, poise: H.poise, dx: dx / d, dz: dz / d, knock: 2, kind: 'sword', reach: 2 });
    if (r) this.ui.damage(e.pos.x, e.pos.y + e.alt + e.height, e.pos.z, r.damage, 'sword');
  }

  /** back: from the shop, to the same conversation. */
  talk(npc, back = false) {
    if (!npc) return;
    const bye = { label: 'Até logo', fn: () => this.closePanel() };
    let { text, options } = this.aventura.falar(npc);
    if (npc.id === this.design.boats?.licenseNpc) {
      if (this.save.license) text += '\n\nSua licença está em dia. Os barcos do cais são seus para navegar.';
      else options.push({
        label: 'Pedir licença de barco',
        fn: () => {
          this.save.license = true;
          this.persist();
          this.audio.event('license');
          this.openPanel(npc.name, 'Pronto, a licença é sua. Chegue perto de um barco e aperte o botão de interagir.', [bye], 'fala');
        },
      });
    }
    if (npc.id === this.design.boats?.licenseNpc && this.aventura.h.marca('farol')) options.push({ label: 'Fazer uma travessia longa', fn: () => this.aventura.viajar('“Com a Lucerna acesa, eu levo até de olho fechado.”') });
    if (MERCHANTS.includes(npc.id)) options.push({ label: 'Comprar', fn: () => this.shop(npc) });
    options.push(bye);
    this.openPanel(npc.name, text, options, back ? '' : 'fala');
  }

  shop(npc, note = 'O que vai levar?') {
    const W = this.wallet, nome = (it) => it.name.replace('{potion}', `${this.input.device === 'pad' ? 'botão' : 'tecla'} ${this.input.label('potion')}`);
    this.openPanel(npc.name, `${note}\nVocê tem ${W.mikis} mikis e ${this.save.wallet.potions} poções.`, [
      ...SHOP.map((it) => ({
        label: it.id !== 'potion' && W.count(it.id) >= it.max ? `${nome(it)} — esgotado` : `${nome(it)} — ${W.price(it)} mikis`,
        fn: () => {
          const ok = W.buy(it);
          if (ok) { this.applyUpgrades(); if (it.id === 'hp') this.hp = this.maxHp; this.audio.event('purchase'); }
          this.shop(npc, ok ? 'Bom negócio!' : 'Não vai dar.');
        },
      })),
      ...this.vitrine(npc).map((q) => ({
        label: q.tem ? `${q.r.nome} — já é seu` : `${KIND[q.r.tipo]}: ${q.r.nome} — ${q.preco} mikis. ${q.r.descricao}`,
        fn: () => {
          const ok = !q.tem && W.spend(q.preco);
          if (!ok) return this.shop(npc, q.tem ? 'Esse você já levou.' : 'Não vai dar.');
          this.audio.event('purchase');
          this.aventura.h.ganhar(q.id); this.aventura.mostrar(q.id);
          this.shop(npc, 'Bom negócio!');
        },
      })),
      { label: 'Voltar', fn: () => this.talk(npc, true) },
    ], 'loja');
  }

  /** What this merchant sells besides potions and upgrades (recompensas.json → loja). */
  vitrine(npc) {
    const H = this.aventura.h;
    return (this.design.recompensas?.loja || []).filter((q) => q.em.includes(npc.id) && (!q.quando || H.vale(q.quando))).map((q) => ({ ...q, r: H.recompensa(q.id), tem: H.tem(q.id) }));
  }

  journal() {
    this.dicas.fez('caderno');
    const H = this.aventura.h, N = H.nomes, goals = this.aventura.objetivos();
    const known = N.list.filter((n) => N.conhecidas(n.id).length || N.escrito(n.id)).map((n) => {
      const w = N.escrito(n.id);
      return w ? `${n.oQue}: ${w}` : `${n.oQue}: ？\n${N.conhecidas(n.id).map((p) => `   • ${N.pistas[p].titulo}: ${N.pistas[p].resumo || N.pistas[p].texto}`).join('\n')}`;
    });
    const bag = Object.entries(H.s.itens).filter(([, n]) => n > 0).map(([i, n]) => `${this.aventura.item(i).nome}${n > 1 ? ` ×${n}` : ''}: ${this.aventura.item(i).uso}`);
    const small = H.miudos.filter((b) => H.estadoMiudo(b.id) !== 'calado').map((b) => { const st = H.estadoMiudo(b.id), who = this.npcs.list.find((n) => n.id === b.dono)?.name || ''; return st === 'entregue' ? `${b.nome}, ${b.quem}` : st === 'solto' ? `${b.nome}, ${b.quem}: diga a ${who}` : `？ ${b.rumor}`; });
    const text = [`AGORA\n${goals.map((o) => `${o.titulo}: ${o.texto}`).join('\n') || 'O mundo está em ordem. Ande.'}`, `NOMES\n${known.join('\n') || 'Nenhum sinal ainda.'}`, small.length ? `NOMES MIÚDOS (${H.entregues} de ${H.miudos.length})\n${small.join('\n')}` : '', bag.length ? `BOLSA\n${bag.join('\n')}` : ''].filter(Boolean).join('\n\n');
    const pick = (tipo, label) => { const list = H.s.recompensas.map((i) => H.recompensa(i)).filter((r) => r.tipo === tipo); return list.length ? [{ label, fn: () => this.equip(tipo, label, list) }] : []; };
    this.openPanel('Caderno', text, [...pick('laminas', 'Trocar a tinta da lâmina'), ...pick('planador', 'Trocar o pano do planador'), { label: 'Fechar', fn: () => this.closePanel() }]);
  }
  /** Which blade ink or glider cloth to use. */
  equip(tipo, label, list) {
    const H = this.aventura.h, use = H.emUso(tipo)?.id;
    this.openPanel(label, list.map((r) => `${r.nome}: ${r.descricao}`).join('\n'), [
      ...list.map((r) => ({ label: r.id === use ? `${r.nome} (em uso)` : r.nome, fn: () => { H.usar(tipo, r.id); this.applyRewards(); this.equip(tipo, label, list); } })),
      { label: use ? 'Voltar ao de sempre' : 'O de sempre (em uso)', fn: () => { H.usar(tipo, null); this.applyRewards(); this.equip(tipo, label, list); } },
      { label: 'Voltar', fn: () => this.journal() },
    ]);
  }

  /** Keys handled before the other UI ones; true = swallow the frame. */
  handleKeys() {
    if (this.aventura.ocupada || this.cena.ativa) return true; // writing a name, watching a scene
    if (this.modal) {
      const I = this.input, N = I.nav(), yes = N.ok || (I.device !== 'pad' && I.tapped('interact'));
      if (N.back || I.tapped('quests')) { this.closePanel(); return true; }
      if (this.ui.correndo) { if (N.y || yes || I.tapped('attack')) this.ui.completa(); return true; } // the first press brings the rest of the text
      if (N.tab && !yes) this.ui.rola(N.tab); // E is both
      if (N.y) { this.ui.move(N.y); this.audio.event('uiHover'); }
      if (yes) { if (this.ui.sel >= 0) this.audio.event('uiClick'); this.ui.confirm(); return true; }
      for (let i = 0; i < 9; i++) if (this.input.hit(`Digit${i + 1}`)) { this.ui.choose(i); break; }
      return true;
    }
    if (this.input.tapped('quests')) { this.journal(); return true; }
    return false;
  }

  /** Where the missions point to (the place, never the clue). */
  markers() {
    const H = this.aventura.h, ink = this.design.hud?.game?.inkColor || '#888888';
    return [
      ...this.goals().filter((o) => o.pos).map((o) => ({ x: o.pos.x, z: o.pos.z, glyph: o.glyph, color: o.pronta ? '#ffd400' : '#40e0ff' })),
      ...H.miudos.filter((b) => H.estadoMiudo(b.id) === 'ouvido').map((b) => ({ x: b.posicao[0], z: b.posicao[1], drop: true, near: true, color: ink, fill: this.design.borrados?.visual?.ink })), // pools heard of or seen
    ];
  }
  goals() { return (this._goals ||= this.aventura.objetivos()); }

  /** What a scene asks for, or the theme of exploration, combat or boss (sounds.json → music). */
  updateMusic(dt) {
    let fight = false, boss = false;
    for (const e of this.enemies.list) {
      if (!e.engaged || e.pos.distanceToSquared(this.player.pos) > 1600) continue;
      fight = true;
      if (e.boss || e.ink) boss = true;
    }
    if (fight) { this.combatT = 5; this.bossFight = boss; } else this.combatT -= dt;
    this.audio.music(this.cena.musica || (this.combatT > 0 ? (this.bossFight ? 'boss' : 'combat') : 'explore'));
  }

  /** The first time a boss sees the hero, a scene says who it is (cenas.json → chefes). Waits for both feet on the ground. */
  apresentar() {
    const b = this.bossNow, id = b?.camp?.boss && b.camp.id, p = this.player, H = this.aventura.h;
    if (!id || !this.cena.auto || this.cena.ativa || H.marca(`cena-${id}`) || !this.cena.dados(`chefes.${id}`)) return;
    if (this.dead > 0 || !p.grounded || p.swimming || p.climbing || p.mantling || p.gliding || p.boating || this.duelo.fall.on || this.sword?.finishing) return;
    H.aplicar({ marca: [`cena-${id}`] });
    this.cena.tocar(`chefes.${id}`, { chefe: b });
  }

  specialKeys() { return (this.keyLabels ||= {}, ['azul', 'danca', 'solar'].map((n) => [n, this.input.label(n)])); }

  /** The boss in the fight: stays on the bar until it dies or the hero is 60 m away. */
  boss() {
    const p = this.player.pos;
    let b = this.bossNow;
    if (b && (b.dead || !this.enemies.list.includes(b) || b.pos.distanceTo(p) > 60)) b = null;
    if (!b) for (const e of this.enemies.list) if ((e.boss || e.ink) && e.engaged && !e.dead && e.pos.distanceTo(p) < 60 && (!b || e.pos.distanceToSquared(p) < b.pos.distanceToSquared(p))) b = e;
    return (this.bossNow = b);
  }

  /** Tips: what the hero is living now, and what has just been done. */
  ensinar(dt, active) {
    const p = this.player, D = this.dicas, C = D.ctx, I = this.input;
    if (active) {
      if (p.speed > 1) this.walked = (this.walked || 0) + dt;
      if (this.walked > 0.8) D.fez('andou');
      this.looked = (this.looked || 0) + Math.abs(I.lookDelta().dx) * 0.01;
      if (this.looked > 3) D.fez('olhou');
      if (p.sprinting && p.speed > 3) D.fez('correu');
    }
    C.sempre = true; C.andando = this.walked > 2.5; C.perto = !!this.locations.focus; C.ferida = this.hp < this.maxHp * 0.6 && this.save.wallet.potions > 0;
    C.inimigo = C.postura = C.espreita = false;
    for (const e of this.enemies.list) {
      const d = e.dead ? 1e9 : e.pos.distanceToSquared(p.pos);
      if (d < 200 && e.engaged) { C.inimigo = true; if (e.actor.cfg.breakTime) C.postura = true; } else if (d < 400 && e.unaware) C.espreita = true;
    }
    if (C.inimigo) C.espreita = false;
    C.foco = this.focus.value >= this.focus.max && C.inimigo; C.missao = this.aventura.h.ativas.length > 0 && !C.inimigo;
    C.caindo = !p.grounded && !p.swimming && !p.climbing && p.vel.y < 1 && p.pos.y - this.terrain.heightAt(p.pos.x, p.pos.z) > 4;
    D.update(dt, C, active && !this.modal && !this.aventura.ocupada && this.dead <= 0);
  }

  // ------------------------------------------------------------------ frame
  update(dt, active) {
    const p = this.player;
    if (dt > 0) {
      const world = dt * this.flow.world, own = dt * this.flow.hero; // seconds of the world and of the hero (SCHEMA §47)
      this.attackT -= own; this.sinceAttack += own; this.calm += dt;
      this.hitStop = Math.max(0, this.hitStop - dt); // the blade bites for a moment when it lands; enemies freeze with it
      const gdt = this.hitStop > 0 ? world * 0.05 : world;
      p.driveRate = this.hitStop > 0 ? 0.05 : 1; // the step waits with the blade, or the feet slide
      if (this.dead <= 0) { if (this.actor.update(own)?.type === 'end') this.actor.set('idle'); }
      this.duelo.update(dt, own, active);
      this.blockT = (this.blockT || 0) - dt; this.guardT -= dt;
      if (this.guardT > 0 && this.sword?.guarding) this.focus.guard(dt);
      this.sinceDash = p.dashing ? 0 : this.sinceDash + dt;
      if (active && this.input.tapped('attack')) this.attack();
      if (active) for (const n of ['azul', 'danca', 'solar']) if (this.input.tapped(n)) this.special(n);
      if (active && this.input.tapped('potion')) this.potion();
      if (this.hitIn > 0 && (this.hitIn -= dt) <= 0) this.strike();
      this.aventura.update(dt);
      this.updateSword(own, active);
      this.updateBorroes(world);
      this.mira.update(dt, active);
      if (this.mira.alvo) this.dicas.fez('travou');
      this.updateMusic(dt);
      if (this.dead > 0) {
        p.vel.set(0, p.vel.y, 0);
        if ((this.dead -= dt) <= 0) this.respawn();
      } else if (this.calm > PLAYER.regenDelay) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * PLAYER.regen * this.dif.regen * dt);
      p.slow = this.enemies.areas.slowAt(p.pos, 'hero');
      this.enemies.update(gdt, p, this.dead <= 0);
      this.npcs.update(world, p.pos, this.camera.position, this.cena.ativa ? this.cena.centro : p.pos);
      this.apresentar();
      this.frame(dt);
      this.ensinar(dt, active);
      if ((this.saveT -= dt) <= 0) { this.saveT = 10; this.guardar(); }
    }
    this.aventura.frame();
    this.mira.draw(dt, this.camera);
    if ((this.goalT = (this.goalT || 0) - dt) <= 0 || this.goalV !== this.aventura.h.versao) { // what to do and who has something to say
      this.goalT = 1; this.goalV = this.aventura.h.versao; this._goals = null;
      this.marks = new Map(this.npcs.list.map((n) => [n.id, this.aventura.sinal(n)]));
    }
    if ((this.trackT = (this.trackT || 0) - dt) <= 0 || !this._goals) { // the distances, four times a second
      this.trackT = 0.25;
      this.tracker = this.goals().map((o) => ({ title: o.titulo, status: o.texto, distance: o.pos ? Math.round(Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z)) : null }));
    }
    for (const n of this.npcs.list) {
      n.mark = this.marks.get(n.id) || null;
    }
    this.ui.update(dt, {
      camera: this.camera, hp: this.hp, maxHp: this.maxHp, mikis: this.wallet.mikis, potions: this.save.wallet.potions,
      potionKey: this.input.label('potion'), focus: this.focus.value, focusMax: this.focus.max, costs: PLAYER.focus.cost, specialKeys: this.specialKeys(), boss: this.boss(), finish: this.duelo.near, finishKey: this.input.label('attack'), enemies: this.enemies.list, npcs: this.npcs.list, playerPos: p.pos,
      tracker: this.tracker, avista: (this.avista ||= (n) => this.mira.livre(this.camera.position, _v.set(n.pos.x, n.pos.y + n.height * 0.9, n.pos.z), 0.7)),
    });
  }
}

const KIND = { golpes: 'Golpe', laminas: 'Lâmina', planador: 'Planador' };
const _v = new THREE.Vector3(), _foe = {};
const _at = (player, h) => player.pos.clone().setY(player.pos.y + h);
