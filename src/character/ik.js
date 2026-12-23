/** Analytic two-bone IK (arm or leg) in one common space. Pure: tested in Node. */
import * as THREE from 'three';

const _d = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _y = new THREE.Vector3();

/** Component of v perpendicular to the unit vector n, normalised (fallback when parallel). */
export function orth(v, n, fallback, out = new THREE.Vector3()) {
  out.copy(v).addScaledVector(n, -v.dot(n));
  if (out.lengthSq() < 1e-8) out.copy(fallback).addScaledVector(n, -fallback.dot(n));
  return out.normalize();
}

const Y = new THREE.Vector3(0, 1, 0), Z1 = new THREE.Vector3(0, 0, 1), _bx = new THREE.Vector3(), _bz = new THREE.Vector3(), _dir = new THREE.Vector3();

/** Rotation whose local X is `x` and local Z is `z` (z is re-orthogonalised against x). */
export function basis(x, z, out = new THREE.Quaternion()) {
  _bx.copy(x).normalize(); orth(z, _bx, Math.abs(_bx.y) < 0.9 ? Y : Z1, _bz);
  _y.crossVectors(_bz, _bx);
  return out.setFromRotationMatrix(_m.makeBasis(_bx, _y, _bz));
}

/**
 * root = shoulder/hip position, target = wanted wrist/ankle, a and b = bone lengths, pole = where the joint points.
 * Returns the middle joint and the reachable end (in `out`, when given).
 */
export function solveTwoBone(root, target, a, b, pole, out = { joint: new THREE.Vector3(), end: new THREE.Vector3() }) {
  _d.subVectors(target, root);
  const len = Math.min(Math.max(_d.length(), Math.abs(a - b) + 1e-4), (a + b) * 0.999);
  if (_d.lengthSq() > 1e-10) _dir.copy(_d).normalize(); else _dir.set(0, -1, 0);
  const along = (a * a - b * b + len * len) / (2 * len);
  const off = Math.sqrt(Math.max(0, a * a - along * along));
  orth(pole, _dir, Z1, _p);
  out.joint.copy(root).addScaledVector(_dir, along).addScaledVector(_p, off);
  out.end.copy(root).addScaledVector(_dir, len);
  return out;
}

/** Bone poses in the space of `holder` (the character's frame). Pass `out` in code that runs every frame. */
export class Rig {
  constructor(holder) { this.holder = holder; }

  pos(node, out = new THREE.Vector3()) { return this.holder.worldToLocal(node.getWorldPosition(out)); }
  quat(node, out = new THREE.Quaternion()) { return node.getWorldQuaternion(out).premultiply(this.holder.getWorldQuaternion(this._hq ||= new THREE.Quaternion()).invert()); }
  setWorld(node, q, w) {
    node.quaternion.slerp(this.quat(node.parent, _local).invert().multiply(q), w);
    node.updateMatrixWorld(true);
  }

  /**
   * Two-bone chain towards `goal`. restFront = bend direction of the second bone at rest (+Z elbows, -Z knees).
   * Returns the reached end position (shared vector: copy it to keep it).
   */
  limb(up, low, end, goal, pole, restFront, w) {
    const root = this.pos(up, _root);
    solveTwoBone(root, goal, low.position.length(), end.position.length(), pole, _sol);
    const u = _u.copy(_sol.joint).sub(root).normalize(), l = _l.copy(_sol.end).sub(_sol.joint).normalize(), back = _bk.copy(pole).negate();
    basis(u, orth(l, u, back, _o), _qu).multiply(basis(low.position, restFront, _qr).invert());
    basis(l, orth(_uu.copy(u).negate(), l, back, _o), _ql).multiply(basis(end.position, restFront, _qr).invert());
    this.setWorld(up, _qu, w);
    this.setWorld(low, _ql, w);
    return this.pos(end, _end);
  }
}
const _local = new THREE.Quaternion(), _qu = new THREE.Quaternion(), _ql = new THREE.Quaternion(), _qr = new THREE.Quaternion();
const _root = new THREE.Vector3(), _u = new THREE.Vector3(), _uu = new THREE.Vector3(), _l = new THREE.Vector3(), _bk = new THREE.Vector3(), _o = new THREE.Vector3(), _end = new THREE.Vector3();
const _sol = { joint: new THREE.Vector3(), end: new THREE.Vector3() };
