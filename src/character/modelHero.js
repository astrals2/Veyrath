import * as THREE from 'three';
import { createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { loadModel } from '../design/assets.js';
import { opt, deg, pick } from '../design/loader.js';
import { damp, clamp } from '../util/noise.js';
import { paceCurve } from '../player/climbPath.js';
import { ClimbLimbs } from './climbLimbs.js';
import { Life } from './life.js';
import { Inercia } from './inercia.js';
import { cascaPronta, contornoVRM, traco } from '../render/contorno.js';
import { globalUniforms } from '../render/materials.js';

// Humanoid bones in parent-first order, with the child used to measure the bone direction.
const HUMANOID = [
  ['hips', 'spine'], ['spine', 'chest'], ['chest', 'upperChest|neck'], ['upperChest', 'neck'], ['neck', 'head'], ['head', null],
  ['leftShoulder', 'leftUpperArm'], ['leftUpperArm', 'leftLowerArm'], ['leftLowerArm', 'leftHand'], ['leftHand', null],
  ['rightShoulder', 'rightUpperArm'], ['rightUpperArm', 'rightLowerArm'], ['rightLowerArm', 'rightHand'], ['rightHand', null],
  ['leftUpperLeg', 'leftLowerLeg'], ['leftLowerLeg', 'leftFoot'], ['leftFoot', 'leftToes'], ['leftToes', null],
  ['rightUpperLeg', 'rightLowerLeg'], ['rightLowerLeg', 'rightFoot'], ['rightFoot', 'rightToes'], ['rightToes', null],
];
const PARENT = {
  hips: null, spine: 'hips', chest: 'spine', upperChest: 'chest', neck: 'upperChest|chest', head: 'neck',
  leftShoulder: 'upperChest|chest', leftUpperArm: 'leftShoulder|upperChest|chest', leftLowerArm: 'leftUpperArm', leftHand: 'leftLowerArm',
  rightShoulder: 'upperChest|chest', rightUpperArm: 'rightShoulder|upperChest|chest', rightLowerArm: 'rightUpperArm', rightHand: 'rightLowerArm',
  leftUpperLeg: 'hips', leftLowerLeg: 'leftUpperLeg', leftFoot: 'leftLowerLeg', leftToes: 'leftFoot',
  rightUpperLeg: 'hips', rightLowerLeg: 'rightUpperLeg', rightFoot: 'rightLowerLeg', rightToes: 'rightFoot',
};
const MIXAMO = {
  Hips: 'hips', Spine: 'spine', Spine1: 'chest', Spine2: 'upperChest', Neck: 'neck', Head: 'head',
  LeftShoulder: 'leftShoulder', LeftArm: 'leftUpperArm', LeftForeArm: 'leftLowerArm', LeftHand: 'leftHand',
  RightShoulder: 'rightShoulder', RightArm: 'rightUpperArm', RightForeArm: 'rightLowerArm', RightHand: 'rightHand',
  LeftUpLeg: 'leftUpperLeg', LeftLeg: 'leftLowerLeg', LeftFoot: 'leftFoot', LeftToeBase: 'leftToes',
  RightUpLeg: 'rightUpperLeg', RightLeg: 'rightLowerLeg', RightFoot: 'rightFoot', RightToeBase: 'rightToes',
};
const SWIM_STROKES = [{ phase: 0, hand: 'L' }, { phase: 0.5, hand: 'R' }];
const firstOf = (spec, has) => (spec ? spec.split('|').find(has) || null : null);

const ROLE_NAMES = new Map();
const wrap = (v) => ((v % 1) + 1) % 1;
/** 'move:<name>' without building the text every frame. */
function moveRole(name, kind = 'move:') {
  let of = ROLE_NAMES.get(kind); if (!of) ROLE_NAMES.set(kind, (of = new Map()));
  let r = of.get(name); if (!r) of.set(name, (r = kind + name));
  return r;
}
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** A loaded animation file playing on its own (hidden) skeleton; retargeted onto the hero every frame. */
class Source {
  constructor(def, gltf, vrm, holder) {
    this.def = def;
    this.root = new THREE.Group();
    this.mixer = null;
    this.clips = gltf.animations || [];
    this.bones = {}; // humanoid -> Object3D
    this.isVrma = !!gltf.userData?.vrmAnimations?.length;

    if (this.isVrma) {
      // VRM animation: build a clone of the VRM's normalized rig and play the clip on it.
      const proxy = vrm.humanoid.normalizedHumanBonesRoot.clone(true);
      this.root.add(proxy);
      this.clips = gltf.userData.vrmAnimations.map((a, i) => {
        const c = createVRMAnimationClip(a, vrm);
        c.name = c.name || `vrma_${i}`;
        return c;
      });
      for (const [h] of HUMANOID) {
        const n = vrm.humanoid.getNormalizedBoneNode(h);
        if (n) this.bones[h] = proxy.getObjectByName(n.name);
      }
    } else {
      this.scene = gltf.scene.clone(true); // untouched copy, for a second player of the same file
      this.root.add(gltf.scene);
      const map = def.rig === 'mixamo' ? null : def.boneMap || {};
      gltf.scene.traverse((o) => {
        if (!o.isBone && !o.isObject3D) return;
        let h;
        if (def.rig === 'mixamo') h = MIXAMO[o.name.replace(/^mixamorig[:_]?/, '')];
        else h = map[o.name];
        if (h && !this.bones[h]) this.bones[h] = o;
      });
    }
    this.mixer = new THREE.AnimationMixer(this.root);
    this.root.updateMatrixWorld(true);
    this.measureRest(holder);
  }

  measureRest() {
    const has = (h) => !!this.bones[h];
    const wp = (h) => this.bones[h].getWorldPosition(new THREE.Vector3());
    // facing basis: X = character's left, Y = up, Z = forward
    const L = has('leftUpperLeg') && has('rightUpperLeg') ? wp('leftUpperLeg').sub(wp('rightUpperLeg')) : new THREE.Vector3(1, 0, 0);
    const topBone = firstOf('head|neck|chest|spine', has);
    const U = has('hips') && topBone ? wp(topBone).sub(wp('hips')) : new THREE.Vector3(0, 1, 0);
    L.normalize();
    U.addScaledVector(L, -U.dot(L)).normalize();
    const F = new THREE.Vector3().crossVectors(L, U).normalize();
    const basis = new THREE.Matrix4().makeBasis(L, U, F);
    this.align = new THREE.Quaternion().setFromRotationMatrix(basis).invert();
    this.restWorld = {};
    this.restDir = {};
    for (const [h, childSpec] of HUMANOID) {
      if (!has(h)) continue;
      this.restWorld[h] = this.bones[h].getWorldQuaternion(new THREE.Quaternion()).premultiply(this.align);
      const c = firstOf(childSpec, has);
      if (c) this.restDir[h] = wp(c).sub(wp(h)).applyQuaternion(this.align).normalize();
    }
    this.hipsRest = has('hips') ? wp('hips').applyQuaternion(this.align) : new THREE.Vector3(0, 1, 0);
    this.hipsRestY = this.hipsRest.y;
    this.feetY = has('leftFoot') ? wp('leftFoot').applyQuaternion(this.align).y : 0;
    this.hipsHeight = Math.max(0.01, this.hipsRestY - Math.min(this.feetY, this.hipsRestY - 0.01));
  }

  action(clipName) {
    const clip = this.clips.find((c) => c.name === clipName) || THREE.AnimationClip.findByName(this.clips, clipName);
    if (!clip) { console.warn(`[design] clipe "${clipName}" não existe em ${this.def.file}. Disponíveis: ${this.clips.map((c) => c.name).join(', ')}`); return null; }
    // strip root translation on X/Z so motion stays in place (the controller moves the character)
    const c = clip.clone();
    const hipsName = this.bones.hips?.name;
    c.tracks = c.tracks.filter((t) => !(t.name.endsWith('.position') && t.name.split('.')[0] !== hipsName));
    return this.mixer.clipAction(c);
  }
}

/** Builds the model-based hero. Interface matches the procedural character + animator used by main. */
export async function buildModelHero(hero, feel) {
  const gltf = await loadModel(hero.model.file);
  if (!gltf) throw new Error(`modelo do personagem não carregou: ${hero.model.file}`);
  const vrm = gltf.userData.vrm || null;
  const root = new THREE.Group();
  root.name = 'hero';
  const holder = new THREE.Group();
  holder.rotation.y = deg(opt(hero.model.rotation, 0));
  holder.scale.setScalar(opt(hero.model.scale, 1));
  root.add(holder);
  holder.add(gltf.scene);
  gltf.scene.traverse((o) => {
    if (o.isMesh) { o.castShadow = opt(hero.model.castShadow, true); o.receiveShadow = true; o.frustumCulled = false; }
  });
  await cascaPronta;
  const shell = contornoVRM(gltf.scene, traco(hero.model.line), globalUniforms.uLuz);
  if (shell) shell.castShadow = opt(hero.model.castShadow, true);
  root.updateMatrixWorld(true);

  // target bones (normalized humanoid for VRM, raw bones otherwise)
  const target = {};
  if (vrm) for (const [h] of HUMANOID) { const n = vrm.humanoid.getNormalizedBoneNode(h); if (n) target[h] = n; }
  const raw = (h) => (vrm ? vrm.humanoid.getRawBoneNode(h) : target[h]) || null;

  const box = new THREE.Box3().setFromObject(gltf.scene);
  const height = Math.max(0.5, box.max.y - box.min.y);
  const hipsNode = raw('hips');
  const hipsHeight = hipsNode ? hipsNode.getWorldPosition(_v).y - box.min.y : height * 0.5;

  const bones = {
    root, hips: raw('hips') || root, chest: raw('chest') || raw('spine') || root,
    'foot.L': raw('leftFoot') || root, 'foot.R': raw('rightFoot') || root,
  };

  const anim = new LocomotionAnimator({ hero, feel, vrm, gltf, holder, target, height, hipsHeight });
  await anim.init();
  return { root, bones, height, hipHeight: hipsHeight, vrm, animator: anim, isModel: true, swimDepth: opt(hero.model.swimDepth, height * 0.62) };
}

const LOOP_ROLES = ['idle', 'walk', 'run', 'sprint', 'fall', 'plummet', 'air', 'swimIdle', 'swim', 'swimSprint', 'glide', 'climbIdle', 'climb', 'climbSide', 'slide', 'helm'];
const ATTACK_ROLES = ['attack1', 'attack2', 'attack3'];
const EXTRA_SHOTS = ['landHard', 'mantle', 'leap', 'climbGrab', 'climbJump', 'stop', 'turnL', 'turnR'];
/** Whole-body reactions (SCHEMA §37): the game picks one with `react()`; the last frame holds until the next one or `react(null)`. */
const REACTIONS = ['hurt', 'hurtBack', 'knockdown', 'getup', 'death'];
const CLIMB_ROLES = ['climbIdle', 'climb', 'climbSide', 'climbGrab', 'climbJump', 'mantle'];
const SWIMS = ['swim', 'swimSprint'], GAITS = ['walk', 'run', 'sprint'], LOOPED = ['idle', 'fall', 'plummet', 'swimIdle', 'stance:guard'];
const ONESHOT = ['jump', 'land', 'dash', ...EXTRA_SHOTS, ...ATTACK_ROLES, ...REACTIONS];
const FOOTWORK = ['stop', 'turnL', 'turnR'];
const UPPER = new Set(['spine', 'chest', 'upperChest', 'neck', 'head', ...['left', 'right'].flatMap((s) => ['Shoulder', 'UpperArm', 'LowerArm', 'Hand'].map((b) => s + b))]);
const IDENT = new THREE.Quaternion();
const RIGHT_ARM = new Set(['rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand']);
const isShot = (r) => ONESHOT.includes(r) || r.startsWith('move:') || r.startsWith('idle:');

class LocomotionAnimator {
  constructor({ hero, feel, vrm, gltf, holder, target, height, hipsHeight }) {
    this.hero = hero; this.vrm = vrm; this.gltf = gltf; this.holder = holder; this.target = target;
    this.height = height; this.hipsHeight = hipsHeight;
    this.A = hero.animations || {};
    this.M = feel?.movement || {};
    this.AN = feel?.animation || {};
    this.sources = [];
    this.roles = {};      // role -> { action, src, stride, speed, duration }
    this.weights = {};    // role -> current weight
    this.phase = 0;
    this.swimPhase = 0;     // strokes keep their own cadence, apart from the running steps
    this.strokePulse = 0;
    this.airU = 0;
    this.onStroke = null;   // (hand 'L'|'R', world position)
    this.onStep = null;
    this.feet = ['L', 'R'].map((side) => ({ side, y: 0, top: 0, down: false }));
    this.time = 0;
    this.jumpT = 99; this.landT = 99; this.dashT = 99;
    this.reaction = null;    // { name, t }: hurt, knockdown, getup, death
    this.wasWishing = false; this.turnCool = 0;
    this.attackT = 99; this.attackRole = null;
    this.move = null;        // { name, t }: full-body sword clip, driven by the weapon
    this.shotT = Object.fromEntries(EXTRA_SHOTS.map((r) => [r, 99]));
    this.climbPhase = 0; this.sidePhase = 0;
    this.climbPace = 1;      // speed of the body at this moment of the climb cycle (mean 1), read by the controller
    this.idleTimer = 8;
    this.lean = 0;
    this.pitch = 0;
    this.headYaw = 0;
    this.blink = { next: 2.5, t: -1 };
    this.wind = new THREE.Vector3();
    this.springBase = null;
    // direct playback (GLB hero whose clips target its own skeleton)
    this.direct = !vrm;
  }

  async init() {
    const A = this.A;
    if (this.direct) {
      this.mixer = new THREE.AnimationMixer(this.gltf.scene);
    }
    for (const def of A.sources || []) {
      if (this.direct && (def.file === this.hero.model.file || def.rig === 'self')) { this.sources.push({ self: true, clips: this.gltf.animations }); continue; }
      const g = await loadModel(def.file);
      if (!g) { this.sources.push(null); continue; }
      if (this.direct) { this.sources.push({ self: true, clips: g.animations }); continue; }
      this.sources.push(new Source(def, g, this.vrm, this.holder));
    }
    const clips = A.clips || {};
    const mk = (spec) => {
      if (!spec) return null;
      const s = this.sources[spec.source ?? 0];
      if (!s) return null;
      let action;
      if (s.self) {
        const clip = THREE.AnimationClip.findByName(s.clips, spec.clip);
        if (!clip) { console.warn(`[design] clipe "${spec.clip}" não encontrado`); return null; }
        action = this.mixer.clipAction(clip);
      } else action = s.action(spec.clip);
      if (!action) return null;
      action.play();
      action.setEffectiveWeight(0);
      const full = action.getClip().duration || 1;
      // optional sub-range of the clip, in seconds
      const t0 = Array.isArray(spec.range) ? clamp(spec.range[0], 0, full) : 0;
      const t1 = Array.isArray(spec.range) ? clamp(spec.range[1], t0 + 0.01, full) : full;
      return {
        action, src: s, stride: typeof spec.stride === 'number' ? spec.stride : null, autoStride: typeof spec.stride !== 'number',
        speed: opt(spec.speed, 1), duration: t1 - t0, t0, phaseOffset: opt(spec.phaseOffset, 0),
        blendIn: spec.blendIn, blendOut: spec.blendOut, apex: opt(spec.apex, 0.5),
        cadence: Array.isArray(spec.cadence) ? spec.cadence : [0.2, 1], strokes: spec.strokes || null,
        contacts: spec.contacts || null, pace: paceCurve(spec.pace), push: spec.push || null, hold: !!spec.hold,
      };
    };
    this.mk = mk;
    for (const role of [...LOOP_ROLES, 'jump', 'land', 'dash', ...EXTRA_SHOTS, ...ATTACK_ROLES, ...REACTIONS]) this.roles[role] = mk(clips[role]);
    // idle gestures are ordinary one-shot roles named idle:<clip>
    this.variants = [];
    for (const v of clips.idleVariants || []) { const info = mk(v); if (info) { this.roles[`idle:${v.clip}`] = info; this.variants.push(`idle:${v.clip}`); } }
    for (const r of ['jump', 'land', 'dash', ...EXTRA_SHOTS, ...ATTACK_ROLES, ...REACTIONS, ...this.variants]) {
      const R = this.roles[r];
      if (R) { R.action.setLoop(THREE.LoopOnce, 1); R.action.clampWhenFinished = true; }
    }
    // fallbacks for missing roles
    const fb = { walk: 'run', sprint: 'run', fall: 'idle', swim: 'run', swimIdle: 'idle', run: 'idle', swimSprint: 'swim', glide: 'fall', climb: 'idle', climbSide: 'climb', climbIdle: 'idle', slide: 'fall', helm: 'idle' };
    for (const [r, alt] of Object.entries(fb)) if (!this.roles[r] && this.roles[alt]) this.roles[r] = { ...this.roles[alt], alias: true };
    for (const r of Object.keys(this.roles)) this.weights[r] = r === 'idle' ? 1 : 0;
    this.prepareRetarget();
    if (!this.direct) {
      this.climbLimbs = new ClimbLimbs(this.holder, this.target);
      this.life = new Life(this, this.AN, this.hero.model?.moods);
      this.inercia = new Inercia(Object.values(this.target), this.target.hips);
    }
    this.measureStrides();
    for (const info of Object.values(this.roles)) if (info && info.stride === null) info.stride = 2;
  }

  /**
   * stride "auto": distance covered per loop, measured from the clip itself. While a foot is planted it slides
   * backwards at the body speed (in-place clips), so speed = backward foot velocity during contact,
   * stride = speed × loop duration, scaled by the hips-height ratio between the target and the source rig.
   */
  measureStrides() {
    for (const role of ['walk', 'run', 'sprint']) {
      const info = this.roles[role];
      if (!info || info.alias || !info.autoStride || !info.src || info.src.self) continue;
      const src = info.src, feet = [src.bones.leftFoot, src.bones.rightFoot];
      if (!feet[0] || !feet[1]) continue;
      for (const other of Object.values(this.roles)) other?.action.setEffectiveWeight(0);
      info.action.setEffectiveWeight(1);
      const N = 48, dt = info.duration / N;
      const samples = feet.map(() => []);
      for (let k = 0; k <= N; k++) {
        info.action.time = info.t0 + k * dt;
        src.mixer.update(0);
        src.root.updateMatrixWorld(true);
        feet.forEach((f, i) => { const p = f.getWorldPosition(new THREE.Vector3()).applyQuaternion(src.align); samples[i].push([p.y, p.z]); });
      }
      info.action.setEffectiveWeight(0);
      const vels = [];
      for (const sm of samples) {
        const ys = sm.map((q) => q[0]);
        const lo = Math.min(...ys), hi = Math.max(...ys);
        for (let k = 0; k < N; k++) {
          if (sm[k][0] > lo + (hi - lo) * 0.2 || sm[k + 1][0] > lo + (hi - lo) * 0.2) continue;
          const v = -(sm[k + 1][1] - sm[k][1]) / dt;
          if (v > 0) vels.push(v);
        }
      }
      if (vels.length < 3) continue;
      vels.sort((a, b) => a - b);
      const v = vels[Math.floor(vels.length / 2)];
      const stride = v * info.duration * (src.hipsRatio || 1);
      if (Number.isFinite(stride) && stride > 0.2 && stride < 20) {
        info.stride = stride;
        console.log(`[anim] passada medida (${role}): ${stride.toFixed(2)} m`);
      }
    }
  }

  prepareRetarget() {
    if (this.direct) return;
    const hasT = (h) => !!this.target[h];
    // target rest: normalized rig has identity world rotation; measure directions/positions in holder space
    this.tgtRestDir = {};
    this.tgtRestLocalPos = {};
    this.tgtRestWorld = {};
    this.holder.updateMatrixWorld(true);
    const holderInvQ = this.holder.getWorldQuaternion(new THREE.Quaternion()).invert();
    const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion()).premultiply(holderInvQ);
    const wp = (h) => this.holder.worldToLocal(this.target[h].getWorldPosition(new THREE.Vector3()));
    for (const [h, childSpec] of HUMANOID) {
      if (!hasT(h)) continue;
      this.tgtRestLocalPos[h] = this.target[h].position.clone();
      this.tgtRestWorld[h] = wq(this.target[h]);
      const c = firstOf(childSpec, hasT);
      if (c) this.tgtRestDir[h] = wp(c).sub(wp(h)).normalize();
    }
    if (hasT('hips')) this.tgtHipsParentQ = wq(this.target.hips.parent);
    this.tgtHipsH = hasT('hips') ? wp('hips').y - Math.min(...['leftFoot', 'rightFoot'].filter(hasT).map((f) => wp(f).y), wp('hips').y - 0.01) : 1;
    for (const s of this.sources) {
      if (!s || s.self) continue;
      s.corr = {};
      for (const [h] of HUMANOID) {
        if (!s.restDir[h] || !this.tgtRestDir[h]) { s.corr[h] = new THREE.Quaternion(); continue; }
        // world-frame swing that takes the target rest direction onto the source rest direction
        s.corr[h] = new THREE.Quaternion().setFromUnitVectors(this.tgtRestDir[h], s.restDir[h]);
      }
      s.hipsRatio = this.tgtHipsH / s.hipsHeight;
    }
  }

  /** Armed stances (weapon.json `stance`, SCHEMA §46): `guard` replaces the idle; `carry` poses only the sword arm on the move. */
  addStance(S) {
    this.stance = null;
    const g = S && this.mk({ source: S.source, clip: S.guard });
    if (!g) return false;
    this.tab = null;
    this.roles['stance:guard'] = g; this.weights['stance:guard'] = 0;
    this.stance = { guard: 'stance:guard', carry: null, w: 0 };
    const src = this.sources[S.source], clip = src?.clips.find((c) => c.name === S.carry);
    if (clip) { // its own skeleton: it is laid over whatever the legs are doing
      const own = new Source(src.def, { scene: src.scene.clone(true), animations: src.clips }, this.vrm, this.holder);
      own.corr = src.corr;
      const action = own.action(S.carry); action.play(); action.timeScale = 0;
      this.stance.carry = { src: own, action, duration: action.getClip().duration, offset: opt(S.phase, 0) };
    }
    return true;
  }

  /** Full-body clips of sword moves (weapon.json `clip`). Returns the names that loaded. */
  addMoveClips(moves) {
    const done = new Set();
    for (const [name, m] of Object.entries(moves)) {
      const info = m.clip && this.mk({ speed: 1, ...m.clip });
      if (!info) continue;
      info.action.setLoop(THREE.LoopOnce, 1); info.action.clampWhenFinished = true;
      this.tab = null;
      this.roles[`move:${name}`] = info;
      this.weights[`move:${name}`] = 0;
      done.add(name);
    }
    return done;
  }
  /** Plays a reaction over everything else (null = back to normal). Returns its length in seconds, 0 when the clip is missing. */
  react(name, speed = 1) {
    if (!name || !this.roles[name]) { this.reaction = null; return 0; }
    this.reaction = { name, t: 0, speed };
    this.start(name);
    this.roles[name].action.timeScale = this.roles[name].speed * speed;
    return this.seconds(name) / speed;
  }
  /** Seconds a role takes to play (0 when the clip does not exist). */
  seconds(role) { const R = this.roles[role]; return R && !R.alias ? R.duration / R.speed : 0; }
  shot(role) { if (this.roles[role]) { this.shotT[role] = 0; this.start(role); } }

  start(role) {
    const R = this.roles[role];
    if (!R) return;
    R.action.reset().play();
    R.action.time = R.t0;
  }
  /** Sword swing `i` (0..2) of the combo; optional clips attack1..attack3 (SCHEMA §24). */
  attack(i) {
    const role = this.roles[ATTACK_ROLES[i]] ? ATTACK_ROLES[i] : ATTACK_ROLES[0];
    if (this.roles[role]) { this.attackRole = role; this.attackT = 0; this.start(role); }
  }
  land(impact, hard = false) {
    if (this.move) return; // the strike already lands by itself
    if (hard && this.roles.landHard) { this.shot('landHard'); this.landT = 99; return; }
    if (this.roles.land) { this.landT = 0; this.landImpact = impact; this.start('land'); }
  }
  jump() { if (this.roles.jump) { this.jumpT = 0; this.start('jump'); } }
  dash() { if (this.roles.dash) { this.dashT = 0; this.start('dash'); } }

  /** Flat lists of what update() walks every frame; built again only when clips are added. */
  table() {
    if (this.tab) return this.tab;
    const R = this.roles, actions = [], infos = [];
    for (const r of Object.keys(R)) {
      if (!R[r]) continue;
      let a = actions.find((x) => x.action === R[r].action);
      if (!a) actions.push(a = { action: R[r].action, src: R[r].src, w: 0 });
      infos.push({ r, a });
    }
    return (this.tab = { names: Object.keys(R), infos, actions, sources: [...new Set(this.sources.filter((x) => x && !x.self))],
      shots: ['jump', 'land', 'dash', ...EXTRA_SHOTS, ...ATTACK_ROLES, ...REACTIONS, ...this.variants].filter((r) => R[r]) });
  }

  /** Seconds a role lasts at its own speed, 0 without the clip. */
  len(r) { const x = this.roles[r]; return x ? x.duration / x.speed : 0; }

  targetWeights(s) {
    const T = (this.goal ||= {});
    for (const r of this.table().names) T[r] = 0;
    const R = this.roles;
    if (this.demo && R[this.demo]) { T[this.demo] = 1; return T; }
    if (this.reaction) { T[this.reaction.name] = 1; return T; }
    // `mask`: share of the legs that stays with the locomotion (drawing and sheathing on the move)
    const move = this.move && R[moveRole(this.move.name)] ? moveRole(this.move.name) : null;
    if (move && !(this.move.mask > 0.01)) { T[move] = 1; return T; }
    if (s.boating) { T.helm = 1; return T; }
    if (s.mantling && R.mantle) { T.mantle = 1; return T; }
    if (s.climbing) {
      if (R.climbGrab && this.shotT.climbGrab < this.len('climbGrab') * 0.9) { T.climbGrab = 1; return T; }
      if (R.climbJump && this.shotT.climbJump < this.len('climbJump') * 0.9) { T.climbJump = 1; return T; }
      const k = clamp(s.climbSpeed / Math.max(0.1, opt(this.M.climb?.speed, 1.8) * 0.4), 0, 1);
      const a = Math.abs(s.climbUp), b = Math.abs(s.climbSide), side = R.climbSide?.alias || a + b < 1e-3 ? 0 : b / (a + b);
      T.climb = k * (1 - side); T.climbSide = k * side; T.climbIdle = 1 - k; return T;
    }
    if (s.sliding) { T.slide = 1; return T; }
    if (s.gliding) { T.glide = 1; return T; }
    if (R.leap && !s.grounded && !s.swimming && this.shotT.leap < this.len('leap') * 0.9) { T.leap = 1; return T; }
    if (s.swimming) {
      const k = clamp(s.speed / Math.max(0.3, opt(this.M.swimSpeed, 2.5) * 0.6), 0, 1);
      this.swimFast = damp(this.swimFast || 0, s.swimSprinting ? 1 : 0, 4, this.dt);
      const q = R.swimSprint && !R.swimSprint.alias ? this.swimFast : 0;
      T.swim = k * (1 - q); T.swimSprint = k * q; T.swimIdle = 1 - k;
    } else if (s.dashing && R.dash && this.dashT < this.len('dash')) {
      T.dash = 1;
    } else if (!s.grounded) {
      // a long drop leaves the jump clip and spreads the body against the wind
      const k = R.plummet ? clamp((-s.vy - 11) / 4, 0, 1) : 0;
      if (k > 0) T.plummet = k;
      if (R.air) T.air = 1 - k;
      else if (R.jump && this.jumpT < this.len('jump') * 0.9 && s.vy > -2) T.jump = 1;
      else T.fall = 1;
    } else {
      const walk = opt(this.M.walkSpeed, 2), run = opt(this.M.runSpeed, 5), sprint = opt(this.M.sprintSpeed, 8);
      const v = s.speed;
      let shot; for (const r of FOOTWORK) if (!shot && R[r] && this.shotT[r] < this.len(r) * 0.92) shot = r;
      if (shot && (shot !== 'stop' || !s.wishing)) { T[shot] = 1; return T; }
      if (R.landHard && this.shotT.landHard < this.len('landHard') * (v < 1.5 ? 0.92 : 0.3)) { T.landHard = 1; return T; }
      if (v < 0.1) T.idle = 1;
      else if (v < walk) { const k = v / walk; T.idle = 1 - k; T.walk = k; }
      else if (v < run) { const k = (v - walk) / (run - walk); T.walk = 1 - k; T.run = k; }
      else { const k = clamp((v - run) / Math.max(0.1, sprint - run), 0, 1); T.run = 1 - k; T.sprint = k; }
      if (R.land && this.landT < this.len('land') * 0.85) {
        const w = v < 1 ? 1 : 0.35 * (this.landImpact || 0.5);
        for (const r in T) T[r] *= 1 - w;
        T.land = w;
      }
    }
    const swing = this.attackRole && R[this.attackRole];
    if (swing && !s.swimming && !s.dashing && this.attackT < this.len(this.attackRole) * 0.85) {
      for (const r in T) T[r] = 0;
      T[this.attackRole] = 1;
    }
    if (move) { const k = this.move.mask; for (const r in T) T[r] *= k; T[move] = 1 - k; }
    else if (this.armed && this.stance) { T[this.stance.guard] = T.idle; T.idle = 0; }
    return T;
  }

  /** What is leading the pose. When it changes, the new clip starts at once and the inertia absorbs the difference. */
  lead(s) {
    if (this.demo) return moveRole(this.demo, 'demo:');
    if (this.reaction) return this.reaction.name;
    if (this.move) return moveRole(this.move.name);
    if (s.boating) return 'helm';
    if (s.mantling) return 'mantle';
    if (s.climbing) return 'climb';
    if (s.sliding) return 'slide';
    if (s.gliding) return 'glide';
    if (s.swimming) return 'swim';
    if (s.dashing) return 'dash';
    if (!s.grounded) return 'air';
    for (const r of FOOTWORK) if (this.roles[r] && this.shotT[r] < this.seconds(r) * 0.92 && (r !== 'stop' || !s.wishing)) return r;
    if (this.roles.landHard && this.shotT.landHard < this.seconds('landHard') * (s.speed < 1.5 ? 0.92 : 0.3)) return 'landHard';
    if (this.roles.land && s.speed < 1 && this.landT < this.seconds('land') * 0.85) return 'land';
    return this.armed ? 'armed' : 'ground';
  }
  change(s) {
    const now = this.lead(s), was = this.leading;
    if (now === was) return false;
    this.leading = now;
    if (!was || !this.inercia) return false;
    const I = this.A.inertia || {}, key = (k) => k.replace(/^(move|demo):.*/, '$1');
    this.inercia.pede(I[`${was}>${now}`] ?? I[`${key(was)}>${key(now)}`] ?? I[now] ?? I[key(now)] ?? I[`${key(was)}>`] ?? opt(I.default, 0.2));
    return true;
  }

  update(dt, s) {
    this.dt = dt;
    this.time += dt;
    this.jumpT += dt; this.landT += dt; this.dashT += dt; this.attackT += dt;
    if (this.reaction && (this.reaction.t += dt * this.reaction.speed) >= this.seconds(this.reaction.name) && !this.roles[this.reaction.name].hold) this.reaction = null;
    for (const r of EXTRA_SHOTS) this.shotT[r] += dt;
    if (s.mantled) this.shot('mantle');
    if (s.grabbed) { this.shot('climbGrab'); this.climbPhase = 0; this.sidePhase = 0; }
    if (s.climbJumped) { this.shot('climbJump'); this.climbPhase = 0; }
    if (s.leapt) this.shot('leap');
    if (s.jumped) this.jump();
    if (s.dashStarted) this.dash();
    this.footwork(dt, s);
    const T = this.targetWeights(s), cut = this.change(s); // cut: weights jump, inertia hides it

    // idle variants
    if (T.idle > 0.95 && this.variants.length) {
      this.idleTimer -= dt;
      if (this.idleTimer <= 0 && !this.curVariant) {
        // never the same gesture twice in a row
        const pool = this.variants.filter((v) => v !== this.lastVariant);
        this.curVariant = this.lastVariant = pool[Math.floor(Math.random() * pool.length)] || this.variants[0];
        this.varT = 0;
        this.start(this.curVariant);
      }
    } else this.idleTimer = 8 + Math.random() * 7;
    if (this.curVariant) {
      this.varT += dt;
      if (T.idle > 0.9 && this.varT < this.seconds(this.curVariant) - 0.25) { T[this.curVariant] = T.idle; T.idle = 0; }
      else { this.curVariant = null; this.idleTimer = 10 + Math.random() * 8; }
    }

    // crossfade weights (one-shots may define their own blendIn / blendOut)
    const rate = 1 / Math.max(0.05, opt(this.A.crossfade, 0.18)) * 2.2;
    let sum = 0;
    for (const r of this.table().names) {
      const info = this.roles[r];
      const cur = this.weights[r] || 0;
      const shot = isShot(r);
      const t = cur < T[r] ? info?.blendIn ?? (shot ? 0.07 : null) : info?.blendOut ?? (shot ? 0.15 : null);
      const rr = t !== null && t !== undefined ? 2.2 / Math.max(0.02, t) : rate;
      this.weights[r] = cut || (this.move && !this.move.mask) ? T[r] : damp(cur, T[r], rr, dt);
      sum += this.weights[r];
    }
    // shared locomotion phase: distance / blended stride
    const R = this.roles;
    let stride = 0, sw = 0;
    for (const r of GAITS) if (R[r] && this.weights[r] > 0.001) { stride += R[r].stride * this.weights[r]; sw += this.weights[r]; }
    stride = sw > 0 ? stride / sw : 2;
    if (s.speed < 0.05) this.phase = opt(this.AN.startPhase, 0); // always leaves with the same foot, the one the idle pose has free
    this.phase = (this.phase + (s.speed * dt) / Math.max(0.3, stride)) % 1;
    this.advanceSwim(dt, s);
    // whole-jump clip: posed by the vertical speed, so rise, apex and fall always match the actual flight
    if (R.air) {
      const v0 = Math.sqrt(2 * opt(this.M.gravity, 24) * opt(this.M.jumpHeight, 1.3)), ax = R.air.apex;
      const u = s.vy > 0 ? ax * (1 - clamp(s.vy / v0, 0, 1)) : ax + (1 - ax) * clamp(-s.vy / (v0 * 1.25), 0, 1);
      if (s.jumped) this.airU = 0;
      else if (s.grounded) this.airU = Math.max(0, u * 0.6);
      else this.airU = damp(this.airU, u, 18, dt);
    }

    const climb = R.climb;
    if (s.climbing) this.advanceClimb(dt, s);
    // apply weights (aliases share an action: sum them)
    const tab = this.table();
    for (const a of tab.actions) a.w = 0;
    for (const x of tab.infos) x.a.w += (this.weights[x.r] || 0) / Math.max(sum, 1e-4);
    // Each file has its own mixer, and a mixer whose weights add up to less than 1 fills the rest with its bind pose
    // (arms flung out in a T). So weights are normalised inside the file, and `mix` blends the files in retarget().
    if (!this.direct) {
      for (const src of this.sources) if (src) src.mix = 0;
      for (const a of tab.actions) a.src.mix += a.w;
      for (const a of tab.actions) a.action.setEffectiveWeight(a.src.mix > 1e-4 ? a.w / a.src.mix : 0);
    } else for (const a of tab.actions) a.action.setEffectiveWeight(a.w);
    for (const r of SWIMS) {
      const info = R[r];
      if (!info || (r === 'swimSprint' && info.alias)) continue;
      info.action.timeScale = 0;
      info.action.time = info.t0 + ((this.swimPhase + info.phaseOffset) % 1) * info.duration;
    }
    if (R.slide && !R.slide.alias) R.slide.action.timeScale = R.slide.speed;
    if (R.air) { R.air.action.timeScale = 0; R.air.action.time = R.air.t0 + Math.min(0.9999, this.airU) * R.air.duration; }
    for (const r of GAITS) {
      const info = R[r];
      if (!info) continue;
      info.action.timeScale = 0;
      info.action.time = info.t0 + ((this.phase + info.phaseOffset) % 1) * info.duration;
    }
    for (const r of LOOPED) if (R[r]) R[r].action.timeScale = R[r].speed;
    if (climb && !climb.alias) { climb.action.timeScale = 0; climb.action.time = climb.t0 + this.climbPhase * climb.duration; }
    if (R.climbSide && !R.climbSide.alias) { R.climbSide.action.timeScale = 0; R.climbSide.action.time = R.climbSide.t0 + this.sidePhase * R.climbSide.duration; }
    if (this.move) {
      const info = R[moveRole(this.move.name)];
      if (info) { info.action.timeScale = 0; info.action.time = info.t0 + (this.move.loop ? (this.move.t * info.speed) % info.duration : Math.min(info.duration * 0.999, this.move.t * info.speed)); }
    }
    for (const r of tab.shots) {
      const info = R[r];
      info.action.timeScale = info.speed * (this.reaction?.name === r ? this.reaction.speed : 1);
      // clip sub-range: hold the last frame of the range
      if (info.action.time > info.t0 + info.duration) { info.action.time = info.t0 + info.duration; info.action.timeScale = 0; }
    }

    // vitrine (?demo): o clipe escolhido roda sozinho, em repetição
    const dm = this.demo && R[this.demo];
    if (dm) {
      const loop = !isShot(this.demo);
      dm.action.timeScale = 0;
      dm.action.time = dm.t0 + (loop ? (this.demoT * dm.speed) % dm.duration : Math.min(dm.duration * 0.999, (this.demoT * dm.speed) % (dm.duration + 0.6)));
    }
    if (this.direct) this.mixer.update(dt);
    else {
      for (const src of tab.sources) { src.mixer.update(dt); src.root.updateMatrixWorld(true); }
      this.guarding = (this.weights['stance:guard'] || 0) / Math.max(sum, 1e-4);
      const C = this.stance?.carry;
      if (C) {
        const on = this.armed && !this.move && !this.reaction && !s.swimming && !s.climbing && !s.gliding && !s.boating && !this.demo;
        this.stance.w = on ? 1 - this.guarding : 0;
        if (this.stance.w > 1e-3) { C.action.time = ((this.phase + C.offset) % 1) * C.duration * 0.9999; C.src.mixer.update(0); C.src.root.updateMatrixWorld(true); }
      }
      this.retarget();
    }

    if (!this.direct) this.proceduralPose(dt, s);

    // procedural layer: bank into turns, pitch with sprint speed / acceleration / dash, head follows the camera
    const AN = this.AN;
    this.lean = damp(this.lean, clamp(-s.turnRate * deg(opt(AN.leanTurn, 10)) * 0.2 * clamp(s.speed / 5, 0, 1.2), -0.35, 0.35), 8, dt);
    const run = opt(this.M.runSpeed, 5), sprint = opt(this.M.sprintSpeed, 8);
    let pitchT = 0;
    if (s.grounded && !s.swimming) {
      pitchT += deg(opt(AN.leanForward, 0)) * clamp((s.speed - run) / Math.max(0.1, sprint - run), 0, 1);
      pitchT += deg(opt(AN.leanAccel, 0)) * clamp(s.accel || 0, -12, 12);
    }
    if (s.dashing) pitchT += deg(opt(AN.leanDash, 0)) * Math.sqrt(Math.sin(Math.PI * clamp(s.dashProgress ?? 0.5, 0, 1)));
    this.pitch = damp(this.pitch, clamp(pitchT, -0.5, 0.6), s.dashing ? 16 : 7, dt);
    const spine = this.target.spine || this.target.hips;
    const chest = this.target.chest || null;
    if (spine && !this.direct && !this.move && !s.climbing) {
      spine.quaternion.multiply(_q.setFromAxisAngle(_v.set(0, 0, 1), this.lean));
      spine.quaternion.multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), this.pitch * (chest ? 0.6 : 1)));
      if (chest) chest.quaternion.multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), this.pitch * 0.4));
    } else if (spine) { spine.rotateZ(this.lean); spine.rotateX(this.pitch); }
    const look = opt(AN.headLook, 0);
    let yawT = 0;
    if (look > 0 && s.camYaw !== undefined && !s.swimming) {
      let d = s.camYaw - s.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const fade = 1 - clamp((Math.abs(d) - deg(110)) / deg(30), 0, 1); // looking at the hero's face: relax
      yawT = clamp(d, -deg(opt(AN.headLookMax, 55)), deg(opt(AN.headLookMax, 55))) * look * fade * (1 - clamp(s.speed / run, 0, 1) * 0.6);
    }
    this.headYaw = damp(this.headYaw, yawT, 5, dt);
    const neck = this.target.neck, head = this.target.head;
    if (!this.direct && Math.abs(this.headYaw) > 1e-4) {
      if (neck) neck.quaternion.premultiply(_q.setFromAxisAngle(_v.set(0, 1, 0), this.headYaw * 0.4));
      if (head) head.quaternion.premultiply(_q.setFromAxisAngle(_v.set(0, 1, 0), this.headYaw * (neck ? 0.6 : 1)));
    }

    this.climbLimbs?.apply(dt, this.climbClip(s), s.climbHold);
    // breathing, sway and feet on the ground first: the sword is placed on the final hands, or it drifts off the palms
    this.life?.update(dt, s, this.inercia);
    this.overlay?.(dt, s); // the sword rides the final hands
    this.updateBlink(dt);
    if (this.vrm) {
      this.applyWind(s.wind);
      this.vrm.update(dt);
    }
    this.stepContacts(s, sw);
  }

  /** Braking and turning back while running: the controller already changes the velocity, these clips give it weight. */
  footwork(dt, s) {
    this.turnCool -= dt;
    const free = s.grounded && !s.swimming && !s.dashing && !s.sliding && !s.climbing && !s.boating && !s.busy && !this.move && !this.reaction;
    const run = opt(this.M.runSpeed, 5);
    if (free && s.wishing && s.speed > run * 0.6 && Math.abs(s.wishTurn || 0) > deg(125) && this.turnCool <= 0) {
      this.shot(s.wishTurn > 0 ? 'turnL' : 'turnR'); this.turnCool = 0.7; this.phase = 0;
    } else if (free && this.wasWishing && !s.wishing && s.speed > run * 0.75) this.shot('stop');
    if (!free) { this.shotT.stop = 99; this.shotT.turnL = 99; this.shotT.turnR = 99; }
    this.wasWishing = !!s.wishing;
  }

  /** Climb cycles follow the distance on the wall: down and left play them backwards. */
  advanceClimb(dt, s) {
    const { climb, climbSide } = this.roles;
    const onlyUp = !climbSide || climbSide.alias;
    let pace = 1;
    if (climb && !climb.alias) {
      // without a sideways clip, moving sideways still works the climbing one
      const v = s.climbUp + (onlyUp ? Math.abs(s.climbSide) * (s.climbUp < 0 ? -1 : 1) : 0);
      this.climbPhase = wrap(this.climbPhase + (v * dt) / Math.max(0.3, climb.stride || 1.2));
      pace = climb.pace(this.climbPhase);
    }
    if (!onlyUp) {
      this.sidePhase = wrap(this.sidePhase + (s.climbSide * dt) / Math.max(0.2, climbSide.stride || 0.8));
      const a = Math.abs(s.climbUp), b = Math.abs(s.climbSide);
      if (a + b > 1e-3) pace = (pace * a + climbSide.pace(this.sidePhase) * b) / (a + b);
    }
    this.climbPace = pace;
  }

  /** The climbing clip that leads the pose now: { role, phase, contacts }, or null. */
  climbClip(s) {
    if (!s.climbing) return null;
    let role = null;
    for (const r of CLIMB_ROLES) if (this.roles[r] && !this.roles[r].alias && (!role || this.weights[r] > this.weights[role])) role = r;
    if (!role) return null;
    const R = this.roles[role];
    return { role, contacts: R.contacts, phase: clamp((R.action.time - R.t0) / R.duration, 0, 1) };
  }

  /** Steps fire when a foot really reaches the ground: it came down from a swing, stopped descending and is the
   *  lower of the two (the swinging foot dips as well). */
  stepContacts(s, w) {
    const walking = s.grounded && !s.swimming && w > 0.3 && s.speed > 0.3;
    const [fl, fr] = this.feet;
    for (const f of this.feet) {
      const other = f === fl ? fr : fl;
      const name = f.side === 'L' ? 'leftFoot' : 'rightFoot';
      const node = this.vrm ? this.vrm.humanoid.getRawBoneNode(name) : this.target[name];
      if (!node) continue;
      const y = node.getWorldPosition(_v).y - this.holder.getWorldPosition(_v2).y;
      if (y > f.y) {
        if (f.down && f.top - f.y > 0.06) { f.top = y; if (walking && f.y < other.y && this.onStep) this.onStep(f.side); }
        f.down = false;
        f.top = Math.max(f.top, y);
      } else if (y < f.y) { if (!f.down) f.top = f.y; f.down = true; }
      f.y = y;
    }
  }

  /** Stroke phase (cadence limited), hand entries and the push of each pull. */
  advanceSwim(dt, s) {
    const R = this.roles, w = (this.weights.swim || 0) + (this.weights.swimSprint || 0);
    if (w < 0.01 || !R.swim) { this.strokePulse = 0; return; }
    const info = (this.weights.swimSprint || 0) > (this.weights.swim || 0) && !R.swimSprint.alias ? R.swimSprint : R.swim;
    const stride = Math.max(0.3, info.stride || 2);
    const rate = clamp(s.speed / stride, info.cadence[0], info.cadence[1]) * (s.speed > 0.15 ? 1 : 0.3);
    const prev = this.swimPhase;
    this.swimPhase = (prev + rate * dt) % 1;
    if (!s.swimming) return;
    const list = info.strokes || SWIM_STROKES;
    let pull = 0;
    for (const st of list) {
      const p = (((st.phase - info.phaseOffset) % 1) + 1) % 1;
      // strongest push about a quarter cycle after the hand enters
      const since = (((this.swimPhase - p) % 1) + 1) % 1;
      pull = Math.max(pull, Math.exp(-(((since - 0.22) / 0.13) ** 2)));
      const crossed = prev <= this.swimPhase ? prev < p && p <= this.swimPhase : p > prev || p <= this.swimPhase;
      if (crossed && w > 0.5 && this.onStroke) {
        const hand = this.handNode(st.hand);
        this.onStroke(st.hand, hand ? hand.getWorldPosition(_v) : null);
      }
    }
    this.strokePulse = (pull * 2 - 0.8) * clamp(w, 0, 1);
  }

  handNode(side) {
    const h = side === 'L' ? 'leftHand' : 'rightHand';
    return (this.vrm ? this.vrm.humanoid.getRawBoneNode(h) : this.target[h]) || null;
  }

  /**
   * Procedural corrections on top of the retargeted clips (normalized VRM rig: character faces +Z, X is lateral;
   * rotX(+) bends a spine forward, rotX(-) swings a hanging limb forward):
   * - air: knees tuck towards the apex, legs reach down when falling fast, body leans with horizontal speed
   * - swimming: chest and head lift so the face stays out of the water
   * - running: shoulders counter-rotate against the hips, driven by where the feet actually are
   */
  proceduralPose(dt, s) {
    const T = this.target, AN = this.AN;
    const air = !s.grounded && !s.swimming;
    const run = opt(this.M.runSpeed, 5), sprint = opt(this.M.sprintSpeed, 8);
    const v0 = Math.sqrt(2 * opt(this.M.gravity, 24) * opt(this.M.jumpHeight, 1.3));
    // air: tuck peaks at the apex (|vy| small), reach when falling fast
    const apex = air ? 1 - clamp(Math.abs(s.vy) / (v0 * 0.85), 0, 1) : 0;
    const reach = air ? clamp((-s.vy - v0 * 0.6) / (v0 * 0.8), 0, 1) : 0;
    this.pTuck = damp(this.pTuck || 0, apex * apex * (3 - 2 * apex), 14, dt);
    this.pReach = damp(this.pReach || 0, reach, 10, dt);
    this.pAir = damp(this.pAir || 0, air ? 1 : 0, 12, dt);
    const tuck = this.pTuck * deg(opt(AN.jumpTuck, 30)), reachA = this.pReach * deg(12);
    const legs = [['leftUpperLeg', 'leftLowerLeg', 1], ['rightUpperLeg', 'rightLowerLeg', 0.7]];
    for (const [up, low, k] of legs) {
      if (T[up]) T[up].quaternion.premultiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -tuck * k + reachA * 0.4));
      if (T[low]) T[low].quaternion.premultiply(_q.setFromAxisAngle(_v.set(1, 0, 0), tuck * 1.6 * k - reachA * 0.5));
    }
    // running jump: carry the lean of the run into the air
    const airLean = this.pAir * deg(opt(AN.jumpLean, 8)) * clamp(s.speed / sprint, 0, 1.2);
    if (T.spine && airLean) T.spine.quaternion.premultiply(_q.setFromAxisAngle(_v.set(1, 0, 0), airLean));

    // swimming: lift chest + head
    this.pSwim = damp(this.pSwim || 0, s.swimming ? 1 : 0, 6, dt);
    if (this.pSwim > 0.001) {
      const lift = deg(opt(AN.swimHeadLift, 28)) * this.pSwim;
      // body roll of the crawl, led by the arm that is reaching
      const roll = deg(opt(AN.swimRoll, 0)) * this.pSwim * Math.sin(this.swimPhase * Math.PI * 2) * clamp(s.speed, 0, 1);
      if (roll && T.spine) T.spine.quaternion.premultiply(_q.setFromAxisAngle(_v.set(0, 1, 0), roll));
      // whole body slightly feet-down (head and shoulders ride above the surface)
      if (T.hips) T.hips.quaternion.premultiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -deg(opt(AN.swimBodyTilt, 12)) * this.pSwim));
      if (T.chest) T.chest.quaternion.premultiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -lift * 0.3));
      if (T.neck) T.neck.quaternion.premultiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -lift * 0.35));
      if (T.head) T.head.quaternion.premultiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -lift * 0.35));
    }

    // arms held clear of the outfit (hero.model.armOut)
    // sword, climb and glide clips already pose the arms: fades with them, a switch would make the arms jump
    let posed = 0, all = 0;
    for (const r in this.weights) { const w = this.weights[r]; all += w; if (r.startsWith('move:') || r === 'stance:guard' || r === 'glide' || CLIMB_ROLES.includes(r) || this.roles[r]?.src?.def?.posed) posed += w; }
    const out = deg(opt(this.hero.model?.armOut, 0)) * (1 - posed / Math.max(all, 1e-4));
    if (out > 1e-4) {
      T.leftUpperArm?.quaternion.premultiply(_q.setFromAxisAngle(_v.set(0, 0, 1), out));
      T.rightUpperArm?.quaternion.premultiply(_q.setFromAxisAngle(_v.set(0, 0, 1), -out));
    }

    // running: counter-twist from the feet (left foot ahead -> right shoulder ahead)
    const twist = deg(opt(AN.runTwist, 7));
    if (twist > 0 && s.grounded && !s.swimming && T.leftFoot && T.rightFoot && T.hips) {
      this.holder.updateMatrixWorld(true);
      const lz = this.holder.worldToLocal(T.leftFoot.getWorldPosition(_v)).z;
      const rz = this.holder.worldToLocal(T.rightFoot.getWorldPosition(_v2)).z;
      const k = clamp((lz - rz) / Math.max(0.2, this.height * 0.35), -1, 1) * clamp((s.speed - 1) / run, 0, 1.2);
      this.pTwist = damp(this.pTwist || 0, k, 18, dt);
      const ch = T.upperChest || T.chest;
      if (ch) ch.quaternion.premultiply(_q.setFromAxisAngle(_v.set(0, 1, 0), twist * this.pTwist));
      T.hips.quaternion.premultiply(_q.setFromAxisAngle(_v.set(0, 1, 0), -twist * 0.5 * this.pTwist));
    } else this.pTwist = damp(this.pTwist || 0, 0, 10, dt);
  }

  retarget() {
    const world = (this.wq ||= Object.fromEntries(HUMANOID.map(([h]) => [h, new THREE.Quaternion()])));
    const plan = (this.plan ||= this.makePlan()), list = this.sources, C = this.stance?.carry, cw = C ? this.stance.w : 0;
    const mask = this.move?.mask > 0.01 ? this.roles[moveRole(this.move.name)]?.src : null;
    for (const { h, node, parent, rest } of plan) {
      const parentW = parent ? world[parent] : h === 'hips' ? this.tgtHipsParentQ : IDENT, acc = world[h];
      let accW = 0;
      const upper = mask && UPPER.has(h);
      for (const src of list) {
        if (!src || src.self || !src.bones[h]) continue;
        const w = upper ? (src === mask ? 1 : 0) : src.mix || 0;
        if (w <= 1e-4) continue;
        const q = this.boneQuat(src, h, _q2);
        if (!accW) { acc.copy(q); accW = w; } else { accW += w; acc.slerp(q, w / accW); }
      }
      if (!accW) acc.copy(parentW).multiply(rest); // unmapped in every source: keep the rest pose relative to the parent
      if (cw > 1e-3 && RIGHT_ARM.has(h) && C.src.bones[h]) acc.slerp(this.boneQuat(C.src, h, _q2).premultiply(world.upperChest || world.chest), cw); // the arm goes with the chest
      node.quaternion.copy(parentW).invert().multiply(acc);
      if (h === 'hips') {
        // vertical hips motion only (in-place), scaled to the target size
        // sources with `rootXZ` also shift the weight sideways and forwards (their feet are planted around it)
        let dy = 0, dw = 0, dx = 0, dz = 0;
        for (const src of list) {
          if (!src || src.self || !src.bones.hips || !(src.mix > 1e-4)) continue;
          const p = src.bones.hips.getWorldPosition(_v2).applyQuaternion(src.align).sub(src.hipsRest).multiplyScalar(src.hipsRatio * src.mix);
          dy += p.y; dw += src.mix;
          if (src.def.rootXZ) { dx += p.x; dz += p.z; }
        }
        node.position.copy(this.tgtRestLocalPos.hips);
        if (dw > 0) { node.position.x += dx / dw; node.position.y += dy / dw; node.position.z += dz / dw; }
      }
    }
  }
  /** World rotation of a bone in the character frame: delta * swing * targetRest, delta = animated * rest^-1. */
  boneQuat(src, h, out) {
    return src.bones[h].getWorldQuaternion(out).premultiply(src.align).multiply(_q.copy(src.restWorld[h]).invert()).multiply(src.corr[h]).multiply(this.tgtRestWorld[h]);
  }
  makePlan() {
    const has = (h) => !!this.target[h];
    return HUMANOID.filter(([h]) => has(h)).map(([h]) => ({ h, node: this.target[h], parent: firstOf(PARENT[h], has), rest: this.restLocalQ(h) }));
  }

  restLocalQ(h) {
    // rest local rotation = parentRestWorld^-1 * restWorld
    const has = (x) => !!this.target[x];
    const parent = firstOf(PARENT[h], has);
    const pw = parent ? this.tgtRestWorld[parent] : (h === 'hips' ? this.tgtHipsParentQ : new THREE.Quaternion());
    return pw.clone().invert().multiply(this.tgtRestWorld[h]);
  }

  applyWind(wind) {
    const mgr = this.vrm.springBoneManager;
    if (!mgr || !wind) return;
    if (!this.springBase) {
      this.springBase = new Map();
      for (const j of mgr.joints) this.springBase.set(j, { dir: j.settings.gravityDir.clone(), power: j.settings.gravityPower, drag: j.settings.dragForce });
    }
    for (const j of mgr.joints) {
      const b = this.springBase.get(j);
      _v.copy(b.dir).multiplyScalar(Math.max(b.power, 0.05)).addScaledVector(wind, 0.06);
      const len = _v.length();
      j.settings.gravityPower = len;
      if (len > 1e-5) j.settings.gravityDir.copy(_v).divideScalar(len);
    }
  }

  updateBlink(dt) {
    const em = this.vrm?.expressionManager;
    if (!em) return;
    const B = this.blink;
    B.next -= dt;
    if (B.next <= 0 && B.t < 0) { B.t = 0; B.next = pick(this.hero.face?.blinkInterval || [2.5, 5.5]); }
    let v = 0;
    if (B.t >= 0) {
      B.t += dt;
      const d = opt(this.hero.face?.blinkDuration, 0.14);
      const x = B.t / d;
      v = x < 0.5 ? x * 2 : 2 - x * 2;
      if (x >= 1) { B.t = -1; v = 0; }
    }
    em.setValue('blink', clamp(Math.max(v, this.life?.face.closed || 0), 0, 1));
  }
}
