/**
 * Scenes: camera shots with subtitles, name plates, gestures, sounds and effects, all written in design/game/cenas.json (SCHEMA §50).
 * While one plays the hero has no input and the enemies hold still; the world (wind, water, people, light) goes on.
 * Only presentation lives here: a scene can always be skipped, so nothing of the story may depend on it.
 */
import * as THREE from 'three';
import { opt, deg } from '../design/loader.js';
import { makeFrame } from '../world/frame.js';
import { dampAngle } from '../util/noise.js';
import { Cine } from '../ui/cine.js';
import { Roteiro, escuro, numero, ponto, suave } from './roteiro.js';

const HOLD = 0.7, TAP = 0.3; // s holding the key to skip everything; shorter than TAP only goes to the next shot
const FAR = 40; // m: from beyond it the camera does not fly back to the player, it blinks
const _p = [0, 0, 0], _v = new THREE.Vector3();
const view = () => ({ pos: [0, 0, 0], look: [0, 0, 0], fov: 42, time: 0.7, back: 0.9, cut: true, leaveCut: false });

export class Cena {
  constructor(game) {
    this.g = game;
    this.D = game.design.cenas || {};
    this.ui = new Cine(game.hudRoot, game.design.hud?.cine);
    this.auto = game.random;           // captures and tests start scenes by hand
    this.r = null; this.views = [view(), view()]; this.view = this.views[0];
    this.centro = new THREE.Vector3(); // what the shot looks at: light, grass, people and sounds follow it
    this.sombra = 32;                  // m from there that cast shadows
    this.corte = false;                // the camera jumps in this frame
    this.relogio = 0; this.segura = 0; this.fixo = [0, 0, 0];
  }
  get ativa() { return !!this.r; }
  /** The loop this scene asks for (sounds.json → music), over whatever the game would play. */
  get musica() { return this.r ? this.C.musica : undefined; }
  get falando() { return !!this.ui.said && !this.C.nu; }
  /** "abertura", "chefes.capita", "finais.avelume"... */
  dados(id) { return id.split('.').reduce((o, k) => o?.[k], this.D); }

  /** ctx: { chefe } the scene is about. depois(): when it ends, skipped or not. Returns false (and calls nothing) when there is no such scene. */
  tocar(id, ctx = {}, depois = null) {
    const G = this.g, H = G.aventura?.h, C = this.dados(id), planos = (C?.planos || []).filter((p) => !p.quando || H?.vale(p.quando));
    if (!planos.length) return false;
    if (this.ativa) this.acabar();
    Object.assign(this, { id, C, ctx, depois, r: new Roteiro(planos, !!C.laco), segura: 0, solta: false });
    const p = G.player;
    p.vel.set(0, Math.min(0, p.vel.y), 0); p.drive = null;
    G.flow.stop(); G.mira.soltar(); G.ui.hush();
    G.enemies.encenar(true);
    if (C.hora !== undefined || C.clima) G.tempo?.encenar(C.hora, C.clima);
    this.ui.abrir(!!C.nu);
    return true;
  }

