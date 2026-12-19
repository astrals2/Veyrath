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
import { SequencePuzzle } from '../src/game/puzzles.js';
import { cliffSpots } from '../src/world/cliffSpots.js';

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
