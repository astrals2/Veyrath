/** What a scene puts over the picture: bars, subtitle, name plate, black, credits and the "hold to skip" mark (SCHEMA §50). */
import './cine.css';

const el = (tag, cls, parent, text) => { const e = document.createElement(tag); e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };

export class Cine {
  constructor(root, cfg = {}) {
    this.root = root;
    const set = (v, val) => { if (val !== undefined) root.style.setProperty(v, val); };
    set('--cine-bar', cfg.barra); set('--cine-h', cfg.altura !== undefined ? `${cfg.altura * 100}vh` : undefined); set('--cine-who', cfg.quem); set('--cine-text', cfg.texto);
    this.el = el('div', 'g-cine', root);
    this.preto = el('i', 'preto', this.el);
    el('i', 'cima', this.el); el('i', 'baixo', this.el);
    this.rolo = el('div', 'rolo', this.el);
    this.placa = el('div', 'placa', this.el);
    this.fala = el('p', 'fala', this.el);
    this.fala.setAttribute('aria-live', 'polite');
    this.skip = el('div', 'pular', this.el);
    this.key = el('span', 'kc', this.skip); el('span', '', this.skip, 'segure para pular'); this.skipBar = el('i', '', el('u', '', this.skip));
  }
  /** nu: no bars and nothing to skip (title screen). */
  abrir(nu = false) { this.el.className = `g-cine on${nu ? ' nu' : ''}`; this.root.classList.add('cine'); }
  /** pisca: from black to the picture, when the camera jumps. */
  fechar(pisca = false) {
    if (pisca) { this.preto.style.transition = 'none'; this.escurecer(1); void this.preto.offsetWidth; this.preto.style.transition = ''; }
    this.el.classList.remove('on'); this.root.classList.remove('cine'); this.legenda(null); this.nome(null); this.escurecer(0); this.creditos(null);
  }

  legenda(text, who = '') {
    const key = text ? `${who}|${text}` : '';
    if (key === this.said) return;
    this.said = key;
    this.fala.classList.remove('on');
    if (!text) return;
    this.fala.textContent = '';
    if (who) el('b', '', this.fala, who);
    el('span', '', this.fala, text);
    void this.fala.offsetWidth;
    this.fala.classList.add('on');
  }
  /** centro: in the middle of the picture (titles), not over the subtitle. */
  nome(name, sub = '', centro = false) {
    this.placa.classList.remove('on');
    if (!name) return;
    this.placa.textContent = '';
    this.placa.classList.toggle('centro', centro);
    el('strong', '', this.placa, name); if (sub) el('small', '', this.placa, sub);
    void this.placa.offsetWidth;
    this.placa.classList.add('on');
  }
  escurecer(k) { if (k !== this.black) this.preto.style.opacity = this.black = k; }
  /** Rolling credits: [{ titulo, linhas: [] }], or null. */
  creditos(list, seconds = 20) {
    this.rolo.classList.remove('on'); this.rolo.textContent = '';
    if (!list) return;
    const box = el('div', '', this.rolo);
    for (const c of list) { if (c.titulo) el('h3', '', box, c.titulo); for (const l of c.linhas || []) el('p', '', box, l); }
    box.style.animationDuration = `${seconds}s`;
    this.rolo.classList.add('on');
  }
  /** k: how long the key has been held (0..1). */
  pular(label, k) {
    if (label !== this.label) this.key.textContent = this.label = label;
    this.skipBar.style.width = `${100 * k}%`;
    this.skip.classList.toggle('hold', k > 0);
  }
}
