/**
 * NPCs at the `npc` anchors of the locations: model and clips from design/game/npcs.json (SCHEMA §24) or a debug placeholder.
 * Routine between stops, greeting, looking at the player, talking, and what each role does when a fight is close.
 * `pos` is the anchor's own vector, so the interaction prompt and the quest markers walk with the NPC.
 */
import { Skirt } from '../character/skirt.js';
import { Footing } from '../character/footing.js';
import { globalUniforms as GU } from '../render/materials.js';
import { figura, figuraUniforms } from '../render/figura.js';
import { cascaPronta, contorno, tinta, traco } from '../render/contorno.js';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadModel } from '../design/assets.js';
import { opt } from '../design/loader.js';
import { around } from '../combat/steer.js';
import { VILLAGER, react, nextBeat, pauseOf } from './villager.js';
import { whenShown } from '../util/parado.js';

const BODY = new THREE.CapsuleGeometry(0.28, 1.05, 6, 14);
const HEAD = new THREE.SphereGeometry(0.2, 14, 10);
const SKIN = new THREE.MeshToonMaterial({ color: '#888888' });
const ONCE = new Set(['look', 'hands', 'gesture', 'greet', 'strike']);
const LIVE = 60, SHOWN = 120; // m: beyond LIVE nobody thinks; beyond SHOWN nobody is drawn

const titleCase = (s) => s.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const CLOTH_RANGE = 45; // m: beyond it the skirts keep their last fold
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const clamp = (v, m) => Math.max(-m, Math.min(m, v));

export class Npcs {
  /** world: the EnemyManager (ground, walls, who is fighting) */
  constructor({ scene, locations, design, world, vfx, audio, onStrike }) {
    Object.assign(this, { world, vfx, audio, onStrike });
    this.design = design.npcs || {};
    this.group = new THREE.Group();
    this.group.name = 'npcs';
    scene.add(this.group);
    this.hush = 0; // one voice at a time
    this.list = locations.anchors.filter((a) => a.kind === 'npc').map((an, i) => {
      const id = `${an.loc.id}/${an.a.id}`, d = this.design.npcs?.[id] || this.design.default || {};
      const cfg = { ...VILLAGER, ...this.design.roles?.[d.role] }, c = Math.cos(an.yaw), s = Math.sin(an.yaw);
      const home = an.pos.clone();
      // route: metres from the anchor, +z where the NPC faces, +x to its left
      const stops = [home, ...(d.route || []).map(([x, z]) => new THREE.Vector3(home.x + x * c + z * s, home.y, home.z - x * s + z * c))];
      return {
        id, loc: an.loc.id, d, cfg, name: d.name || titleCase(an.a.id), pos: an.pos, home, yaw: an.yaw, homeYaw: an.yaw, stops, stop: 0, mark: null, say: null,
        alt: 0, radius: 0.35, height: opt(d.height, 1.9), state: 'post', t: pauseOf(cfg), beatT: 1 + (i % 7) * 0.7, last: 'idle', greetT: 2, foe: null, foeT: (i % 5) * 0.1, calmT: 0, side: 1, lookX: 0, lookY: 0, voice: opt(d.voz, 0.82 + ((i * 7) % 10) * 0.045),
      };
    });
  }

