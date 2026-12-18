import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { opt, deg, vec3 } from '../design/loader.js';

/** Builds the BufferGeometry for one design Part (in its local space, transform not applied). */
export function partGeometry(part) {
  const s = part.size || [];
  const d = opt(part.detail, 1);
  const seg = (n) => Math.max(3, Math.round(n * d));
  switch (part.shape) {
    case 'sphere': return new THREE.SphereGeometry(s[0], seg(20), seg(14));
    case 'capsule': return new THREE.CapsuleGeometry(s[0], s[1], seg(6), seg(14));
    case 'box': return new THREE.BoxGeometry(s[0], s[1], s[2]);
    case 'roundedBox': return new RoundedBoxGeometry(s[0], s[1], s[2], Math.max(1, Math.round(3 * d)), Math.min(s[3] || 0.01, Math.min(s[0], s[1], s[2]) / 2 - 1e-4));
    case 'cylinder': return new THREE.CylinderGeometry(s[0], s[1], s[2], seg(16), 1);
    case 'cone': return new THREE.ConeGeometry(s[0], s[1], seg(16), 1);
    case 'torus': return new THREE.TorusGeometry(s[0], s[1], seg(10), seg(24), deg(opt(s[2], 360)));
    case 'lathe': return new THREE.LatheGeometry((part.profile || [[0, 0], [0.1, 0.1]]).map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg(16));
    case 'plane': return new THREE.PlaneGeometry(s[0], s[1]);
    case 'icosahedron': return new THREE.IcosahedronGeometry(s[0], Math.min(3, Math.max(0, Math.round(s[1] || 0))));
    default:
      console.warn(`[design] shape desconhecido "${part.shape}"`);
      return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  }
}

/** Returns the transform matrix of a part (optionally mirrored across X). */
export function partMatrix(part, mirrored = false) {
  const p = vec3(part.position);
  const r = vec3(part.rotation);
  const sc = vec3(part.scale, [1, 1, 1]);
  const pos = new THREE.Vector3(mirrored ? -p[0] : p[0], p[1], p[2]);
  const euler = new THREE.Euler(deg(r[0]), deg(mirrored ? -r[1] : r[1]), deg(mirrored ? -r[2] : r[2]), 'XYZ');
  return new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(euler), new THREE.Vector3(...sc));
}

export const mirrorBone = (name) => (name?.endsWith('.L') ? name.slice(0, -2) + '.R' : name?.endsWith('.R') ? name.slice(0, -2) + '.L' : name);

/** Expands mirror flags into a flat list of { part, mirrored }. */
export function expandParts(parts) {
  const out = [];
  for (const part of parts || []) {
    out.push({ part, mirrored: false });
    if (part.mirror) out.push({ part, mirrored: true });
  }
  return out;
}
