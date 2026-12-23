/**
 * Clips the old NPC library (povo.glb) never had: walk, run, hide, the guard's blow and three trades, on the same VRM skeleton.
 * Walk and run come from passos.glb (retargeted here); the others are posed below, in degrees. Writes design/assets/anims/povo-rotina.glb
 * and prints the ground speed of the steps (npcs.json → gait).
 *
 *   node scripts/povo-rotina.mjs
 */
import * as THREE from 'three';
import { readFileSync, writeFileSync } from 'node:fs';

const DIR = new URL('../design/assets/anims/', import.meta.url);
const V = (a) => new THREE.Vector3(...(a || [0, 0, 0])), Q = (a) => new THREE.Quaternion(...(a || [0, 0, 0, 1]));

function read(name) {
  const b = readFileSync(new URL(name, DIR)), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const nodes = J.nodes.map((d) => { const o = new THREE.Object3D(); o.name = d.name; o.position.copy(V(d.translation)); o.quaternion.copy(Q(d.rotation)); return o; });
  J.nodes.forEach((d, i) => (d.children || []).forEach((c) => nodes[i].add(nodes[c])));
  const root = new THREE.Object3D(); for (const i of J.scenes[0].nodes) root.add(nodes[i]);
  const arr = (i) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], n2 = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], o = (v.byteOffset || 0) + (a.byteOffset || 0); return Float32Array.from({ length: a.count * n2 }, (_, k) => bin.readFloatLE(o + k * 4)); };
  const clips = Object.fromEntries(J.animations.map((A) => [A.name, A.channels.filter((c) => c.target.path !== 'scale').map((c) => ({ node: nodes[c.target.node], path: c.target.path, t: arr(A.samplers[c.sampler].input), v: arr(A.samplers[c.sampler].output) }))]));
  return { J, root, nodes, clips, by: Object.fromEntries(nodes.map((o) => [o.name, o])) };
}
function pose(clip, time) {
  for (const { node, path, t, v } of clip) {
    let i = 1; while (i < t.length - 1 && t[i] < time) i++;
    const one = t.length === 1, k = one ? 0 : Math.min(1, Math.max(0, (time - t[i - 1]) / (t[i] - t[i - 1])));
    if (path === 'rotation') { const a = new THREE.Quaternion().fromArray(v, one ? 0 : (i - 1) * 4); if (!one) a.slerp(new THREE.Quaternion().fromArray(v, i * 4), k); node.quaternion.copy(a); }
    else { const a = new THREE.Vector3().fromArray(v, one ? 0 : (i - 1) * 3); if (!one) a.lerp(new THREE.Vector3().fromArray(v, i * 3), k); node.position.copy(a); }
  }
}
const lengthOf = (clip) => Math.max(...clip.map((c) => c.t[c.t.length - 1]));

const P = read('povo.glb'), W = read('passos.glb');
const HERO = JSON.parse(readFileSync(new URL('../../character/hero.json', DIR), 'utf8')), MAP = HERO.animations.sources.find((s) => s.file.endsWith('passos.glb')).boneMap;
const rest = Object.fromEntries(P.nodes.map((o) => [o.name, { p: o.position.clone(), q: o.quaternion.clone() }]));
const reset = () => { for (const o of P.nodes) { o.position.copy(rest[o.name].p); o.quaternion.copy(rest[o.name].q); } };
const FINGERS = P.nodes.filter((o) => /(Thumb|Index|Middle|Ring|Little)/.test(o.name)).map((o) => o.name);
const fingersOf = (clip) => { reset(); pose(P.clips[clip], 0); return Object.fromEntries(FINGERS.map((n) => [n, P.by[n].quaternion.clone()])); };
const OPEN = fingersOf('firme'), HOLD = fingersOf('horizonte_mao');

