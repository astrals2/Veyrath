/**
 * The sword on the hero: model and sheath (at the waist, or on any bone such as the back: `sheath.bone`), keyframed draw / slashes / sheathe from
 * design/character/weapon.json, arms and legs solved by IK on top of the locomotion, blade trail.
 *
 * Every pose is in the character's frame (+Z forward, +X the character's left), positions relative to the hips at rest.
 * It runs as the animator overlay: after the clips, before the VRM updates the raw skeleton.
 */
import * as THREE from 'three';
import { loadModel } from '../design/assets.js';
import { Rig, basis, orth } from './ik.js';
import { clamp, damp } from '../util/noise.js';
import { BladeFire } from '../vfx/bladeFire.js';
import { opt } from '../design/loader.js';

const V = (a) => new THREE.Vector3(...a);
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1), RIGHTX = new THREE.Vector3(1, 0, 0);
const TRAIL = 40, TRAIL_LIFE = 0.16;
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'], CURL = { Proximal: 72, Intermediate: 85, Distal: 55 };
const rad = THREE.MathUtils.degToRad;
const THUMB = ['Metacarpal', 'Proximal', 'Distal'];
const IDENTITY = new THREE.Quaternion();

/** Finger rotation (degrees, XYZ, normalized bone of the right hand; the left one is its mirror image). */
function fingerQuat(a, mirror) {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(a[0]), rad(mirror ? -a[1] : a[1]), rad(mirror ? -a[2] : a[2])));
}

/** Sword orientation: +X along the blade, -Y towards the cutting edge. */
function swordQuat(blade, edge) {
  const x = blade.clone().normalize();
  const y = orth(edge, x, UP).negate();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
}

function catmull(p0, p1, p2, p3, u, out) {
  const u2 = u * u, u3 = u2 * u;
  for (const k of ['x', 'y', 'z']) {
    out[k] = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * u3);
  }
  return out;
}

const blankPose = () => ({
  grip: new THREE.Vector3(), quat: new THREE.Quaternion(), arm: 1, lw: 0, lgrip: new THREE.Vector3(), lquat: new THREE.Quaternion(),
  biki: 0, twist: 0, lean: 0, hilt: 0, hips: new THREE.Vector3(), footL: new THREE.Vector3(), footR: new THREE.Vector3(),
});
function mixPose(a, b, w, out) {
  out.grip.lerpVectors(a.grip, b.grip, w);
  out.quat.slerpQuaternions(a.quat, b.quat, w);
  out.lgrip.lerpVectors(a.lgrip, b.lgrip, w);
  out.lquat.slerpQuaternions(a.lquat, b.lquat, w);
  for (const k of ['hips', 'footL', 'footR']) out[k].lerpVectors(a[k], b[k], w);
  for (const k of ['arm', 'lw', 'biki', 'twist', 'lean', 'hilt']) out[k] = a[k] + (b[k] - a[k]) * w;
  return out;
}

export async function createWeapon(cfg, hero) {
  if (!cfg?.model || !hero.animator?.holder) return null;
  const gltf = await loadModel(cfg.model);
  if (!gltf) return null;
  return new Weapon(cfg, hero, gltf);
}

