/**
 * The name of the game in ink that will not stay on the paper: drops swell on the top edge of the letters, let go and rise until they are
 * gone. The letters are ordinary text (h1); only the drops are drawn, on a canvas over them. Data: design/ui/hud.json → titulo (SCHEMA §51).
 */
const CALMO = matchMedia('(prefers-reduced-motion: reduce)');
const DEF = { nome: 'GameNew', sub: '', gotas: 40, altura: 0.9, tempo: [2.2, 4.4] };

export class Letreiro {
  constructor(pai, cfg = {}, tinta = '#888888') {
    this.C = { ...DEF, ...cfg }; this.tinta = tinta;
    this.box = document.createElement('div'); this.box.className = 'letreiro';
    this.h = document.createElement('h1'); this.h.textContent = this.C.nome;
    this.cv = document.createElement('canvas'); this.cv.setAttribute('aria-hidden', 'true');
    const p = document.createElement('p'); p.textContent = this.C.sub;
    this.box.append(this.h, this.cv, p); pai.appendChild(this.box);
    this.g = []; this.borda = []; this.t = 0;
    document.fonts?.ready.then(() => this.medir());
  }

  /** Draws the letters aside and keeps the points of their top edges. */
  medir() {
    const h = this.h, s = getComputedStyle(h), w = h.offsetWidth, alto = h.offsetHeight, cima = Math.round(alto * this.C.altura), dpr = Math.min(2, devicePixelRatio || 1);
    if (!w) return;
    this.w = w; this.key = `${w}|${alto}`; this.cima = cima; this.k = alto / 100;
    Object.assign(this.cv, { width: w * dpr, height: (alto + cima) * dpr }); Object.assign(this.cv.style, { width: `${w}px`, height: `${alto + cima}px`, top: `${-cima}px` });
    this.cx = this.cv.getContext('2d'); this.dpr = dpr;
    const m = document.createElement('canvas'); m.width = w; m.height = alto;
    const c = m.getContext('2d', { willReadFrequently: true });
    c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; if ('letterSpacing' in c && s.letterSpacing !== 'normal') c.letterSpacing = s.letterSpacing;
    c.textBaseline = 'alphabetic';
    const q = c.measureText(this.C.nome), linha = (alto + q.fontBoundingBoxAscent - q.fontBoundingBoxDescent) / 2;
    c.fillText(this.C.nome, 0, linha);
    const d = c.getImageData(0, 0, w, alto).data, cheio = (x, y) => d[(y * w + x) * 4 + 3] > 128;
    this.borda = [];
    for (let x = 2; x < w - 2; x += 2) for (let y = 1; y < alto; y++) if (cheio(x, y) && !cheio(x, y - 1)) { this.borda.push([x, y]); break; } // the first ink from above
    this.cor = s.color;
  }

  nova(i) {
    const [x, y] = this.borda[Math.floor(Math.random() * this.borda.length)], [a, b] = this.C.tempo;
    return Object.assign(this.g[i] ||= {}, { x, y, r: (1.1 + Math.random() ** 2 * 3.4) * this.k, t: 0, T: a + Math.random() * (b - a), s: Math.random() * 6.28, v: 0.55 + Math.random() * 0.45, w: 2 + Math.random() * 5 });
  }

  update(dt) {
    if (!this.borda.length || CALMO.matches) return;
    if (this.key !== `${this.h.offsetWidth}|${this.h.offsetHeight}`) { this.medir(); this.g.length = 0; }
    this.t += dt;
    const c = this.cx, n = Math.min(this.C.gotas, Math.floor((this.t - 1.2) * 14)), solta = 0.24; // `solta`: share of its life a drop is still held by the letter
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.w, this.cv.height / this.dpr);
    for (let i = 0; i < n; i++) {
      let g = this.g[i];
      if (!g || (g.t += dt / g.T) >= 1) { const fresh = !g; g = this.nova(i); if (fresh) g.t = Math.random() * 0.2; }
      const u = Math.max(0, (g.t - solta) / (1 - solta)), cresce = Math.min(1, g.t / solta), sobe = (0.12 * cresce + u * (0.6 + 0.4 * u) * g.v) * this.cima;
      const x = g.x + Math.sin(g.s + u * g.w) * u * 9 * this.k, y = this.cima + g.y - sobe + 0.05 * this.cima, r = g.r * (0.35 + 0.65 * cresce) * (1 - u * 0.75);
      const pescoco = u < 0.12 ? 1 - u / 0.12 : 0; // the thread that still ties it to the letter
      c.globalAlpha = Math.min(1, (1 - u) * 1.6);
      c.fillStyle = u < 0.35 ? this.cor : this.tinta;
      c.beginPath();
      if (pescoco > 0) { const by = this.cima + g.y + 1, m = r * pescoco; c.moveTo(g.x - r * 1.1, by); c.quadraticCurveTo(x - m * 0.4, (y + by) / 2, x - r, y); c.lineTo(x + r, y); c.quadraticCurveTo(x + m * 0.4, (y + by) / 2, g.x + r * 1.1, by); c.closePath(); }
      const cauda = r * (1 + 2.2 * Math.sin(Math.PI * Math.min(1, u * 1.4))); // stretched while it goes fast
      c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI, true); c.quadraticCurveTo(x - r * 0.8, y + cauda * 0.7, x, y + cauda); c.quadraticCurveTo(x + r * 0.8, y + cauda * 0.7, x + r, y);
      c.fill();
    }
    c.globalAlpha = 1;
  }
}
