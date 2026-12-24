/** Analytic two-bone IK (arm or leg) in one common space. Pure: tested in Node. */
import * as THREE from 'three';
import { smoothstep } from '../util/noise.js';

const _d = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _y = new THREE.Vector3();

/**
 * Aim a rigid pen at a mark seen from eye. The tip lies on the sphere around
 * the grip. Use the far intersection, or the closest ray point for a miss.
 * Returns a unit vector in character space. All inputs use the same units.
 */
export function penDirection(eye, mark, grip, length, out) {
  const d = _d.subVectors(mark, eye);
  if (d.lengthSq() < 1e-12) return out.set(0, 0, 1);
  d.normalize();
  const offset = _p.subVectors(eye, grip);
  const along = -d.dot(offset);
  const reach = length * length - offset.lengthSq() + along * along;
  out.copy(offset).addScaledVector(d, Math.max(0, along + Math.sqrt(Math.max(0, reach))));
  return out.lengthSq() < 1e-12 ? out.copy(d) : out.normalize();
}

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

  /** Reach a nearby point without discarding the clip's forearm roll. The elbow
   *  follows the current bend plane. Interpolate the wrist goal before solving. */
  reach(up, low, hand, goal, orientation, weight, elbow) {
    const root = this.pos(up, _root), pole = this.pos(low, _u).sub(root);
    const wrist = this.pos(hand, _end).lerp(goal, weight);
    const facing = this.quat(hand, _face).slerp(orientation, weight);
    solveTwoBone(root, wrist, low.position.length(), hand.position.length(), elbow ?? pole, _sol);
    _qu.setFromUnitVectors(pole.normalize(), _l.subVectors(_sol.joint, root).normalize());
    this.setWorld(up, _qu.multiply(this.quat(up, _qr)), 1);
    _u.copy(this.pos(hand, _end)).sub(_sol.joint).normalize();
    _ql.setFromUnitVectors(_u, _l.subVectors(_sol.end, _sol.joint).normalize());
    this.setWorld(low, _ql.multiply(this.quat(low, _qr)), 1);
    this.setWorld(hand, facing, 1);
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
const _local = new THREE.Quaternion(), _qu = new THREE.Quaternion(), _ql = new THREE.Quaternion(), _qr = new THREE.Quaternion(), _face = new THREE.Quaternion();
const _root = new THREE.Vector3(), _u = new THREE.Vector3(), _uu = new THREE.Vector3(), _l = new THREE.Vector3(), _bk = new THREE.Vector3(), _o = new THREE.Vector3(), _end = new THREE.Vector3();
const _sol = { joint: new THREE.Vector3(), end: new THREE.Vector3() };

/** Constrain the blade to the curve of its scabbard, with the sword hand as driver.
 *  The two rigid bodies turn about a shared centre of curvature. The mouth can
 *  pivot at the belt and recede when the arm reaches its limit. */
export class SheathGuide {
  constructor(points, guide) {
    this.points = points;
    this.guide = guide;
    this.min = points.mouth - points.grip;
    this.max = points.tipSheathed - points.grip + guide.clearance;
    const x = (points.bladeBase + points.tipSheathed) * 0.5;
    const y = ((points.tipSheathed - x) ** 2 - guide.sag ** 2) / (2 * guide.sag);
    this.joint = new THREE.Vector3(points.grip - x, -y, 0);
    this.pivot = new THREE.Vector3(x - points.mouth, y, 0);
    this.squares = this.joint.lengthSq() + this.pivot.lengthSq();
    this.product = 2 * this.joint.length() * this.pivot.length();
    this.seated = this.angle(this.min);
    this.socket = new THREE.Vector3();
    this.grip = new THREE.Vector3();
    this.axis = new THREE.Vector3();
    this.offset = new THREE.Vector3();
    this.swing = new THREE.Quaternion();
    this.curve = new THREE.Quaternion();
    this.rotation = new THREE.Quaternion();
  }

  angle(distance) {
    return Math.acos(THREE.MathUtils.clamp((this.squares - distance * distance) / this.product, -1, 1));
  }

  /** Returns the strength of the constraint. The grip is in character space. */
  fit(sword, saya, state, time) {
    const window = this.guide[state];
    if (!window) return 0;
    const clear = window[0], free = window[1], lead = window[2];
    const weight = 1 - smoothstep(clear, free, time);
    if (!weight) return 0;
    const { points: p, grip, socket, axis, offset, swing, curve, rotation } = this;
    socket.set(p.mouth, 0, 0).applyQuaternion(saya.quaternion).add(saya.position);
    grip.set(p.grip, 0, 0).applyQuaternion(sword.quaternion).add(sword.position);
    axis.subVectors(grip, socket);
    const length = axis.length();
    if (length < 1e-7) return 0;
    axis.divideScalar(length);
    // At the turn, leave space for the nib to clear the lip before the wrist rolls.
    const end = smoothstep(clear + (clear < free ? -lead : lead), clear, time);
    const distance = THREE.MathUtils.lerp(THREE.MathUtils.clamp(length, this.min, this.max), this.max, end);
    curve.setFromAxisAngle(Z1, this.seated - this.angle(distance));
    offset.copy(this.joint).applyQuaternion(curve).add(this.pivot).applyQuaternion(saya.quaternion);
    const pivot = smoothstep(this.min, this.min + this.guide.pivot, distance);
    swing.setFromUnitVectors(_d.copy(offset).normalize(), axis);
    rotation.identity().slerp(swing, pivot);
    offset.applyQuaternion(rotation);
    rotation.multiply(saya.quaternion);
    axis.multiplyScalar((length - distance) * pivot);
    saya.quaternion.slerp(rotation, weight);
    saya.position.set(-p.mouth, 0, 0).applyQuaternion(saya.quaternion).add(socket).addScaledVector(axis, weight);
    grip.lerp(offset.add(socket).add(axis), weight);
    sword.quaternion.slerp(rotation.multiply(curve), weight);
    sword.position.set(-p.grip, 0, 0).applyQuaternion(sword.quaternion).add(grip);
    return weight;
  }
}
