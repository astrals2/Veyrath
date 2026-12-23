/**
 * Skirts and aprons of the villagers: strips of two joints (`Pano`, `Barra`, end `Fim`) hang from the hips, swing with
 * the movement and the wind, and are pushed outwards by the legs and by the floor. Numbers: npcs.json → cloth (SCHEMA §24).
 */
import * as THREE from 'three';

export const CLOTH = { stiffness: 26, damping: 3.2, gravity: 5, thigh: 0.092, shin: 0.09, spread: 0.11, stretch: 1.3, wind: 1 };
const V = () => new THREE.Vector3();
const _q = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _iq = new THREE.Quaternion(), _a = V(), _b = V(), _c = V(), _d = V(), _e = V();

export class Skirt {
  /** root: the cloned model; null when it has no strips. */
  static of(root, cfg) { return root.getObjectByName('Pano0') ? new Skirt(root, cfg) : null; }

  constructor(root, cfg = {}) {
    this.cfg = { ...CLOTH, ...cfg };
    this.hip = root.getObjectByName('Quadril');
    this.legs = [1, -1].map((s) => ['Perna', 'Canela', 'Sola'].map((n) => ({ bone: root.getObjectByName(n + s), pos: V() })));
    this.strips = [];
    for (let i = 0, top; (top = root.getObjectByName(`Pano${i}`)); i++) {
      const low = root.getObjectByName(`Barra${i}`), end = root.getObjectByName(`Fim${i}`), out = V().set(top.position.x, 0, top.position.z).normalize();
      this.strips.push({ top, low, end, out, o: V(), side: V(), p: [V(), V(), V()], v: [V(), V(), V()], rest: [V(), V(), V()], len: [0, 0] });
    }
    this.cape = root.getObjectByName('Manto'); this.capeQ = this.cape?.quaternion.clone();
    this.ready = false;
  }

  /** Before the mixer, which only writes what changed: gives the cape its own rotation back. */
  before() { this.cape?.quaternion.copy(this.capeQ); }

  /** After the mixer. The model's matrices are refreshed here. floor = ground height, wind = world vector in m/s. */
  update(dt, floor, wind) {
    const C = this.cfg, S = this.strips, n = S.length;
    this.hip.updateWorldMatrix(true, false);
    this.hip.matrixWorld.decompose(_a, _hq, _b); const k = _b.y;
    for (const leg of this.legs) for (const j of leg) { j.bone.updateWorldMatrix(true, false); j.pos.setFromMatrixPosition(j.bone.matrixWorld); }
    for (const s of S) {
      s.rest[0].copy(s.top.position).applyMatrix4(this.hip.matrixWorld);
      s.rest[1].copy(s.top.position).add(s.low.position).applyMatrix4(this.hip.matrixWorld);
      s.rest[2].copy(s.top.position).add(s.low.position).add(s.end.position).applyMatrix4(this.hip.matrixWorld);
      s.len[0] = s.rest[0].distanceTo(s.rest[1]); s.len[1] = s.rest[1].distanceTo(s.rest[2]);
      s.o.copy(s.out).applyQuaternion(_hq).setY(0).normalize(); s.side.set(s.o.z, 0, -s.o.x);
      if (!this.ready || s.p[0].distanceToSquared(s.rest[0]) > 1) for (let i = 1; i < 3; i++) { s.p[i].copy(s.rest[i]); s.v[i].set(0, 0, 0); }
      s.p[0].copy(s.rest[0]);
    }
    this.ready = true;
    const steps = Math.min(4, Math.max(1, Math.ceil(dt * 60))), h = Math.min(dt, 0.1) / steps, keep = Math.exp(-C.damping * h);
    for (let z = 0; z < steps; z++) {
      for (const s of S) for (let i = 1; i < 3; i++) {
        const p = s.p[i], v = s.v[i];
        _a.subVectors(s.rest[i], p).multiplyScalar(C.stiffness * (i === 1 ? 2 : 1)); _a.y -= C.gravity;
        if (wind) _a.addScaledVector(wind, C.wind * i);
        v.addScaledVector(_a, h).multiplyScalar(keep);
        (s.from ||= [V(), V(), V()])[i].copy(p); p.addScaledVector(v, h);
      }
      for (let it = 0; it < 4; it++) {
        for (let i = 0; i < n; i++) { // the cloth between two strips only gives so much
          const a = S[i], b = S[(i + 1) % n];
          for (let j = 1; j < 3; j++) {
            const d = a.p[j].distanceTo(b.p[j]), max = a.rest[j].distanceTo(b.rest[j]) * C.stretch;
            if (d > max) { _d.subVectors(b.p[j], a.p[j]).multiplyScalar(((d - max) / d) * 0.5); a.p[j].add(_d); b.p[j].sub(_d); }
          }
        }
        for (const s of S) {
          for (let i = 1; i < 3; i++) { _d.subVectors(s.p[i], s.p[i - 1]); const l = _d.length() || 1e-6; s.p[i].copy(s.p[i - 1]).addScaledVector(_d, s.len[i - 1] / l); }
          for (let i = 1; i < 3; i++) this.clear(s, i, k, floor);
        }
      }
      for (const s of S) for (let i = 1; i < 3; i++) s.v[i].subVectors(s.p[i], s.from[i]).divideScalar(h).clampLength(0, 6);
    }
    this.pose();
    this.lift(k);
  }

