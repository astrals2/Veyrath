import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { partGeometry, partMatrix, expandParts, mirrorBone } from '../render/parts.js';
import { MaterialLibrary } from '../render/materials.js';

/** Builds the fixed skeleton from hero.proportions. Returns { root, bones }. */
export function buildSkeleton(P) {
  const g = (k, d) => opt(P[k], d);
  const bones = {};
  const mk = (name, parent, x, y, z) => {
    const b = new THREE.Object3D();
    b.name = name;
    b.position.set(x, y, z);
    b.userData.rest = b.position.clone();
    (parent ? bones[parent] : null)?.add(b);
    bones[name] = b;
    return b;
  };
  const upperLeg = g('upperLegLength', 0.42), lowerLeg = g('lowerLegLength', 0.4), footH = g('footHeight', 0.07);
  const hipH = upperLeg + lowerLeg + footH;
  const root = mk('root', null, 0, 0, 0);
  mk('hips', 'root', 0, hipH, 0);
  mk('spine', 'hips', 0, 0, 0);
  mk('chest', 'spine', 0, g('spineLength', 0.18), 0);
  mk('neck', 'chest', 0, g('chestLength', 0.24), 0);
  mk('head', 'neck', 0, g('neckLength', 0.08), 0);
  for (const [s, sign] of [['L', 1], ['R', -1]]) {
    mk(`shoulder.${s}`, 'chest', (sign * g('shoulderWidth', 0.32)) / 2, g('chestLength', 0.24), 0);
    mk(`upperArm.${s}`, `shoulder.${s}`, 0, 0, 0);
    mk(`lowerArm.${s}`, `upperArm.${s}`, 0, -g('upperArmLength', 0.27), 0);
    mk(`hand.${s}`, `lowerArm.${s}`, 0, -g('lowerArmLength', 0.25), 0);
    mk(`upperLeg.${s}`, 'hips', (sign * g('hipWidth', 0.18)) / 2, 0, 0);
    mk(`lowerLeg.${s}`, `upperLeg.${s}`, 0, -upperLeg, 0);
    mk(`foot.${s}`, `lowerLeg.${s}`, 0, -lowerLeg, 0);
  }
  return { root, bones, hipHeight: hipH, height: hipH + g('spineLength', 0.18) + g('chestLength', 0.24) + g('neckLength', 0.08) + g('headSize', 0.22) };
}

/** Creates the hero model: skeleton + rigid parts (+ outlines). Chains are built separately. */
export function buildCharacter(hero) {
  const materials = new MaterialLibrary(hero.materials);
  const skel = buildSkeleton(hero.proportions || {});
  const named = {};
  for (const { part, mirrored } of expandParts(hero.parts)) {
    const boneName = mirrored ? mirrorBone(part.bone) : part.bone;
    const bone = skel.bones[boneName] || skel.bones.root;
    const geo = partGeometry(part);
    const mesh = new THREE.Mesh(geo, materials.surface(part.material));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    partMatrix(part, mirrored).decompose(mesh.position, mesh.quaternion, mesh.scale);
    const outline = materials.outline(part.material);
    if (outline) {
      const o = new THREE.Mesh(geo, outline);
      o.castShadow = false;
      mesh.add(o);
    }
    bone.add(mesh);
    if (part.name) {
      const key = mirrored ? `${part.name}.mirror` : part.name;
      named[key] = mesh;
      mesh.userData.baseScale = mesh.scale.clone();
    }
  }
  return { ...skel, materials, named };
}
