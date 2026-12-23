/**
 * Writing a name in the world: the hero stands still, the blade follows the hand, the ink stays in the air and then enters the place.
 * Phases: traco (the player draws) -> certo | errado -> cena (a short look at what changed). Data: design/game/nomes.json (SCHEMA §39).
 */
import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { Traco } from './traco.js';
import { TintaNoAr } from '../vfx/tintaNoAr.js';

const DEF = { mouse: 0.0042, teclas: 1.7, folga: 0.55, tamanho: 0.62, distancia: 1.75, altura: 1.55, camera: [0.95, 1.75, -2.3] };
const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _e = new THREE.Vector3(), _q = new THREE.Vector3(), _tip = [0, 0];
const ease = (t) => t * t * (3 - 2 * t);

export class Escrita {
  constructor(game, cfg = {}) {
    this.g = game;
    this.C = { ...DEF, ...cfg };
    this.tinta = new TintaNoAr(game.scene, cfg.tinta);
    this.fase = null;
    this.look = new THREE.Vector3();
    this.k = 0; // 0 = the player's camera, 1 = this one
  }
  get ativa() { return !!this.fase; }

  /** alvo: point the ink goes into; fim(): writes and returns { certo }; cena: { olho, alvo, tempo } in world metres. */
  comecar({ gesto, alvo, fim, cena }) {
    const p = this.g.player;
    Object.assign(this, { fase: 'traco', t: 0, traco: new Traco(gesto, { folga: this.C.folga }), alvo: alvo.clone(), fim, cena });
    const dx = alvo.x - p.pos.x, dz = alvo.z - p.pos.z;
    if (Math.hypot(dx, dz) > 0.35) p.yaw = Math.atan2(dx, dz);
    p.vel.set(0, 0, 0);
    this.yaw = p.yaw;
    this.local(0, this.C.altura, this.C.distancia, _p);
    this.tinta.abrir(gesto, _p, this.yaw, this.C.tamanho);
    this.g.sword?.empunhar();
    this.g.ui.hush();
    this.g.audio.event('escritaAbre');
  }
  /** Only a look at something, then `depois()`. cena in world metres. */
  olhar(cena, depois) { Object.assign(this, { fase: 'cena', t: 0, cena, depois, k: 1 }); }
  /** Point in front of the writer: x to the right, y up, z ahead. */
  local(x, y, z, out) {
    const p = this.g.player.pos, s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return out.set(p.x - x * c + z * s, p.y + y, p.z + x * s + z * c);
  }
  cancelar() { if (this.fase === 'traco') { this.tinta.fechar(); this.acabar(); } }
  acabar() { this.fase = null; if (this.g.weapon) this.g.weapon.pen = null; const f = this.depois; this.depois = null; f?.(); }

  mover(dx, dy) {
    const r = this.traco.mover(dx, dy), u = this.tinta.u, A = this.g.audio;
    u.uDone.value = this.traco.progresso * u.uTotal.value;
    if (r === 'borrou') { u.uWarn.value = 1; A.event('escritaBorra'); } else if (r === 'lado') A.event('escritaTraco');
    if (r === 'fim') {
      const ok = this.fim();
      this.fase = ok?.certo ? 'certo' : 'errado'; this.t = 0;
      A.event(ok?.certo ? 'escritaCerta' : 'escritaErrada');
      if (ok?.certo) { this.tinta.ponto([0, 0], _p); this.g.vfx.emit('nomeEscrito', _p); }
    }
  }

  update(dt, input) {
    const u = this.tinta.u, W = this.g.weapon;
    this.k = Math.max(0, Math.min(1, this.k + (this.fase ? dt : -dt) / 0.55));
    if (!this.fase) return;
    this.t += dt; u.uTime.value += dt;
    if (this.fase !== 'cena') this.g.sword?.empunhar();
    if (this.fase === 'traco') {
      u.uShow.value = Math.min(1, this.t / 0.35); u.uWarn.value = Math.max(0, u.uWarn.value - dt * 2.5);
      const m = input.lookDelta(), a = input.axes(), sp = this.C.teclas * dt;
      const dx = m.dx * this.C.mouse + a.x * sp, dy = -m.dy * this.C.mouse + a.y * sp;
      if (this.t > 0.3 && (dx || dy)) {
        const before = this.traco.progresso;
        this.mover(dx, dy);
        this.traco.ponta(_tip); this.tinta.ponto(_tip, _p);
        if (this.traco.progresso > before) this.g.vfx.stream('tintaPena', _p, dt * 1.5, true);
      }
      if (this.fase === 'traco' && (input.tapped('block') || input.tapped('jump'))) return this.cancelar();
    } else if (this.fase === 'certo') {
      const k = ease(Math.min(1, Math.max(0, (this.t - 0.55) / 0.7)));
      u.uFlash.value = Math.min(1, this.t / 0.25);
      this.local(0, this.C.altura, this.C.distancia, _p).lerp(_t.copy(this.alvo).setY(this.alvo.y + 1.3), k);
      this.tinta.mesh.position.copy(_p); this.tinta.mesh.scale.setScalar(this.C.tamanho * (1 - 0.8 * k)); u.uShow.value = 1 - ease(Math.max(0, k - 0.7) / 0.3);
      if (this.t > 1.35) { this.tinta.fechar(); this.t = 0; if (this.cena) this.fase = 'cena'; else this.acabar(); }
    } else if (this.fase === 'errado') {
      u.uWarn.value = 1; u.uDrip.value = Math.min(1, this.t / 1.1);
      if (this.t > 1.2) { this.tinta.fechar(); this.acabar(); }
    } else if (this.t > opt(this.cena.tempo, 4)) this.acabar();
    if (W && this.traco) {
      this.traco.ponta(_tip);
      W.pen = this.fase === 'cena' ? null : (this.pen ||= { x: 0, y: 0 });
      if (W.pen) { const e = 1 - Math.exp(-14 * dt); W.pen.x += (_tip[0] - W.pen.x) * e; W.pen.y += (_tip[1] - W.pen.y) * e; }
    }
  }

  /** Overrides the camera while writing; call after the orbit camera. */
  camera(cam) {
    if (this.k <= 0) return;
    const inScene = this.fase === 'cena', C = this.C.camera;
    if (inScene) {
      const S = this.cena, drift = this.t / opt(S.tempo, 4);
      _e.set(...S.olho); _q.set(...S.alvo); _e.lerp(_q, drift * 0.07);
      cam.position.copy(_e); cam.lookAt(_q);
      this.cut = true;
      return;
    }
    if (!this.fase && this.cut) { this.k = 0; this.cut = false; return; } // back to the player with a cut, as it left
    const k = ease(this.k);
    this.local(C[0], C[1], C[2], _e);
    if (this.fase) { this.local(-0.05, this.C.altura - 0.05, this.C.distancia, this.look); }
    const col = this.g.collision;
    if (col?.bvh) { // a wall behind the writer pushes the camera in
      const head = this.local(0, C[1], 0, _t), d = _q.copy(_e).sub(head), len = d.length(), hit = col.raycast(head, d.normalize(), len + 0.3);
      if (hit < len + 0.3) _e.copy(head).addScaledVector(d, Math.max(0.6, hit - 0.3));
    }
    cam.getWorldDirection(_q).multiplyScalar(4).add(cam.position); // what the orbit camera looks at
    cam.position.lerp(_e, k);
    cam.lookAt(_q.lerp(this.look, k));
  }
}