class Weapon extends Rig {
  constructor(cfg, hero, gltf) {
    super(hero.animator.holder);
    this.cfg = cfg;
    this.an = hero.animator;
    this.T = this.an.target;
    const P = cfg.points;
    this.P = P;
    this.shortTip = opt(P.tipSheathed, P.tip); // the blade may be longer than the arm can draw: shorter inside the sheath (§33)
    this.morphs = [];
    this.hot = []; // blade materials that glow with the fire
    const part = (name) => {
      const src = gltf.scene.getObjectByName(name);
      const o = src ? src.clone(true) : new THREE.Group();
      if (!src) console.warn(`[design] weapon: nó "${name}" não existe em ${cfg.model}`);
      o.traverse((m) => {
        if (!m.isMesh) return;
        const toon = (s) => new THREE.MeshToonMaterial({ color: s.color?.clone(), map: s.map || null, emissive: s.color?.clone().multiplyScalar(0.12) });
        const list = [m.material].flat().map((s) => {
          const t = toon(s);
          if (name === this.bladeNode && cfg.fire?.emissive?.materials?.includes(s.name)) {
            t.emissiveMap = t.map;
            this.hot.push({ m: t, cold: t.emissive.clone() });
          }
          return t;
        });
        m.material = Array.isArray(m.material) ? list : list[0];
        m.castShadow = true;
        if (name === this.bladeNode && m.morphTargetInfluences) this.morphs.push(m.morphTargetInfluences);
        m.frustumCulled = false;
      });
      this.holder.add(o);
      return o;
    };
    // node names in the .glb (SCHEMA §35); the sheath rides `sheath.bone` (hips by default)
    this.bladeNode = cfg.nodes?.blade || 'Katana';
    this.sword = part(this.bladeNode);
    this.saya = part(cfg.nodes?.sheath || 'Saya');
    this.anchor = this.T[cfg.sheath?.bone || 'hips'] || this.T.hips;

    this.holder.updateMatrixWorld(true);
    this.hipsRest = this.holder.worldToLocal(this.T.hips.getWorldPosition(new THREE.Vector3()));
    // each finger bone goes from `relaxed` (free hand) to closed around the hilt
    this.fingers = {};
    const G = cfg.grip || {};
    for (const [side, S] of [['right', 'R'], ['left', 'L']]) {
      this.fingers[S] = [];
      const closed = G[side] || G.right, mirror = S === 'L';
      const add = (finger, seg, fallback) => {
        const n = this.an.vrm?.humanoid.getNormalizedBoneNode(`${side}${finger}${seg}`);
        if (!n) return;
        const a = closed?.[finger]?.[seg], r = G.relaxed?.[finger]?.[seg];
        this.fingers[S].push([n, r ? fingerQuat(r, mirror) : IDENTITY, a ? fingerQuat(a, mirror) : fallback ? fingerQuat(fallback, mirror) : IDENTITY]);
      };
      for (const f of FINGERS) for (const seg of Object.keys(CURL)) add(f, seg, [0, 0, CURL[seg]]);
      for (const seg of THUMB) add('Thumb', seg, seg === 'Metacarpal' ? null : [0, 32, 0]);
    }
    this.free = opt(G.free, 0);           // how closed a hand is when it holds nothing but the sword is out
    this.leftHold = 0;
    this.palm = G.palm || [0.06, 0.022]; // wrist to the centre of the fist: along the fingers, out of the palm
    this.gripTilt = rad(opt(G.tilt, 0));  // hilt lying diagonally across the palm

    this.pose = blankPose();
    this.from = blankPose();
    this.target = blankPose();
    this.guard = this.resolveKey(cfg.guard);
    this.carry = this.resolveKey(cfg.carry);
    this.moves = {};
    this.state = 'sheathed';
    this.t = 0;
    this.blend = 1;
    this.moving = 0;
    this.buildTrail();
    this.an.overlay = (dt, s) => this.apply(dt, s);
    this.an.recover = opt(cfg.recover, 0.22);
    this.clips = this.an.addMoveClips?.(cfg.moves) || new Set();
    const H = cfg.hold;
    this.holdOffset = V(H?.offset || [0, 0, 0]);
    this.holdQuat = swordQuat(V(H?.blade || [0, 0, 1]), V(H?.edge || [0, -1, 0]));
    if (cfg.fire) this.fire = new BladeFire(cfg.fire, P, this.holder.getWorldScale(new THREE.Vector3()).x);
    this.fire?.addAura(this.sword);
  }

  /** Sheathed sword transform for a given saya-biki amount (the left hand pulling the saya back). */
  sheathPose(biki, out) {
    const S = this.cfg.sheath, B = S.biki || S;
    const dir = V(S.direction).normalize().lerp(V(B.direction).normalize(), biki).normalize();
    const mouth = V(S.position).lerp(V(S.position).add(V(B.position || [0, 0, 0]).sub(V(S.position))), biki);
    const quat = swordQuat(dir, orth(V(S.up), dir, FWD));
    out.quat = quat;
    out.dir = dir;
    out.origin = mouth.addScaledVector(dir, -this.P.mouth); // sword-space origin, relative to the hips
    return out;
  }

