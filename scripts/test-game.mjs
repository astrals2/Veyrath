// Tests of the pure gameplay rules (no browser): node --test scripts/test-game.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { SwordState } from '../src/game/swordState.js';
import { solveTwoBone } from '../src/character/ik.js';
import { ENEMIES, GROUPS } from '../src/game/catalog.js';
import { rollCoins, damageTaken, inArc, tierAt, pickWeighted } from '../src/game/rules.js';
import { Wallet } from '../src/game/economy.js';
import { QuestBoard } from '../src/game/quests.js';
import { Spirit, SPIRIT } from '../src/game/spirit.js';
import { SequencePuzzle } from '../src/game/puzzles.js';
import { cliffSpots, crestHeight } from '../src/world/cliffSpots.js';
import { inWindows, keyAt, paceCurve, MANTLE_PATH } from '../src/player/climbPath.js';
import { slideNormal, slideVelocity } from '../src/player/ground.js';
import { bend, foldState, snap } from '../src/character/gliderFold.js';
import { ClimbLimbs } from '../src/character/climbLimbs.js';

const seeded = (s = 7) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const world = {
  enemies: Object.values(ENEMIES),
  locations: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id.toUpperCase() })),
  puzzles: ['b', 'c'],
  camps: ['d'],
  npcs: ['a/n1', 'a/n2', 'b/n3'].map((id) => ({ id, name: id, loc: id.split('/')[0] })),
};

test('harder enemies drop more coins, never overlapping downwards', () => {
  const order = ['slime_green', 'slime_blue', 'slime_red', 'goblin', 'goblin_armored', 'goblin_chief', 'dragon'];
  for (let i = 1; i < order.length; i++) assert.ok(ENEMIES[order[i]].coins[0] > ENEMIES[order[i - 1]].coins[0], order[i]);
  for (let i = 0; i < 200; i++) {
    const n = rollCoins(ENEMIES.slime_red);
    assert.ok(n >= ENEMIES.slime_red.coins[0] && n <= ENEMIES.slime_red.coins[1]);
  }
});

test('every spawn group references known enemies', () => {
  for (const list of Object.values(GROUPS)) for (const g of list) for (const id of g.members) assert.ok(ENEMIES[id], id);
});

test('combat helpers', () => {
  assert.equal(damageTaken(20, 0.5), 10);
  assert.equal(damageTaken(1, 0.9), 1);
  assert.equal(inArc(0, 0, 0, 0, 2, 3, 120), true);   // yaw 0 faces +Z
  assert.equal(inArc(0, 0, 0, 0, -2, 3, 120), false); // behind
  assert.equal(inArc(0, 0, 0, 0, 5, 3, 120), false);  // too far
  assert.equal(tierAt(10), 1);
  assert.equal(tierAt(1000), 3);
  assert.equal(pickWeighted([{ weight: 0, v: 1 }, { weight: 1, v: 2 }], () => 0).v, 2);
});

test('wallet earns, refuses overdraft, persists', () => {
  const mem = {};
  const w = new Wallet(mem);
  w.earn(50);
  assert.equal(w.spend(80), false);
  assert.equal(w.spend(30), true);
  assert.equal(new Wallet(mem).mikis, 20);
});

test('quests do not repeat type+target and alternate types', () => {
  const board = new QuestBoard({}, world, seeded());
  const seen = new Set();
  let last = null;
  for (let i = 0; i < 30; i++) {
    const q = board.offer('a/n1');
    const sig = `${q.type}:${q.target}`;
    assert.ok(!seen.has(sig), `repeated ${sig}`);
    assert.notEqual(q.type, last, 'same type twice in a row');
    seen.add(sig); last = q.type;
    board.accept('a/n1');
    board.complete(q.id);
    board.turnIn('a/n1');
    board.state.cooldown = {};
  }
});

test('quest progress: kill, then turn in pays reward', () => {
  const board = new QuestBoard({}, world, seeded(3));
  board.state.offers['a/n1'] = { id: 'q1', giver: 'a/n1', type: 'kill', target: 'slime_green', count: 2, progress: 0, reward: 30, status: 'offered' };
  board.accept('a/n1');
  board.event('kill', 'slime_blue');
  board.event('kill', 'slime_green');
  assert.equal(board.turnIn('a/n1'), null);
  board.event('kill', 'slime_green');
  assert.equal(board.turnIn('a/n1').reward, 30);
  assert.equal(board.offer('a/n1'), null, 'cooldown after turn in');
});

