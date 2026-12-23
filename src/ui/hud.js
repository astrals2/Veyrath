import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { tela, cheia } from '../core/tela.js';

const CEU = {
  sol: '<circle cx="12" cy="12" r="4.6" fill="currentColor"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  lua: '<path fill="currentColor" d="M15.5 2.8A9.6 9.6 0 1 0 21 17.6 8 8 0 0 1 15.500 2.8z"/>',
  vento: '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M2 9h12a3 3 0 1 0-3-3M2 14h17a3 3 0 1 1-3 3M2 19h8"/>',
  chuva: '<path fill="currentColor" d="M7 13a4.500 4.500 0 0 1 .4-9A6 6 0 0 1 18.600 6 3.600 3.600 0 0 1 18 13z"/><path stroke="currentColor" stroke-width="2.200" stroke-linecap="round" d="M8 16l-1.500 4M13 16l-1.500 4M18 16l-1.500 4"/>',
};

/** Minimal HUD. Visual style comes from design/ui/hud.json (applied as CSS variables). */
export class HUD {
  constructor(root, cfg) {
    this.root = root;
    this.cfg = cfg || {};
    const st = this.cfg.stamina || {};
    const css = root.style;
    if (this.cfg.font) css.setProperty('--hud-font', this.cfg.font);
    if (this.cfg.textColor) css.setProperty('--hud-text', this.cfg.textColor);
    if (this.cfg.shadowColor) css.setProperty('--hud-shadow', this.cfg.shadowColor);
    const rgba = (hex, a) => { const c = new THREE.Color(hex); return `rgba(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0},${a})`; };
    const H = this.cfg.hint || {}, O = this.cfg.overlay || {};
    if (H.background) css.setProperty('--hud-hint-bg', rgba(H.background, opt(H.opacity, 0.35)));
    if (O.background) css.setProperty('--hud-overlay-bg', rgba(O.background, opt(O.opacity, 0.35)));
    if (this.cfg.hint?.accent) css.setProperty('--hud-accent', this.cfg.hint.accent);
    // v3 sections -> CSS variables (missing values keep the neutral fallbacks in hud.css)
    const set = (v, val) => { if (val !== undefined && val !== null) css.setProperty(v, val); };
    const K = this.cfg.keycap || {}, P = this.cfg.prompt || {}, T = this.cfg.toast || {}, MM = this.cfg.minimap || {}, MP = this.cfg.map || {}, MN = this.cfg.menu || {};
    set('--kc-bg', K.background); set('--kc-color', K.color); set('--kc-border', K.border); if (K.radius !== undefined) set('--kc-radius', K.radius + 'px');
    if (P.background) set('--prompt-bg', rgba(P.background, opt(P.opacity, 0.6))); set('--prompt-color', P.color);
    set('--toast-color', T.color); set('--toast-accent', T.accent);
    if (MM.opacity !== undefined) set('--mm-opacity', MM.opacity);
    set('--mm-size', opt(MM.size, 180) + 'px');
    if (MP.background) set('--map-bg', rgba(MP.background, opt(MP.opacity, 0.92)));
    if (MN.background) set('--menu-bg', rgba(MN.background, opt(MN.opacity, 0.8)));
    if (MN.panel) { set('--menu-panel', rgba(MN.panel, 0.92)); set('--menu-panel-solid', MN.panel); }
    set('--menu-accent', MN.accent);
    this.toastDuration = opt(T.duration, 4);

    this.radius = opt(st.radius, 26);
    this.thick = opt(st.thickness, 5);
    this.offset = st.offset || [60, -40];
    const r = this.radius, c = 2 * Math.PI * r;
    this.circ = c;
    this.stamina = el('div', 'hud-stamina');
    this.stamina.innerHTML = `<svg width="${r * 2 + 10}" height="${r * 2 + 10}" viewBox="${-r - 5} ${-r - 5} ${r * 2 + 10} ${r * 2 + 10}">
      <circle r="${r}" fill="none" stroke="${st.background || '#00000055'}" stroke-width="${this.thick}"/>
      <circle class="fill" r="${r}" fill="none" stroke="${st.color || '#ffffff'}" stroke-width="${this.thick}" stroke-linecap="round"
        stroke-dasharray="${c}" stroke-dashoffset="0"/></svg>`;
    this.fill = this.stamina.querySelector('.fill');
    this.colorOk = st.color || '#ffffff';
    this.colorLow = st.lowColor || '#ff0000';
    root.appendChild(this.stamina);

    this.hint = el('div', 'hud-hint');
    root.appendChild(this.hint);
    this.tempoEl = el('div', 'hud-tempo');
    root.appendChild(this.tempoEl);
    this.promptEl = el('div', 'hud-prompt');
    root.appendChild(this.promptEl);
    this.toastEl = el('div', 'hud-toast');
    root.appendChild(this.toastEl);
    this.cursorEl = el('div', 'hud-cursor');
    this.cursorEl.textContent = 'Cursor livre: clique na tela para voltar ao jogo';
    root.appendChild(this.cursorEl);
    this.lastPrompt = null;

    this.overlay = el('div', 'hud-overlay');
    root.appendChild(this.overlay);
    this.loading(false);

    this.cheiaEl = el('button', 'hud-cheia');
    this.cheiaEl.setAttribute('aria-label', 'Tela cheia');
    this.cheiaEl.innerHTML = '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg><span>Tela cheia</span>';
    this.cheiaEl.onclick = (e) => { e.stopPropagation(); this.telaCheia(); };
    root.appendChild(this.cheiaEl);

    this.fps = el('div', 'hud-fps');
    root.appendChild(this.fps);
    this.frames = 0; this.acc = 0;
    this.shownStamina = 1;
  }