  /** Ends now: the camera goes back to the player, behind her and facing the boss when there is one. */
  acabar() {
    if (!this.r) return;
    const G = this.g, C = this.C, f = this.depois, e = this.ctx.chefe, p = G.player, far = Math.hypot(this.view.pos[0] - p.pos.x, this.view.pos[2] - p.pos.z) > FAR, back = far ? 0 : opt(C.volta, 0.9);
    this.view.back = back; this.view.leaveCut = back <= 0;
    if (this.views.includes(G.orbit.shot)) G.orbit.shot = null;
    if (!C.nu) { if (e) p.yaw = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); G.orbit.snap(p.pos, p.yaw); }
    G.enemies.encenar(false, opt(C.folga, 0.8)); G.tempo?.encenar();
    this.r = this.depois = null; this.corte = back <= 0;
    this.ui.fechar(far);
    f?.();
  }

  /** Real seconds (0 while a menu is open). Before anything else in the frame: camera, light and shadows change together. */
  update(dt) {
    this.corte = false;
    if (!this.r || dt <= 0) return;
    const I = this.g.input, held = !this.C.nu && (I.held('interact') || I.held('jump'));
    this.relogio += dt;
    if (held && this.solta) this.segura += dt;
    else if (!held) {
      if (this.segura > 0 && this.segura < TAP && this.r.t > 0.4) this.passo(this.r.passa());
      this.segura = 0; this.solta = true; // a key still down from before the scene does not count
    }
    this.ui.pular(I.label('interact'), Math.min(1, this.segura / HOLD));
    if (this.segura >= HOLD) return this.acabar();
    this.passo(this.r.anda(dt));
    if (this.r.fim) return this.acabar();
    const e = this.ctx.chefe, p = this.g.player;
    if (e) p.yaw = dampAngle(p.yaw, Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z), 6, dt);
    this.mirar(dt);
  }

  passo({ novo, acoes }) {
    if (this.r.fim) return;
    if (novo) this.plano();
    for (const a of acoes) this.agir(a);
  }

  /** A shot begins: with a cut, or gliding from the one before (`passagem` s). */
  plano() {
    const P = this.r.plano, glide = opt(P.passagem, 0);
    if (glide) this.view = this.views[1 - this.views.indexOf(this.view)]; else this.corte = true;
    this.view.time = glide; this.view.cut = !glide; this.novo = true;
    this.mundo = this.quadro(P.em);
    if (P.texto !== undefined) this.legenda(P); else if (!P.segue) this.ui.legenda(null);
    if (!P.segue) this.ui.nome(null);
  }
  /** "{moinho}" in a text becomes the name written there. */
  legenda({ texto, quem }) { this.ui.legenda(texto && (this.g.cenario?.texto(texto) ?? texto), quem); }

  /** Where the metres of a shot are counted from. A body: x to its left, z ahead. "duelo": from the boss, z towards the hero. */
  quadro(em) {
    const G = this.g, e = this.ctx.chefe, h = G.player, body = em === 'heroina' ? h : em === 'chefe' || em === 'duelo' ? e : null;
    if (body) {
      const yaw = em === 'duelo' ? Math.atan2(h.pos.x - e.pos.x, h.pos.z - e.pos.z) : body.yaw, s = Math.sin(yaw), c = Math.cos(yaw), { x: ox, y: oy, z: oz } = body.pos;
      return ([x, y, z]) => [ox + x * c + z * s, oy + y, oz - x * s + z * c];
    }
    const L = em && G.locations.list.find((l) => l.id === em);
    if (L) { const f = makeFrame(L.position, L.rotation), base = G.locations.base(L); return ([x, y, z]) => { const [wx, wz] = f.point(x, z); return [wx, base + y, wz]; }; }
    return ([x, y, z]) => [x, Math.max(G.terrain.heightAt(x, z), G.terrain.waterLevel) + y, z]; // metres of the map, over the ground
  }
  /** A point of the shot in the world. Both ends go there before mixing, so heights over the ground stay smooth. */
  onde(v, k, out) {
    if (Array.isArray(v[0])) return ponto([this.mundo(v[0]), this.mundo(v[1])], k, out);
    return ponto(this.mundo(v), 0, out);
  }
  /** What the shot looks at: a point, "heroina" or "chefe", with or without ":bone". */
  olhar(P, k, out) {
    if (typeof P.alvo !== 'string') return this.onde(P.alvo, k, out);
    const [who, bone] = P.alvo.split(':'), G = this.g, e = this.ctx.chefe;
    if (who === 'chefe' && e) e.bone(bone, _v); else _v.copy(G.player.pos).setY(G.player.pos.y + G.hero.height * 0.86);
    out[0] = _v.x; out[1] = _v.y + opt(P.alto, 0); out[2] = _v.z;
    return out;
  }

  /** Puts the camera where this moment of the shot asks. */
  mirar(dt) {
    const P = this.r.plano, V = this.view, G = this.g, k = P.suave ? suave(this.r.k) : this.r.k, t = this.relogio;
    this.onde(P.olho, k, V.pos); this.olhar(P, k, _p);
    const e = this.novo || typeof P.alvo !== 'string' ? 1 : 1 - Math.exp(-7 * dt); // bones shake, the look does not
    for (let i = 0; i < 3; i++) this.fixo[i] += (_p[i] - this.fixo[i]) * e;
    this.novo = false;
    const d = Math.hypot(this.fixo[0] - V.pos[0], this.fixo[1] - V.pos[1], this.fixo[2] - V.pos[2]), h = opt(P.mao, 0.35) * d * 0.006; // breath of the hand that holds the camera
    V.look[0] = this.fixo[0] + h * (Math.sin(t * 0.83) + 0.5 * Math.sin(t * 1.91));
    V.look[1] = this.fixo[1] + h * 0.8 * (Math.sin(t * 1.07 + 2) + 0.4 * Math.sin(t * 2.3));
    V.look[2] = this.fixo[2] + h * Math.sin(t * 0.71 + 4);
    V.fov = numero(opt(P.lente, 42), k);
    if (P.livre) G.orbit.clear(V, 1);
    G.orbit.shot = V;
    this.centro.fromArray(this.fixo);
    this.sombra = opt(P.sombra, Math.min(90, Math.max(20, Math.ceil(d * 0.09) * 10))); // by tens: a sliding edge would make the shadows crawl
    this.ui.escurecer(Math.round(escuro(P, this.r.t) * 50) / 50);
  }

  /** What happens at one moment of a shot. */
  agir(a) {
    const G = this.g, e = this.ctx.chefe, body = e || G.player;
    if (a.som) G.audio.event(a.som, { volume: opt(a.volume, 1) });
    if (a.efeito) G.vfx.emit(a.efeito, a.onde ? _v.fromArray(this.mundo(a.onde)) : _v.copy(body.pos), null, opt(a.escala, 1), { radius: a.raio });
    if (a.tremor) G.orbit.shake = Math.max(G.orbit.shake, a.tremor);
    if (a.hora !== undefined) G.tempo?.encenar(a.hora, a.clima || this.C.clima);
    if (a.texto !== undefined) this.legenda(a);
    if (a.nome) this.ui.nome(a.nome === true ? e?.titulo : G.cenario?.texto(a.nome) ?? a.nome, a.titulo, a.centro);
    if (a.creditos) this.ui.creditos(G.design.hud?.creditos, a.creditos);
    if (a.chefe && e) { if (a.chefe === 'surge') e.appear(); else e.gesto(a.chefe, a.dura); }
    if (a.npc) G.npcs.encenar(a.npc, a.gesto || 'talk', opt(a.dura, 3));
    if (a.leva) { // the heroine to another place: [x, z] on the ground, or [x, y, z] inside a building
      const q = a.leva.ponto, [x, y, z] = this.quadro(a.leva.em)(q.length > 2 ? q : [q[0], 0, q[1]]);
      G.player.spawnAt(x, q.length > 2 ? y : null, z, deg(opt(a.leva.rotacao, 0)));
    }
    if (a.heroina === 'saque') G.sword?.empunhar(); else if (a.heroina) G.animator.shot?.(a.heroina);
  }
}
