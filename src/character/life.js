/**
 * The layer that keeps the model hero alive (SCHEMA §36): breathing, eye saccades, mood expressions and foot placement
 * on uneven ground. Runs after the clips and the weapon, before `vrm.update`.
 */
import * as THREE from 'three';
import { Rig } from './ik.js';
import { opt, deg } from '../design/loader.js';
import { damp, clamp } from '../util/noise.js';

const MOODS = { calm: {}, smile: { happy: 0.45 }, fight: { angry: 0.38 }, hurt: { sad: 0.55, surprised: 0.3 }, awake: { angry: 0.22, surprised: 0.12 } };
const NAMES = ['happy', 'angry', 'sad', 'surprised'];
const LEGS = [['leftUpperLeg', 'leftLowerLeg', 'leftFoot'], ['rightUpperLeg', 'rightLowerLeg', 'rightFoot']];
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _x = new THREE.Vector3(1, 0, 0), _z = new THREE.Vector3(0, 0, 1);

export class Life {
  constructor(animator, cfg = {}) {
    this.a = animator;
    this.cfg = cfg;
    this.rig = new Rig(animator.holder);
    this.time = 0;
    this.breath = 0;
    this.effort = 0;          // 0 rested .. 1 out of breath
    this.mood = 'calm';
    this.face = Object.fromEntries(NAMES.map((n) => [n, 0]));
    this.eye = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, next: 1 };
    this.off = [0, 0];
    this.drop = 0;
    this.ikWeight = 0;
  }

  update(dt, s) {
    this.time += dt;
    this.breathe(dt, s);
    this.feet(dt, s);
    this.expression(dt);
  }

  breathe(dt, s) {
    const T = this.a.target;
    const hard = s.dashing ? 1 : s.speed > opt(this.a.M.runSpeed, 5) + 0.5 ? 0.8 : 0;
    this.effort = damp(this.effort, hard, hard > this.effort ? 0.7 : 0.22, dt);
    this.breath += dt * (0.24 + 0.4 * this.effort) * Math.PI * 2;
    if (s.swimming || s.climbing) return;
    const amp = deg(opt(this.cfg.breathe, 1.3)) * (1 + 1.6 * this.effort) * clamp(1 - s.speed / 4, 0.25, 1);
    const b = Math.sin(this.breath);
    T.chest?.quaternion.multiply(_q.setFromAxisAngle(_x, -b * amp));
    T.neck?.quaternion.multiply(_q.setFromAxisAngle(_x, b * amp * 0.6));
    T.leftShoulder?.quaternion.multiply(_q.setFromAxisAngle(_z, b * amp * 0.9));
    T.rightShoulder?.quaternion.multiply(_q.setFromAxisAngle(_z, -b * amp * 0.9));
    // standing still the weight drifts from one side to the other
    const still = clamp(1 - s.speed * 2, 0, 1) * (s.grounded ? 1 : 0);
    const sway = (Math.sin(this.time * 0.37) + 0.4 * Math.sin(this.time * 0.91 + 2)) * deg(opt(this.cfg.sway, 1.4)) * still;
    T.spine?.quaternion.multiply(_q.setFromAxisAngle(_z, sway));
    T.head?.quaternion.multiply(_q.setFromAxisAngle(_z, -sway * 0.8));
  }

  /** Each foot keeps its clip height above the ground under it; the hips sink so the lower foot can reach. */
  feet(dt, s) {
    const T = this.a.target;
    const on = opt(this.cfg.footIk, true) && s.ground && s.grounded && !s.swimming && !s.climbing && !s.sliding && !s.boating && !s.dashing;
    this.ikWeight = damp(this.ikWeight, on ? 1 : 0, 9, dt);
    if (this.ikWeight < 0.01 || !T.hips || !T.leftFoot || !T.rightFoot) return;
    this.a.holder.updateWorldMatrix(true, true);
    const base = this.a.holder.getWorldPosition(_v).y;
    const at = [], keep = [];
    LEGS.forEach(([, , foot], i) => {
      T[foot].getWorldPosition(_v);
      const g = s.ground ? s.ground(_v.x, _v.z) : base;
      const want = Number.isFinite(g) && Math.abs(g - base) < 0.45 ? g - base : 0;
      this.off[i] = damp(this.off[i], want, 16, dt);
      at[i] = this.rig.pos(T[foot]);
      keep[i] = this.rig.quat(T[foot]);
    });
    this.drop = damp(this.drop, Math.min(0, this.off[0], this.off[1]), 12, dt);
    T.hips.position.y += this.drop * this.ikWeight;
    T.hips.updateWorldMatrix(true, true);
    LEGS.forEach(([up, low, foot], i) => {
      if (!T[up] || !T[low] || Math.abs(this.off[i] - this.drop) < 0.004) return;
      const goal = at[i];
      goal.y += this.off[i];
      // the knee keeps pointing where the clip pointed it
      const pole = this.rig.pos(T[low]).sub(this.rig.pos(T[up]));
      pole.z += 0.25;
      this.rig.limb(T[up], T[low], T[foot], goal, pole, new THREE.Vector3(0, 0, -1), this.ikWeight);
      this.rig.setWorld(T[foot], keep[i], 1);
    });
  }

  expression(dt) {
    const vrm = this.a.vrm, em = vrm?.expressionManager;
    if (!em) return;
    const want = MOODS[this.mood] || MOODS.calm;
    for (const n of NAMES) {
      this.face[n] = damp(this.face[n], want[n] || 0, this.mood === 'hurt' ? 18 : 6, dt);
      em.setValue(n, this.face[n]);
    }
    if (!vrm.lookAt) return;
    // saccades: the eyes jump, then rest; in a fight they stay ahead
    const E = this.eye;
    if ((E.next -= dt) <= 0) {
      const roam = this.mood === 'fight' || this.mood === 'awake' ? 0.25 : 1;
      E.next = 0.5 + Math.random() * 2.1;
      E.toYaw = Math.random() < 0.3 ? 0 : (Math.random() - 0.5) * 17 * roam;
      E.toPitch = (Math.random() - 0.5) * 8 * roam;
    }
    E.yaw = damp(E.yaw, E.toYaw + clamp(((this.a.headYaw || 0) * 180) / Math.PI, -40, 40) * 0.2, 28, dt);
    E.pitch = damp(E.pitch, E.toPitch, 28, dt);
    vrm.lookAt.yaw = E.yaw;
    vrm.lookAt.pitch = E.pitch;
  }
}