test('never offers two active quests with the same target', () => {
  const board = new QuestBoard({}, world, seeded(11));
  const sigs = [];
  for (const n of world.npcs) { board.offer(n.id); const q = board.accept(n.id); sigs.push(`${q.type}:${q.target}`); }
  assert.equal(new Set(sigs).size, sigs.length);
});

test('sequence puzzle resets on a wrong step', () => {
  const p = new SequencePuzzle(['x', 'y', 'z'], seeded(5));
  const [a, b, c] = p.order;
  assert.equal(p.press(a), 'step');
  assert.equal(p.press(c), 'wrong');
  assert.equal(p.press(a), 'step');
  assert.equal(p.press(b), 'step');
  assert.equal(p.press(c), 'solved');
});

// ---------- sword ----------
const weaponFile = JSON.parse(readFileSync(new URL('../design/character/weapon.json', import.meta.url)));
const fixture = (name, duration, extra) => [name, { duration, ...extra }];
const weapon = { sheatheAfter: 6, comboReset: 0.9, moves: Object.fromEntries([fixture('draw', 0.52), fixture('slash1', 0.48, { hit: 0.19, cancel: 0.33 }),
  fixture('slash2', 0.48, { hit: 0.18, cancel: 0.33 }), fixture('slash3', 0.86, { hit: 0.43, cancel: 0.7 }), fixture('sheathe', 1.2)]) };
const run = (s, secs) => { const out = []; for (let i = 0; i < secs * 60; i++) out.push(...s.update(1 / 60)); return out; };

test('sword draws, chains three different slashes and returns to the sheath', () => {
  const s = new SwordState(weapon);
  assert.equal(s.drawn, false);
  s.press();
  const moves = [], hits = [];
  for (let i = 0; i < 600; i++) {
    if (i % 12 === 0 && i < 120) s.press();
    for (const e of s.update(1 / 60)) { if (e.type === 'move') moves.push(e.name); if (e.type === 'hit') hits.push(e.combo); }
  }
  assert.deepEqual(moves.slice(0, 4), ['draw', 'slash1', 'slash2', 'slash3']);
  assert.deepEqual(hits.slice(0, 3), [0, 1, 2]);
  assert.equal(moves.at(-1), 'sheathe');
  assert.equal(s.drawn, false);
});

test('a late press restarts the combo; pressing while sheathing draws again', () => {
  const s = new SwordState(weapon);
  s.press(); run(s, 3);
  assert.equal(s.state, 'ready');
  s.press();
  assert.equal(s.state, 'slash1');
  run(s, weapon.sheatheAfter + 0.8);
  assert.equal(s.state, 'sheathe');
  s.press();
  assert.equal(s.state, 'draw');
});

test('two-bone IK keeps bone lengths and reaches what it can', () => {
  const root = new THREE.Vector3(), pole = new THREE.Vector3(0, -1, 0);
  const near = solveTwoBone(root, new THREE.Vector3(0.3, 0, 0.1), 0.22, 0.21, pole);
  assert.ok(Math.abs(near.joint.distanceTo(root) - 0.22) < 1e-6);
  assert.ok(Math.abs(near.joint.distanceTo(near.end) - 0.21) < 1e-6);
  assert.ok(near.end.distanceTo(new THREE.Vector3(0.3, 0, 0.1)) < 1e-6);
  assert.ok(near.joint.y < 0, 'elbow follows the pole');
  assert.ok(solveTwoBone(root, new THREE.Vector3(2, 0, 0), 0.22, 0.21, pole).end.x < 0.431);
});

test('every move of the weapon file is a clip or has ordered keys inside its duration', () => {
  for (const [name, m] of Object.entries(weaponFile.moves)) {
    if (m.clip) { assert.ok(m.duration > 0, name); continue; }
    assert.equal(m.keys[0].t, 0, name);
    assert.equal(m.keys.at(-1).t, m.duration, name);
    m.keys.reduce((p, k) => (assert.ok(k.t > p, `${name} t=${k.t}`), k.t), -1);
  }
});

