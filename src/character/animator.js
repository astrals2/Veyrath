import { opt, deg, pick } from '../design/loader.js';
import { damp, clamp } from '../util/noise.js';

const BONES = ['hips', 'spine', 'chest', 'neck', 'head',
  'upperArm.L', 'lowerArm.L', 'hand.L', 'upperLeg.L', 'lowerLeg.L', 'foot.L',
  'upperArm.R', 'lowerArm.R', 'hand.R', 'upperLeg.R', 'lowerLeg.R', 'foot.R'];

const newPose = () => Object.fromEntries(BONES.map((b) => [b, [0, 0, 0]]));
function mix(into, other, w) {
  if (w <= 0) return;
  for (const b of BONES) {
    const a = into[b], o = other[b];
    a[0] += (o[0] - a[0]) * w; a[1] += (o[1] - a[1]) * w; a[2] += (o[2] - a[2]) * w;
  }
}

/**
 * Procedural animation. All tuning numbers come from design/game/feel.json -> animation.
 * State in: { speed, runSpeed, sprintSpeed, grounded, vy, swimming, dashing, turnRate, landed }.
 */
export class Animator {
  constructor(character, hero, anim, movement) {
    this.c = character;
    this.A = anim || {};
    this.M = movement || {};
    this.phase = 0;
    this.time = 0;
    this.w = { move: 0, air: 0, swim: 0, dash: 0, sprint: 0 };
    this.lean = 0;
    this.squash = 0;
    this.hipY = 0;
    this.face = hero.face;
    this.nextBlink = 2;
    this.blinkT = -1;
    this.lastStepSide = 0;
    this.onStep = null;
    this.idle = newPose(); this.loco = newPose(); this.air = newPose(); this.swim = newPose(); this.dashP = newPose(); this.out = newPose();
  }

  land(impact) { this.squash = Math.max(this.squash, clamp(impact, 0, 1)); }