// ------------------------------------------------------------------ steps
const CHILD = { hips: 'spine', spine: 'chest', chest: 'upperChest', upperChest: 'neck', neck: 'head', leftShoulder: 'leftUpperArm', leftUpperArm: 'leftLowerArm', leftLowerArm: 'leftHand', rightShoulder: 'rightUpperArm', rightUpperArm: 'rightLowerArm', rightLowerArm: 'rightHand', leftUpperLeg: 'leftLowerLeg', leftLowerLeg: 'leftFoot', leftFoot: 'leftToes', rightUpperLeg: 'rightLowerLeg', rightLowerLeg: 'rightFoot', rightFoot: 'rightToes' };
reset(); P.root.updateMatrixWorld(true); W.root.updateMatrixWorld(true);
const src = Object.fromEntries(Object.entries(MAP).map(([a, h]) => [h, W.by[a]])), wp = (o) => o.getWorldPosition(new THREE.Vector3()), wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
const S = {}; for (const h of Object.keys(src)) { const c = CHILD[h]; S[h] = { inv: wq(src[h]).invert(), corr: c ? new THREE.Quaternion().setFromUnitVectors(wp(P.by[c]).sub(wp(P.by[h])).normalize(), wp(src[c]).sub(wp(src[h])).normalize()) : new THREE.Quaternion() }; }
const srcHips = wp(src.hips), ratio = (wp(P.by.hips).y - wp(P.by.leftFoot).y) / (srcHips.y - wp(src.leftFoot).y);

