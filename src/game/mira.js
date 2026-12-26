/**
 * Lock-on: one key holds the camera on an enemy; the same key, its death, a wall for a while or the distance lets go. Looking to a
 * side or the wheel changes target. Data: design/game/feel.json → camera.lock (SCHEMA §44).
 */
import * as THREE from 'three';
import { opt } from '../util/opt.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3();
const DEF = { range: 26, loseRange: 38, blind: 1.4, rate: 6, pitch: 12, angle: 0, flick: 130, marker: '#8fe0ff' };

/** Best target among candidates { ang (rad from the view), dist, seen }: near the centre first, then near the hero. */
export function melhorAlvo(list, range) {
  let best = -1, score = Infinity;
  list.forEach((c, i) => { if (!c.seen || c.dist > range) return; const s = Math.abs(c.ang) * 9 + c.dist * 0.5 - (c.boss ? 4 : 0); if (s < score) { score = s; best = i; } });
  return best;
}
/** Next target to a side (+1 right, -1 left) of the current one; -1 when there is none. */
export function alvoAoLado(list, current, side, range) {
  let best = -1, gap = Infinity;
  list.forEach((c, i) => { if (i === current || !c.seen || c.dist > range) return; const d = (c.ang - (list[current]?.ang || 0)) * side; if (d > 0.01 && d < gap) { gap = d; best = i; } });
  return best;
}

export class Mira {
  constructor(game) {
    this.g = game;
    this.C = { ...DEF, ...game.design.feel?.camera?.lock };
    this.alvo = null; this.blind = 0; this.flick = 0; this.wait = 0;
    this.el = document.createElement('div');
    this.el.className = 'g-mira';
    this.el.style.setProperty('--mira', this.C.marker);
    const arcs = 'M-22 -10Q-22 -22 -10 -22M10 -22Q22 -22 22 -10M22 10Q22 22 10 22M-10 22Q-22 22 -22 10';
    this.el.innerHTML = `<svg viewBox="-32 -32 64 64" fill="none" stroke-linecap="round"><path stroke="#0b1430" stroke-width="9" d="${arcs}"/><path stroke="currentColor" stroke-width="5" d="${arcs}"/><path fill="currentColor" stroke="#0b1430" stroke-width="2" d="M0 -8L5 0L0 10L-5 0Z"/></svg>`;
    game.hudRoot.appendChild(this.el);
  }
  ponto(e, out) { return out.set(e.pos.x, e.pos.y + e.alt + e.height * 0.58, e.pos.z); }

  /** Nothing solid from one point to another, up to `folga` m before it. */
  livre(a, b, folga = 0) {
    const W = this.g.collision, T = this.g.terrain, len = _d.subVectors(b, a).length();
    if (len < 0.5) return true;
    if (W?.bvh && W.raycast(a, _p.copy(_d).divideScalar(len), len) < len - folga) return false;
    for (let i = 1; i < 7; i++) { const k = i / 7; if (T.heightAt(a.x + _d.x * k, a.z + _d.z * k) > a.y + _d.y * k + 0.1) return false; }
    return true;
  }
  /** Do the hero's eyes reach the enemy? */
  ve(e) { const p = this.g.player.pos; return this.livre(_a.set(p.x, p.y + 1.45, p.z), this.ponto(e, _b), e.radius); }
  candidatos() {
    const p = this.g.player.pos, yaw = this.g.orbit.yaw + Math.PI;
    this.quem = this.g.enemies.list.filter((e) => !e.dead && !e.away);
    return this.quem.map((e) => {
      const dx = e.pos.x - p.x, dz = e.pos.z - p.z, a = Math.atan2(dx, dz) - yaw;
      return { ang: -Math.atan2(Math.sin(a), Math.cos(a)), dist: Math.hypot(dx, dz), seen: Math.hypot(dx, dz) < this.C.loseRange && this.ve(e), boss: e.boss };
    });
  }
  alternar() {
    if (this.alvo) return this.soltar();
    const i = melhorAlvo(this.candidatos(), this.C.range);
    if (i < 0) return this.g.audio.event('noFocus');
    this.travar(this.quem[i]);
  }
  travar(e) { this.alvo = e; this.blind = 0; this.flick = 0; this.wait = 0.35; this.pop = 0; this.g.audio.event('lockOn'); }
  soltar() { if (!this.alvo) return; this.alvo = null; this.g.orbit.lock = null; this.g.audio.event('lockOff'); }
  trocar(side) {
    const list = this.candidatos(), i = alvoAoLado(list, this.quem.indexOf(this.alvo), side, this.C.loseRange);
    if (i >= 0) this.travar(this.quem[i]);
  }