const combat = {
  sheatheAfter: 3, comboReset: 0.8, chargeTime: 0.4, deflectWindow: 0.2,
  moves: Object.fromEntries(['iai', 'slash1', 'slash2', 'charge', 'charged', 'air', 'block', 'deflect', 'sheathe']
    .map((n) => [n, { duration: 0.5, hit: ['charge', 'block', 'deflect', 'sheathe'].includes(n) ? undefined : 0.2, cancel: 0.3 }])),
};
const step = (s, secs, held = false) => { const out = []; for (let i = 0; i < secs * 60; i++) out.push(...s.update(1 / 60, held)); return out; };

test('attack from the sheath is the iai cut, then the combo', () => {
  const s = new SwordState(combat);
  s.press(); s.press();
  const names = step(s, 1.2).filter((e) => e.type === 'move').map((e) => e.name);
  assert.deepEqual(names, ['iai', 'slash1']);
});

test('holding attack charges and releasing lets it go', () => {
  const s = new SwordState(combat);
  s.press();
  step(s, 0.8, true);
  assert.equal(s.state, 'charge');
  step(s, 0.1, false);
  assert.equal(s.state, 'charged');
});

test('guard deflects only inside the window', () => {
  const s = new SwordState(combat);
  assert.equal(s.guard(), null);
  s.block(true);
  assert.equal(s.guard(), 'deflect');
  step(s, 1);
  assert.equal(s.guard(), 'block');
  s.block(false);
  assert.equal(s.state, 'ready');
});

test('attacking in the air uses the air move', () => {
  const s = new SwordState(combat);
  s.press({ air: true });
  assert.equal(s.state, 'air');
});

// A 30 m wall 3 m deep (x 0..3) across a flat world: from above it is a thin strip, its surface is ten times bigger.
const wallTerrain = {
  half: 100, waterLevel: -10,
  heightAt: (x) => Math.min(30, Math.max(0, x * 10)),
  normalAt: (x, z, out) => out.set(x > 0 && x < 3 ? -10 : 0, 1, 0).normalize(),
  slopeAt: (x) => (x > 0 && x < 3 ? 1 - 1 / Math.hypot(10, 1) : 0),
};
const cliffCfg = { minSlope: 0.345, spacing: 7.8, seed: 346, maxInstances: 2500 };

test('cliff rocks follow the wall surface, not its footprint seen from above', () => {
  const spots = cliffSpots(cliffCfg, wallTerrain, () => false);
  const face = 30 * 2 * wallTerrain.half * 0.97; // m² of wall
  assert.ok(spots.length >= face / 7.8 ** 2 * 0.6, `only ${spots.length} rocks on ${face.toFixed(0)} m² of wall`);
  assert.ok(spots.every((s) => s.x > 0 && s.x < 3));
});

test('cliff rocks respect maxInstances and blocked places', () => {
  assert.equal(cliffSpots({ ...cliffCfg, maxInstances: 40 }, wallTerrain, () => false).length, 40);
  assert.equal(cliffSpots(cliffCfg, wallTerrain, () => true).length, 0);
});

test('a finished cut can be left by walking, but not before its cancel time', () => {
  const s = new SwordState(weapon);
  s.ready(); s.press();
  const m = weapon.moves.slash1;
  while (s.t + 0.01 < m.cancel) s.update(0.01, false, true);
  assert.equal(s.state, 'slash1');
  s.update(0.02, false, true);
  assert.equal(s.state, 'ready');
});

test('attack step reports its distance', () => {
  const s = new SwordState({ ...weapon, moves: { ...weapon.moves, slash1: { duration: 0.5, hit: 0.2, cancel: 0.4, lunge: { t: 0.1, distance: 1.4, duration: 0.2 } } } });
  s.ready(); s.press();
  const ev = [];
  for (let i = 0; i < 12; i++) ev.push(...s.update(0.0167));
  const [e, ...rest] = ev.filter((x) => x.type === 'lunge');
  assert.equal(rest.length, 0);
  assert.equal(e.distance, 1.4); assert.equal(e.duration, 0.2);
  assert.ok(e.from <= 0 && e.from > -0.02); // announced one frame early (SCHEMA §37)
});

