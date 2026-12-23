/**
 * Hands and feet on the rock while climbing (SCHEMA §27.1): during the contact windows of the playing clip each limb is
 * locked to a point of the real surface, so it neither slides, floats nor sinks. Runs after the clips were retargeted.
 */
import * as THREE from 'three';
import { Rig } from './ik.js';
import { inWindows } from '../player/climbPath.js';
import { damp } from '../util/noise.js';

const ALL = [[0, 1]];
const IDLE = { leftHand: ALL, rightHand: ALL, leftFoot: ALL, rightFoot: ALL };
const SLIP = 0.34; // m between the clip and the hold before the limb looks for another one
const FRONT = new THREE.Vector3(0, 0, 1), BACK = new THREE.Vector3(0, 0, -1);
const _w = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _j = new THREE.Vector3(), _e = new THREE.Vector3(), _ax = new THREE.Vector3(), _g = new THREE.Vector3();
const XYZ = ['x', 'y', 'z'], _lq = new THREE.Quaternion();

export class ClimbLimbs extends Rig {
  constructor(holder, target) {
    super(holder);
    this.limbs = ['left', 'right'].flatMap((side) => {
      const s = side === 'left' ? 1 : -1;
      return [
        { name: `${side}Hand`, hand: true, up: target[`${side}UpperArm`], low: target[`${side}LowerArm`], end: target[`${side}Hand`], bend: FRONT, pole: new THREE.Vector3(s * 0.5, -1, -0.4) },
        { name: `${side}Foot`, hand: false, up: target[`${side}UpperLeg`], low: target[`${side}LowerLeg`], end: target[`${side}Foot`], bend: BACK, pole: new THREE.Vector3(s * 0.35, 0.1, 1) },
      ];
    }).filter((l) => l.up && l.low && l.end).map((l) => ({ ...l, w: 0, locked: false, hold: new THREE.Vector3(), goal: new THREE.Vector3() }));
  }

  /** clip = { role, phase, contacts } of the dominant climbing clip (null = not climbing); find(point, hand, role) -> hold or null. */
  apply(dt, clip, find) {
    if (!clip && !this.limbs.some((l) => l.w > 0.01)) return;
    this.holder.updateMatrixWorld(true);
    const contacts = clip && (clip.contacts || (clip.role === 'climbIdle' ? IDLE : null));
    for (const l of this.limbs) {
      const at = l.end.getWorldPosition(_w);
      const on = !!contacts && inWindows(contacts[l.name], clip.phase);
      if (!on) l.locked = false;
      else if (!l.locked || l.hold.distanceTo(at) > SLIP) {
        const hold = find?.(at, l.hand, clip.role);
        l.locked = !!hold;
        if (hold) { l.hold.copy(hold); if (l.w < 0.2) l.goal.copy(hold); }
      }
      l.w = damp(l.w, l.locked ? 1 : 0, l.locked ? 22 : 14, dt);
      if (l.w < 0.01) continue;
      for (const k of XYZ) l.goal[k] = damp(l.goal[k], l.hold[k], 20, dt);
      // keep the bend and the hand/foot orientation the clip has
      const root = this.pos(l.up, _r), joint = this.pos(l.low, _j), end = this.pos(l.end, _e), q = this.quat(l.end, _lq);
      const axis = _ax.copy(end).sub(root).normalize();
      const pole = joint.sub(root);
      pole.addScaledVector(axis, -pole.dot(axis));
      const straight = 1 - Math.min(1, pole.length() / 0.06);
      pole.normalize().addScaledVector(_d.copy(l.pole).normalize(), straight + 0.001);
      const goal = this.holder.worldToLocal(_g.copy(l.goal)).sub(end).multiplyScalar(l.w).add(end);
      this.limb(l.up, l.low, l.end, goal, pole, l.bend, 1);
      this.setWorld(l.end, q, 1);
    }
  }
}