/** Thigh, shin and foot that put the ankle where the trot wants it (two-bone IK, knee forward). */
function legs(side, u, { step, plant, lift }) {
  const smooth = (x) => x * x * (3 - 2 * x), stance = u < plant, w = stance ? u / plant : (u - plant) / (1 - plant);
  const z = stance ? step * (0.5 - w) : step * (smooth(w) - 0.5), roll = stance ? Math.max(0, w - 0.55) / 0.45 : 1 - smooth(Math.min(1, w * 1.25)); // heel up at the end of the step
  const y = ANKLE + (stance ? 0.06 * roll * roll : 0.06 * roll + lift * Math.sin(Math.PI * Math.min(1, w * 1.08)) * (1 - 0.35 * w)), pitch = stance ? 0.6 * roll * roll : 0.6 * roll + 0.5 * Math.sin(Math.PI * w) * (1 - w) - 0.25 * smooth(w) * (1 - smooth(Math.max(0, w * 6 - 5)));
  const up = P.by[`${side}UpperLeg`], lo = P.by[`${side}LowerLeg`], ft = P.by[`${side}Foot`], hq = P.by.hips.quaternion.clone();
  const from = up.position.clone().applyQuaternion(hq).add(P.by.hips.position), to = new THREE.Vector3((side === 'left' ? 1 : -1) * 0.075, y, z), D = to.clone().sub(from);
  const a = lo.position.length(), b = ft.position.length(), d = Math.min(D.length(), (a + b) * 0.998), hip = Math.acos((a * a + d * d - b * b) / (2 * a * d)); D.normalize();
  const x = new THREE.Vector3(1, 0, 0), knee = D.clone().applyAxisAngle(x, -hip).multiplyScalar(a).add(from), end = from.clone().addScaledVector(D, d);
  const Qu = new THREE.Quaternion().setFromUnitVectors(lo.position.clone().normalize(), knee.clone().sub(from).normalize()), Ql = new THREE.Quaternion().setFromUnitVectors(ft.position.clone().normalize(), end.sub(knee).normalize()), Qf = new THREE.Quaternion().setFromAxisAngle(x, pitch);
  return { [`${side}UpperLeg`]: hq.invert().multiply(Qu), [`${side}LowerLeg`]: Qu.clone().invert().multiply(Ql), [`${side}Foot`]: Ql.clone().invert().multiply(Qf) };
}
const ANKLE = wp(P.by.leftFoot).y, TOE = wp(P.by.leftToes).y;
/** One loop of passos.glb on the NPC skeleton. `trot` = { step, plant, lift } replaces the legs by exact ones: each foot is still on the ground for `plant` of the loop and covers `step` metres. */
function steps(clip, { armOut = 6, trot = null, seconds = 0 } = {}) {
  const T = seconds || lengthOf(W.clips[clip]), N = Math.round(T * 30), keys = { time: [], hips: [], rot: {} }, feet = { leftFoot: [], rightFoot: [] };
  for (let k = 0; k <= N; k++) {
    pose(W.clips[clip], (k / N) * lengthOf(W.clips[clip]));
    W.root.updateMatrixWorld(true); reset();
    const world = {};
    for (const o of P.nodes) { // parents come first in the file
      const h = o.name; if (!S[h]) continue;
      const q = wq(src[h]).multiply(S[h].inv).multiply(S[h].corr), side = h === 'leftUpperArm' ? 1 : h === 'rightUpperArm' ? -1 : 0;
      if (side) q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (side * armOut * Math.PI) / 180));
      world[h] = q; const up = world[o.parent?.name];
      o.quaternion.copy(up ? up.clone().invert().multiply(q) : q);
      (keys.rot[h] ||= []).push(...o.quaternion.toArray());
    }
    const d = wp(src.hips).sub(srcHips).multiplyScalar(ratio);
    P.by.hips.position.copy(rest.hips.p).add(new THREE.Vector3(d.x, trot ? -0.075 + 0.028 * Math.cos((k / N) * Math.PI * 4 + 0.9) : d.y + 0.02, 0));
    if (trot) for (const [side, half] of [['left', 0], ['right', 0.5]]) { const L = legs(side, (k / N + half) % 1, trot); for (const [b, q] of Object.entries(L)) { P.by[b].quaternion.copy(q); keys.rot[b].splice(-4, 4, ...q.toArray()); } }
    keys.time.push((k / N) * T); keys.hips.push(...P.by.hips.position.toArray());
    P.root.updateMatrixWorld(true);
    for (const f of ['leftFoot', 'rightFoot']) { const a = wp(P.by[f]), b = wp(P.by[f.replace('Foot', 'Toes')]); feet[f].push([a.y - ANKLE, a.z, b.y - TOE, b.z]); }
  }
  const v = [], floor = Math.min(...Object.values(feet).flat().map((q) => Math.min(q[0], q[2]))); // speed of the ground under whatever is planted, heel or toes
  for (const s of Object.values(feet)) for (let k = 0; k < N; k++) { const j = s[k][0] < s[k][2] ? 0 : 2; if (s[k][j] < floor + 0.05 && s[k + 1][j] < floor + 0.05) v.push(((s[k][j + 1] - s[k + 1][j + 1]) / T) * N); }
  v.sort((a, b) => a - b);
  return { ...keys, speed: trot ? trot.step / (trot.plant * T) : v[v.length >> 1] };
}

