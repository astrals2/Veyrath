/**
 * The sword on the hero: model and sheath at the waist, full-body clips for every move (design/character/weapon.json),
 * blade trail and fire. The blade is rigid in the right fist: only shoulder, elbow and wrist turn it (SCHEMA §46).
 *
 * Every pose is in the character's frame (+Z forward, +X the character's left), positions relative to the hips at rest.
 * It runs as the animator overlay: after the clips, before the VRM updates the raw skeleton.
 */
import * as THREE from 'three';
import { loadModel } from '../design/assets.js';
import { Rig, basis, orth, penDirection, SheathGuide } from './ik.js';
import { clamp, damp, smoothstep } from '../util/noise.js';
import { BladeFire } from '../vfx/bladeFire.js';
import { loadDesign, opt } from '../design/loader.js';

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

/** One window [from, to] or a list of them (a chain of cuts in one move). */
export function inWindow(w, t) {
  if (typeof w[0] === 'number') return t >= w[0] && t <= w[1];
  for (const x of w) if (t >= x[0] && t <= x[1]) return true;
  return false;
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
          if (name === 'Katana' && cfg.fire?.emissive?.materials?.includes(s.name)) {
            t.emissiveMap = t.map;
            this.hot.push({ m: t, cold: t.emissive.clone() });
          }
          return t;
        });
        m.material = Array.isArray(m.material) ? list : list[0];
        m.castShadow = true;
        if (name === 'Katana' && m.morphTargetInfluences) this.morphs.push(m.morphTargetInfluences);
        m.frustumCulled = false;
      });
      this.holder.add(o);
      return o;
    };
    this.pen = null;          // writing: {x, y} of the tip
    const page = cfg.writing?.projectTip ? loadDesign().design.nomes?.escrita : null;
    if (page?.camera && page.tamanho && page.distancia && page.altura) {
      // Local +X is the character's left. The writing camera counts to the right.
      this.paper = { eye: V(page.camera).setX(-page.camera[0]), size: page.tamanho, z: page.distancia, y: page.altura };
    }
    this.lastPen = null;
    this.skin = null;         // palette of weapon.fire used when the move has none
    this.sword = part('Katana');
    this.saya = part('Saya');

    this.holder.updateMatrixWorld(true);
    this.hipsRest = this.holder.worldToLocal(this.T.hips.getWorldPosition(new THREE.Vector3()));
    // each finger bone goes from `relaxed` (free hand) to closed around the hilt
    this.fingers = {};
    this.receiving = [];
    const G = cfg.grip || {};
    for (const [side, S] of [['right', 'R'], ['left', 'L']]) {
      this.fingers[S] = [];
      const closed = G[side] || G.right, mirror = S === 'L';
      const add = (finger, seg, fallback) => {
        const n = this.an.vrm?.humanoid.getNormalizedBoneNode(`${side}${finger}${seg}`);
        if (!n) return;
        const a = closed?.[finger]?.[seg], r = G.relaxed?.[finger]?.[seg];
        const end = a ? fingerQuat(a, mirror) : fallback ? fingerQuat(fallback, mirror) : IDENTITY;
        this.fingers[S].push([n, r ? fingerQuat(r, mirror) : IDENTITY, end]);
        const receive = !mirror && G.receive?.[finger]?.[seg];
        if (receive) this.receiving.push([n, fingerQuat(receive, false), end]);
      };
      for (const f of FINGERS) for (const seg of Object.keys(CURL)) add(f, seg, [0, 0, CURL[seg]]);
      for (const seg of THUMB) add('Thumb', seg, seg === 'Metacarpal' ? null : [0, 32, 0]);
    }
    this.free = opt(G.free, 0);           // how closed a hand is when it holds nothing but the sword is out
    this.leftHold = 0;
    this.palm = G.palm || [0.06, 0.022]; // wrist to the centre of the fist: along the fingers, out of the palm
    this.gripTilt = rad(opt(G.tilt, 0));  // hilt lying diagonally across the palm

    this.state = 'sheathed';
    this.t = 0;
    this.moving = 0;
    this.penW = 0;            // 0-1: the right hand obeys `pen`
    this.penPose = { grip: new THREE.Vector3(), quat: new THREE.Quaternion(), last: new THREE.Vector2() };
    this.buildTrail();
    this.an.overlay = (dt, s) => this.apply(dt, s);
    this.clips = this.an.addMoveClips?.(cfg.moves) || new Set();
    this.an.addStance?.(cfg.stance);
    const H = cfg.hold;
    this.holdOffset = V(H?.offset || [0, 0, 0]);
    this.holdQuat = swordQuat(V(H?.blade || [0, 0, 1]), V(H?.edge || [0, -1, 0]));
    this.leftAxis = G.alignLeft ? V(H.blade).normalize() : null;
    if (this.leftAxis) this.leftAxis.x *= -1;
    this.holdLeft = this.holdOffset.clone().setX(-this.holdOffset.x); // same point of the other fist
    this.sheathRest = this.sheathPose({});
    this.guide = cfg.sheath.guide ? new SheathGuide(P, cfg.sheath.guide) : null;
    if (cfg.fire) this.fire = new BladeFire(cfg.fire, P, this.holder.getWorldScale(new THREE.Vector3()).x);
  }

  /** Sheathed sword, relative to the hips. */
  sheathPose(out) {
    const S = this.cfg.sheath, dir = V(S.direction).normalize();
    out.quat = swordQuat(dir, orth(V(S.up), dir, FWD));
    out.origin = V(S.position).addScaledVector(dir, -this.P.mouth);
    return out;
  }

  /** Called when the sword state changes. The animator hides the seam between clips (inercia.js). */
  play(name) {
    this.state = name;
    this.t = 0;
    this.an.move = this.clips.has(name) ? (this.clipMove ||= { name, t: 0, mask: 0 }) : null;
    if (this.an.move) { this.an.move.name = name; this.an.move.t = 0; this.an.move.mask = 0; }
  }

  /** state and time are owned by the SwordState; this only mirrors them. */
  sync(state, t) {
    if (state !== this.state && (state === 'ready' || state === 'sheathed')) { this.state = state; this.an.move = null; }
    this.t = t;
    const M = this.an.move;
    // drawing and sheathing on the move: the arms play the clip, the legs keep running
    if (M) { M.t = t; M.mask = state === 'draw' || state === 'sheathe' ? this.moving : 0; }
    this.an.armed = state !== 'sheathed';
  }

  /** Closes a hand around the hilt: 0 = relaxed, 1 = gripping. */
  curl(S, w) { for (const [n, open, closed] of this.fingers[S]) n.quaternion.slerpQuaternions(open, closed, w); }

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

  /** The blade as a pen: hand and tip follow `pen` {x, y} in -1..1, x to the right (weapon.writing, SCHEMA §39). */
  writePose(out, dt) {
    const W = this.cfg.writing || {}, g = W.grip || [-0.16, 0.2, 0.34], r = W.gripRange || [0.15, 0.19], b = W.blade || [0, 0.16, 1], k = W.bladeRange || [0.6, 0.55];
    let { x, y } = this.pen;
    if (this.lastPen && dt > 0 && W.lead) {
      // The gesture cursor is smoothed. Recover only a short, bounded part of its travel.
      const lead = W.lead / dt;
      x = clamp(x + (x - this.lastPen.x) * lead, -1, 1);
      y = clamp(y + (y - this.lastPen.y) * lead, -1, 1);
    }
    this.lastPen = this.penPose.last.set(this.pen.x, this.pen.y);
    out.grip.set(g[0] - x * r[0], g[1] + y * r[1], g[2]);
    const page = this.paper;
    if (page) {
      const scale = 1 / this.holder.scale.x;
      const mark = _p.set(-x * page.size, page.y + y * page.size, page.z).multiplyScalar(scale);
      penDirection(_ax.copy(page.eye).multiplyScalar(scale), mark, _g.copy(out.grip).add(this.hipsRest), this.tip - this.P.grip, _v);
    } else _v.set(b[0] - x * k[0], b[1] + y * k[1], b[2]);
    out.quat.copy(swordQuat(_v, V(W.edge || [0, -1, 0])));
  }

  apply(dt, s) {
    const T = this.T, m = this.cfg.moves[this.state], t = this.t;
    this.setBlade();
    this.moving = damp(this.moving, clamp((s.speed - 0.4) / 2, 0, 1), 8, dt);
    if ((s.swimming || s.climbing || s.gliding || s.boating) && this.state !== 'sheathed') this.stow();
    this.holder.updateMatrixWorld(true);

    const hipsQ = this.quat(T.hips, _hq), hipsPos = this.pos(T.hips, _hp), sh = this.sheathRest;
    this.saya.position.copy(sh.origin).applyQuaternion(hipsQ).add(hipsPos);
    this.saya.quaternion.copy(hipsQ).multiply(sh.quat);

    // 0 = in the sheath, 1 = in the fist
    let held = this.state === 'sheathed' ? 0 : 1;
    if (this.state === 'sheathe') held = 1 - clamp((t - (m.attach ?? m.duration * 0.75)) / 0.1 + 0.5, 0, 1);
    else if (this.state === 'iai' || this.state === 'draw') held = clamp((t - (m.attach ?? 0.1)) / 0.08 + 0.5, 0, 1);

    this.penW = damp(this.penW, this.pen && this.state === 'ready' ? 1 : 0, 9, dt);
    if (this.pen && this.penW > 0.01) this.writePose(this.penPose, dt);
    else this.lastPen = null;
    if (this.penW > 0.01 && held) this.hand('right', _g.copy(this.penPose.grip).add(this.hipsRest), this.penPose.quat, this.penW);

    // the blade is rigid in the fist
    const handQ = this.quat(T.rightHand, _rq);
    const quat = _sq.copy(handQ).multiply(this.holdQuat);
    const grip = _g.copy(this.holdOffset).applyQuaternion(handQ).add(this.pos(T.rightHand, _v));
    const axis = _ax.copy(RIGHTX).applyQuaternion(quat);
    this.sword.position.copy(this.saya.position).lerp(_v.copy(grip).addScaledVector(axis, -this.P.grip), held);
    this.sword.quaternion.copy(this.saya.quaternion).slerp(quat, held);
    if (held && this.guide) {
      const guide = this.guide.fit(this.sword, this.saya, this.state, t);
      if (guide && held === 1) {
        // The arm owns the grip even at maximum extension. Give the sheath
        // the same residual translation, keeping the blade inside its walls.
        const facing = _fit.copy(this.holdQuat).invert().premultiply(this.sword.quaternion);
        const target = _go.copy(this.guide.grip).sub(_v.copy(this.holdOffset).applyQuaternion(facing));
        this.reach(T.rightUpperArm, T.rightLowerArm, T.rightHand, target, facing, 1);
        const miss = this.pos(T.rightHand, _v).sub(target);
        this.sword.position.add(miss);
        this.saya.position.addScaledVector(miss, guide);
      }
    }
    this.curl('R', this.state === 'sheathed' ? 0 : Math.max(held, 0.3));
    if (this.receiving.length && held < 1 && m?.attach !== undefined &&
        (this.state === 'draw' || this.state === 'iai' || this.state === 'sheathe')) {
      this.receiveHilt(m.attach, held);
    }

    // the clip already brings the left hand to the hilt; this closes the last centimetres
    const two = m ? m.twoHanded : this.state === 'ready' && !this.pen && this.an.guarding > 0.6 ? ALWAYS : null;
    const on = !!two && inWindow(two, t);
    this.leftHold = on ? Math.min(1, this.leftHold + dt / 0.08) : Math.max(0, this.leftHold - dt / 0.12);
    if (this.leftHold > 0) this.leftToHilt(grip, axis, this.leftHold);
    this.curl('L', this.state === 'sheathed' ? 0 : Math.max(this.free, this.leftHold));
    this.updateTrail(dt);
  }

  /** The fingers part before the handle arrives. Follow the moving socket until
   *  the fist takes over. Moving only the sword cuts through the thumb. */
  receiveHilt(attach, held) {
    const release = this.state === 'sheathe', t = this.t;
    const gap = release ? t - attach - 0.05 : attach - 0.04 - t;
    if (gap >= 0.178) return;
    // Let the clip choose which way to turn a palm facing away from the hilt.
    const frame = t * 60;
    const start = release ? 1 : clamp((frame - 1) / 4 + 0.16 * smoothstep(3, 4, frame), 0, 1);
    const weight = start * smoothstep(0.178, 0.073, gap);
    const open = Math.min(1, 2 * start) * smoothstep(0.156, 0.076, gap);
    for (const [node, ready, closed] of this.receiving) {
      node.quaternion.slerp(_adjust.slerpQuaternions(ready, closed, held), open);
    }
    if (!weight) return;
    const q = _fit.copy(this.holdQuat).invert().premultiply(this.sword.quaternion);
    const clearance = 0.102 * smoothstep(-0.012, 0.079, gap) + 0.0018 * (1 - held);
    const goal = _go.set(this.P.grip, 0, 0).applyQuaternion(this.sword.quaternion).add(this.sword.position);
    goal.add(_v.set(0, clearance, 0).sub(this.holdOffset).applyQuaternion(q));
    const T = this.T;
    this.reach(T.rightUpperArm, T.rightLowerArm, T.rightHand, goal, q, weight);
  }

  /** Slides the left fist along the shortest way to the hilt, keeping the elbow and the hand angle of the clip. */
  leftToHilt(grip, axis, w) {
    const T = this.T, up = T.leftUpperArm, low = T.leftLowerArm, hand = T.leftHand;
    const q = this.quat(hand, _lq), wrist = this.pos(hand, _lw);
    // Keep the authored roll around the handle. Remove just the angle between
    // the hilt and its axis through the fist before computing the wrist goal.
    if (this.leftAxis) {
      _fit.setFromUnitVectors(_lo.copy(this.leftAxis).applyQuaternion(q).normalize(), axis);
      q.premultiply(_adjust.identity().slerp(_fit, w));
    }
    const at = _lo.copy(this.holdLeft).applyQuaternion(q);
    const along = clamp(_v.copy(wrist).add(at).sub(grip).dot(axis), this.P.leftGrip - this.P.grip - 0.018, this.P.leftGrip - this.P.grip + 0.018);
    const goal = _go.copy(grip).addScaledVector(axis, along).sub(at);
    const shoulder = this.pos(up, _sp), girdle = T.leftShoulder;
    const pole = _po.copy(this.pos(low, _v)).sub(shoulder); // read before the shoulder moves, or the elbow flips
    const over = _v.copy(goal).sub(shoulder).length() - (low.position.length() + hand.position.length()) * 0.985;
    if (over > 0 && girdle) { // out of reach: the shoulder blade follows, as in a real two-handed cut
      const root = this.pos(girdle, _cl), from = _fr.copy(shoulder).sub(root), arm = from.length();
      _v.setLength(Math.min(over * w * 1.4, arm * 0.45)).add(from).normalize(); from.normalize();
      this.setWorld(girdle, _gq.setFromUnitVectors(from, _v).multiply(this.quat(girdle, _gr)), 1);
      this.pos(up, shoulder);
    }
    pole.addScaledVector(_v.copy(goal).sub(shoulder).normalize(), -pole.dot(_v)); // where the elbow already points
    this.limb(up, low, hand, goal, pole, FWD, w);
    this.setWorld(hand, q, 1);
  }

  /** Back in the sheath at once (water, death, climbing, gliding, boat). */
  stow() {
    this.state = 'sheathed';
    this.an.move = null;
    this.an.armed = false; this.leftHold = 0;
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
    const cutting = !!m?.trail && inWindow(m.trail, this.t);
    const level = out ? 0 : this.state === 'ready' ? opt(F.idle, 0.5) : this.state === 'charge' ? opt(F.charge, 1) : m?.hit !== undefined ? opt(F.attack, 1) : opt(F.idle, 0.5);
    if (level > 0 && !this.burning) this.onFire?.('ignite', _p);
    this.burning = level > 0;
    f.tip = this.tip;
    const palette = this.pen ? this.cfg.writing?.palette : m?.palette || this.skin; // skin: the blade colour in use (recompensas.json)
    f.tint(palette, dt);
    f.update(dt, _p, _q, level, cutting ? opt(m.fire, 1) : null, this.holder.getWorldPosition(_v), m?.hit !== undefined);
    // the blade itself: brighter with the focus and while energy gathers
    const pal = F.palettes?.[palette], charging = this.state === 'charge' ? 1 : m?.cast && this.t < (m.cast.until ?? 0) ? this.t / m.cast.until : 0;
    const strength = opt(F.emissive.strength, 1) * (1 + opt(F.emissive.focus, 0) * (this.power || 0) + opt(F.emissive.charge, 0) * charging);
    for (const h of this.hot) h.m.emissive.copy(h.cold).lerp(_c.set(pal?.emissive || F.emissive.color || '#ffffff').multiplyScalar(strength), f.level);
    if (f.level > 0.05) {
      // sparks come off a random point of the blade, thrown by its own motion
      const x = this.P.bladeBase + (this.tip - this.P.bladeBase) * Math.random();
      _v.set(x, 0, 0).applyMatrix4(this.sword.matrixWorld);
      this.onFire?.(cutting ? 'cut' : 'burn', _v, dt, f.level, palette);
    }
  }

  /** World position of a point of the blade, k = 0 at the guard, 1 at the tip. */
  bladePoint(k, out) { return out.set(this.P.bladeBase + (this.tip - this.P.bladeBase) * k, 0, 0).applyMatrix4(this.sword.matrixWorld); }

  updateTrail(dt) {
    if (this.fire) return this.updateFire(dt);
    for (const p of this.samples) p.age += dt;
    const window = this.cfg.moves[this.state]?.trail;
    if (window && inWindow(window, this.t)) {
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
const ALWAYS = [-1, Infinity];
const _hq = new THREE.Quaternion(), _rq = new THREE.Quaternion(), _sq = new THREE.Quaternion(), _lq = new THREE.Quaternion();
const _hp = new THREE.Vector3(), _g = new THREE.Vector3(), _ax = new THREE.Vector3(), _lw = new THREE.Vector3(), _lo = new THREE.Vector3(), _go = new THREE.Vector3(), _sp = new THREE.Vector3(), _po = new THREE.Vector3();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
const _fit = new THREE.Quaternion(), _adjust = new THREE.Quaternion();
const _cl = new THREE.Vector3(), _fr = new THREE.Vector3(), _gq = new THREE.Quaternion(), _gr = new THREE.Quaternion();