test('the crest behind a rock is the plateau, or the slope itself on a tall hill', () => {
  const n = new THREE.Vector3(-1, 0.1, 0).normalize(); // the wall faces -X, uphill is +X
  assert.equal(crestHeight(wallTerrain, 1, 0, n, 10, 8), 30);
  const hill = { heightAt: (x) => x };
  assert.ok(Math.abs(crestHeight(hill, 5, 0, n, 10, 8) - 13) < 1e-9);
  // one spike beside the rock does not lift it
  const spike = { heightAt: (x, z) => (z > 2 ? 99 : 4) };
  assert.equal(crestHeight(spike, 0, 0, n, 10, 8), 4);
});

test('climb pace averages 1 over the cycle and wraps around', () => {
  const pace = paceCurve([[0.1, 0.2], [0.3, 2.4], [0.6, 0.5], [0.8, 1.8]]);
  let sum = 0;
  for (let i = 0; i < 1000; i++) sum += pace(i / 1000);
  assert.ok(Math.abs(sum / 1000 - 1) < 0.01);
  assert.ok(Math.abs(pace(0) - pace(1)) < 1e-9);
  assert.ok(Math.abs(pace(-0.7) - pace(0.3)) < 1e-9); // climbing down runs the phase backwards
  assert.equal(paceCurve(undefined)(0.4), 1);
});

test('mantle path goes from the wall to the floor, up before forward', () => {
  for (const col of [1, 2]) { assert.equal(keyAt(MANTLE_PATH, 0, col), 0); assert.equal(keyAt(MANTLE_PATH, 1, col), 1); }
  assert.ok(keyAt(MANTLE_PATH, 0.4, 2) > keyAt(MANTLE_PATH, 0.4, 1));
  assert.ok(inWindows([[0, 0.2], [0.8, 1]], 0.9) && !inWindows([[0, 0.2]], 0.5) && !inWindows(undefined, 0.5));
});

test('a planted hand stays on its hold while the body moves, and lets go outside the window', () => {
  const holder = new THREE.Group(), bone = (parent, x, y, z) => { const b = new THREE.Object3D(); b.position.set(x, y, z); parent.add(b); return b; };
  const T = {};
  for (const [side, s] of [['left', 1], ['right', -1]]) {
    T[`${side}UpperArm`] = bone(holder, s * 0.15, 1.25, 0); T[`${side}LowerArm`] = bone(T[`${side}UpperArm`], s * 0.22, 0, 0); T[`${side}Hand`] = bone(T[`${side}LowerArm`], s * 0.2, 0, 0);
    T[`${side}UpperArm`].rotation.set(-1.2, 0, s * 1.1); T[`${side}LowerArm`].rotation.y = -s * 0.8;
  }
  const limbs = new ClimbLimbs(holder, T);
  const clip = { role: 'climb', phase: 0.2, contacts: { leftHand: [[0, 0.5]] } };
  const at = () => T.leftHand.getWorldPosition(new THREE.Vector3());
  const rest = ['leftUpperArm', 'leftLowerArm', 'leftHand'].map((b) => T[b].quaternion.clone());
  const pose = () => ['leftUpperArm', 'leftLowerArm', 'leftHand'].forEach((b, i) => T[b].quaternion.copy(rest[i])); // what the clip writes each frame
  const find = (p) => new THREE.Vector3(p.x, p.y, p.z + 0.03);
  holder.updateMatrixWorld(true);
  const start = at();
  for (let i = 0; i < 40; i++) { pose(); limbs.apply(1 / 60, clip, find); }
  assert.ok(at().distanceTo(start.clone().setZ(start.z + 0.03)) < 0.005, 'reaches the rock');
  const held = at();
  for (let i = 0; i < 10; i++) { holder.position.y += 0.008; pose(); limbs.apply(1 / 60, clip, find); }
  assert.ok(at().distanceTo(held) < 0.01, `slid ${at().distanceTo(held)}`);
  for (let i = 0; i < 60; i++) { pose(); limbs.apply(1 / 60, { ...clip, phase: 0.7 }, find); }
  pose(); holder.updateMatrixWorld(true);
  const free = at();
  limbs.apply(1 / 60, { ...clip, phase: 0.7 }, find);
  assert.ok(at().distanceTo(free) < 1e-6);
});