// ------------------------------------------------------------------ posed clips
/** frames: [seconds, { bone: [x, y, z] in degrees, hips: [.., .., .., dx, dy, dz in m] }]; smooth between frames. */
function posed(frames, hand = OPEN) {
  const T = frames[frames.length - 1][0], N = Math.round(T * 30), keys = { time: [], hips: [], rot: {} }, names = new Set(frames.flatMap(([, f]) => Object.keys(f)));
  const e = (f, b) => f[b] || [0, 0, 0, 0, 0, 0];
  for (let k = 0; k <= N; k++) {
    const t = (k / N) * T; let i = 1; while (i < frames.length - 1 && frames[i][0] < t) i++;
    const [ta, A] = frames[i - 1], [tb, B] = frames[i], u = THREE.MathUtils.smoothstep(t, ta, tb);
    keys.time.push(t);
    for (const b of names) { const a = e(A, b), c = e(B, b), r = [0, 1, 2].map((j) => ((a[j] + (c[j] - a[j]) * u) * Math.PI) / 180); (keys.rot[b] ||= []).push(...new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')).toArray()); }
    const a = e(A, 'hips'), c = e(B, 'hips'), at = [3, 4, 5].map((j, n) => rest.hips.p.getComponent(n) + (a[j] || 0) + ((c[j] || 0) - (a[j] || 0)) * u);
    reset(); P.by.hips.position.set(...at); for (const b of names) P.by[b].quaternion.fromArray(keys.rot[b], k * 4);
    P.root.updateMatrixWorld(true); at[1] -= Math.min(...['left', 'right'].flatMap((f) => [wp(P.by[`${f}Foot`]).y - ANKLE, wp(P.by[`${f}Toes`]).y - TOE])); // the lower foot stands on the ground
    keys.hips.push(...at);
  }
  keys.hand = hand; return keys;
}
// arms hang along the body at z = -+72 from the T pose; bending the elbow forward is a turn about y
const LEGS = (k) => ({ leftUpperLeg: [-k, 8, 0], rightUpperLeg: [-k * 0.86, -8, 0], leftLowerLeg: [k * 1.75, 0, 0], rightLowerLeg: [k * 1.62, 0, 0], leftFoot: [-k * 0.75, 0, 0], rightFoot: [-k * 0.76, 0, 0] });
const arms = (lz, lx, ly, le, rz = lz, rx = lx, ry = ly, re = le) => ({ leftUpperArm: [lx, -ly, -lz], leftLowerArm: [0, -le, 0], rightUpperArm: [rx, ry, rz], rightLowerArm: [0, re, 0] });
const stand = { ...arms(70, 6, 6, 16), hips: [0, 0, 0, 0, 0, 0] };
const crouch = (o = 0) => ({ hips: [16 + o, 0, 0, 0, -0.27 - o * 0.002, -0.06], ...LEGS(52 + o), spine: [14, 0, 0], chest: [12, 0, 0], neck: [12, 0, o], head: [10 + o, 0, 0], ...arms(20, 30, 74, 128) });
const HIDE = [[0, crouch(0)], [0.5, crouch(2)], [1.1, crouch(0)], [1.7, crouch(3)], [2.4, crouch(0)]];
const spear = (hx, twist, rx, ry, re, lean) => ({ hips: [0, twist * 0.4, 0, 0, -0.05 - lean * 0.002, lean * 0.006], spine: [lean * 0.4, twist * 0.3, 0], chest: [lean * 0.3, twist * 0.3, 0], head: [0, -twist * 0.8, 0], leftUpperLeg: [-12 - lean, 0, 0], leftLowerLeg: [16 + lean * 0.6, 0, 0], leftFoot: [-4, 0, 0], rightUpperLeg: [10 + lean * 0.5, 0, 0], rightLowerLeg: [12, 0, 0], rightFoot: [-14, 0, 0], ...arms(58, 10, 30, 50, 60, rx, ry, re), rightHand: [hx, 0, 0] });
const STRIKE = [[0, stand], [0.32, spear(0, -38, 40, -34, 95, 0)], [0.44, spear(0, -40, 40, -36, 98, 2)], [0.55, spear(0, 34, 4, 70, 12, 22)], [0.7, spear(0, 32, 4, 68, 14, 20)], [1.1, stand]];
const rub = (s) => ({ hips: [0, 0, 0, 0, -0.03, 0], spine: [12, 0, 0], chest: [10, s * 5, 0], neck: [12, 0, 0], head: [8, 0, 0], leftUpperLeg: [-6, 4, 0], leftLowerLeg: [10, 0, 0], leftFoot: [-4, 0, 0], rightUpperLeg: [-6, -4, 0], rightLowerLeg: [10, 0, 0], rightFoot: [-4, 0, 0], ...arms(56, 6, 34, 74, 56, 6 + s * 8, 40 + s * 10, 62 - s * 16) });
const RUB = [[0, rub(-1)], [0.35, rub(1)], [0.7, rub(-1)], [1.05, rub(1)], [1.4, rub(-1)], [1.75, rub(1)], [2.1, rub(-1)]];
const stir = (a) => { const c = Math.cos(a), s = Math.sin(a); return { hips: [0, 0, 0, 0, -0.02, 0], spine: [8, s * 3, 0], chest: [6 + c * 2, s * 4, 0], neck: [12, 0, 0], head: [8, 0, 0], ...arms(60, 8, 26, 60, 52 + s * 6, 6 + s * 6, 48 + c * 10, 62 - c * 12) }; };
const STIR = Array.from({ length: 13 }, (_, i) => [i * 0.2, stir((i / 6) * Math.PI * 2)]);
const lift = (k) => ({ hips: [k * 14, 0, 0, 0, -0.26 * k, -0.05 * k], ...LEGS(50 * k), spine: [14 * k, 0, 0], chest: [10 * k, 0, 0], neck: [6, 0, 0], head: [6 - k * 10, 0, 0], ...arms(58, 10, 48, 62 - k * 34) });
const CARRY = [[0, stand], [0.9, lift(1)], [1.3, lift(1)], [2.2, lift(0)], [3.2, lift(0)], [4.0, lift(1)], [4.3, lift(1)], [5.2, stand]];

const walk = steps('Walk_Loop'), run = steps('Jog_Fwd_Loop', { seconds: 0.7, trot: { step: 0.84, plant: 0.42, lift: 0.24 } }); // the recorded jog covers 5 m/s, too long a stride for villagers
const CLIPS = { andar: walk, correr: run, esconder: posed(HIDE), estocada: posed(STRIKE, HOLD), esfregar: posed(RUB), mexer: posed(STIR, HOLD), carregar: posed(CARRY) };

// ------------------------------------------------------------------ file
const J = { asset: { version: '2.0', generator: 'povo-rotina.mjs' }, scene: 0, scenes: [{ nodes: [0] }], nodes: P.J.nodes, animations: [], accessors: [], bufferViews: [], buffers: [] };
const parts = []; let size = 0;
const put = (data, type, range) => { const a = Float32Array.from(data), n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type]; J.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: a.byteLength }); parts.push(Buffer.from(a.buffer)); size += a.byteLength; J.accessors.push({ bufferView: J.bufferViews.length - 1, componentType: 5126, count: a.length / n, type, ...(range && { min: [a[0]], max: [a[a.length - 1]] }) }); return J.accessors.length - 1; };
for (const [name, k] of Object.entries(CLIPS)) {
  const A = { name, channels: [], samplers: [] }, time = put(k.time, 'SCALAR', true), still = put([0], 'SCALAR', true);
  const add = (bone, path, data, type, t = time) => { A.samplers.push({ input: t, output: put(data, type), interpolation: 'LINEAR' }); A.channels.push({ sampler: A.samplers.length - 1, target: { node: P.nodes.indexOf(P.by[bone]), path } }); };
  add('hips', 'translation', k.hips, 'VEC3');
  for (const [b, v] of Object.entries(k.rot)) { // q and -q are the same turn: keep neighbours on the same side
    for (let i = 4; i < v.length; i += 4) if (v[i] * v[i - 4] + v[i + 1] * v[i - 3] + v[i + 2] * v[i - 2] + v[i + 3] * v[i - 1] < 0) for (let j = 0; j < 4; j++) v[i + j] *= -1;
    add(b, 'rotation', v, 'VEC4');
  }
  for (const [b, q] of Object.entries(k.hand || OPEN)) add(b, 'rotation', q.toArray(), 'VEC4', still);
  J.animations.push(A);
  if (k.speed) console.log(`${name}: ${k.speed.toFixed(3)} m/s`);
}
J.buffers = [{ byteLength: size }];
let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]);
const h = Buffer.alloc(20), m = Buffer.alloc(8), total = 28 + js.length + size;
h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(total, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4e4f534a, 16); m.writeUInt32LE(size, 0); m.writeUInt32LE(0x004e4942, 4);
writeFileSync(new URL('povo-rotina.glb', DIR), Buffer.concat([h, js, m, ...parts]));
console.log(`povo-rotina.glb: ${total} bytes, ${Object.keys(CLIPS).join(', ')}`);
