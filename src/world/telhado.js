/**
 * Roofs one can stand on (SCHEMA §18, `roofs`). The collision of a house is a plain box up to the walls; the roof drawn over it was air.
 * Out of the triangles that are drawn, keeps those seen from the sky, facing up, over the head of who stands below, and above what is already solid.
 */
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const CLEAR = 2.2, STEEP = 0.25, AREA = 0.03, OVER = 0.12; // m over the ground; least up component of the normal; m²; m over what is solid

/** tris: world-space triangles (Float32Array). solidAt(x, z, fromY) and groundAt(x, z) => m. Returns the triangles of the roofs. */
export function roofTriangles(tris, solidAt, groundAt) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(tris, 3));
  const bvh = new MeshBVH(g, { indirect: true }), ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), out = [];
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), e = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < tris.length; i += 9) {
    v.forEach((p, k) => p.fromArray(tris, i + k * 3));
    n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])); const len = n.length();
    if (len / 2 < AREA || n.y / len < STEEP) continue;
    m.addVectors(v[0], v[1]).add(v[2]).divideScalar(3);
    if (m.y - groundAt(m.x, m.z) < CLEAR || m.y - solidAt(m.x, m.z, m.y + 0.3) < OVER) continue;
    const open = [m, ...v.map((p) => p.clone().lerp(m, 0.3))].some((p) => { ray.origin.copy(p).y += 0.02; return !bvh.raycastFirst(ray, THREE.DoubleSide); });
    if (open) for (const p of v) out.push(p.x, p.y, p.z);
  }
  return new Float32Array(out);
}
