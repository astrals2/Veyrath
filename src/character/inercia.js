/**
 * Inertialization: when the pose jumps to another clip, the difference (and its speed) is kept as an offset that dies out
 * like a critically damped spring. The new clip plays from its first frame at once, and nothing pops. SCHEMA §46.
 */
import * as THREE from 'three';

const _q = new THREE.Quaternion(), _r = new THREE.Vector3(), _b = new THREE.Vector3();

/** Rotation vector (axis * angle, shortest way) of a quaternion. */
function vetor(q, out) {
  const s = Math.hypot(q.x, q.y, q.z), k = s < 1e-7 ? 2 : (2 * Math.atan2(s, Math.abs(q.w))) / s;
  return out.set(q.x, q.y, q.z).multiplyScalar(q.w < 0 ? -k : k);
}
function giro(v, out) {
  const a = v.length(), k = a < 1e-7 ? 0.5 : Math.sin(a / 2) / a;
  return out.set(v.x * k, v.y * k, v.z * k, Math.cos(a / 2));
}

export class Inercia {
  /** nodes: bones whose rotation is smoothed; root: the one whose position is smoothed too. */
  constructor(nodes, root) {
    this.root = root;
    this.it = nodes.map((n) => ({ n, a: n.quaternion.clone(), b: n.quaternion.clone(), x: new THREE.Vector3(), v: new THREE.Vector3() }));
    this.p = { a: root.position.clone(), b: root.position.clone(), x: new THREE.Vector3(), v: new THREE.Vector3() };
    this.t = 1; this.T = 0; this.next = 0;
  }
  /** Ask for a soft change on the next update, spread over `seconds`. */
  pede(seconds) { this.next = Math.max(this.next, seconds); }
  /** Forget the past (teleport, reload). */
  zera() { this.next = 0; this.T = 0; this.frio = true; }

  update(dt) {
    const P = this.p, R = this.root.position;
    const h = Math.max(dt, 1e-3);
    if (this.next > 0 && !this.frio) {
      this.T = this.next; this.t = 0;
      const max = 5.5 / this.T;
      for (const o of this.it) {
        // offset from the new pose to the last one shown, and how fast it was changing
        vetor(_q.copy(o.n.quaternion).conjugate().premultiply(o.a), o.x);
        vetor(_q.copy(o.b).conjugate().premultiply(o.a), o.v).divideScalar(h).clampLength(0, max * o.x.length() * 1.2);
      }
      P.x.subVectors(P.a, R); P.v.subVectors(P.a, P.b).divideScalar(h).clampLength(0, max * P.x.length() * 1.2);
    }
    this.next = 0;
    if (this.t < this.T) {
      this.t += dt;
      const u = Math.min(1, this.t / this.T), L = 5.5 / this.T, e = Math.exp(-L * this.t) * (1 - u * u * u);
      for (const o of this.it) o.n.quaternion.premultiply(giro(_r.copy(o.v).addScaledVector(o.x, L).multiplyScalar(this.t).add(o.x).multiplyScalar(e), _q));
      R.add(_b.copy(P.v).addScaledVector(P.x, L).multiplyScalar(this.t).add(P.x).multiplyScalar(e));
    }
    if (dt <= 0) return;
    for (const o of this.it) { o.b.copy(this.frio ? o.n.quaternion : o.a); o.a.copy(o.n.quaternion); }
    P.b.copy(this.frio ? R : P.a); P.a.copy(R);
    this.frio = false;
  }
}