  /** A key of weapon.json turned into absolute hand targets. */
  resolveKey(k) {
    const p = blankPose();
    if (k.slide !== undefined) {
      const sh = this.sheathPose(k.biki || 0, {});
      p.quat.copy(sh.quat);
      p.grip.copy(sh.origin).addScaledVector(sh.dir, this.P.grip - k.slide * (this.shortTip - this.P.mouth));
    } else {
      p.grip.copy(V(k.grip));
      p.quat.copy(swordQuat(V(k.blade), V(k.edge)));
    }
    p.biki = k.biki || 0;
    p.arm = k.arm ?? 1;
    p.twist = k.twist || 0;
    p.lean = k.lean || 0;
    if (k.hips) p.hips.copy(V(k.hips));
    if (k.footL) p.footL.set(k.footL[0], 0, k.footL[1]);
    if (k.footR) p.footR.set(k.footR[0], 0, k.footR[1]);
    const blade = RIGHTX.clone().applyQuaternion(p.quat);
    if (k.left === 'hilt') {
      p.lw = 1; p.hilt = 1;
      p.lgrip.copy(p.grip).addScaledVector(blade, this.P.leftGrip - this.P.grip);
      p.lquat.copy(p.quat);
    } else {
      // on the mouth of the saya (also the resting target of the left hand, so it blends in and out smoothly)
      const sh = this.sheathPose(k.biki || 0, {});
      p.lw = k.left === 'saya' ? 1 : 0;
      p.lgrip.copy(sh.origin).addScaledVector(sh.dir, this.P.sayaHold);
      p.lquat.copy(sh.quat);
    }
    return p;
  }

  move(name) {
    return (this.moves[name] ||= this.cfg.moves[name].keys.map((k) => ({ t: k.t, p: this.resolveKey(k) })));
  }

  /** Called when the sword state changes: keeps the current pose to cross-fade from it. */
  play(name) {
    mixPose(this.pose, this.pose, 0, this.from);
    if (this.state === 'sheathed') this.from.arm = 0;
    const last = this.cfg.moves[this.state];
    // a cut that starts late in the recovery of the last one has more way to go: longer cross-fade
    this.an.moveBlend = this.an.move && last?.cancel ? Math.min(0.13, 0.03 + Math.max(0, this.t - last.cancel) * 0.4) : 0;
    this.keyW = this.state !== 'sheathed' && !this.an.move ? 1 : 0; // from the keyed carry pose into a clip
    this.blend = name === 'draw' ? 1 : 0;
    this.state = name;
    this.t = 0;
    // a full-body clip would slide while running: fall back to the keyed pose when there is one
    this.an.move = this.clips.has(name) && !(this.moving > 0.3 && this.cfg.moves[name].keys) ? { name, t: 0 } : null;
  }

  /** state and time are owned by the SwordState; this only mirrors them. */
  sync(state, t) {
    const stance = this.clips.has('guard') && !this.an.reaction;
    if (state !== this.state && (state === 'ready' || state === 'sheathed')) {
      mixPose(this.pose, this.pose, 0, this.from);
      this.blend = 0;
      this.state = state;
      // the combat idle is a clip that starts in the pose where every cut ends
      this.an.move = state === 'ready' && stance && this.an.move && this.moving < 0.35 ? { name: 'guard', t: 0, loop: true } : null;
      this.an.moveBlend = 0;
    } else if (state === 'ready' && stance) {
      if (!this.an.move && this.moving < 0.2) { this.an.move = { name: 'guard', t: 0, loop: true }; this.keyW = 1; mixPose(this.pose, this.pose, 0, this.from); }
      else if (this.an.move && this.moving > 0.35) { this.an.move = null; this.blend = 0; mixPose(this.pose, this.pose, 0, this.from); }
    }
    this.t = t;
    if (this.an.move) this.an.move.t = t;
  }