  /** A strip stays outside the legs: pushed along its own outward direction, so it never ends up behind one. */
  clear(s, i, k, floor) {
    const p = s.p[i], C = this.cfg;
    if (p.y < floor + 0.015) { // the floor holds the hem; the rest of the cloth goes out
      const drop = floor + 0.015 - p.y; p.y += drop; p.addScaledVector(s.o, drop * 0.6);
    }
    for (const leg of this.legs) for (let g = 0; g < 2; g++) {
      const a = leg[g].pos, b = leg[g + 1].pos, r = (g ? C.shin : C.thigh) * k, wide = r + C.spread * k;
      for (const u of SAMPLES) { // points along this half of the strip, each against the leg at its own height
        _c.lerpVectors(s.p[i - 1], p, u);
        const t = Math.max(0, Math.min(1, (a.y - _c.y) / Math.max(0.02, a.y - b.y)));
        if (Math.abs(a.y + (b.y - a.y) * t - _c.y) > r) continue;
        _e.lerpVectors(a, b, t);
        const lat = Math.abs((_e.x - _c.x) * s.side.x + (_e.z - _c.z) * s.side.z);
        if (lat >= wide) continue;
        // the cloth between two strips cuts the corner, so both neighbours of a leg go all the way out
        const f = Math.min(1, (wide - lat) / (wide - r)), need = ((_e.x - _c.x) * s.o.x + (_e.z - _c.z) * s.o.z + r) * f - (1 - f) * 0.05;
        if (need <= 0) continue;
        p.addScaledVector(s.o, need * Math.min(1.6, 1 / u));
        if (i === 2 && u < 1) s.p[1].addScaledVector(s.o, need * (1 - u));
      }
    }
  }

  /** The cape rests on the back of the skirt instead of crossing it. */
  lift(k) {
    const c = this.cape, S = this.strips, m = S.length / 2;
    if (!c) return;
    this.capeQ.copy(c.quaternion);
    c.updateWorldMatrix(true, false); _a.setFromMatrixPosition(c.matrixWorld);
    const back = S[m].o; // horizontal, away from the front
    _b.set(0, -1, -0.17).transformDirection(c.matrixWorld);
    const now = Math.atan2(_b.dot(back), -_b.y); let want = now;
    for (let i = m - 1; i <= m + 1; i++) for (let j = 1; j < 3; j++) { _c.subVectors(S[i].p[j], _a); if (_c.y < -0.1) want = Math.max(want, Math.atan2(_c.dot(back) + 0.07 * k, -_c.y)); }
    if (want > now) c.quaternion.multiply(_q.setFromAxisAngle(X, Math.min(1.2, want - now)));
  }

  /** Points become rotations of the two joints. */
  pose() {
    _iq.copy(_hq).invert();
    for (const s of this.strips) {
      turn(s.low.position, _a.subVectors(s.p[1], s.p[0]).applyQuaternion(_iq), s.top.quaternion);
      turn(s.end.position, _a.subVectors(s.p[2], s.p[1]).applyQuaternion(_iq).applyQuaternion(_q.copy(s.top.quaternion).invert()), s.low.quaternion);
    }
  }
}
const X = new THREE.Vector3(1, 0, 0), SAMPLES = [0.4, 0.7, 1];
function turn(rest, dir, out) { out.setFromUnitVectors(_b.copy(rest).normalize(), _d.copy(dir).normalize()); }
