/**
 * Control tips, one at a time, when each control starts to matter (design/ui/dicas.json, SCHEMA §44). A tip leaves when the control is
 * used and never comes back; ignored, it steps aside and returns later, a few times.
 */
import { opt } from '../util/opt.js';

/** Which tip to show (pure). seen: { id: 'feito' | times shown }. */
export function escolherDica(etapas, contexto, seen, vezes, now = 0, later = {}) {
  return etapas.find((e) => contexto[e.quando] && seen[e.id] !== 'feito' && (seen[e.id] || 0) < vezes && !(later[e.id] > now)) || null;
}

const URGENTE = ['ferida', 'inimigo', 'postura', 'foco', 'caindo'];

export class Dicas {
  constructor(root, cfg, input, save, persist) {
    this.C = cfg || { etapas: [] };
    Object.assign(this, { input, save, persist });
    this.urgentes = this.C.etapas.filter((e) => URGENTE.includes(e.quando));
    this.el = document.createElement('div');
    this.el.className = 'hud-dica';
    root.appendChild(this.el);
    this.cur = null; this.t = 0; this.clock = 0; this.later = {}; this.rest = 1.2; this.ctx = {};
    this.calada = false; // option "dicas de controle" off
  }
  get total() { return this.C.etapas.length; }

  /** Something was done for the first time (names in `feito`). */
  fez(what) {
    for (const e of this.C.etapas) {
      if (e.feito !== what || this.save[e.id] === 'feito') continue;
      this.save[e.id] = 'feito'; this.persist?.();
      if (this.cur === e) { this.el.classList.add('ok'); this.rest = 0.9; this.cur = null; this.off = 0.7; }
    }
  }
  show(e) {
    this.cur = e; this.t = 0;
    const kc = this.input.labels(e.teclas);
    this.el.innerHTML = `<span class="keys">${kc.map((k) => `<span class="kc">${k}</span>`).join('')}</span><span>${e.texto}</span>`;
    this.el.classList.remove('ok'); this.el.classList.add('on');
    this.onShow?.(e);
  }
  hide() { this.el.classList.remove('on'); }

  update(dt, contexto, livre) {
    this.clock += dt;
    if (this.off > 0 && (this.off -= dt) <= 0) this.hide();
    if (this.cur) {
      this.t += dt;
      const gone = !contexto[this.cur.quando] && this.t > 3;
      if (livre && !URGENTE.includes(this.cur.quando)) { // a fight does not wait for the walking lesson
        const u = escolherDica(this.urgentes, contexto, this.save, opt(this.C.vezes, 3), this.clock, this.later);
        if (u) return this.show(u);
      }
      if (gone || this.calada || this.t > opt(this.C.tempo, 12) || !livre) {
        if (livre) this.save[this.cur.id] = (this.save[this.cur.id] || 0) + 1;
        this.later[this.cur.id] = this.clock + (gone ? 4 : 25);
        this.cur = null; this.rest = 1.5; this.hide();
      }
      return;
    }
    if (!livre || this.calada || (this.rest -= dt) > 0) return;
    const e = escolherDica(this.urgentes, contexto, this.save, opt(this.C.vezes, 3), this.clock, this.later) || escolherDica(this.C.etapas, contexto, this.save, opt(this.C.vezes, 3), this.clock, this.later);
    if (e) this.show(e);
  }
}