  /** Control hints drawn as keycaps from the current bindings. */
  setHints(input) {
    const k = (a, slot = 0) => `<span class="kc">${input.label(a, slot)}</span>`;
    const rows = [
      [k('forward') + k('left') + k('back') + k('right'), 'mover'],
      ['<span class="kc">Mouse</span>', 'câmera · roda: zoom'],
      [k('jump'), 'pular · no ar: planar'],
      [k('sprint'), 'toque: dash · segurar: correr'],
      [k('walk'), 'andar / correr'],
      [k('interact'), 'interagir'],
      [k('attack'), 'atacar · segurar: carregado'],
      [k('block'), 'defender · no tempo: desviar'],
      [k('mira'), 'travar a mira'],
      [k('potion') + k('quests'), 'poção · caderno'],
      [k('map'), 'mapa'],
      [k('cursor'), 'liberar cursor · Esc: menu'],
      [k('cheia'), 'tela cheia'],
      [k('hints'), 'fechar esta lista'],
    ];
    this.hint.innerHTML = rows.map(([keys, t]) => `<div class="row"><span class="keys">${keys}</span><span>${t}</span></div>`).join('');
  }

  /** Interaction prompt ("F  Abrir"); text null hides it. */
  prompt(text, key) {
    const v = text ? `${key}|${text}` : null;
    if (v === this.lastPrompt) return;
    this.lastPrompt = v;
    if (text) this.promptEl.innerHTML = `<span class="kc">${key}</span><span>${text}</span>`;
    this.promptEl.classList.toggle('on', !!text);
  }

  /** Banner in the upper middle (e.g. location discovered). */
  toast(title, kicker = '') {
    this.toastEl.innerHTML = `<small>${kicker}</small><strong>${title}</strong><i></i>`;
    this.toastEl.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('on'), this.toastDuration * 1000);
  }

  cursorHint(v) { this.cursorEl.classList.toggle('on', v); }

  /** In or out of full screen; where the browser cannot, says why. */
  async telaCheia() { const why = await cheia.alternar(); if (why) this.avisar(why); }
  /** A sentence that must be read, over anything else. */
  avisar(text) {
    this.avisoEl ||= this.root.appendChild(el('div', 'hud-aviso'));
    this.avisoEl.textContent = text; this.avisoEl.classList.add('on');
    clearTimeout(this.avisoTimer); this.avisoTimer = setTimeout(() => this.avisoEl.classList.remove('on'), 7000);
  }

  loading(v) {
    this.overlay.innerHTML = v ? 'CARREGANDO…<small>modelos, texturas e sons</small>' : this.toque ? 'TOQUE PARA JOGAR<small>Melhor com o celular deitado</small>' : 'CLIQUE PARA JOGAR<small>Esc libera o mouse</small>';
    this.overlay.style.cursor = v ? 'wait' : 'pointer';
  }

  showOverlay(v) { this.overlay.classList.toggle('hidden', !v); }
  loadingStage(text) { this.overlay.innerHTML = `CARREGANDO…<small>${text}</small>`; }
  /** Whole list of controls: only when asked (H). */
  toggleHint() { this.hint.classList.toggle('on'); }

  /** Hour and weather under the minimap. */
  tempo(noite, clima, rotulo) {
    const v = `${noite}|${clima}`;
    if (v === this.lastTempo) return;
    this.lastTempo = v;
    this.tempoEl.innerHTML = `<svg viewBox="0 0 24 24">${CEU[clima === 'limpo' ? (noite ? 'lua' : 'sol') : clima]}</svg><span>${noite ? 'Noite' : 'Dia'}${clima === 'limpo' ? '' : ` · ${rotulo}`}</span>`;
  }

  error(msg) {
    const e = el('div', 'hud-error');
    e.textContent = msg;
    this.root.appendChild(e);
  }

  update(dt, player, camera) {
    this.acc += dt; this.frames++;
    if (this.acc > 0.5) { this.fps.textContent = `${Math.round(this.frames / this.acc)} fps`; this.acc = 0; this.frames = 0; }
    const ratio = player.stamina / player.staminaMax;
    this.shownStamina += (ratio - this.shownStamina) * Math.min(1, dt * 12);
    this.fill.setAttribute('stroke-dashoffset', String(this.circ * (1 - this.shownStamina)));
    this.fill.setAttribute('stroke', player.exhausted ? this.colorLow : this.colorOk);
    this.stamina.style.opacity = ratio < 0.999 ? '1' : '0';
    _p.copy(player.pos); _p.y += player.height * 0.6;
    _p.project(camera);
    const x = (_p.x * 0.5 + 0.5) * tela.w - tela.x + this.offset[0];
    const y = (-_p.y * 0.5 + 0.5) * tela.h - tela.y + this.offset[1];
    this.stamina.style.transform = `translate(${x}px, ${y}px)`;
  }
}
const _p = new THREE.Vector3();
function el(tag, cls) { const e = document.createElement(tag); e.className = cls; return e; }
