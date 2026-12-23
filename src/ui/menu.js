import { ACTIONS } from '../core/input.js';

const STORE = 'gn.settings.v1';
const DEFAULTS = { sensitivity: 1, invertY: false, autoResolution: true };

/** Pause menu (Esc / lost pointer lock): resume, key rebinding, mouse sensitivity, invert Y. */
export class Menu {
  constructor(root, input) {
    this.input = input;
    try { this.settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE)) }; } catch { this.settings = { ...DEFAULTS }; }
    this.el = document.createElement('div');
    this.el.className = 'hud-menu';
    this.el.innerHTML = `<div class="box">
      <h2>Pausado</h2>
      <div class="actions"><button class="hud-btn primary" data-act="resume">Continuar</button></div>
      <h4>Câmera</h4>
      <label class="opt">Sensibilidade do mouse <input type="range" min="0.2" max="3" step="0.05" data-set="sensitivity"><span class="val"></span></label>
      <label class="opt"><input type="checkbox" data-set="invertY"> Inverter eixo vertical</label>
      <h4>Imagem</h4>
      <label class="opt"><input type="checkbox" data-set="autoResolution"> Ajustar a nitidez sozinho para manter o jogo fluido</label>
      <h4>Controles — clique numa tecla para trocar</h4>
      <div class="binds"></div>
      <div class="actions"><button class="hud-btn" data-act="reset">Restaurar teclas padrão</button></div>
      <h4>Controle (gamepad)</h4>
      <p style="font-size:13px;opacity:.8;line-height:1.6">Analógico esq.: mover · analógico dir.: câmera · A: pular · B/RB: dash/correr · X: interagir · Select: mapa · Start: menu · L3: andar</p>
    </div>`;
    root.appendChild(this.el);
    this.onResume = null;
    this.onChange = null;
    this.el.querySelector('[data-act=resume]').onclick = () => this.onResume?.();
    this.el.querySelector('[data-act=reset]').onclick = () => { input.resetBindings(); this.render(); this.onChange?.(); };
    const sens = this.el.querySelector('[data-set=sensitivity]');
    const val = this.el.querySelector('.val');
    sens.value = this.settings.sensitivity;
    val.textContent = `${Number(sens.value).toFixed(2)}×`;
    sens.oninput = () => { this.settings.sensitivity = Number(sens.value); val.textContent = `${Number(sens.value).toFixed(2)}×`; this.save(); };
    const inv = this.el.querySelector('[data-set=invertY]');
    inv.checked = !!this.settings.invertY;
    inv.onchange = () => { this.settings.invertY = inv.checked; this.save(); };
    const auto = this.el.querySelector('[data-set=autoResolution]');
    auto.checked = !!this.settings.autoResolution;
    auto.onchange = () => { this.settings.autoResolution = auto.checked; this.save(); };
    this.render();
  }

  save() {
    try { localStorage.setItem(STORE, JSON.stringify(this.settings)); } catch { /* ignore */ }
    this.onChange?.();
  }

  render() {
    const box = this.el.querySelector('.binds');
    box.innerHTML = '';
    for (const a of ACTIONS) {
      const row = document.createElement('div');
      row.className = 'bind';
      row.innerHTML = `<span>${a.name}</span>`;
      for (const slot of [0, 1]) {
        const b = document.createElement('button');
        b.textContent = this.input.bindings[a.id]?.[slot] ? this.input.label(a.id, slot) : '—';
        b.onclick = (e) => {
          e.stopPropagation();
          b.textContent = 'pressione…';
          b.classList.add('wait');
          // next frame, so this click is not captured as the new binding
          setTimeout(() => {
            this.input.capture = (code) => {
              if (code !== 'Escape') this.input.bind(a.id, slot, code);
              this.render();
              this.onChange?.();
            };
          }, 0);
        };
        row.appendChild(b);
      }
      box.appendChild(row);
    }
  }

  show(v) { this.el.classList.toggle('on', v); if (v) this.render(); }
  get visible() { return this.el.classList.contains('on'); }
}
