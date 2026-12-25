/**
 * The layer that keeps the model hero alive (SCHEMA §38): breathing, eye saccades, mood expressions, the shock of light blows and
 * foot placement on uneven ground. Runs after the clips and the weapon, before `vrm.update`.
 */
import * as THREE from 'three';
import { Rig } from './ik.js';
import { opt, deg } from '../design/loader.js';
import { damp, clamp } from '../util/noise.js';

const NAMES = ['happy', 'angry', 'sad', 'surprised', 'relaxed', 'aa', 'ih', 'ou', 'ee', 'oh', 'closed']; // expressions of the VRM; closed: eyes shut (goes with the blink)
export const FLINCH = { angle: 11, spring: 260, damping: 18 };
const LEGS = [['leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes'], ['rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes']];
const SOLE = [0.144, 0.06]; // ankle and toe height of a planted foot
const SHOCK = [['spine', 0.35], ['chest', 0.45], ['upperChest', 0.25], ['neck', -0.2], ['head', -0.35]]; // share of the shock in each bone; the head stays behind
const CALM = {};
const _w = new THREE.Vector3(), _p = new THREE.Vector3(), _back = new THREE.Vector3(0, 0, -1);
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _x = new THREE.Vector3(1, 0, 0), _z = new THREE.Vector3(0, 0, 1);