test('steep ground slides, one flat foothold is enough to stand', () => {
  const n = (deg) => new THREE.Vector3(Math.sin(deg * Math.PI / 180), Math.cos(deg * Math.PI / 180), 0);
  assert.equal(slideNormal([{ y: 0, normal: n(40) }], 0, 0.33), null);
  assert.ok(slideNormal([{ y: 0, normal: n(55) }, { y: 0.1, normal: n(60) }], 0, 0.33));
  assert.equal(slideNormal([{ y: 0, normal: n(55) }, { y: 0.1, normal: n(5) }], 0, 0.33), null);
  assert.ok(slideNormal([{ y: 0, normal: n(55) }, { y: -2, normal: n(5) }], 0, 0.33), 'flat ground far below is no foothold');
});

test('sliding speeds up downhill to its limit and cannot be walked up', () => {
  const n = new THREE.Vector3(Math.sin(1), Math.cos(1), 0), vel = new THREE.Vector3(), S = { gravity: 24, friction: 0.45, maxSpeed: 8, steer: 2.5 };
  for (let i = 0; i < 180; i++) slideVelocity(vel, n, { x: -1, z: 0 }, S, 1 / 60);
  assert.ok(Math.abs(vel.x - 8 * Math.cos(1)) < 0.01 && Math.abs(vel.z) < 1e-6, `${vel.x}`);
  for (let i = 0; i < 180; i++) slideVelocity(vel, n, { x: 0, z: 1 }, S, 1 / 60);
  assert.ok(vel.z > 2 && vel.x > 4);
});

test('glider folds into a narrow bundle, keeps the cloth length and ends exactly open', () => {
  const F = JSON.parse(readFileSync(new URL('../design/character/glider.json', import.meta.url))).unfold;
  const rest = [], normals = [];
  for (let i = -60; i <= 60; i++) { rest.push(i * 0.028, 0.55, 0); normals.push(0, 1, 0); }
  const at = (p) => { const o = new Float32Array(rest.length), m = new Float32Array(rest.length); bend(rest, normals, o, m, F, foldState(F, p), null); return o; };
  const width = (o) => Math.max(...o.filter((_, i) => i % 3 === 0)) * 2;
  assert.ok(width(at(0)) < 0.5, `closed ${width(at(0))}`);
  at(1).forEach((v, i) => assert.ok(Math.abs(v - rest[i]) < 1e-5));
  for (const p of [0, 0.3, 0.6, 0.8]) {
    const o = at(p);
    let len = 0;
    for (let i = 3; i < o.length; i += 3) len += Math.hypot(o[i] - o[i - 3], o[i + 1] - o[i - 2], o[i + 2] - o[i - 1]);
    assert.ok(Math.abs(len - 3.36) < 0.06, `cloth stretched at ${p}: ${len}`);
  }
  assert.equal(snap(1, [0.2, 0.9], 0.1), 1);
});

// ---------- greatsword (SCHEMA §35) ----------
const GS = {
  sheatheAfter: 10, comboReset: 0.8, chargeTime: 0.3,
  moves: {
    draw: { duration: 0.5 }, sheathe: { duration: 0.5 }, slash1: { duration: 0.8, hit: 0.3, cancel: 0.6 },
    charge: { duration: 0.6, levels: [0.5, 1.0, 1.5] }, charged: { duration: 0.9, hit: 0.35 },
    tackle: { duration: 0.5, hit: 0.2, armor: [0, 0.5] }, block: { duration: 0.3 },
  },
};
const hold = (s, seconds, held, guard = false, step = 1 / 60) => {
  const evs = [];
  for (let t = 0; t < seconds; t += step) { s.block(guard); evs.push(...s.update(step, held)); }
  return evs;
};

test('greatsword charge climbs levels while held and releases at the level reached', () => {
  const s = new SwordState(GS);
  s.ready();
  s.press();
  const evs = hold(s, 0.3 + 1.1, true);
  assert.equal(s.state, 'charge');
  assert.deepEqual(evs.filter((e) => e.type === 'chargeLevel').map((e) => e.level), [1, 2]);
  hold(s, 0.02, false);
  assert.equal(s.state, 'charged');
  assert.equal(s.chargeLevel, 2);
});

test('releasing before the first level still gives a level 1 charged slash', () => {
  const s = new SwordState(GS);
  s.ready(); s.press();
  hold(s, 0.4, true);
  hold(s, 0.02, false);
  assert.equal(s.state, 'charged');
  assert.equal(s.chargeLevel, 1);
});

