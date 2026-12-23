/** Hit shapes drawn as lines (admin panel): bodies, blows being prepared and landing, projectiles and dangerous ground. */
import * as THREE from 'three';

const RAD = Math.PI / 180, PASSOS = 28;
const arco = (r, de, ate, n = PASSOS) => Array.from({ length: n + 1 }, (_, i) => { const a = de + ((ate - de) * i) / n; return [Math.cos(a) * r, Math.sin(a) * r]; });

/** Closed outlines of a hit shape (combat/moves.js), as [ahead, side] in metres from the attacker. Pure. */
export function contornos(s, u = 1) {
  if (s.shape === 'wave') {
    const i = s.inner ?? 0, r = i + (s.radius - i) * u, w = (s.width ?? 1) / 2;
    return [r - w, r + w].filter((q) => q > 0).map((q) => arco(q, 0, Math.PI * 2));
  }
  if (s.shape === 'sphere') return [arco(s.radius, 0, Math.PI * 2).map(([a, b]) => [a + (s.ahead ?? 0), b])];
  if (s.shape === 'line') { const b = -(s.back ?? 0), w = s.width / 2; return [[[b, -w], [s.length, -w], [s.length, w], [b, w], [b, -w]]]; }
  const h = (s.angle * RAD) / 2, i = s.inner ?? 0, fora = arco(s.range, -h, h), dentro = i > 0 ? arco(i, h, -h) : [[0, 0]];
  return [[...fora, ...dentro, fora[0]]];
}

const COR = { heroi: '#ffffff', inimigo: '#ff9d3c', prepara: '#ffe14a', acerta: '#ff3030', golpe: '#4adfff', voa: '#ff5cf4' };
const MAX = 40000; // points

export class Caixas {
  constructor(game, scene) {
    this.g = game; this.golpes = [];
    const G = (this.geo = new THREE.BufferGeometry());
    G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    G.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.obj = new THREE.LineSegments(G, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 999; this.obj.visible = false;
    this.cor = Object.fromEntries(Object.entries(COR).map(([k, v]) => [k, new THREE.Color(v)]));
    scene.add(this.obj);
  }
  /** The hero's blow: stays drawn for a moment. */
  golpe(box) { const p = this.g.player; this.golpes.push({ box, x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, t: 0.3 }); }

  linha(x0, y0, z0, x1, y1, z1, c) {
    if (this.n + 2 > MAX) return;
    const P = this.geo.attributes.position.array, C = this.geo.attributes.color.array;
    for (const [x, y, z] of [[x0, y0, z0], [x1, y1, z1]]) { const i = this.n++ * 3; P[i] = x; P[i + 1] = y; P[i + 2] = z; C[i] = c.r; C[i + 1] = c.g; C[i + 2] = c.b; }
  }
  forma(s, x, y, z, yaw, c, u) {
    const S = Math.sin(yaw), K = Math.cos(yaw);
    for (const o of contornos(s, u)) for (let i = 1; i < o.length; i++) { const [a, b] = o[i - 1], [d, e] = o[i]; this.linha(x + S * a + K * b, y, z + K * a - S * b, x + S * d + K * e, y, z + K * d - S * e, c); }
  }
  corpo(x, y, z, r, h, c) {
    const s = { shape: 'sphere', radius: r };
    this.forma(s, x, y, z, 0, c); this.forma(s, x, y + h, z, 0, c);
    for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) this.linha(x + a, y, z + b, x + a, y + h, z + b, c);
  }

  desenhar(dt) {
    const { player: p, enemies: E } = this.g, C = this.cor;
    this.n = 0;
    this.corpo(p.pos.x, p.pos.y, p.pos.z, 0.35, 1.7, C.heroi);
    for (const e of E.list) {
      if (e.dead || e.pos.distanceToSquared(p.pos) > 6400) continue;
      const y = e.pos.y + e.alt, A = e.actor, m = A.move;
      this.corpo(e.pos.x, y, e.pos.z, e.radius, e.height, C.inimigo);
      if (m?.hit && A.attacking) this.forma(m.hit, e.pos.x, e.pos.y + 0.12, e.pos.z, e.yaw, A.state === 'active' ? C.acerta : C.prepara, A.state === 'active' ? Math.min(1, A.t / A.end) : 1);
    }
    for (const q of E.projectiles.list) this.corpo(q.pos.x, q.pos.y - q.radius, q.pos.z, q.radius, q.radius * 2, C.voa);
    for (const a of [...E.areas.strikes, ...E.areas.puddles]) this.forma({ shape: 'sphere', radius: a.radius }, a.pos.x, a.pos.y + 0.12, a.pos.z, 0, C.acerta);
    for (let i = this.golpes.length - 1; i >= 0; i--) { const g = this.golpes[i]; if ((g.t -= dt) <= 0) this.golpes.splice(i, 1); else this.forma(g.box, g.x, g.y + 0.9, g.z, g.yaw, C.golpe); }
    this.geo.setDrawRange(0, this.n);
    this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true;
  }
}