  update(dt, s) {
    const A = this.A;
    const blend = opt(A.blendSpeed, 10);
    this.time += dt;
    const t = this.time;
    const run = clamp(s.speed / Math.max(0.1, s.runSpeed), 0, 1.6);
    const moving = s.grounded && !s.swimming && s.speed > 0.15 ? 1 : 0;
    this.w.move = damp(this.w.move, moving * clamp(s.speed / 1.2, 0, 1), blend, dt);
    this.w.air = damp(this.w.air, !s.grounded && !s.swimming ? 1 : 0, blend * 1.4, dt);
    this.w.swim = damp(this.w.swim, s.swimming ? 1 : 0, blend * 0.6, dt);
    this.w.dash = damp(this.w.dash, s.dashing ? 1 : 0, blend * 2.5, dt);

    // stride phase advances with distance travelled
    const stride = opt(A.strideLength, 1.1) * (0.75 + 0.25 * Math.min(run, 1.3));
    const prevPhase = this.phase;
    this.phase += ((s.speed * dt) / Math.max(0.2, stride)) * Math.PI * 2 * (s.swimming ? 0.5 : 1);
    if ((moving || (s.swimming && s.speed > 0.3)) && this.onStep &&Math.floor(prevPhase / Math.PI) !== Math.floor(this.phase / Math.PI)) {
      this.lastStepSide ^= 1;
      this.onStep(this.lastStepSide ? 'L' : 'R');
    }
    const ph = this.phase;
    const sin = Math.sin(ph), cos = Math.cos(ph);

    // ---- idle
    const I = this.idle;
    const breath = Math.sin(t * 2.1) * opt(A.idleBreath, 0.015) * 10;
    const sway = Math.sin(t * 0.9) * deg(opt(A.idleSway, 2));
    I.hips[0] = 0; I.hips[1] = 0; I.hips[2] = sway * 0.5;
    I.spine[0] = 0.02 + breath * 0.3; I.spine[1] = 0; I.spine[2] = -sway * 0.3;
    I.chest[0] = breath; I.chest[1] = 0; I.chest[2] = 0;
    I.neck[0] = -breath * 0.5; I.neck[1] = 0; I.neck[2] = 0;
    I.head[0] = 0; I.head[1] = Math.sin(t * 0.37) * 0.08; I.head[2] = -sway * 0.4;
    for (const [sd, sg] of [['L', 1], ['R', -1]]) {
      I[`upperArm.${sd}`][0] = 0.04 + breath * 0.3; I[`upperArm.${sd}`][1] = 0; I[`upperArm.${sd}`][2] = sg * (0.1 + breath * 0.2);
      I[`lowerArm.${sd}`][0] = -0.12; I[`lowerArm.${sd}`][1] = 0; I[`lowerArm.${sd}`][2] = 0;
      I[`hand.${sd}`][0] = -0.05; I[`hand.${sd}`][1] = 0; I[`hand.${sd}`][2] = 0;
      I[`upperLeg.${sd}`][0] = 0; I[`upperLeg.${sd}`][1] = 0; I[`upperLeg.${sd}`][2] = sg * 0.02 - sway * 0.5;
      I[`lowerLeg.${sd}`][0] = 0.02; I[`lowerLeg.${sd}`][1] = 0; I[`lowerLeg.${sd}`][2] = 0;
      I[`foot.${sd}`][0] = -0.02; I[`foot.${sd}`][1] = 0; I[`foot.${sd}`][2] = -I[`upperLeg.${sd}`][2];
    }

    // ---- locomotion
    const L = this.loco;
    const legAmp = 0.45 + 0.35 * Math.min(run, 1.4);
    const lift = opt(A.legLift, 0.25) * 4;
    const arm = deg(opt(A.armSwing, 35)) * (0.5 + 0.6 * Math.min(run, 1.3));
    const lean = deg(opt(A.leanForward, 8)) * Math.min(run, 1.4);
    L.hips[0] = 0; L.hips[1] = sin * 0.18; L.hips[2] = 0;
    L.spine[0] = lean; L.spine[1] = -sin * 0.12; L.spine[2] = 0;
    L.chest[0] = lean * 0.3; L.chest[1] = -sin * 0.14; L.chest[2] = 0;
    L.neck[0] = -lean * 0.6; L.neck[1] = sin * 0.1; L.neck[2] = 0;
    L.head[0] = -lean * 0.4; L.head[1] = sin * 0.06; L.head[2] = 0;
    for (const [sd, sg] of [['L', 1], ['R', -1]]) {
      const ls = sg * sin, lc = sg * cos;
      L[`upperLeg.${sd}`][0] = -ls * legAmp - 0.05; L[`upperLeg.${sd}`][1] = 0; L[`upperLeg.${sd}`][2] = sg * 0.02;
      L[`lowerLeg.${sd}`][0] = Math.max(0, lc) * lift * (0.5 + 0.5 * Math.min(run, 1.3)) + 0.12;
      L[`lowerLeg.${sd}`][1] = 0; L[`lowerLeg.${sd}`][2] = 0;
      L[`foot.${sd}`][0] = -(L[`upperLeg.${sd}`][0] + L[`lowerLeg.${sd}`][0]) * 0.55 + Math.max(0, -lc) * 0.2;
      L[`foot.${sd}`][1] = 0; L[`foot.${sd}`][2] = 0;
      L[`upperArm.${sd}`][0] = ls * arm; L[`upperArm.${sd}`][1] = 0; L[`upperArm.${sd}`][2] = sg * (0.12 + 0.12 * run);
      L[`lowerArm.${sd}`][0] = -(0.25 + 0.75 * Math.min(run, 1.2)) - Math.max(0, -ls) * 0.3; L[`lowerArm.${sd}`][1] = 0; L[`lowerArm.${sd}`][2] = 0;
      L[`hand.${sd}`][0] = -0.1; L[`hand.${sd}`][1] = 0; L[`hand.${sd}`][2] = 0;
    }

    // ---- air (jump/fall)
    const R = this.air;
    const fall = clamp(-s.vy / 8, -1, 1);
    R.hips[0] = 0; R.hips[1] = 0; R.hips[2] = 0;
    R.spine[0] = 0.15 - fall * 0.1; R.spine[1] = 0; R.spine[2] = 0;
    R.chest[0] = 0.05; R.chest[1] = 0; R.chest[2] = 0;
    R.neck[0] = 0; R.neck[1] = 0; R.neck[2] = 0;
    R.head[0] = -0.1 + fall * 0.15; R.head[1] = 0; R.head[2] = 0;
    for (const [sd, sg] of [['L', 1], ['R', -1]]) {
      const front = sd === 'L';
      R[`upperLeg.${sd}`][0] = front ? -0.9 + fall * 0.4 : -0.25 + fall * 0.2; R[`upperLeg.${sd}`][1] = 0; R[`upperLeg.${sd}`][2] = sg * 0.06;
      R[`lowerLeg.${sd}`][0] = front ? 1.2 - fall * 0.5 : 0.7; R[`lowerLeg.${sd}`][1] = 0; R[`lowerLeg.${sd}`][2] = 0;
      R[`foot.${sd}`][0] = 0.3; R[`foot.${sd}`][1] = 0; R[`foot.${sd}`][2] = 0;
      R[`upperArm.${sd}`][0] = -0.3 - fall * 0.3; R[`upperArm.${sd}`][1] = 0; R[`upperArm.${sd}`][2] = sg * (0.55 + fall * 0.5);
      R[`lowerArm.${sd}`][0] = -0.5; R[`lowerArm.${sd}`][1] = 0; R[`lowerArm.${sd}`][2] = 0;
      R[`hand.${sd}`][0] = 0; R[`hand.${sd}`][1] = 0; R[`hand.${sd}`][2] = 0;
    }

    // ---- swim (body pitched by controller; limbs here)
    const S = this.swim;
    S.hips[0] = 0; S.hips[1] = sin * 0.2; S.hips[2] = 0;
    S.spine[0] = 0; S.spine[1] = 0; S.spine[2] = 0;
    S.chest[0] = 0; S.chest[1] = -sin * 0.15; S.chest[2] = 0;
    S.neck[0] = -0.6; S.neck[1] = 0; S.neck[2] = 0;
    S.head[0] = -0.5; S.head[1] = 0; S.head[2] = 0;
    for (const [sd, sg] of [['L', 1], ['R', -1]]) {
      const p = ph + (sd === 'L' ? 0 : Math.PI);
      S[`upperArm.${sd}`][0] = -((p % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) * (s.speed > 0.2 ? 1 : 0) - (s.speed > 0.2 ? 0 : 1.2);
      S[`upperArm.${sd}`][1] = 0; S[`upperArm.${sd}`][2] = sg * 0.2;
      S[`lowerArm.${sd}`][0] = -0.3; S[`lowerArm.${sd}`][1] = 0; S[`lowerArm.${sd}`][2] = 0;
      S[`hand.${sd}`][0] = 0; S[`hand.${sd}`][1] = 0; S[`hand.${sd}`][2] = 0;
      S[`upperLeg.${sd}`][0] = Math.sin(t * 8 + (sd === 'L' ? 0 : Math.PI)) * 0.3; S[`upperLeg.${sd}`][1] = 0; S[`upperLeg.${sd}`][2] = sg * 0.05;
      S[`lowerLeg.${sd}`][0] = 0.2; S[`lowerLeg.${sd}`][1] = 0; S[`lowerLeg.${sd}`][2] = 0;
      S[`foot.${sd}`][0] = 0.6; S[`foot.${sd}`][1] = 0; S[`foot.${sd}`][2] = 0;
    }

    // ---- dash
    const D = this.dashP;
    D.hips[0] = 0; D.hips[1] = 0; D.hips[2] = 0;
    D.spine[0] = 0.45; D.spine[1] = 0; D.spine[2] = 0;
    D.chest[0] = 0.15; D.chest[1] = 0; D.chest[2] = 0;
    D.neck[0] = -0.35; D.neck[1] = 0; D.neck[2] = 0;
    D.head[0] = -0.2; D.head[1] = 0; D.head[2] = 0;
    for (const [sd, sg] of [['L', 1], ['R', -1]]) {
      const front = sd === 'L';
      D[`upperLeg.${sd}`][0] = front ? -0.8 : 0.6; D[`upperLeg.${sd}`][1] = 0; D[`upperLeg.${sd}`][2] = sg * 0.04;
      D[`lowerLeg.${sd}`][0] = front ? 0.6 : 0.9; D[`lowerLeg.${sd}`][1] = 0; D[`lowerLeg.${sd}`][2] = 0;
      D[`foot.${sd}`][0] = 0.2; D[`foot.${sd}`][1] = 0; D[`foot.${sd}`][2] = 0;
      D[`upperArm.${sd}`][0] = 1.0; D[`upperArm.${sd}`][1] = 0; D[`upperArm.${sd}`][2] = sg * 0.35;
      D[`lowerArm.${sd}`][0] = -0.2; D[`lowerArm.${sd}`][1] = 0; D[`lowerArm.${sd}`][2] = 0;
      D[`hand.${sd}`][0] = 0.2; D[`hand.${sd}`][1] = 0; D[`hand.${sd}`][2] = 0;
    }

    // ---- blend
    const O = this.out;
    for (const b of BONES) { O[b][0] = I[b][0]; O[b][1] = I[b][1]; O[b][2] = I[b][2]; }
    mix(O, L, this.w.move);
    mix(O, R, this.w.air);
    mix(O, S, this.w.swim);
    mix(O, D, this.w.dash);

    // turn lean + land squash + hip bounce
    this.lean = damp(this.lean, clamp(-s.turnRate * deg(opt(A.leanTurn, 12)) * 0.25 * Math.min(run, 1.2), -0.4, 0.4), 8, dt);
    O.hips[2] += this.lean;
    O.spine[2] += this.lean * 0.5;
    this.squash = damp(this.squash, 0, 9, dt);
    const bounce = opt(A.bounce, 0.05) * (Math.abs(cos) - 0.5) * this.w.move * Math.min(run + 0.4, 1.3);
    this.hipY = bounce - this.squash * opt(A.landSquash, 0.12) - this.w.air * 0 + this.w.dash * -0.08;

    const bones = this.c.bones;
    for (const b of BONES) bones[b].rotation.set(O[b][0], O[b][1], O[b][2]);
    bones.hips.position.y = bones.hips.userData.rest.y + this.hipY;
    const sq = this.squash * opt(A.landSquash, 0.12);
    bones.root.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);

    this.updateBlink(dt);
  }

  updateBlink(dt) {
    const f = this.face;
    if (!f?.eyeParts?.length) return;
    this.nextBlink -= dt;
    if (this.nextBlink <= 0 && this.blinkT < 0) { this.blinkT = 0; this.nextBlink = pick(f.blinkInterval || [2.5, 5]); }
    let k = 1;
    if (this.blinkT >= 0) {
      const dur = opt(f.blinkDuration, 0.12);
      this.blinkT += dt;
      const x = this.blinkT / dur;
      k = x < 0.5 ? 1 - x * 2 * 0.92 : 0.08 + (x - 0.5) * 2 * 0.92;
      if (x >= 1) { this.blinkT = -1; k = 1; }
    }
    for (const n of f.eyeParts) {
      for (const key of [n, `${n}.mirror`]) {
        const m = this.c.named[key];
        if (m) m.scale.y = m.userData.baseScale.y * clamp(k, 0.08, 1);
      }
    }
  }
}