test('a tackle during the charge keeps the level, and holding resumes the charge', () => {
  const s = new SwordState(GS);
  s.ready(); s.press();
  hold(s, 0.3 + 0.6, true);          // level 1 reached
  hold(s, 0.02, true, true);          // defend button: tackle
  assert.equal(s.state, 'tackle');
  const evs = hold(s, 0.6, true, true);
  assert.ok(evs.some((e) => e.type === 'hit' && e.move === 'tackle'));
  assert.equal(s.state, 'charge');
  const more = hold(s, 0.6, true);
  assert.deepEqual(more.filter((e) => e.type === 'chargeLevel').map((e) => e.level), [2]);
});

test('attack while guarding spins; attack during a deflect counters', () => {
  const s = new SwordState(weaponFile);
  s.ready(); s.block(true);
  s.press();
  assert.equal(s.state, 'spin');
  const c = new SwordState(weaponFile);
  c.ready(); c.block(true);
  assert.equal(c.guard(), 'deflect');
  c.press();
  hold(c, weaponFile.moves.deflect.cancel + 0.05, false);
  assert.equal(c.state, 'counter');
});

test('the special draws first when the sword is on the back', () => {
  const s = new SwordState(weaponFile);
  s.chain('special');
  assert.equal(s.state, 'draw');
  hold(s, (weaponFile.moves.draw.cancel ?? weaponFile.moves.draw.duration) + 0.05, false);
  assert.equal(s.state, 'special');
  const hits = hold(s, weaponFile.moves.special.duration, false).filter((e) => e.type === 'hit');
  assert.ok(hits.length && hits.every((e) => e.move === 'special'));
});

test('the flourish waits for calm, plays once, and an attack leaves it', () => {
  const s = new SwordState(weaponFile), wait = (weaponFile.flourishAfter ?? 2.2) + 0.1;
  s.ready(); hold(s, wait, false);
  assert.equal(s.state, 'ready');
  s.calm = true; hold(s, 0.1, false);
  assert.equal(s.state, 'flourish');
  s.press();
  assert.equal(s.state, 'slash1');
});

test('a hit taken drops the combo and the buffered attack', () => {
  const s = new SwordState(weaponFile);
  s.ready(); s.press(); hold(s, 0.1, false); s.press();
  s.interrupt();
  assert.equal(s.state, 'ready');
  hold(s, 1, false);
  assert.equal(s.state, 'ready');
});

test('a list of lunges gives one step each', () => {
  const s = new SwordState(weaponFile), L = [weaponFile.moves.slash1.lunge].flat();
  s.ready(); s.press();
  const steps = hold(s, weaponFile.moves.slash1.duration - 0.05, false).filter((e) => e.type === 'lunge');
  assert.deepEqual(steps.map((e) => e.distance), L.map((x) => x.distance));
});

test('a slam (arc 360) hits all around', () => {
  assert.ok(inArc(0, 0, 0, 0, -2, 3, 360));
  assert.ok(inArc(0, 0, 0, 2, 0, 3, 360));
  assert.ok(!inArc(0, 0, 0, 0, -2, 3, 130));
});

test('new enemies have the stats their behaviour needs', () => {
  for (const e of Object.values(ENEMIES)) {
    assert.ok(e.poise > 0, e.id);
    if (e.behavior === 'charger') assert.ok(e.rushRange > e.range && e.rushSpeed > e.speed, e.id);
    if (e.behavior === 'caster') assert.ok(e.homing > 0 && e.range > 4, e.id);
  }
});

test('blue fire: skill costs energy and cools down, ultimate needs a full bar and awakens', () => {
  const s = new Spirit();
  assert.equal(s.ultimate(), false);
  assert.equal(s.skill(), true);
  assert.equal(s.energy, SPIRIT.max / 2 - SPIRIT.skillCost);
  assert.equal(s.skill(), false); // cooling down
  s.hit(100);
  assert.equal(s.ready, true);
  assert.equal(s.ultimate(), true);
  assert.equal(s.power, SPIRIT.awakenPower);
  assert.equal(s.skill(), true); // free while awakened
  s.hit(100);
  assert.equal(s.energy, 0);
  s.update(SPIRIT.awakenTime + 1);
  assert.equal(s.power, 1);
});