  update(dt, active) {
    const G = this.g, I = G.input, O = G.orbit;
    if (active && I.tapped('mira')) this.alternar();
    const e = this.alvo;
    if (!e) return;
    const p = G.player.pos, dist = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
    if (e.dead || !G.enemies.list.includes(e) || G.dead > 0 || dist > this.C.loseRange || G.player.boating) {
      const next = e.dead && G.dead <= 0 ? melhorAlvo(this.candidatos().map((c, i) => ({ ...c, seen: c.seen && this.quem[i].engaged })), 14) : -1; // the fight goes on: the next one that is already fighting
      this.soltar();
      if (next >= 0) this.travar(this.quem[next]);
      return;
    }
    if (e.away) { G.orbit.lock = null; return; } // under the ink: the view is free until it comes up
    if ((this.eyeT = (this.eyeT || 0) - dt) <= 0) { this.eyeT = 0.15; this.seen = this.ve(e); }
    this.blind = this.seen ? 0 : this.blind + dt;
    if (this.blind > this.C.blind) return this.soltar();
    this.wait -= dt;
    if (active) {
      const { dx } = I.lookDelta();
      this.flick = this.flick * Math.exp(-dt * 7) + dx;
      if (this.wait <= 0 && I.wheel) this.trocar(Math.sign(I.wheel));
      else if (this.wait <= 0 && Math.abs(this.flick) > this.C.flick) this.trocar(Math.sign(this.flick));
      if (this.wait > 0) this.flick = 0;
    }
    if (!this.alvo) return;
    const L = (O.lock = this.hold ||= {});
    // up close the view leaves the line hero-enemy, to the same side as the shoulder offset of the camera: nobody hides the enemy
    const near = Math.min(1, Math.max(0, 1 - (dist - e.radius - 1.2) / 5));
    L.yaw = Math.atan2(e.pos.x - p.x, e.pos.z - p.z) + Math.PI - (this.C.angle * Math.PI / 180) * near; L.rate = dist < 1.2 ? 0.5 : this.C.rate;
    const up = e.pos.y + e.alt + e.height * 0.5 - (p.y + 1.2);
    L.pitch = (this.C.pitch * Math.PI) / 180 - Math.atan2(up, Math.max(4, dist)) * 0.55;
  }

  /** The hero faces the target while guarding or striking. */
  yaw() { const e = this.alvo, p = this.g.player.pos; return e ? Math.atan2(e.pos.x - p.x, e.pos.z - p.z) : null; }

  /** Marker over the target. */
  draw(dt, camera) {
    const e = this.alvo, s = this.el.style;
    if (!e) { if (this.on) { this.on = false; this.el.classList.remove('on'); } return; }
    if (!this.on) { this.on = true; this.el.classList.add('on'); }
    this.pop = Math.min(1, (this.pop || 0) + dt * 5);
    this.ponto(e, _p).project(camera);
    if (_p.z > 1 || e.away) { s.opacity = 0; return; }
    s.opacity = this.seen === false ? 0.35 : 1;
    s.transform = `translate(${((_p.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((0.5 - _p.y * 0.5) * innerHeight).toFixed(1)}px) translate(-50%, -50%) scale(${(1.9 - 0.9 * this.pop).toFixed(3)}) rotate(${((1 - this.pop) * 60).toFixed(1)}deg)`;
  }
}
