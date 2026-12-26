/**
 * The world clock: day, dusk, night and weather. Data: design/world/tempo.json (SCHEMA §43). One light plays the sun and the moon; it
 * changes sides at dawn and dusk, when its strength is close to zero. No allocations per frame.
 */
import * as THREE from 'three';
import { opt, deg } from '../util/opt.js';
import { globalUniforms } from '../render/materials.js';
import { Chuva } from '../vfx/chuva.js';

const CORES = ['zenite', 'horizonte', 'chao', 'luz', 'ceu', 'solo', 'nevoa', 'nuvem', 'relva'], NUMS = ['forca', 'ambiente', 'exposicao'];
const smooth = (t) => t * t * (3 - 2 * t);
const EASE = 6; // s for the weather to settle

export class Tempo {
  /** ctx: { scene, renderer, sky, sun, hemi, sunDir, water, sand (uSandSun), wind, audio, collision, locations, waterField, save } */
  constructor(cfg, ctx) {
    this.C = cfg;
    Object.assign(this, ctx);
    const S = this.save;
    S.hora = opt(S.hora, opt(cfg.inicio, 9)); S.dia = opt(S.dia, 0); S.clima = cfg.climas[S.clima] ? S.clima : 'limpo';
    S.resta = opt(S.resta, 240);
    this.keys = cfg.paleta.map((k) => ({ ...k, ...Object.fromEntries(CORES.map((c) => [c, new THREE.Color(k[c])])) }));
    this.now = Object.fromEntries(CORES.map((c) => [c, new THREE.Color()]));
    this.moon = new THREE.Color(opt(cfg.lua?.cor, '#ffffff'));
    this.sunDisc = this.sky.material.uniforms.uSunColor.value.clone();
    this.gray = new THREE.Color('#888888');
    this.base = { fog: this.scene.fog?.density || 0, size: this.sky.material.uniforms.uSunSize.value, glow: this.sky.material.uniforms.uSunGlow.value };
    this.w = { ...this.numbers(S.clima) };
    this.drops = new Chuva(cfg.chuva, this.scene, this);
    this.parado = false;  // tests: the clock stands still
    this.brilho = 1;      // option "brilho": multiplies the exposure
    this.jump = null;     // fast forward { from, to, t }
    this.local = 0;       // 0..1: inside the place that kept its night (king without a name)
    this.apply();
  }
  numbers(c) { const k = this.C.climas[c]; return { nuvens: opt(k.nuvens, 0.4), nevoa: opt(k.nevoa, 1), luz: opt(k.luz, 1), vento: opt(k.vento, 0.3), rajada: opt(k.rajada, 0.4), chuva: opt(k.chuva, 0), cinza: opt(k.misturaCinza, 0) }; }

  get hora() { return this.save.hora; }
  get dia() { return this.save.dia; }
  get clima() { return this.save.clima; }
  get noite() { return this.save.hora < opt(this.C.amanhecer, 6) || this.save.hora >= opt(this.C.anoitecer, 19); }
  get rotulo() { return this.C.climas[this.save.clima].nome; }

  /** Runs ahead to an hour; `now` skips the animation. */
  irPara(h, now = false) {
    const S = this.save, to = h > S.hora ? h : h + 24;
    if (now) { if (to >= 24) S.dia++; S.hora = to % 24; this.apply(); return; }
    this.jump = { from: S.hora, to, t: 0 };
  }
  mudar(c, now = false) {
    if (!this.C.climas[c]) return;
    const d = this.C.climas[c].dura || [150, 250];
    this.save.clima = c; this.save.resta = d[0] + Math.random() * (d[1] - d[0]);
    if (now) { Object.assign(this.w, this.numbers(c)); this.apply(); }
  }
  /** A scene wears its own hour and weather, at once, while the clock of the save waits (SCHEMA §50). Without arguments: back to it. */
  encenar(hora, clima) {
    if (hora === undefined && !clima) {
      if (this.vida) { Object.assign(this, this.vida); this.vida = null; this.apply(); }
      return;
    }
    this.vida ||= { save: this.save, w: this.w, jump: this.jump };
    this.save = { ...this.vida.save, hora: opt(hora, this.save.hora), clima: this.C.climas[clima] ? clima : this.save.clima };
    this.w = { ...this.numbers(this.save.clima) };
    this.jump = null;
    this.apply();
  }
  sortear() {
    const list = Object.entries(this.C.climas).filter(([k]) => k !== this.save.clima);
    let r = Math.random() * list.reduce((s, [, k]) => s + opt(k.peso, 1), 0);
    for (const [k, v] of list) if ((r -= opt(v.peso, 1)) <= 0) return k;
    return list[0][0];
  }
  /** The name given to the king. */
  escolher(id) {
    const F = this.C.finais?.[id];
    if (!F) return;
    this.save.final = id;
    if (F.hora !== undefined) this.irPara(F.hora);
    if (F.clima) this.mudar(F.clima);
  }