export class Life {
  /** moods: { <mood>: { <expression>: 0..1, rate, still, breath } } (hero.json → model.moods); the game sets `mood`. */
  constructor(animator, cfg = {}, moods = {}) {
    this.a = animator;
    this.cfg = cfg;
    this.moods = moods;
    this.F = { ...FLINCH, ...cfg.flinch };
    this.shock = { x: 0, z: 0, vx: 0, vz: 0 };
    this.rig = new Rig(animator.holder);
    this.time = 0;
    this.breath = 0;
    this.effort = 0;          // 0 rested .. 1 out of breath
    this.mood = 'calm';
    this.face = Object.fromEntries(NAMES.map((n) => [n, 0]));
    this.eye = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, next: 1 };
    this.off = [0, 0];
    this.at = [new THREE.Vector3(), new THREE.Vector3()];
    this.keep = [new THREE.Quaternion(), new THREE.Quaternion()];
    this.drop = 0;
    this.side = 0;            // m the hips stand over one leg while idle
    this.ikWeight = 0;
    this.plant = [0, 1].map(() => ({ on: false, x: 0, z: 0, dx: 0, dz: 0, step: 0, sx: 0, sz: 0, up: 0, fx: 0, fz: 0, rise: 0 })); // world point where each sole is standing
  }

  /** inercia: smooths the pose between two clips. It runs before the feet, so the soles are held on the pose that is really shown. */
  update(dt, s, inercia) {
    this.time += dt;
    this.breathe(dt, s);
    this.shiver(dt);
    inercia?.update(dt);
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

  /** A light blow shakes the trunk: (x, z) = where it pushes, in the hero's own frame (+x left, +z ahead); k = strength. */
  flinch(x, z, k = 1) {
    const S = this.shock, w = Math.sqrt(this.F.spring), d = Math.min(0.99, this.F.damping / (2 * w)), r = Math.sqrt(1 - d * d);
    const v = deg(this.F.angle) * w * Math.exp((d / r) * Math.atan(r / d)) * k; // speed whose swing peaks at `angle`
    S.vx += z * v; S.vz -= x * v;
  }
  shiver(dt) {
    const S = this.shock, F = this.F, T = this.a.target;
    if (Math.abs(S.x) + Math.abs(S.z) + (Math.abs(S.vx) + Math.abs(S.vz)) * 0.05 < 1e-4) return;
    for (let n = Math.ceil(dt / 0.017), h = dt / n; n > 0; n--) { S.vx -= (F.spring * S.x + F.damping * S.vx) * h; S.vz -= (F.spring * S.z + F.damping * S.vz) * h; S.x += S.vx * h; S.z += S.vz * h; }
    for (const [bone, k] of SHOCK) T[bone]?.quaternion.multiply(_q.setFromAxisAngle(_x, S.x * k)).multiply(_q.setFromAxisAngle(_z, S.z * k));
  }

  /**
   * A sole that touched the ground stays there: the slide left by blends, starts and landings goes into the leg, up to
   * `footLock` m. Past that the foot takes a short step (up, over, down) to where the pose wants it.
   */
  lock(P, foot, toes, ground, dt, free) {
    foot.getWorldPosition(_v); toes.getWorldPosition(_w);
    const low = !free && Math.min(_v.y - ground - SOLE[0], _w.y - ground - SOLE[1]) < 0.014;
    // turning round, a sole that brushes the ground while still travelling is not standing: it is lifted, not locked
    const brush = low && !P.on && dt > 0 && this.turning && (_v.x - P.fx) ** 2 + (_v.z - P.fz) ** 2 > (opt(this.cfg.footBrush, 4) * dt) ** 2;
    P.fx = _v.x; P.fz = _v.z;
    P.rise = free ? 0 : clamp(Math.max(SOLE[1] - 0.004 - _w.y + ground, SOLE[0] - 0.034 - _v.y + ground), 0, 0.12); // a sole never sinks
    if (brush && !(P.step > 0)) { P.up = 0.025; P.dx = damp(P.dx, 0, 14, dt); P.dz = damp(P.dz, 0, 14, dt); return; }
    if (P.step > 0) {
      P.step = Math.max(0, P.step - dt / 0.17);
      const u = P.step * P.step * (3 - 2 * P.step);
      P.dx = P.sx * u; P.dz = P.sz * u; P.up = low ? Math.min(1, 6 * (1 - P.step), 5 * P.step) * 0.045 : damp(P.up, 0, 14, dt); // leaves the ground before it travels
      return;
    }
    P.up = 0;
    if (low) {
      if (!P.on) { P.on = true; P.x = _v.x + P.dx; P.z = _v.z + P.dz; }
      P.dx = P.x - _v.x; P.dz = P.z - _v.z;
      if (P.dx * P.dx + P.dz * P.dz > opt(this.cfg.footLock, 0.12) ** 2) { P.on = false; P.step = 1; P.sx = P.dx; P.sz = P.dz; }
    } else { P.on = false; P.dx = damp(P.dx, 0, 14, dt); P.dz = damp(P.dz, 0, 14, dt); }
  }

  /** Each foot keeps its clip height above the ground under it; the hips sink so the lower foot can reach. */
  feet(dt, s) {
    const T = this.a.target;
    const on = opt(this.cfg.footIk, true) && s.ground && s.grounded && !s.swimming && !s.climbing && !s.sliding && !s.boating && !s.dashing;
    // touching down: the soles hold from the first frame, they do not slide while the weight fades in
    if (on && this.airborne) { this.ikWeight = 1; for (const P of this.plant) { P.on = false; P.dx = P.dz = P.step = P.up = 0; } }
    this.airborne = !s.grounded;
    this.ikWeight = damp(this.ikWeight, on ? 1 : 0, on ? 22 : 9, dt);
    if (this.ikWeight < 0.01 || !T.hips || !T.leftFoot || !T.rightFoot) return;
    this.a.holder.updateWorldMatrix(true, true);
    const base = this.a.holder.getWorldPosition(_v).y;
    const at = this.at, keep = this.keep;
    this.turning = !!this.a.leading?.startsWith?.('turn');
    for (let i = 0; i < 2; i++) {
      const foot = LEGS[i][2];
      T[foot].getWorldPosition(_v);
      const g = s.ground ? s.ground(_v.x, _v.z) : base;
      const want = Number.isFinite(g) && Math.abs(g - base) < 0.45 ? g - base : 0;
      this.off[i] = damp(this.off[i], want, 40, dt);
      this.lock(this.plant[i], T[foot], T[LEGS[i][3]] || T[foot], base + want, dt, !opt(this.cfg.footIk, true));
      this.rig.pos(T[foot], at[i]);
      this.rig.quat(T[foot], keep[i]);
    }
    this.drop = damp(this.drop, Math.min(0, this.off[0], this.off[1]), 12, dt);
    T.hips.position.y += this.drop * this.ikWeight;
    // standing: rests on one leg, then slowly changes to the other; the soles do not move (the legs are solved below)
    const M = opt(this.cfg.weightShift, 0), calm = s.grounded && s.speed < 0.1 && !this.a.move && !this.a.reaction;
    this.side = damp(this.side, calm ? M * Math.tanh(2.6 * Math.sin(this.time * 0.55)) * (this.a.armed ? 0.45 : 1) : 0, calm ? 1.9 : 9, dt);
    if (Math.abs(this.side) > 1e-4) {
      const tilt = this.side * 2.2;
      T.hips.position.x += this.side * this.ikWeight; T.hips.position.y -= Math.abs(this.side) * 0.18;
      T.hips.quaternion.premultiply(_q.setFromAxisAngle(_z, tilt * this.ikWeight));
      T.spine?.quaternion.premultiply(_q.setFromAxisAngle(_z, -tilt * 1.5 * this.ikWeight));
      T.head?.quaternion.premultiply(_q.setFromAxisAngle(_z, tilt * 0.5 * this.ikWeight));
    }
    T.hips.updateWorldMatrix(true, true);
    for (let i = 0; i < 2; i++) {
      const [up, low, foot] = LEGS[i], P = this.plant[i];
      if (!T[up] || !T[low] || (Math.abs(this.side) < 1e-4 && Math.abs(this.off[i] - this.drop) < 0.004 && Math.abs(P.dx) + Math.abs(P.dz) + P.up + P.rise < 0.002)) continue;
      const goal = at[i];
      this.a.holder.getWorldQuaternion(_q).invert();
      goal.add(_v.set(P.dx, 0, P.dz).applyQuaternion(_q));
      goal.y += this.off[i] + P.up + P.rise;
      // the knee keeps pointing where the clip pointed it
      const pole = this.rig.pos(T[low], _p).sub(this.rig.pos(T[up], _w));
      pole.z += 0.25;
      this.rig.limb(T[up], T[low], T[foot], goal, pole, _back, this.ikWeight);
      this.rig.setWorld(T[foot], keep[i], 1);
    }
  }

  expression(dt) {
    const vrm = this.a.vrm, em = vrm?.expressionManager;
    if (!em) return;
    const want = this.moods[this.mood] || CALM, breath = want.breath ? 1 - want.breath * (0.5 + 0.5 * Math.sin(this.breath)) : 1; // breath: the mouth opens and closes with the breathing
    for (const n of NAMES) {
      this.face[n] = damp(this.face[n], (want[n] || 0) * (n === 'aa' ? breath : 1), opt(want.rate, 6), dt);
      if (n !== 'closed') em.setValue(n, this.face[n]);
    }
    if (!vrm.lookAt) return;
    // saccades: the eyes jump, then rest; in a fight they stay ahead
    const E = this.eye;
    if ((E.next -= dt) <= 0) {
      const roam = opt(want.still, 1);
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
