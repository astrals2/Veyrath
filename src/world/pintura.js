/** Signs and stone paintings, drawn on a canvas from design/world/cenario.json (SCHEMA §41). */
const TAU = Math.PI * 2;

/** Icons on a unit cell (centre 0,0; half size 1). */
const ICONES = {
  sol(g) { g.beginPath(); g.arc(0, 0, 0.36, 0, TAU); g.fill(); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 0.48, Math.sin(a) * 0.48); g.lineTo(Math.cos(a) * 0.72, Math.sin(a) * 0.72); g.stroke(); } },
  solSobe(g) { meioSol(g); seta(g, 0, -0.42, -1); },
  solDesce(g) { meioSol(g); seta(g, 0, -0.62, 1); },
  mareCheia(g) { onda(g, -0.15); onda(g, 0.2); onda(g, 0.55); lua(g, 0, -0.62, 0.26); },
  mareBaixa(g) { onda(g, 0.62); lua(g, 0, 0.0, 0.26); seta(g, 0.62, 0.02, 1); },
  gota(g) { g.beginPath(); g.moveTo(0, -0.7); g.bezierCurveTo(0.55, 0, 0.5, 0.6, 0, 0.6); g.bezierCurveTo(-0.5, 0.6, -0.55, 0, 0, -0.7); g.fill(); },
  gancho(g) { g.beginPath(); g.moveTo(0, -0.7); g.lineTo(0, 0.1); g.arc(-0.24, 0.1, 0.24, 0, Math.PI * 0.95); g.stroke(); g.beginPath(); g.arc(0, -0.74, 0.12, 0, TAU); g.fill(); },
  flor(g) { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.beginPath(); g.ellipse(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0.3, 0.17, a, 0, TAU); g.fill(); } g.save(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 0.15, 0, TAU); g.fill(); g.restore(); },
  fonte(g) { // the fountain of Avelume: a crystal over four jets that rise and fall back into the bowl
    g.beginPath(); g.moveTo(0, -1); g.lineTo(0.16, -0.72); g.lineTo(0, -0.42); g.lineTo(-0.16, -0.72); g.closePath(); g.fill();
    for (const s of [-1, 1]) for (const [w, h] of [[0.36, 0.5], [0.74, 0.86]]) { g.beginPath(); g.moveTo(s * 0.05, 0.36); g.bezierCurveTo(s * 0.05, -h, s * w, -h, s * w, 0.28); g.stroke(); }
    g.beginPath(); g.moveTo(-0.96, 0.42); g.lineTo(0.96, 0.42); g.quadraticCurveTo(0.8, 0.72, 0.2, 0.74); g.lineTo(0.3, 0.94); g.lineTo(-0.3, 0.94); g.lineTo(-0.2, 0.74); g.quadraticCurveTo(-0.8, 0.72, -0.96, 0.42); g.fill();
  },
  caminhoDoSol(g) { // left end, top, right end of the arc, then an arrow under it
    g.beginPath(); g.arc(0, 0.45, 1.15, Math.PI * 1.03, -0.03 * Math.PI); g.stroke();
    for (const [x, y] of [[-1.13, 0.36], [0, -0.7], [1.13, 0.36]]) { g.beginPath(); g.arc(x, y, 0.2, 0, TAU); g.fill(); }
    g.beginPath(); g.moveTo(-0.7, 0.72); g.lineTo(0.62, 0.72); g.stroke(); g.beginPath(); g.moveTo(0.86, 0.72); g.lineTo(0.58, 0.56); g.lineTo(0.58, 0.88); g.fill();
  },
};
function meioSol(g) {
  g.beginPath(); g.arc(0, 0.42, 0.4, Math.PI, 0); g.fill(); g.beginPath(); g.moveTo(-0.85, 0.46); g.lineTo(0.85, 0.46); g.stroke();
  for (let i = 1; i < 6; i++) { if (i === 3) continue; const a = Math.PI + (i / 6) * Math.PI; g.beginPath(); g.moveTo(Math.cos(a) * 0.52, 0.42 + Math.sin(a) * 0.52); g.lineTo(Math.cos(a) * 0.74, 0.42 + Math.sin(a) * 0.74); g.stroke(); }
}
function seta(g, x, y, dir) { g.beginPath(); g.moveTo(x, y + dir * 0.28); g.lineTo(x - 0.2, y); g.lineTo(x + 0.2, y); g.fill(); }
function onda(g, y) { g.beginPath(); for (let i = 0; i <= 24; i++) { const x = -0.85 + (i / 24) * 1.7; g[i ? 'lineTo' : 'moveTo'](x, y + Math.sin(i * 0.85) * 0.09); } g.stroke(); }
function lua(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0.35 * Math.PI, 1.65 * Math.PI); g.arc(x + r * 0.55, y, r * 0.82, 1.6 * Math.PI, 0.4 * Math.PI, true); g.fill(); }

export const NOMES_ICONES = Object.keys(ICONES);

/** D: { texto?, icones?, cor, fonte, oculto } */
export function pintar(cv, D) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  if (D.oculto) { // a damp stain where the painting will be
    const r = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W * 0.4);
    r.addColorStop(0, 'rgba(70,96,120,0.28)'); r.addColorStop(1, 'rgba(70,96,120,0)');
    g.fillStyle = r; g.fillRect(0, 0, W, H);
    return;
  }
  g.fillStyle = g.strokeStyle = D.cor || '#222222';
  g.lineCap = g.lineJoin = 'round';
  if (D.icones?.length) {
    const n = D.icones.length, cell = Math.min(W / n, H) / 2;
    D.icones.forEach((name, i) => {
      g.save();
      g.translate((W * (i + 0.5)) / n, H / 2);
      const k = cell * (n === 1 ? 0.76 : n > 5 ? 1.25 : 0.96);
      g.scale(k, k); g.lineWidth = 0.09;
      ICONES[name]?.(g);
      g.restore();
      if (i < n - 1 && D.passos !== false) { g.beginPath(); g.arc((W * (i + 1)) / n, H / 2, H * 0.018, 0, TAU); g.fill(); }
    });
  }
  if (D.texto) {
    const lines = D.texto.split('\n');
    let size = opt(D.tamanho, (H / lines.length) * 0.62);
    const set = () => { g.font = `600 ${size}px ${D.fonte || 'Georgia, serif'}`; };
    set();
    for (const l of lines) while (g.measureText(l).width > W * 0.94 && size > 8) { size *= 0.93; set(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, W / 2, (H * (i + 0.5)) / lines.length + size * 0.04));
  }
}
const opt = (v, d) => (v === undefined ? d : v);
