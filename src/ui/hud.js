import * as THREE from 'three';
import { opt } from '../design/loader.js';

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
    this.promptEl = el('div', 'hud-prompt');
    root.appendChild(this.promptEl);
    this.toastEl = el('div', 'hud-toast');
    root.appendChild(this.toastEl);
    this.cursorEl = el('div', 'hud-cursor');
    this.cursorEl.textContent = 'Cursor livre: clique na tela para voltar ao jogo';
    root.appendChild(this.cursorEl);
    this.lastPrompt = null;

    this.overlay = el('div', 'hud-overlay');
    this.overlay.innerHTML = 'CLIQUE PARA JOGAR<small>Esc libera o mouse</small>';
    root.appendChild(this.overlay);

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
      [k('skill') + k('ultimate'), 'lança de chama · despertar'],
      [k('potion') + k('quests'), 'poção · missões'],
      [k('map'), 'mapa'],
      [k('cursor'), 'liberar cursor · Esc: menu'],
      [k('hints'), 'ocultar dicas'],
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

  loading(v) {
    this.overlay.innerHTML = v ? 'CARREGANDO…<small>modelos, texturas e sons</small>' : 'CLIQUE PARA JOGAR<small>Esc libera o mouse</small>';
    this.overlay.style.cursor = v ? 'wait' : 'pointer';
  }

  showOverlay(v) { this.overlay.classList.toggle('hidden', !v); }
  loadingStage(text) { this.overlay.innerHTML = `CARREGANDO…<small>${text}</small>`; }
  toggleHint() { this.hint.style.opacity = this.hint.style.opacity === '0' ? '1' : '0'; }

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
    const x = (_p.x * 0.5 + 0.5) * innerWidth + this.offset[0];
    const y = (-_p.y * 0.5 + 0.5) * innerHeight + this.offset[1];
    this.stamina.style.transform = `translate(${x}px, ${y}px)`;
  }
}
const _p = new THREE.Vector3();
function el(tag, cls) { const e = document.createElement(tag); e.className = cls; return e; }
