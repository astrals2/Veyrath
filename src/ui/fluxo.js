/** Text that comes out at the pace of speech (pure, tested; SCHEMA §24): it rests at commas and full stops, and says when a syllable sounds. */
export const RITMO = { letras: 52, virgula: 0.09, ponto: 0.24, silaba: 0.115 };
const TOM = { a: 1, e: 1.06, i: 1.13, o: 0.94, u: 0.88 }; // pitch of each vowel
const vogal = (c) => TOM[c.normalize('NFD')[0].toLowerCase()] || 0;

export class Fluxo {
  /** contado: a story with speech in it; only what stands between quotes has a voice. */
  constructor(texto, ritmo, contado = false) {
    this.texto = texto; this.R = { ...RITMO, ...ritmo };
    this.n = 0; this.t = 0; this.custo = 0; this.mudo = 9; // letters out, seconds to spend, price of the next letter, since the last syllable
    this.contado = contado; this.aspas = 0; this.tarefa = false;
  }
  get fim() { return this.n >= this.texto.length; }
  /** Is someone speaking at this point (and not the text telling what happens)? */
  get voz() { return !this.fim && !this.tarefa && (!this.contado || this.aspas > 0); }
  completa() { this.n = this.texto.length; }
  /** Moves on by `dt` seconds. Returns the pitch of a syllable that starts now, or 0. */
  anda(dt) {
    const R = this.R; let tom = 0;
    this.t += dt; this.mudo += dt;
    while (!this.fim && this.t >= this.custo) {
      this.t -= this.custo;
      const c = this.texto[this.n++], next = this.texto[this.n];
      if (c === '“') this.aspas++; else if (c === '”') this.aspas--; else if (c === '◆') this.tarefa = true; else if (c === '\n') this.tarefa = false;
      const stop = '.!?…:'.includes(c) && (next === undefined || ' \n”'.includes(next));
      this.custo = 1 / R.letras + (stop ? R.ponto : ',;—'.includes(c) ? R.virgula : 0);
      const v = this.voz && this.mudo >= R.silaba ? vogal(c) : 0;
      if (v) { tom = v; this.mudo = 0; }
    }
    return tom;
  }
}
