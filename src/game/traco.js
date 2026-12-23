/**
 * The gesture that writes a name (pure; tested in Node): a pen follows a line of straight strokes.
 * Moving along the stroke draws; moving away from it for too long smudges, and the stroke starts again.
 */
export class Traco {
  /** pontos: [[x, y], ...] in a square of side 2, y up. folga: how far the hand may stray. */
  constructor(pontos, { folga = 0.55 } = {}) {
    this.pontos = pontos;
    this.folga = folga;
    this.lados = pontos.slice(1).map((p, i) => { const dx = p[0] - pontos[i][0], dy = p[1] - pontos[i][1], len = Math.hypot(dx, dy); return { dx: dx / len, dy: dy / len, len }; });
    this.total = this.lados.reduce((s, l) => s + l.len, 0);
    this.i = 0; this.feito = 0; this.desvio = 0; this.borroes = 0;
  }
  get pronto() { return this.i >= this.lados.length; }
  /** 0..1 of the whole line already drawn. */
  get progresso() { return this.pronto ? 1 : (this.lados.slice(0, this.i).reduce((s, l) => s + l.len, 0) + this.feito) / this.total; }
  /** Pen position. */
  ponta(out = [0, 0]) {
    if (this.pronto) { [out[0], out[1]] = this.pontos[this.pontos.length - 1]; return out; }
    const p = this.pontos[this.i], l = this.lados[this.i];
    out[0] = p[0] + l.dx * this.feito; out[1] = p[1] + l.dy * this.feito;
    return out;
  }
  /** Moves the hand. Returns 'fim', 'lado' (a stroke was finished), 'borrou' or null. */
  mover(dx, dy) {
    if (this.pronto) return 'fim';
    const l = this.lados[this.i], along = dx * l.dx + dy * l.dy, off = dx * -l.dy + dy * l.dx;
    this.feito = Math.max(0, this.feito + along);
    if (along > 0) this.desvio *= Math.exp(-along * 3); // drawing on brings the hand back to the line
    this.desvio += off + (along < 0 && this.feito === 0 ? Math.sign(off || 1) * -along * 0.5 : 0);
    if (Math.abs(this.desvio) > this.folga) { this.feito = 0; this.desvio = 0; this.borroes++; return 'borrou'; }
    if (this.feito < l.len) return null;
    this.i++; this.feito = 0; this.desvio = 0;
    return this.pronto ? 'fim' : 'lado';
  }
}