  async load() {
    const luz = (this.luz = figuraUniforms(this.design.look)), line = traco(this.design.look?.line), ink = line && tinta(line, { luz: GU.uLuz });
    await cascaPronta;
    await Promise.all(this.list.map(async (n) => {
      const d = n.d;
      let gltf = null;
      if (d.model) try { gltf = await loadModel(d.model); } catch (e) { console.error(`[design] npc ${n.id}: ${e.message}`); }
      const object = new THREE.Group();
      n.actions = {};
      if (gltf) {
        const m = cloneSkinned(gltf.scene);
        m.scale.setScalar(opt(d.scale, 1));
        m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.material = Array.isArray(o.material) ? o.material.map((q) => figura(q, luz)) : figura(o.material, luz); } });
        contorno(m, line, { material: ink, error: 1 / opt(d.scale, 1) });
        object.add(m);
        n.mixer = new THREE.AnimationMixer(m);
        const clip = (role, name) => {
          const c = THREE.AnimationClip.findByName(gltf.animations || [], name);
          if (!c) return;
          const a = (n.actions[role] = n.mixer.clipAction(c));
          if (ONCE.has(role)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
        };
        for (const [role, name] of Object.entries(d.animations || {})) clip(role, name);
        (d.work || []).forEach((name, i) => clip(`work${i}`, name));
        const bone = (name) => { const b = m.getObjectByName(name); return b && { b, q: b.quaternion.clone() }; };
        n.skirt = Skirt.of(m, this.design.cloth);
        n.footing = new Footing(object, (name) => m.getObjectByName(name), n.height, n.radius);
        n.neck = bone(d.headBone || 'Rosto'); n.chest = bone(d.chestBone || 'Tronco');
        this.play(n, 'idle', 0);
        n.mixer.update(Math.random() * 4);
      } else {
        const body = new THREE.Mesh(BODY, SKIN), head = new THREE.Mesh(HEAD, SKIN);
        body.position.y = 0.8; head.position.y = 1.72;
        body.castShadow = head.castShadow = true;
        object.add(body, head);
      }
      object.position.copy(n.pos);
      object.rotation.y = n.yaw;
      n.object = object;
      this.group.add(whenShown(object));
    }));
  }

  // ------------------------------------------------------------------ body
  play(n, role, fade = 0.28, speed = 1) {
    const a = n.actions?.[role] || n.actions?.idle;
    if (!a) return 0;
    a.timeScale = speed;
    if (n.action !== a || ONCE.has(role)) {
      a.reset(); if (role === 'idle' || role === 'talk') a.time = Math.random() * a.getClip().duration; // nobody breathes in step
      a.enabled = true; a.setEffectiveWeight(1); a.play();
      if (n.action && n.action !== a) { n.action.crossFadeTo(a, fade, false); }
      n.action = a;
    }
    n.role = role;
    return a.getClip().duration / speed;
  }

  /** One step towards (x, z); false when there is nowhere to go. */
  go(n, x, z, run, dt, plan = true) {
    const W = this.world, speed = opt(n.d.gait?.[run ? 'flee' : 'walk'], run ? 3 : 0.9) * (run ? n.cfg.run : n.cfg.walk);
    n.routeT = (n.routeT || 0) - dt;
    if (n.routeT <= 0) {
      n.routeT = 0.25;
      const want = Math.atan2(x - n.pos.x, z - n.pos.z), r = around(want, (y) => W.open(n, y, 1.1), n.side);
      n.head = r.yaw; n.side = r.side;
    }
    const way = plan ? W.nav.heading(n, x, z, dt) : null; // around fences and stalls
    if (way !== null) { n.head = way; n.routeT = 0; }
    n.yaw += clamp(turnTo(n.yaw, n.head), dt * (run ? 9 : 4));
    const ahead = Math.max(0, Math.cos(turnTo(n.yaw, n.head))), k = speed * ahead * dt, ox = n.pos.x, oz = n.pos.z;
    const ok = W.moveBody(n, ox + Math.sin(n.yaw) * k, oz + Math.cos(n.yaw) * k);
    n.pos.y += (W.ground(n.pos.x, n.pos.z, n.pos.y) - n.pos.y) * Math.min(1, dt * 12);
    this.play(n, run ? 'flee' : 'walk', 0.22, run ? n.cfg.run : n.cfg.walk);
    // gave up: walls all around
    n.stuck = ok && Math.hypot(n.pos.x - ox, n.pos.z - oz) > k * 0.35 ? 0 : (n.stuck || 0) + (ahead > 0.5 ? dt : 0);
    return n.stuck < 0.8;
  }

  face(n, yaw, dt, rate = 5) { n.yaw += turnTo(n.yaw, yaw) * Math.min(1, dt * rate); }
  sound(n, ev, volume, d) { if (d < 25) this.audio?.event(ev, { volume, pitch: n.voice, pos: n.pos, range: 28 }); }
  shine(n, scale = 1) { if (n.d.effect) this.vfx?.emit(n.d.effect, _v.copy(n.pos).setY(n.pos.y + n.height * 0.55), null, scale, { life: 1.8 }); }

  // ------------------------------------------------------------------ conversation
  /** text: what the balloon says (default: the greeting). */
  talk(n, text = null) {
    if (this.speaker === n) return;
    this.hush = 3;
    for (const o of this.list) if (o !== n) o.say = null;
    this.speaker = n;
    n.state = 'talk'; n.t = 0; n.shineT = 0; n.greetT = n.cfg.greetEvery;
    n.say = { text: text || n.d.greeting || '…', t: Infinity };
    n.modo = null; n.until = 0;
  }

  endTalk() {
    const n = this.speaker;
    if (!n) return;
    this.speaker = null; n.say = null; n.state = 'post'; n.t = Math.max(4, n.t); n.beatT = 1.5;
    this.play(n, 'idle');
  }

  /** A scene asks someone for a clip, for some seconds (SCHEMA §50). */
  encenar(id, role, seconds) {
    const n = this.list.find((q) => q.id === id);
    if (!n) return;
    n.say = null; n.state = 'cena'; n.t = seconds;
    this.play(n, role);
  }

  /** One syllable in someone's own voice. */
  silaba(n, tom) { this.audio?.event('npcTalk', { pitch: n.voice * tom, pos: n.pos, range: 28 }); }
  /**
   * The world stands still while the panel is open; who is speaking does not.
   * modo: 'fala' while the voice goes on, 'conta' while the text tells what they do, null while they wait for an answer.
   */
  updateTalk(dt, playerPos, modo = null) {
    const n = this.speaker;
    if (!n?.object) return;
    n.t += dt;
    this.face(n, Math.atan2(playerPos.x - n.pos.x, playerPos.z - n.pos.z), dt);
    const tells = modo === 'conta' && n.modo !== 'conta'; // the text says they do something: the gesture of their trade
    n.modo = modo;
    if (n.role === 'gesture' && n.t < n.until) { /* plays through */ } else if (n.d.gestureInTalk !== false && n.actions.gesture && (tells || (modo === 'fala' && n.t % 9 > 6 && n.role !== 'gesture'))) n.until = n.t + this.play(n, 'gesture') - 0.3;
    else this.play(n, modo === 'fala' ? 'talk' : 'idle');
    if ((n.shineT -= dt) <= 0) { n.shineT = 1.5; this.shine(n); }
    this.settle(n, dt, playerPos, Math.hypot(playerPos.x - n.pos.x, playerPos.z - n.pos.z));
  }

  // ------------------------------------------------------------------ frame
  /** centro: what the picture shows, when a scene looks somewhere else (SCHEMA §50). People are drawn around it; they only greet the player. */
  update(dt, playerPos, eye, centro = playerPos) {
    this.hush -= dt;
    if (this.speaker) this.endTalk();
    for (const n of this.list) {
      if (!n.object) continue;
      const d = Math.hypot(playerPos.x - n.pos.x, playerPos.z - n.pos.z), far = centro === playerPos ? d : Math.hypot(centro.x - n.pos.x, centro.z - n.pos.z);
      n.object.visible = far < SHOWN && !(eye && far < 12 && Math.hypot(eye.x - n.pos.x, eye.z - n.pos.z) < 0.9 && eye.y - n.pos.y < 2.4); // never a back across the whole screen
      if (n.say && (n.say.t -= dt) <= 0) n.say = null;
      if (far > LIVE) continue;
      this.think(n, dt, playerPos, d);
      this.settle(n, dt, playerPos, d, far);
    }
  }

  think(n, dt, player, d) {
    const cfg = n.cfg;
    if (n.state === 'cena') { if ((n.t -= dt) <= 0) { n.state = 'post'; n.t = pauseOf(cfg); n.beatT = 1; this.play(n, 'idle'); } return; }
    n.greetT -= dt; n.t -= dt;
    if ((n.foeT -= dt) <= 0) { // the closest enemy that is fighting
      n.foeT = 0.4; n.foe = null; n.foeD = Infinity;
      for (const e of this.world.list) {
        if (e.dead || !e.engaged) continue;
        const q = e.pos.distanceTo(n.pos);
        if (q < n.foeD) { n.foeD = q; n.foe = e; }
      }
    }
    if (n.foe?.dead) { n.foe = null; n.foeD = Infinity; }
    const fromHome = Math.hypot(n.pos.x - n.home.x, n.pos.z - n.home.z), alarm = react(cfg, n.foe ? n.foeD : Infinity, fromHome);
    if (alarm) {
      if (!['flee', 'hide', 'help', 'watch'].includes(n.state)) { n.say = n.d.alarm ? { text: n.d.alarm, t: 2.6 } : null; this.sound(n, alarm === 'help' ? 'npcHelp' : 'npcScared', 1, d); }
      n.calmT = cfg.calm;
      if (n.state !== alarm && !(n.state === 'hide' && alarm === 'flee' && n.stuck >= 0.8)) { n.state = alarm; n.stuck = 0; }
    } else if (['flee', 'hide', 'help', 'watch'].includes(n.state) && (n.calmT -= dt) <= 0) { n.state = 'walk'; n.stop = 0; n.stuck = 0; }

    const foe = n.foe?.pos;
    switch (n.state) {
      case 'flee': {
        if (!foe) { this.play(n, 'hide'); break; }
        const a = Math.atan2(n.pos.x - foe.x, n.pos.z - foe.z);
        if (!this.go(n, n.pos.x + Math.sin(a) * 4, n.pos.z + Math.cos(a) * 4, true, dt, false)) n.state = 'hide';
        return;
      }
      case 'hide': this.play(n, 'hide'); if (foe) this.face(n, Math.atan2(n.pos.x - foe.x, n.pos.z - foe.z), dt, 3); return;
      case 'watch': this.play(n, 'idle'); if (foe) this.face(n, Math.atan2(foe.x - n.pos.x, foe.z - n.pos.z), dt); return;
      case 'help': {
        if (!foe) { this.play(n, 'idle'); return; }
        n.strikeT = (n.strikeT || 0) - dt;
        const near = n.foeD - n.foe.radius, H = cfg.strike;
        if (n.role === 'strike' && n.strikeT > H.every - H.time) { // the blow in course
          this.face(n, Math.atan2(foe.x - n.pos.x, foe.z - n.pos.z), dt, 3);
          if (!n.landed && n.strikeT < H.every - H.hit) { n.landed = true; if (Math.hypot(foe.x - n.pos.x, foe.z - n.pos.z) - n.foe.radius < H.range + 0.6) this.onStrike?.(n, n.foe, H); }
          return;
        }
        if (!H || near > H.range) { if (this.go(n, foe.x, foe.z, true, dt)) { n.foeD = Math.hypot(foe.x - n.pos.x, foe.z - n.pos.z); return; } }
        this.face(n, Math.atan2(foe.x - n.pos.x, foe.z - n.pos.z), dt);
        if (H && near <= H.range && n.strikeT <= 0 && n.actions.strike) { n.strikeT = H.every; n.landed = false; this.play(n, 'strike', 0.12); this.sound(n, 'npcStrike', 1, d); } else this.play(n, 'idle');
        return;
      }
      default:
    }

    const seen = d < cfg.notice && Math.abs(player.y - n.pos.y) < 3, toPlayer = Math.atan2(player.x - n.pos.x, player.z - n.pos.z);
    if (n.state === 'greet') {
      this.face(n, toPlayer, dt);
      if (n.t <= 0) { n.state = 'post'; n.t = pauseOf(cfg); n.beatT = 2; this.play(n, 'idle'); }
      return;
    }
    if (seen && n.greetT <= 0 && this.hush <= 0) {
      this.hush = 6; n.greetT = cfg.greetEvery; n.state = 'greet';
      n.t = this.play(n, 'greet'); n.say = { text: this.passing?.(n) || n.d.call || n.d.greeting || '…', t: 5 };
      this.sound(n, 'npcGreet', 1, d); if (n.d.effect) this.shine(n, 0.6);
      return;
    }
    if (n.state === 'walk') {
      const s = n.stops[n.stop], left = Math.hypot(s.x - n.pos.x, s.z - n.pos.z);
      if (d < 1.8 || (seen && d < 2.6)) { this.play(n, 'idle'); this.face(n, toPlayer, dt); return; } // waits for who wants to talk
      if (left < 0.3 || !this.go(n, s.x, s.z, false, dt)) { n.state = 'post'; n.stuck = 0; n.t = pauseOf(cfg); n.beatT = 0.6; this.play(n, 'idle'); }
      return;
    }
    // at a stop: idle beats, work, a look at whoever is close
    if (seen && (cfg.turns || Math.abs(turnTo(n.yaw, toPlayer)) > 1.1)) this.face(n, toPlayer, dt, 3);
    else if (!seen && n.stop === 0) this.face(n, n.homeYaw, dt, 2);
    if ((n.beatT -= dt) <= 0) {
      const works = Object.keys(n.actions || {}).filter((r) => r.startsWith('work'));
      if (n.last === 'idle' || !n.actions?.idle) {
        n.last = nextBeat(works.length && !seen ? works : ['look', 'hands', 'gesture'], n.beat); n.beat = n.last;
        n.beatT = this.play(n, n.last) * (n.last.startsWith('work') ? 3 : 1) - 0.25;
      } else { n.last = 'idle'; this.play(n, 'idle', 0.4); n.beatT = (3 + Math.random() * 4) * opt(cfg.slow, 1); }
    }
    if (n.t <= 0 && !seen && n.last === 'idle') {
      if (n.stops.length > 1) { n.stop = (n.stop + 1) % n.stops.length; n.state = 'walk'; n.stuck = 0; } else n.t = pauseOf(cfg);
    }
  }

  /** Places the body, plays the clip and turns the head on top of it. */
  settle(n, dt, player, d, far = d) {
    n.object.position.copy(n.pos);
    n.object.rotation.y = n.yaw;
    if (!n.mixer) return;
    if (far > 25 && (n.skip = !n.skip)) { n.owed = dt; n.object.position.y += n.footing.drop; return; } // half rate far away
    for (const p of [n.neck, n.chest]) p?.b.quaternion.copy(p.q); // the mixer only writes what changed
    const full = dt + (n.owed || 0); n.owed = 0;
    n.skirt?.before(); n.footing.before();
    n.mixer.update(full);
    n.footing.update(full, n.pos, n.yaw, this.world, far < 45);
    if (n.skirt && far < CLOTH_RANGE) {
      const g = GU.uWindBase.value * (1.6 + Math.sin(GU.uTime.value * 1.7 + n.pos.x) + 0.6 * Math.sin(GU.uTime.value * 4.3 + n.pos.z));
      n.skirt.update(full, n.pos.y, _w.set(GU.uWindDir2.value.x * g, 0, GU.uWindDir2.value.y * g));
    }
    for (const p of [n.neck, n.chest]) p?.q.copy(p.b.quaternion);
    let x = 0, y = 0;
    if (d < n.cfg.notice && d > 0.4 && !['flee', 'hide', 'help'].includes(n.state)) {
      y = clamp(turnTo(n.yaw, Math.atan2(player.x - n.pos.x, player.z - n.pos.z)), 1.25);
      x = clamp(Math.atan2(n.pos.y + n.height * 0.88 - (player.y + 1.5), d), 0.5);
    }
    const k = Math.min(1, dt * 6);
    n.lookY += (y - n.lookY) * k; n.lookX += (x - n.lookX) * k;
    if (Math.abs(n.lookY) + Math.abs(n.lookX) < 1e-3) return;
    n.chest?.b.quaternion.premultiply(_q.setFromEuler(_e.set(0, n.lookY * 0.25, 0, 'YXZ')));
    n.neck?.b.quaternion.premultiply(_q.setFromEuler(_e.set(n.lookX, n.lookY * 0.62, 0, 'YXZ')));
  }
}
const _w = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
