/** Analytic two-bone IK (arm or leg) in one common space. Pure: tested in Node. */
import * as THREE from 'three';

const _d = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _y = new THREE.Vector3();

/** Component of v perpendicular to the unit vector n, normalised (fallback when parallel). */
export function orth(v, n, fallback, out = new THREE.Vector3()) {
  out.copy(v).addScaledVector(n, -v.dot(n));
  if (out.lengthSq() < 1e-8) out.copy(fallback).addScaledVector(n, -fallback.dot(n));
  return out.normalize();
}

/** Rotation whose local X is `x` and local Z is `z` (z is re-orthogonalised against x). */
export function basis(x, z, out = new THREE.Quaternion()) {
  const X = x.clone().normalize(), Z = orth(z, X, Math.abs(X.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1));
  _y.crossVectors(Z, X);
  return out.setFromRotationMatrix(_m.makeBasis(X, _y, Z));
}

/**
 * root = shoulder/hip position, target = wanted wrist/ankle, a and b = bone lengths, pole = where the joint points.
 * Returns the middle joint and the reachable end.
 */
export function solveTwoBone(root, target, a, b, pole) {
  _d.subVectors(target, root);
  const len = Math.min(Math.max(_d.length(), Math.abs(a - b) + 1e-4), (a + b) * 0.999);
  const dir = _d.lengthSq() > 1e-10 ? _d.normalize().clone() : new THREE.Vector3(0, -1, 0);
  const along = (a * a - b * b + len * len) / (2 * len);
  const off = Math.sqrt(Math.max(0, a * a - along * along));
  orth(pole, dir, new THREE.Vector3(0, 0, 1), _p);
  return {
    joint: root.clone().addScaledVector(dir, along).addScaledVector(_p, off),
    end: root.clone().addScaledVector(dir, len),
  };
}