  /** corte: the view has just jumped to another place. */
  update(dt, pos, camera, corte = false) {
    const S = this.save;
    if (this.jump) {
      const J = this.jump; J.t = Math.min(1, J.t + dt / opt(this.C.avanco, 2.5));
      const h = J.from + (J.to - J.from) * smooth(J.t);
      if (h >= 24 && S.hora > 12) S.dia++;
      S.hora = h % 24;
      if (J.t >= 1) this.jump = null;
    } else if (!this.parado && !this.vida) {
      const a = opt(this.C.amanhecer, 6), b = opt(this.C.anoitecer, 19), day = b - a;
      S.hora += dt * (this.noite ? (24 - day) / this.C.duracao.noite : day / this.C.duracao.dia);
      if (S.hora >= 24) { S.hora -= 24; S.dia++; }
      if ((S.resta -= dt) <= 0) this.mudar(this.sortear());
    }
    const W = this.C.climas[S.clima], k = Math.min(1, dt / EASE * 2.5), w = this.w;
    w.nuvens += (opt(W.nuvens, 0.4) - w.nuvens) * k; w.nevoa += (opt(W.nevoa, 1) - w.nevoa) * k; w.luz += (opt(W.luz, 1) - w.luz) * k;
    w.vento += (opt(W.vento, 0.3) - w.vento) * k; w.rajada += (opt(W.rajada, 0.4) - w.rajada) * k; w.chuva += (opt(W.chuva, 0) - w.chuva) * k;
    w.cinza += (opt(W.misturaCinza, 0) - w.cinza) * k;
    const F = this.C.finais?.[S.final];
    let near = 0;
    if (F?.local && pos) {
      const L = (this.place ||= this.locations.list.find((l) => l.id === F.local)).position;
      near = 1 - THREE.MathUtils.smoothstep(Math.hypot(pos.x - L[0], pos.z - L[1]), F.raio * 0.6, F.raio);
    }
    this.local += (near - this.local) * (corte ? 1 : Math.min(1, dt * 0.8));
    this.apply();
    this.drops.update(dt, camera, w.chuva, pos);
  }

  /** Colours of an hour into `now`, mixed by m. */
  mix(h, m) {
    const K = this.keys;
    let i = 1;
    while (i < K.length - 1 && K[i].hora < h) i++;
    const a = K[i - 1], b = K[i], t = THREE.MathUtils.clamp((h - a.hora) / (b.hora - a.hora), 0, 1), N = this.now;
    for (const c of CORES) { _c.lerpColors(a[c], b[c], t); if (m >= 1) N[c].copy(_c); else N[c].lerp(_c, m); }
    for (const n of NUMS) { const v = a[n] + (b[n] - a[n]) * t; N[n] = m >= 1 ? v : N[n] + (v - N[n]) * m; }
  }

