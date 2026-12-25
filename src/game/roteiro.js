/** Timeline of a scene (pure, tested; SCHEMA §50): which shot is on, how far into it, and what happens at each moment. */

export const suave = (k) => k * k * (3 - 2 * k);
/** A point that may travel along the shot: [x, y, z] or [[x, y, z], [x, y, z]]. */
export function ponto(v, k, out = [0, 0, 0]) {
  const a = Array.isArray(v[0]) ? v[0] : v, b = Array.isArray(v[0]) ? v[v.length - 1] : v;
  for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * k;
  return out;
}
/** A number that may change along the shot: 40 or [44, 38]. */
export const numero = (v, k) => (Array.isArray(v) ? v[0] + (v[1] - v[0]) * k : v);
/** How black the picture is: shots may open from black and close into it. */
export function escuro(P, t) {
  const a = P.entra ? 1 - Math.min(1, t / P.entra) : 0, b = P.sai ? Math.max(0, 1 - (P.tempo - t) / P.sai) : 0;
  return Math.max(a, b);
}

export class Roteiro {
  /** laco: goes back to the first shot at the end (title screen). */
  constructor(planos, laco = false) { this.planos = planos; this.laco = laco; this.i = -1; this.t = 0; this.feitas = 0; this.fim = !planos.length; }
  get plano() { return this.planos[Math.max(0, this.i)]; }
  get k() { return this.fim ? 1 : Math.min(1, this.t / this.plano.tempo); }
  /** Seconds from here to the end. */
  get resta() { let s = -this.t; for (let i = Math.max(0, this.i); i < this.planos.length; i++) s += this.planos[i].tempo; return Math.max(0, s); }

  comeca(i, out) { this.i = i; this.t = 0; this.feitas = 0; out.novo = true; }
  colhe(out) {
    const A = this.plano.acoes || [];
    while (this.feitas < A.length && (A[this.feitas].t || 0) <= this.t + 1e-6) out.acoes.push(A[this.feitas++]);
  }
  /** Moves on. Returns { novo: a shot has just begun, acoes: what happens now }. */
  anda(dt) {
    const out = { novo: false, acoes: [] };
    if (this.fim) return out;
    if (this.i < 0) this.comeca(0, out); else this.t += dt;
    this.colhe(out);
    if (this.t >= this.plano.tempo) this.passa(out);
    return out;
  }
  passa(out = { novo: false, acoes: [] }) {
    if (this.i + 1 < this.planos.length) this.comeca(this.i + 1, out); else if (this.laco) this.comeca(0, out); else { this.fim = true; return out; }
    this.colhe(out);
    return out;
  }
}