  sample(name, t, out) {
    const keys = this.move(name);
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1].t) i++;
    const a = keys[i], b = keys[i + 1];
    let u = clamp((t - a.t) / (b.t - a.t), 0, 1);
    u = u * u * (3 - 2 * u) * 0.5 + u * 0.5;
    mixPose(a.p, b.p, u, out);
    const p0 = keys[Math.max(0, i - 1)].p, p3 = keys[Math.min(keys.length - 1, i + 2)].p;
    // curved hand path, except inside the sheath where the blade must slide straight
    if (/^(slash|iai|air|dashcut|charged)/.test(name)) catmull(p0.grip, a.p.grip, b.p.grip, p3.grip, u, out.grip);
    return out;
  }

  /** Closes a hand around the hilt: 0 = relaxed, 1 = gripping. */
  curl(S, w) { for (const [n, open, closed] of this.fingers[S]) n.quaternion.slerpQuaternions(open, closed, w); }

  // ------------------------------------------------------------------ skeleton (pos, quat, setWorld, limb: Rig)
  turn(node, axis, angle) {
    if (node && angle) node.quaternion.premultiply(_q.setFromAxisAngle(axis, angle));
  }

  /** Puts a hand around the hilt: grip = point inside the fist, quat = sword orientation. Returns the real grip. */
  hand(side, grip, quat, w) {
    const R = side === 'right', T = this.T;
    const up = T[`${side}UpperArm`], low = T[`${side}LowerArm`], hand = T[`${side}Hand`];
    const blade = RIGHTX.clone().applyQuaternion(quat);
    const shoulder = this.pos(up);
    const fingers = orth(grip.clone().sub(shoulder).normalize().add(new THREE.Vector3(0, -0.45, 0)), blade, FWD);
    const palm = new THREE.Vector3().crossVectors(blade, fingers).multiplyScalar(R ? 1 : -1);
    const across = blade.clone();
    if (this.gripTilt) { // the hand turns around the palm axis, the blade stays where the pose wants it
      const tilt = new THREE.Quaternion().setFromAxisAngle(palm, this.gripTilt * (R ? 1 : -1));
      fingers.applyQuaternion(tilt); across.applyQuaternion(tilt);
    }
    const offset = fingers.clone().multiplyScalar(this.palm[0]).addScaledVector(palm, this.palm[1]);
    const pole = new THREE.Vector3(R ? -0.75 : 0.75, -0.55, -0.4);
    this.limb(up, low, hand, grip.clone().sub(offset), pole, FWD, w);
    const q = basis(fingers.clone().multiplyScalar(R ? -1 : 1), across);
    // half of the wrist twist goes into the forearm, so the wrist does not pinch
    const axis = this.pos(hand).sub(this.pos(low)).normalize();
    const delta = q.clone().multiply(this.quat(hand).invert());
    const proj = axis.dot(_v.set(delta.x, delta.y, delta.z));
    const twist = new THREE.Quaternion(axis.x * proj, axis.y * proj, axis.z * proj, delta.w).normalize();
    this.setWorld(low, _q.identity().slerp(twist, 0.5).multiply(this.quat(low)), w);
    this.setWorld(hand, q, w);
    this.curl(R ? 'R' : 'L', w);
    return this.pos(hand).add(offset);
  }

  /** Length of the blade now: short in the sheath, growing over `extend` ([from, to] s) as it comes out. */
  setBlade() {
    const E = this.cfg.moves[this.state]?.extend;
    const u = this.state === 'sheathed' ? 0 : E ? clamp((this.t - E[0]) / (E[1] - E[0]), 0, 1) : 1;
    for (const m of this.morphs) m[0] = 1 - u;
    this.tip = this.shortTip + (this.P.tip - this.shortTip) * u;
  }

  /** Spins the sword around the fist (`twirl`: {t: [from, to], turns}, SCHEMA §34); the hand opens while it turns. */
  twirl(grip, quat) {
    const W = this.cfg.moves[this.state]?.twirl;
    if (!W || this.t <= W.t[0] || this.t >= W.t[1]) return 0;
    const u = (this.t - W.t[0]) / (W.t[1] - W.t[0]), open = Math.min(1, Math.sin(Math.PI * u) * 2.5);
    quat.multiply(_tw.setFromAxisAngle(FWD, Math.PI * 2 * opt(W.turns, 1) * u * u * (3 - 2 * u)));
    grip.addScaledVector(_tv.copy(FWD).applyQuaternion(quat), -opt(W.lift, 0.02) * open); // on the open palm, clear of the wrist
    return open;
  }

  apply(dt, s) {
    this.setBlade();
    const T = this.T, out = this.pose;
    this.moving = damp(this.moving, clamp((s.speed - 0.4) / 2, 0, 1), 8, dt);
    this.holder.updateMatrixWorld(true);
    if ((s.swimming || s.climbing || s.gliding || s.boating) && this.state !== 'sheathed') this.stow();
    if (this.an.move || (this.an.reaction && this.state !== 'sheathed')) return this.applyClip(dt);

    if (this.state === 'sheathed') {
      // hands free: only the targets that the next draw will fade from
      mixPose(this.from, this.from, 0, out);
      out.arm = 0; out.lw = 0; out.twist = 0; out.lean = 0; out.biki = 0;
      out.hips.set(0, 0, 0); out.footL.set(0, 0, 0); out.footR.set(0, 0, 0);
      if (this.blend < 1) {
        this.blend = Math.min(1, this.blend + dt / 0.15);
        out.arm = this.from.arm * (1 - this.blend);
        out.lw = this.from.lw * (1 - this.blend);
      }
    } else {
      if (this.state === 'ready') mixPose(this.guard, this.carry, this.moving, this.target);
      else this.sample(this.state, this.t, this.target);
      this.blend = Math.min(1, this.blend + dt / (this.state === 'ready' ? opt(this.cfg.recover, 0.22) : 0.07));
      mixPose(this.from, this.target, this.blend, out);
    }

    // torso and legs (the legs only when standing: moving feet belong to the locomotion clips)
    const stand = s.grounded && !s.swimming ? 1 - this.moving : 0;
    const twist = rad(out.twist) * (1 - this.moving * 0.6), lean = rad(out.lean);
    const feet = [this.pos(T.leftFoot), this.pos(T.rightFoot)], footQ = [this.quat(T.leftFoot), this.quat(T.rightFoot)];
    T.hips.position.addScaledVector(out.hips, stand);
    this.turn(T.spine, UP, twist * 0.5);
    this.turn(T.chest, UP, twist * 0.5);
    this.turn(T.spine, RIGHTX, lean * 0.6);
    this.turn(T.chest, RIGHTX, lean * 0.4);
    this.turn(T.neck, UP, -twist * 0.6);
    this.turn(T.neck, RIGHTX, -lean * 0.5);
    this.holder.updateMatrixWorld(true);
    const stepping = out.hips.lengthSq() + out.footL.lengthSq() + out.footR.lengthSq() > 1e-6;
    if (stand > 0.01 && stepping) {
      [['left', out.footL, 0.15], ['right', out.footR, -0.15]].forEach(([side, offset, knee], i) => {
        const foot = T[`${side}Foot`];
        this.limb(T[`${side}UpperLeg`], T[`${side}LowerLeg`], foot, feet[i].addScaledVector(offset, stand), new THREE.Vector3(knee, 0, 1), _back, stand);
        this.setWorld(foot, footQ[i], stand);
      });
    }

    // saya on its bone (the hips, or the back)
    const hipsPos = this.pos(this.anchor), hipsQ = this.quat(this.anchor);
    const bob = _bob.copy(this.pos(T.hips)).sub(this.hipsRest).setX(0).setZ(0); // free targets ride the hips up and down
    const sh = this.sheathPose(out.biki, _sheath);
    this.saya.position.copy(sh.origin.applyQuaternion(hipsQ).add(hipsPos));
    this.saya.quaternion.copy(hipsQ).multiply(sh.quat);

    // hands and blade
    if (out.lw > 0.01) {
      const onSaya = out.hilt < 0.5;
      const grip = onSaya ? out.lgrip.clone().applyQuaternion(hipsQ).add(hipsPos) : out.lgrip.clone().add(this.hipsRest).add(bob);
      this.hand('left', grip, onSaya ? hipsQ.clone().multiply(out.lquat) : out.lquat, out.lw);
    } else this.curl('L', this.state === 'sheathed' ? 0 : this.free);
    this.leftHold = out.lw * out.hilt;

    if (this.state === 'sheathed' && out.arm <= 0.01) {
      this.sword.position.copy(this.saya.position);
      this.sword.quaternion.copy(this.saya.quaternion);
      this.curl('R', 0);
    } else {
      const inSaya = this.state === 'sheathed' || this.state === 'draw' || (this.state === 'sheathe' && this.t > (this.cfg.moves.sheathe.extend?.[1] ?? 0.7) - 0.15);
      // near the sheath the targets ride the hips, so the blade stays aligned with the saya
      const grip = inSaya ? out.grip.clone().applyQuaternion(hipsQ).add(hipsPos) : out.grip.clone().add(this.hipsRest).add(bob);
      const quat = inSaya ? hipsQ.clone().multiply(out.quat) : out.quat;
      const real = this.hand('right', grip, quat, out.arm); // while sheathed this is only the hand leaving the hilt
      // the blade follows the fist, so it never floats out of the hand
      this.sword.quaternion.copy(quat);
      const fist = (out.arm > 0.99 ? real : grip).clone(), open = this.twirl(fist, this.sword.quaternion);
      if (open) this.curl('R', 1 - 0.5 * open);
      this.sword.position.copy(fist).addScaledVector(_v.copy(RIGHTX).applyQuaternion(this.sword.quaternion), -this.P.grip);
      if (this.state === 'sheathed') { this.sword.position.copy(this.saya.position); this.sword.quaternion.copy(this.saya.quaternion); }
    }
    this.updateTrail(dt);
  }

  /**
   * Full-body clip move: the animation poses the body, the sword rides the right fist (weapon.hold) and leaves or
   * enters the sheath at `attach`. The resulting hand pose is kept so the next keyframed pose blends from it.
   */
  applyClip(dt) {
    const T = this.T, t = this.t, hit = !!this.an.reaction;
    const m = hit ? NONE : this.cfg.moves[this.state === 'ready' ? 'guard' : this.state] || NONE;
    this.holder.updateMatrixWorld(true);
    // coming from the keyed carry pose: the arm travels to the clip instead of jumping
    this.keyW = hit ? 0 : Math.max(0, (this.keyW || 0) - dt / 0.16);
    if (this.keyW > 0) this.hand('right', this.from.grip.clone().add(this.hipsRest), this.from.quat, this.keyW * this.keyW * (3 - 2 * this.keyW));
    const hipsPos = this.pos(this.anchor), hipsQ = this.quat(this.anchor);
    const sh = this.sheathPose(0, _sheath);
    this.saya.position.copy(sh.origin.applyQuaternion(hipsQ).add(hipsPos));
    this.saya.quaternion.copy(hipsQ).multiply(sh.quat);

    const handQ = this.quat(T.rightHand);
    const quat = handQ.clone().multiply(this.holdQuat);
    const grip = this.pos(T.rightHand).add(_v.copy(this.holdOffset).applyQuaternion(handQ));
    const open = this.twirl(grip, quat);
    const sword = grip.clone().addScaledVector(_v.copy(RIGHTX).applyQuaternion(quat), -this.P.grip);

    // 0 = in the sheath, 1 = in the fist
    let held = 1;
    if (hit) held = 1;
    else if (this.state === 'sheathe') held = 1 - clamp((t - (m.attach ?? m.duration * 0.75)) / 0.1 + 0.5, 0, 1);
    else if (this.state === 'iai' || this.state === 'draw') held = clamp((t - (m.attach ?? 0.1)) / 0.08 + 0.5, 0, 1);
    this.sword.position.lerpVectors(this.saya.position, sword, held);
    this.sword.quaternion.slerpQuaternions(this.saya.quaternion, quat, held);
    this.curl('R', Math.max(held, 0.3) * (1 - 0.5 * open));

    const two = [m.twoHanded?.[0]].flat().length > 1 ? m.twoHanded.find((w) => t <= w[1]) : m.twoHanded; // one window or a list of them
    // eased from wherever the hand was, so it never lets go between two two-handed cuts
    const want = two && t >= two[0] && t <= two[1] ? 1 : 0;
    const lw = this.leftHold = want ? Math.min(1, this.leftHold + dt / 0.08) : Math.max(0, this.leftHold - dt / 0.3);
    if (lw > 0) this.hand('left', grip.clone().addScaledVector(_v.copy(RIGHTX).applyQuaternion(quat), this.P.leftGrip - this.P.grip), quat, lw);
    else this.curl('L', this.free);
    this.brace(m, t, grip, quat, dt);

    const p = this.pose;
    p.grip.copy(grip).sub(this.hipsRest);
    p.quat.copy(quat);
    p.arm = held; p.lw = 0; p.twist = 0; p.lean = 0; p.biki = 0; p.hilt = 0;
    p.hips.set(0, 0, 0); p.footL.set(0, 0, 0); p.footR.set(0, 0, 0);
    this.updateTrail(dt);
  }

  /**
   * Open palm resting on the flat of the blade (`brace`, SCHEMA §37): { t: [from, to], x, side, fingers }. The clip brings the
   * hand close; here it lands exactly on the face, whatever the size of the model, with the fingers stretched.
   */
  brace(m, t, grip, quat, dt) {
    const on = m.brace && [m.brace.t[0]].flat().length > 1 ? m.brace.t.some((x) => t >= x[0] && t <= x[1]) : m.brace && t >= m.brace.t[0] && t <= m.brace.t[1];
    if (on) this.braceOn = m.brace;
    const w = this.braceW = clamp((this.braceW || 0) + (on ? dt / 0.09 : -dt / 0.11), 0, 1), B = this.braceOn;
    if (w <= 0 || !B) return;
    const T = this.T, k = w * w * (3 - 2 * w), side = opt(B.side, -1);
    const X = RIGHTX.clone().applyQuaternion(quat), Y = UP.clone().applyQuaternion(quat), Z = FWD.clone().applyQuaternion(quat);
    // fingers across the blade (they may lean along it), back of the hand looking away from the face
    const a = rad(opt(B.fingers, 0));
    const along = Y.clone().multiplyScalar(Math.cos(a)).addScaledVector(X, Math.sin(a)), back = Z.multiplyScalar(side);
    const wrist = grip.clone().addScaledVector(X, opt(B.x, 0.43)).addScaledVector(along, -opt(B.reach, 0.075)).addScaledVector(back, opt(B.gap, 0.026));
    // the palm leans onto the face and the fingers bend back by the same amount, flat on the blade
    const lean = rad(opt(B.lean, 0)), flat = along.clone().multiplyScalar(Math.cos(lean)).addScaledVector(back, -Math.sin(lean));
    const q = basis(flat, new THREE.Vector3().crossVectors(flat, back).normalize());
    this.limb(T.leftUpperArm, T.leftLowerArm, T.leftHand, wrist, new THREE.Vector3(0.75, -0.55, -0.4), FWD, k);
    this.setWorld(T.leftHand, q, k);
    _bend.setFromAxisAngle(FWD, rad(opt(B.bend, 0)));
    _thumb.setFromAxisAngle(FWD, rad(opt(B.thumb, 0)));
    // three bones per finger, the thumb last
    this.fingers.L.forEach(([n], i) => n.quaternion.slerp(i === 12 ? _thumb : i % 3 ? IDENTITY : _bend, k));
  }

  /** Back in the sheath at once (water, death, climbing, gliding, boat). */
  stow() {
    this.state = 'sheathed';
    this.an.move = null;
    this.from.arm = 0; this.from.lw = 0;
    this.blend = 1;
    this.onStow?.();
  }

  // ------------------------------------------------------------------ trail
  buildTrail() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 3 * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL * 3 * 4), 4)); // rgba: fades by alpha, so it does not wash out against the sky
    const idx = [];
    for (let i = 0; i < TRAIL - 1; i++) for (let r = 0; r < 2; r++) {
      const a = i * 3 + r, b = a + 3;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    g.setIndex(idx);
    this.trail = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.trail.frustumCulled = false;
    this.holder.add(this.trail);
    this.samples = [];
    this.colors = [new THREE.Color(this.cfg.trail?.color || '#888888'), new THREE.Color(this.cfg.trail?.coreColor || '#ffffff')];
  }

  /** Fire level wanted by the current state, and the strength of the arc while the blade is cutting. */
  updateFire(dt) {
    const F = this.cfg.fire, f = this.fire, m = this.cfg.moves[this.state];
    if (!f.group.parent) { // the flames live in the world, not on the body
      let top = this.holder;
      while (top.parent) top = top.parent;
      top.add(f.group);
    }
    this.sword.updateWorldMatrix(true, false);
    this.sword.matrixWorld.decompose(_p, _q, _s);
    const out = this.state === 'sheathed' || (this.state === 'sheathe' && this.t > (m.extend?.[1] ?? 0.2)) || (m?.attach !== undefined && this.state !== 'sheathe' && this.t < (m.extend ? m.extend[0] - 0.05 : m.attach)); // lights up as the tip leaves the sheath
    const cutting = !!m?.trail && this.t >= m.trail[0] && this.t <= m.trail[1];
    const level = out ? 0 : this.state === 'ready' ? opt(F.idle, 0.5) : this.state === 'charge' ? opt(F.charge, 1) : m?.hit !== undefined ? opt(F.attack, 1) : opt(F.idle, 0.5);
    if (level > 0 && !this.burning) this.onFire?.('ignite', _p);
    this.burning = level > 0;
    f.tip = this.tip;
    f.update(dt, _p, _q, level, cutting ? opt(m.fire, 1) : null, this.holder.getWorldPosition(_v), m?.hit !== undefined);
    for (const h of this.hot) h.m.emissive.copy(h.cold).lerp(_c.set(F.emissive.color || '#ffffff').multiplyScalar(opt(F.emissive.strength, 1)), f.level);
    if (f.level > 0.05) {
      // sparks come off a random point of the blade, thrown by its own motion
      const x = this.P.bladeBase + (this.tip - this.P.bladeBase) * Math.random();
      _v.set(x, 0, 0).applyMatrix4(this.sword.matrixWorld);
      this.onFire?.(cutting ? 'cut' : 'burn', _v, dt, f.level);
    }
  }

  updateTrail(dt) {
    if (this.fire) return this.updateFire(dt);
    for (const p of this.samples) p.age += dt;
    const window = this.cfg.moves[this.state]?.trail;
    if (window && this.t >= window[0] && this.t <= window[1]) {
      const axis = _v.copy(RIGHTX).applyQuaternion(this.sword.quaternion);
      const at = (x) => this.sword.position.clone().addScaledVector(axis, x);
      const now = { base: at(this.P.bladeBase + 0.4), tip: at(this.P.tip), age: 0 };
      const last = this.samples[0];
      if (last && last.age <= dt * 1.5) {
        // in-between points keep the arc round at any frame rate
        const centre = last.base.clone().add(now.base).multiplyScalar(0.5);
        const r = (last.tip.distanceTo(last.base) + now.tip.distanceTo(now.base)) / 2;
        for (let k = 1; k < 4; k++) {
          const u = k / 4;
          const base = last.base.clone().lerp(now.base, u);
          const dir = last.tip.clone().sub(last.base).normalize().lerp(now.tip.clone().sub(now.base).normalize(), u).normalize();
          this.samples.unshift({ base, tip: base.clone().addScaledVector(dir, r || centre.length()), age: dt * (1 - u) });
        }
      }
      this.samples.unshift(now);
    }
    while (this.samples.length && (this.samples.length > TRAIL || this.samples.at(-1).age > TRAIL_LIFE)) this.samples.pop();
    const P = this.trail.geometry.attributes.position, C = this.trail.geometry.attributes.color;
    this.trail.visible = this.samples.length > 1;
    for (let i = 0; i < TRAIL; i++) {
      const p = this.samples[Math.min(i, this.samples.length - 1)];
      if (!p) break;
      const f = Math.max(0, 1 - p.age / TRAIL_LIFE) ** 1.5 * 0.85;
      const mid = _v.lerpVectors(p.base, p.tip, 0.82);
      P.setXYZ(i * 3, p.base.x, p.base.y, p.base.z);
      P.setXYZ(i * 3 + 1, mid.x, mid.y, mid.z);
      P.setXYZ(i * 3 + 2, p.tip.x, p.tip.y, p.tip.z);
      C.setXYZW(i * 3, this.colors[0].r, this.colors[0].g, this.colors[0].b, 0);
      C.setXYZW(i * 3 + 1, this.colors[0].r, this.colors[0].g, this.colors[0].b, f * 0.7);
      C.setXYZW(i * 3 + 2, this.colors[1].r, this.colors[1].g, this.colors[1].b, f);
    }
    P.needsUpdate = C.needsUpdate = true;
  }
}
const NONE = {}, _bend = new THREE.Quaternion(), _thumb = new THREE.Quaternion();
const _tw = new THREE.Quaternion(), _tv = new THREE.Vector3();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _bob = new THREE.Vector3();
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _back = new THREE.Vector3(0, 0, -1), _sheath = {};