  apply() {
    const S = this.save, N = this.now, w = this.w, F = this.C.finais?.[S.final];
    this.mix(S.hora, 1);
    const dark = this.noite ? 0 : this.local;
    if (dark > 0.01) this.mix(F.horaLocal, dark);
    const g = w.cinza;
    if (g > 0.01) { // rain takes the colour out of the sky
      this.gray.set(opt(this.C.climas.chuva.cinza, '#8899aa')).multiplyScalar(0.25 + 0.75 * Math.min(1, N.forca / 2.4) * (this.noite ? 0.25 : 1));
      N.zenite.lerp(this.gray, g); N.horizonte.lerp(this.gray, g * 0.9); N.nevoa.lerp(this.gray, g * 0.9); N.nuvem.lerp(this.gray, g * 0.7); N.ceu.lerp(this.gray, g * 0.25);
    }
    // light: the sun from 5.7 to 18.7, the moon in the other hours
    const h = S.hora, sunUp = h >= 5.7 && h < 18.7, A = this.C.arco || {}, el = deg(sunUp ? opt(A.sol, 60) : opt(A.lua, 50));
    const a = sunUp ? ((h - 5.7) / 13) * Math.PI : (((h - 18.7 + 24) % 24) / 11) * Math.PI, sin = Math.sin(a);
    this.sunDir.set(Math.cos(a), Math.max(0.16, sin * Math.sin(el)), sin * Math.cos(el) + 0.12).normalize();
    const lightK = w.luz * (dark > 0.01 ? 1 - dark * 0.35 : 1);
    this.sun.color.copy(N.luz); this.sun.intensity = N.forca * lightK;
    this.hemi.color.copy(N.ceu); this.hemi.groundColor.copy(N.solo); this.hemi.intensity = N.ambiente * (0.75 + 0.25 * w.luz);
    this.renderer.toneMappingExposure = N.exposicao * this.brilho;
    if (this.scene.fog) { this.scene.fog.color.copy(N.nevoa); this.scene.fog.density = this.base.fog * w.nevoa; }
    const u = this.sky.material.uniforms, M = this.C.lua || {}, night = sunUp ? 0 : Math.min(1, N.forca / 1.2);
    u.uZenith.value.copy(N.zenite); u.uHorizon.value.copy(N.horizonte); u.uGround.value.copy(N.chao); u.uCloudColor.value.copy(N.nuvem);
    u.uSunDir.value.copy(this.sunDir);
    u.uSunColor.value.copy(sunUp ? this.sunDisc : this.moon); if (sunUp) u.uSunColor.value.lerp(N.luz, 0.45);
    u.uSunColor.value.multiplyScalar(Math.max(0, 1 - g * 1.2) * Math.min(1, N.forca / 0.8));
    u.uSunSize.value = sunUp ? this.base.size : opt(M.tamanho, 0.05); u.uSunGlow.value = sunUp ? this.base.glow : opt(M.brilho, 0.12);
    u.uCloudCoverage.value = w.nuvens; u.uStars.value = Math.max(night, dark) * opt(M.estrelas, 1) * (1 - g); u.uMoon.value = sunUp ? 0 : 1;
    const env = Math.round(Math.max(0.14, Math.min(1, (N.zenite.g + N.horizonte.g) * 0.95)) * w.luz * 20) / 20; // reflections baked from the day sky
    if (env !== this.env) { this.env = env; for (const m of this.locations?.reflect || []) m.envMapIntensity = m.userData.env * env; }
    // colours that copy the light by hand
    globalUniforms.uLuz.value.copy(N.relva).multiplyScalar(0.55 + 0.45 * w.luz);
    if (this.water) { const q = this.water.material.uniforms; q.uSunDir.value.copy(this.sunDir); q.uSunColor.value.copy(N.luz).multiplyScalar(Math.min(1, N.forca / 2) * w.luz); q.uSky.value.copy(N.horizonte); q.uZenith.value.copy(N.zenite); }
    if (this.sand) this.sand.value.copy(this.sunDir);
    // wind
    const W = this.wind;
    W.strength = w.vento; W.gustStrength = w.rajada;
    globalUniforms.uWindBase.value = globalUniforms.uWindStrength.value = w.vento; globalUniforms.uGustStrength.value = w.rajada;
    this.audio?.clima?.(w.chuva * this.drops.open, w.vento, this.C.chuva?.volume);
  }
}
const _c = new THREE.Color();
