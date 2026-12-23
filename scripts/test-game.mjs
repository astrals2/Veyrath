// Tests of the pure gameplay rules (no browser): node --test scripts/test-game.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { SwordState } from '../src/game/swordState.js';
import { solveTwoBone } from '../src/character/ik.js';
import { ENEMIES, ENEMY_DAMAGE, GROUPS, PLAYER } from '../src/game/catalog.js';
import { Actor } from '../src/combat/actor.js';
import { Brain, Turns } from '../src/combat/brain.js';
import { Focus } from '../src/combat/focus.js';
import { inShape, prepareMoves } from '../src/combat/moves.js';
import { ringSlots } from '../src/combat/steer.js';
import { rollCoins, damageTaken, inArc, tierAt, pickWeighted } from '../src/game/rules.js';
import { Wallet } from '../src/game/economy.js';
import { Historia } from '../src/game/historia.js';
import { Nomes, combina } from '../src/game/nomes.js';
import { melhorAlvo, alvoAoLado } from '../src/game/mira.js';
import { escolherDica } from '../src/ui/dicas.js';
import { Tempo } from '../src/world/tempo.js';
import { Traco } from '../src/game/traco.js';
import { Colliders } from '../src/world/colliders.js';
import { Nav } from '../src/world/nav.js';
import { Governor } from '../src/render/governor.js';
import { cliffSpots, crestHeight } from '../src/world/cliffSpots.js';
import { inWindows, keyAt, paceCurve, MANTLE_PATH } from '../src/player/climbPath.js';
import { slideNormal, slideVelocity } from '../src/player/ground.js';
import { bend, foldState, snap } from '../src/character/gliderFold.js';
import { ClimbLimbs } from '../src/character/climbLimbs.js';
import { FIGHT, frameFight } from '../src/combat/framing.js';
import { Skirt } from '../src/character/skirt.js';
import { VILLAGER, react, nextBeat, pauseOf } from '../src/game/villager.js';
import { medir } from '../src/core/tela.js';
import { manche } from '../src/ui/toque.js';
import { locaisVisiveis, regioesConhecidas, semSobrepor } from '../src/ui/mapaItens.js';
import * as Save from '../src/dev/adminSave.js';
import * as Estado from '../src/dev/estado.js';
import { contornos } from '../src/dev/caixas.js';

const seeded = (s = 7) => () => (s = (s * 16807) % 2147483647) / 2147483647;

const NPCS = JSON.parse(readFileSync(new URL('../design/game/npcs.json', import.meta.url), 'utf8'));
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

// ---------- story: names, places, puzzles, missions ----------
const story = (f) => JSON.parse(readFileSync(new URL(`../design/game/${f}.json`, import.meta.url), 'utf8'));
const STORY = Object.fromEntries(['nomes', 'interacoes', 'missoes', 'enigmas', 'recompensas'].map((f) => [f, story(f)]));
const PLACES = JSON.parse(readFileSync(new URL('../design/world/locations.json', import.meta.url), 'utf8')).locations;
const newStory = (save = {}, ctx = {}) => { const box = { noite: false, clima: 'limpo', ...ctx }; const h = new Historia(STORY, save, () => {}, () => box); h.box = box; return h; };

test('names: every clue rules out exactly one candidate, all together leave only the right one', () => {
  const N = STORY.nomes;
  assert.equal(N.nomes.length, 6);
  for (const n of N.nomes.filter((q) => !q.escolha)) {
    assert.ok(n.pistas.length >= 3, n.id);
    const left = (clues) => n.candidatos.filter((c) => clues.every((p) => combina(c, N.pistas[p].regra)));
    assert.deepEqual(left(n.pistas), [n.nome], n.id);
    for (const p of n.pistas) { assert.equal(left([p]).length, n.candidatos.length - 1, `${n.id}/${p}`); assert.ok(left(n.pistas.filter((q) => q !== p)).length > 1, `${n.id}: ${p} is needed`); }
  }
});

test('names: reading, a wrong name dries the blade, a clue wets it, written once, kept in the save', () => {
  const save = {}, N = new Nomes(STORY.nomes, save);
  assert.equal(N.estado('moinho'), 'sem-pista');
  assert.equal(N.escrever('moinho', 'Amália'), null, 'nothing is written without a clue');
  assert.equal(N.ler('placa'), 'nova'); assert.equal(N.ler('placa'), null);
  assert.equal(N.escrever('moinho', 'Olívia').certo, false);
  assert.equal(N.estado('moinho'), 'seco'); assert.equal(N.escrever('moinho', 'Amália'), null);
  assert.equal(N.ler('placa'), 'molhou');
  assert.equal(N.escrever('moinho', 'Amália').certo, true);
  assert.equal(N.escrever('moinho', 'Aurélia'), null, 'only once');
  const again = new Nomes(STORY.nomes, JSON.parse(JSON.stringify(save)));
  assert.equal(again.escrito('moinho'), 'Amália'); assert.ok(again.tem('placa')); assert.equal(again.total, 1);
});

test('names: writing changes the world for good, and a named boss loses a phase', () => {
  const save = {}, h = newStory(save);
  for (const n of STORY.nomes.nomes.filter((q) => !q.escolha)) {
    h.nomes.ler(n.pistas[0]);
    assert.ok(h.escrever(n.id, n.nome).certo);
    for (const m of [n.efeito.marca].flat()) assert.ok(newStory(JSON.parse(JSON.stringify(save))).marca(m), `${n.id} persists`);
  }
  assert.equal(h.semFases('astronomo'), 1); assert.equal(newStory().semFases('astronomo'), 0);
});

test('the king: three names, all accepted, each with its own words and its own world', () => {
  const rei = STORY.nomes.nomes.find((n) => n.escolha), ends = new Set();
  for (const o of rei.opcoes) {
    const h = newStory(); h.nomes.ler('decreto');
    assert.ok(h.escrever('rei', o.id).certo);
    assert.ok(h.marca('fim') && h.marca(o.marca));
    assert.equal(h.escrever('rei', rei.opcoes[0].id), null);
    const lines = STORY.missoes.falas.filter((f) => f.quando?.marca === o.marca);
    assert.ok(lines.length >= 2, `${o.id}: people speak of it`);
    ends.add(o.fala + o.mundo);
  }
  assert.equal(ends.size, 3);
});

test('gesture: follows the line with mouse steps or eight-way keys, smudges when the hand strays', () => {
  for (const n of STORY.nomes.nomes) {
    const keys = new Traco(n.gesto);
    for (let i = 0; i < 2000 && !keys.pronto; i++) { const l = keys.lados[keys.i], a = Math.round(Math.atan2(l.dy, l.dx) / (Math.PI / 4)) * (Math.PI / 4); keys.mover(Math.cos(a) * 0.028, Math.sin(a) * 0.028); }
    assert.ok(keys.pronto && keys.borroes === 0, `${n.id} with the keyboard`);
  }
  const t = new Traco([[0, 0], [1, 0], [1, 1]]);
  t.mover(0.4, 0); assert.ok(t.progresso > 0.15);
  let r = null; for (let i = 0; i < 30 && !r; i++) r = t.mover(0, 0.05);
  assert.equal(r, 'borrou'); assert.equal(t.progresso, 0);
});

test('every dead point answers with an effect, whatever the state of the story', () => {
  const points = PLACES.flatMap((l) => l.anchors.filter((a) => ['interact', 'item', 'door'].includes(a.kind)).map((a) => `${l.id}/${a.id}`));
  assert.equal(points.length, 22);
  for (const id of points) {
    const I = STORY.interacoes.interacoes[id];
    assert.ok(I, id);
    assert.ok(I.casos.some((c) => Object.keys(c.efeitos || {}).some((k) => k !== 'som')), `${id}: more than a sound`);
    for (const noite of [false, true]) for (const clima of ['limpo', 'vento', 'chuva']) {
      const h = newStory({}, { noite, clima });
      for (let i = 0; i < 6; i++) { // press it again and again: always an answer, and it changes something the first time
        const c = h.caso(id); assert.ok(c, `${id} answers`);
        const before = JSON.stringify(h.s), out = h.aplicar(c.efeitos);
        const acts = Object.keys(out).some((k) => !['novas', 'som'].includes(k)) || JSON.stringify(h.s) !== before;
        if (i === 0) assert.ok(acts, `${id} does something`);
      }
    }
  }
  // the seven things found have a use; the two doors ask for a name
  for (const item of ['eixo', 'sal-puro', 'anzol', 'espiga', 'chave', 'agua']) assert.ok(JSON.stringify(STORY.interacoes).includes(`"gasta":{"${item}"`) || item === 'chave', item);
  assert.ok(newStory().caso('sal-violeta/galeria-norte').efeitos.escrever === 'mina');
});

test('night and weather change clues and places', () => {
  const day = newStory(), night = newStory({}, { noite: true }), wind = newStory({}, { clima: 'vento' });
  assert.equal(day.caso('mil-cartas/coracao').efeitos.pista, undefined); assert.equal(night.caso('mil-cartas/coracao').efeitos.pista, 'folhas');
  assert.equal(day.fala('pavio/faroleira').pista, undefined); assert.equal(night.fala('pavio/faroleira').pista, 'ronco');
  for (const h of [day, night]) h.aplicar({ item: { agua: 1 } });
  assert.ok(!day.caso('quatro-fontes/altar').efeitos.marca.includes('luar')); assert.ok(night.caso('quatro-fontes/altar').efeitos.marca.includes('luar'));
  assert.ok(wind.caso('primeira-neve/altar').efeitos.marca.includes('sino')); assert.ok(!day.caso('primeira-neve/altar').efeitos.marca.includes('sino'));
});

test('puzzles: one fixed solution, right and wrong are told apart, reset by hand, solved for good', () => {
  for (const [loc, P] of Object.entries(STORY.enigmas)) {
    const ids = PLACES.find((l) => l.id === loc).anchors.filter((a) => a.kind === 'puzzle').map((a) => a.id);
    let solved = 0;
    const walk = (seq) => { // every sequence of that length: only one opens
      if (seq.length === P.ordem.length) { const h = newStory(); let r; for (const k of seq) { r = h.apertar(loc, k); if (r.r === 'errado') break; } if (r.r === 'resolvido') { solved++; assert.deepEqual(seq, P.ordem); } return; }
      for (const k of ids) walk([...seq, k]);
    };
    walk([]);
    assert.equal(solved, 1, loc);
    const save = {}, h = newStory(save);
    assert.equal(h.apertar(loc, P.ordem[0]).r, 'certo'); assert.ok(h.recomecar(loc)); assert.equal(save.enigmas[loc], 0);
    for (const k of P.ordem) h.apertar(loc, k);
    assert.equal(newStory(JSON.parse(JSON.stringify(save))).apertar(loc, ids[0]).r, 'feito');
  }
});

test('missions: a chain of written ones, each with a name, all the way to the king', () => {
  const M = STORY.missoes.missoes, save = {}, h = newStory(save, { noite: true });
  assert.ok(M.length >= 6); assert.equal(new Set(M.map((m) => m.nome)).size, 6); assert.equal(M.at(-1).nome, 'rei');
  assert.equal(h.estadoMissao('ponte'), 'fechada');
  for (const m of M) {
    assert.equal(h.estadoMissao(m.id), 'aberta', m.id);
    assert.ok(m.inicio.length > 80 && m.passos.length >= 2);
    h.aceitar(m.id); assert.equal(h.estadoMissao(m.id), 'ativa');
    for (const p of m.passos) {
      assert.equal(h.passo(m), p, `${m.id}: ${p.texto}`);
      if (p.conta) p.conta.forEach((c) => h.nomes.ler(c));
      else if (p.quando.chefe) h.venceu(p.quando.chefe);
      else if (p.quando.marca === 'bento') { h.aplicar(h.venceu('capita')); h.aplicar(h.caso('raposas/gaiola').efeitos); }
      else if (p.quando.marca === 'selo') { assert.equal(h.nomes.total, 5); h.aplicar(h.caso('coroa-partida/masmorra').efeitos); }
      else { const n = h.nomes.get(m.nome); assert.ok(h.escrever(n.id, n.nome || n.opcoes[2].id).certo); }
    }
    assert.equal(h.estadoMissao(m.id), 'pronta');
    if (m.fim) assert.ok(m.fim.includes(h.nomes.escrito(m.nome)), `${m.id}: the last words say the name`);
    h.aplicar(h.entregar(m.id)); assert.equal(h.estadoMissao(m.id), 'feita');
  }
  const again = newStory(JSON.parse(JSON.stringify(save)));
  assert.ok(M.every((m) => again.estadoMissao(m.id) === 'feita')); assert.ok(again.s.chefes.includes('astronomo'));
});

test('rewards: at least six that are not coins, three of them for sale, put on when earned', () => {
  const R = STORY.recompensas, all = ['golpes', 'laminas', 'planador'].flatMap((k) => Object.keys(R[k]));
  assert.ok(all.length >= 6); assert.ok(R.loja.length >= 3);
  const h = newStory();
  assert.ok(h.ganhar('lamina-sal')); assert.equal(h.ganhar('lamina-sal'), false); assert.equal(h.emUso('laminas').id, 'lamina-sal');
  h.usar('laminas', null); assert.equal(h.emUso('laminas'), null);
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
  assert.deepEqual(ev.filter((e) => e.type === 'lunge'), [{ t: 0.1, distance: 1.4, duration: 0.2, type: 'lunge' }]);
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

// ------------------------------------------------------------------ src/combat
const DESIGN = JSON.parse(readFileSync(new URL('../design/game/enemies.json', import.meta.url)));

test('hit shapes: cone, circle ahead, strip and a wave that a jump clears', () => {
  const cone = { shape: 'cone', range: 3, angle: 90 };
  assert.ok(inShape(cone, 0, 0, 0, 0, 2.5)); assert.ok(!inShape(cone, 0, 0, 0, 0, -2)); assert.ok(!inShape(cone, 0, 0, 0, 0, 4));
  assert.ok(inShape({ shape: 'line', length: 6, width: 1 }, 0, 0, Math.PI / 2, 5, 0.4)); assert.ok(!inShape({ shape: 'line', length: 6, width: 1 }, 0, 0, Math.PI / 2, 5, 1.4));
  assert.ok(inShape({ shape: 'sphere', radius: 1, ahead: 3 }, 0, 0, 0, 0, 3.8));
  const w = { shape: 'wave', radius: 10, width: 1 };
  assert.ok(inShape(w, 0, 0, 0, 0, 5, 0.3, 0, 0.5)); assert.ok(!inShape(w, 0, 0, 0, 0, 5, 0.3, 0, 0.9)); assert.ok(!inShape(w, 0, 0, 0, 0, 5, 0.3, 1.2, 0.5));
});

test('a move goes telegraph, active, recover, and fury makes the telegraph shorter but not the blow', () => {
  const a = new Actor({ hp: 10 }), m = prepareMoves({ x: { telegraph: 0.6, active: 0.2, recover: 0.4 } }, { x: 5 }).x, seen = [];
  a.tempo = 2; a.start(m);
  for (let i = 0; i < 60; i++) { const e = a.update(0.02); if (e) seen.push([e.type, +(i * 0.02).toFixed(2)]); }
  assert.deepEqual(seen.map((s) => s[0]), ['active', 'recover', 'end']);
  assert.ok(Math.abs(seen[0][1] - 0.3) < 0.05 && seen[1][1] - seen[0][1] > 0.17);
});

test('shield stops light blows from the front, a heavy one breaks it, the back is open', () => {
  const a = new Actor({ hp: 200, poise: 60, parts: DESIGN.enemies.goblin_armored.parts });
  assert.ok(a.hurt({ damage: 20, angle: 10 }).blocked); a.update(0.1);
  assert.equal(a.hurt({ damage: 20, angle: 170 }).damage, 32); a.update(0.1);
  assert.ok(a.hurt({ damage: 20, angle: 10, heavy: true }).broke); a.update(0.1);
  assert.ok(!a.hurt({ damage: 20, angle: 10 }).blocked);
});

test('golem: phases drop the armour and the core stuns only once in a while', () => {
  const D = DESIGN.enemies.golem, a = new Actor({ hp: 420, poise: 1e4, armor: 0.35, parts: D.parts, phases: D.phases });
  assert.equal(a.armor, 0.35);
  a.set('recover', 9); assert.ok(a.hurt({ damage: 10, angle: 0 }).staggered);
  a.update(2.5); a.set('recover', 9); assert.ok(!a.hurt({ damage: 10, angle: 0 }).staggered);
  a.update(0.1); const r = a.hurt({ damage: 200, angle: 180 }); assert.equal(r.phase, 1); assert.ok(a.armor < 0.35);
});

test('every enemy finds a move for any distance it plans, and never uses one of a later phase', () => {
  for (const [id, D] of Object.entries(DESIGN.enemies)) {
    const rnd = seeded(id.length + 3), b = new Brain(prepareMoves(D.moves, ENEMY_DAMAGE[id]), D.ai, rnd), used = {};
    for (let i = 0; i < 400; i++) {
      b.update(1);
      const c = { dist: 0, phase: 0, air: false, allies: true, shield: true }, r = b.want(c);
      if (!r) continue;
      c.dist = (r[0] + r[1]) / 2;
      const m = b.pick(c);
      if (m) { used[m.name] = 1; assert.ok((m.phase ?? 1) === 1, `${id}.${m.name}`); }
    }
    const open = Object.values(D.moves).filter((m) => m.weight !== 0 && (m.phase ?? 1) === 1 && !m.air && !m.react).length;
    assert.equal(Object.keys(used).length, open, `${id}: ${Object.keys(used)}`);
  }
});

test('only two common enemies attack at once and the others spread around the hero', () => {
  const t = new Turns(2), [a, b, c] = [{}, {}, {}];
  assert.ok(t.ask(a) && t.ask(b) && !t.ask(c) && t.ask(c, true)); t.release(a); assert.ok(t.ask(c));
  const list = [0, 1, 2, 3].map((i) => ({ pos: { x: 5 + i * 0.1, z: 0 } })), s = [...ringSlots(list, 0, 0).values()].sort((x, y) => x - y);
  for (let i = 1; i < s.length; i++) assert.ok(s[i] - s[i - 1] > 0.6);
});

test('focus: earned by blows and guard, spent by the specials', () => {
  const f = new Focus(PLAYER.focus);
  for (let i = 0; i < 4; i++) f.hit(false);
  assert.equal(f.value, 32); assert.ok(!f.spend('azul')); f.hit(true); assert.ok(f.spend('azul')); assert.equal(f.value, 7);
  f.guard(2); assert.equal(f.value, 8); f.add(500); assert.equal(f.value, 100);
});

test('villagers: each role answers a fight its own way, and nobody runs forever', () => {
  const R = (r) => ({ ...VILLAGER, ...NPCS.roles[r] });
  for (const r of Object.keys(NPCS.roles)) assert.equal(react(R(r), Infinity, 0), null);
  assert.equal(react(R('civil'), 10, 0), 'flee'); assert.equal(react(R('civil'), 10, 99), 'hide');
  assert.equal(react(R('vendedor'), 10, 0), 'hide'); assert.equal(react(R('vendedor'), 2, 0), 'flee');
  assert.equal(react(R('guarda'), 10, 0), 'help'); assert.equal(react(R('guarda'), 10, 99), 'watch'); assert.equal(react(R('mistico'), 3, 0), 'watch');
  assert.equal(react(R('civil'), 16, 0), null);
  for (let i = 0; i < 20; i++) assert.notEqual(nextBeat(['a', 'b', 'c'], 'b', i / 20), 'b');
  assert.ok(pauseOf(R('civil'), 0) >= 5 && pauseOf(R('civil'), 1) <= 20);
});

test('28 NPCs with the required clips, a role and their own words', () => {
  const list = Object.entries(NPCS.npcs); assert.equal(list.length, 28);
  for (const [id, d] of list) {
    for (const k of ['idle', 'look', 'hands', 'gesture', 'walk', 'talk', 'flee', 'greet']) assert.ok(d.animations[k], `${id}.${k}`);
    assert.ok(NPCS.roles[d.role] && d.greeting && d.height > 1, id);
  }
});

test('villagers: every clip exists in the shared library, feet match the ground, springs come from the model', () => {
  const glb = (f) => { const b = readFileSync(new URL(`../design/${f}`, import.meta.url)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); };
  const files = NPCS.library.map(glb), clips = new Set(files.flatMap((J) => J.animations.map((a) => a.name)));
  for (const [id, d] of Object.entries(NPCS.npcs)) {
    for (const c of [...Object.values(d.animations), ...(d.work || [])]) assert.ok(clips.has(c), `${id}: ${c}`);
    for (const r of ['walk', 'flee']) assert.ok(NPCS.steps[d.animations[r]] > 0, `${id}.${r}`);
    const J = glb(d.model), names = new Set(J.nodes.map((n) => n.name));
    assert.ok(J.extensions.VRMC_vrm && J.extensions.VRMC_springBone, id);
    for (const F of files) for (const n of F.animations.flatMap((a) => a.channels.map((c) => F.nodes[c.target.node].name))) assert.ok(names.has(n), `${id} without the bone ${n}`);
    if (d.role === 'guarda') assert.ok(d.animations.strike, id);
  }
});

test('fight camera: neutral alone, back for big ones, 30% wider for a breath, closer on a hit', () => {
  const C = { ...FIGHT, distance: 1.1, perMetre: 0.15, maxDistance: 1.6, lift: 0.2, hit: 0.9 }, small = { height: 1.3, alt: 0 }, big = { height: 5.3, alt: 0, boss: true };
  assert.equal(frameFight(C, null).distance, 1);
  const a = frameFight(C, small), b = frameFight(C, big), w = frameFight(C, { ...big, move: { stream: 'x' } }, true);
  assert.ok(b.distance > a.distance && b.lift > a.lift && frameFight(C, small, true).distance < a.distance);
  assert.ok(Math.abs(w.distance / b.distance - 1.3) < 1e-9);
  assert.equal(frameFight(C, { ...small, move: { stream: 'x' } }).distance, a.distance);
});

test('every sound of a move, reaction or villager exists and lasts 2 s or less', () => {
  const J = JSON.parse(readFileSync(new URL('../design/sfx/sounds.json', import.meta.url), 'utf8')), used = new Set(['enemyStagger', 'enemyKnockdown', 'npcGreet', 'npcTalk', 'npcScared', 'npcHelp', 'npcStrike']);
  for (const [id, d] of Object.entries(DESIGN.enemies)) {
    for (const k of ['hitSound', 'hurtSound', 'deathSound', 'staggerSound']) if (d.ai?.[k]) used.add(d.ai[k]);
    const own = Object.entries(d.moves).map(([n, m]) => { for (const k of ['sound', 'voice', 'landSound']) if (m[k]) used.add(m[k]); return `${m.voice}|${m.sound}|${m.landSound}`; });
    assert.ok(new Set(own).size >= own.length - 1, `${id}: moves sound alike`);
  }
  for (const ev of used) {
    const s = J.sounds[J.events[ev]]; assert.ok(s, ev);
    for (const l of s.layers || []) assert.ok((l.delay || 0) + (l.attack || 0) + (l.hold || 0) + (l.decay || 0) + (l.release || 0) <= 2.01, ev);
  }
});

test('rocks hold every body, also across the border of a grid cell', () => {
  const C = new Colliders(8), o = {}; C.add(7.5, 4, 0.4, 0, 2); // the rock ends before x = 8, the next cell
  assert.ok(C.inside(7.5, 1, 4)); assert.ok(!C.inside(7.5, 2.5, 4)); assert.ok(!C.inside(9, 1, 4));
  for (const x of [7.4, 7.6, 8.1, 8.6]) { C.resolve(x, 4, 1.2, 0, o); assert.ok(Math.hypot(o.x - 7.5, o.z - 4) >= 1.599, `x ${x}`); }
  C.resolve(7.6, 4, 1.2, 2.1, o); assert.equal(o.x, 7.6); // above the rock nothing pushes
});

test('nav: walks around a wall, does not cut corners, says when there is no way', () => {
  const wall = (x, z) => (Math.abs(z) < 0.5 && x > -4 && x < 4 ? null : 0), N = new Nav(wall);
  assert.ok(!N.clear(0, -3, 0, 0, 3, 0)); assert.ok(N.clear(6, -3, 0, 6, 3, 0));
  const w = N.find(0, -3, 0, 0, 3, 0); assert.ok(w.whole);
  let p = { x: 0, z: -3 }; for (const c of w) { assert.ok(N.clear(p.x, p.z, 0, c.x, c.z, 0)); p = c; }
  assert.ok(Math.hypot(p.x, p.z - 3) < 1.3);
  const shut = new Nav((x, z) => (Math.hypot(x, z) > 2 && Math.hypot(x, z) < 3 ? null : 0)); const s = shut.find(0, 0, 0, 9, 0, 0); assert.ok(!s || !s.whole);
  // a body that follows heading() arrives
  const b = { pos: { x: 0, y: 0, z: -3 }, radius: 0.45 }; b.route = { t: 0, path: null, k: 0, x: 0, z: 0, age: 0 };
  for (let i = 0; i < 60 * 8 && Math.hypot(b.pos.x, b.pos.z - 3) > 1; i++) { N.tick(); const a = N.heading(b, 0, 3, 1 / 60) ?? Math.atan2(-b.pos.x, 3 - b.pos.z); b.pos.x += Math.sin(a) * 3 / 60; b.pos.z += Math.cos(a) * 3 / 60; assert.ok(Math.abs(b.pos.z) > 0.3 || Math.abs(b.pos.x) > 3.7); }
  assert.ok(Math.hypot(b.pos.x, b.pos.z - 3) <= 1);
});

test('resolution: falls while slow, stops at the floor, recovers without see-saw', () => {
  const run = (g, cost, n) => { const seen = []; for (let i = 0; i < n; i++) if (g.push(Math.max(16.7, cost(g)))) seen.push(g.ratio); return seen; };
  const g = new Governor({ warmup: 0 }, 1.75);
  run(g, (q) => 14 * q.ratio, 3000); assert.ok(g.ratio < 1.75 && g.ratio > 0.9); // settles where 60 fps fits
  assert.equal(run(g, (q) => 14 * q.ratio, 6000).length, 0);                    // and stays there
  const slow = new Governor({ warmup: 0 }, 1); run(slow, () => 40, 4000); assert.equal(slow.ratio, 0.7); assert.equal(slow.shadowEvery, 2);
  const fast = new Governor({ warmup: 0 }, 1); assert.equal(run(fast, () => 16.7, 4000).length, 0); fast.push(900); assert.equal(fast.ratio, 1);
});

test('skirt: legs push the cloth out, the floor holds it, and it calms down', () => {
  const root = new THREE.Group(), bone = (n, x, y, z, up) => { const b = new THREE.Bone(); b.name = n; b.position.set(x, y, z); up.add(b); return b; };
  const hip = bone('Quadril', 0, 0.93, 0, root);
  for (const s of [1, -1]) bone(`Sola${s}`, 0, -0.36, 0, bone(`Canela${s}`, 0, -0.4, 0, bone(`Perna${s}`, s * 0.09, -0.07, 0, hip)));
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, x = Math.sin(a), z = Math.cos(a); bone(`Fim${i}`, x * 0.05, -0.36, z * 0.02, bone(`Barra${i}`, x * 0.05, -0.36, z * 0.02, bone(`Pano${i}`, x * 0.2, -0.1, z * 0.16, hip))); }
  const S = Skirt.of(root, { wind: 0 }), leg = root.getObjectByName('Perna1'), shin = root.getObjectByName('Canela1');
  const run = (t, f) => { for (let i = 0; i < t * 60; i++) { f?.(i / 60); S.update(1 / 60, 0, null); } };
  run(2); const still = S.strips.map((s) => s.p[2].clone()); run(1); S.strips.forEach((s, i) => assert.ok(s.p[2].distanceTo(still[i]) < 0.004, 'at rest'));
  const front = S.strips[0].p[1].z;
  leg.rotation.x = -0.9; shin.rotation.x = 0.9; run(1); // knee up in front
  assert.ok(S.strips[0].p[1].z > front + 0.1, 'the knee lifts the front');
  leg.rotation.x = shin.rotation.x = 0; hip.position.y = 0.55; run(1.5);
  for (const s of S.strips) { assert.ok(s.p[2].y > -0.03, 'above the floor'); for (const b of [s.top, s.low]) assert.ok(Number.isFinite(b.quaternion.x + b.quaternion.w)); }
  hip.position.y = 0.93; run(3); S.strips.forEach((s, i) => assert.ok(s.p[2].distanceTo(still[i]) < 0.03, 'back in shape'));
  root.position.x = 50; run(0.2); assert.ok(S.strips[0].p[2].x > 49, 'follows a teleport');
});

test('the name of a boss: shown once written, and the last phase goes with it', () => {
  const h = newStory(), n = STORY.nomes.nomes.find((q) => q.chefe);
  assert.equal(h.nomeDoChefe(n.chefe), null); assert.equal(h.semFases(n.chefe), 0);
  for (const p of n.pistas) h.aplicar({ pista: p });
  h.escrever(n.id, n.nome);
  assert.equal(h.nomeDoChefe(n.chefe), n.nome); assert.ok(h.semFases(n.chefe) > 0);
});

test('lock-on takes what is seen and close to the centre, never through a wall', () => {
  const L = [{ ang: 0, dist: 8, seen: false }, { ang: 0.4, dist: 9, seen: true }, { ang: -1.4, dist: 5, seen: true }, { ang: 0.1, dist: 60, seen: true }];
  assert.equal(melhorAlvo(L, 26), 1);
  assert.equal(melhorAlvo([L[0], L[3]], 26), -1);
  assert.equal(melhorAlvo([{ ang: 0.3, dist: 9, seen: true }, { ang: 0.3, dist: 9, seen: true, boss: true }], 26), 1, 'a boss wins a tie');
  assert.equal(alvoAoLado(L, 1, -1, 26), 2); assert.equal(alvoAoLado(L, 1, 1, 26), -1);
});

test('tips come one at a time, when they matter, and never again once done', () => {
  const D = JSON.parse(readFileSync(new URL('../design/ui/dicas.json', import.meta.url))), E = D.etapas, seen = {};
  assert.equal(escolherDica(E, { sempre: true, inimigo: true }, seen, 3).id, 'mover');
  seen.mover = seen.camera = 'feito';
  assert.equal(escolherDica(E, { sempre: true }, seen, 3), null, 'nothing about fighting before a fight');
  assert.equal(escolherDica(E, { sempre: true, inimigo: true }, seen, 3).id, 'atacar');
  seen.atacar = 3;
  assert.equal(escolherDica(E, { inimigo: true }, seen, 3).id, 'mira', 'ignored often enough: moves on');
  assert.equal(escolherDica(E, { inimigo: true }, seen, 3, 10, { mira: 20 }).id, 'defender', 'waits before coming back');
});

test('the clock: night falls, waiting jumps ahead, the king without a name keeps his night, all saved', () => {
  const cfg = JSON.parse(readFileSync(new URL('../design/world/tempo.json', import.meta.url)));
  const U = () => new Proxy({}, { get: (o, k) => (o[k] ||= { value: /Color|Zenith|Horizon|Ground/.test(k) ? new THREE.Color() : /Dir/.test(k) ? new THREE.Vector3() : 0 }) });
  const make = (save) => new Tempo(cfg, { scene: new THREE.Scene(), renderer: {}, sky: { material: { uniforms: U() } }, sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(), sunDir: new THREE.Vector3(), wind: { dir: new THREE.Vector2(1, 0) },
    locations: { list: [{ id: 'coroa-partida', position: [0, 0] }], reflect: [] }, save });
  const save = {}, T = make(save), p = new THREE.Vector3();
  assert.equal(T.noite, false);
  let t = 0; while (!T.noite && t < 2000) { T.update(1, p); t++; }
  assert.ok(t > 200 && t < 700, `night after ${t} s`);
  while (T.noite && t < 3000) { T.update(1, p); t++; }
  assert.equal(T.dia, 1);
  T.irPara(21); for (let i = 0; i < 60; i++) T.update(0.1, p);
  assert.ok(T.noite);
  T.escolher('ninguem'); T.irPara(12, true);
  for (let i = 0; i < 80; i++) T.update(0.1, p);
  assert.ok(T.local > 0.95 && T.sun.intensity < 2.1, 'dark at the crown at noon');
  for (let i = 0; i < 80; i++) T.update(0.1, p.set(900, 0, 0));
  assert.ok(T.local < 0.05, 'day everywhere else');
  const again = make(JSON.parse(JSON.stringify(save)));
  assert.equal(again.dia, T.dia); assert.equal(again.save.final, 'ninguem');
});

test('map: far places stay secret, near ones and those of a mission are a hint, known ones are always there', () => {
  const list = [{ id: 'a', position: [0, 0] }, { id: 'b', position: [100, 0] }, { id: 'c', position: [900, 0] }, { id: 'd', position: [2000, 0] }];
  const see = (o) => locaisVisiveis(list, { descoberto: (id) => id === 'c', revelados: new Set(['d']), x: 0, z: 0, perto: 120, longe: false, ...o }).map((q) => `${q.L.id}:${q.estado}`).join();
  assert.equal(see(), 'a:indicio,b:indicio,c:conhecido,d:indicio');
  assert.equal(see({ x: 500, z: 500, revelados: new Set() }), 'c:conhecido', 'nothing said about what is far');
  assert.equal(see({ longe: true }), 'c:conhecido', 'zoomed out: only what is known');
  assert.equal(locaisVisiveis(list, { descoberto: () => false, x: 5000, z: 5000, perto: 120 }).length, 0);
  const at = (x) => (x < 500 ? 0 : x < 1500 ? 1 : -1);
  assert.deepEqual([...regioesConhecidas(list, (id) => id === 'c', at, 0, 0)].sort(), [0, 1]);
  assert.deepEqual([...regioesConhecidas(list, () => false, at, 5000, 0)], [], 'no name of a region never seen');
});

test('map: badges never overlap, and the important one stays', () => {
  const it = (x, peso, extra) => ({ x, y: 0, r: 10, peso, ...extra });
  assert.deepEqual(semSobrepor([it(0, 1), it(15, 5), it(60, 1)]).map((q) => q.x).sort((a, b) => a - b), [15, 60]);
  const many = Array.from({ length: 80 }, (_, i) => ({ x: (i * 37) % 200, y: (i * 61) % 200, r: 12, peso: i % 7 })), k = semSobrepor(many);
  for (let i = 0; i < k.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(k[i].x - k[j].x, k[i].y - k[j].y) >= 24);
});

test('screen: whole pixels, nothing to do when nothing changed, a hidden page does not count', () => {
  const now = { w: 844, h: 390, dpr: 2 };
  assert.equal(medir({ width: 844, height: 390, dpr: 2 }, now), null);
  assert.equal(medir({ width: 0, height: 0, dpr: 2 }, now), null);
  assert.deepEqual(medir({ width: 390.4, height: 843.6, dpr: 2 }, now), { w: 390, h: 844, dpr: 2 }, 'turned');
  assert.deepEqual(medir({ width: 844, height: 390, dpr: 3 }, now), { w: 844, h: 390, dpr: 3 }, 'browser zoom');
});

test('touch stick: still in the middle, full at the rim, never past 1, up is forward', () => {
  assert.deepEqual(manche(3, -3, 58), { x: 0, y: 0 });
  assert.ok(Math.abs(manche(0, -58, 58).y - 1) < 1e-9); assert.ok(Math.abs(manche(0, -580, 58).y - 1) < 1e-9);
  const d = manche(400, 400, 58); assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1) < 1e-9 && d.x > 0 && d.y < 0);
  assert.ok(manche(20, 0, 58).x < manche(40, 0, 58).x);
});

const fakeStorage = (o = {}) => { const m = new Map(Object.entries(o)); return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
test('admin saves: export and import give the same game, a wrong file changes nothing, copies come back', () => {
  const G = JSON.stringify({ wallet: { mikis: 70 } }), st = fakeStorage({ 'gn.game.v1': G, 'gn.world.v1': '{"discovered":[]}', 'gn.bindings.v2': '{}', other: 'x' });
  const text = Save.exportar(st);
  assert.ok(!text.includes('other'));
  assert.equal(Save.copiar(st), true); assert.equal(Save.copiar(st), false, 'the same content is kept once');
  st.setItem('gn.game.v1', '{"wallet":{"mikis":1}}'); st.setItem('gn.settings.v1', '{}');
  Save.aplicar(st, Save.ler(text));
  assert.equal(st.getItem('gn.game.v1'), G); assert.equal(st.getItem('gn.settings.v1'), null); assert.equal(st.getItem('other'), 'x'); assert.equal(Save.copias(st).length, 1, 'copies survive an import');
  for (const bad of ['', 'oi', '{}', '{"jogo":"veyrath","dados":{}}', '{"jogo":"veyrath","dados":{"gn.game.v1":"{quebrado"}}', '{"jogo":"veyrath","dados":{"gn.game.v1":"{}","evil":"1"}}']) assert.throws(() => Save.ler(bad), Error, bad);
  Save.resetar(st);
  assert.equal(st.getItem('gn.game.v1'), null); assert.equal(st.getItem('gn.bindings.v2'), '{}', 'keys and settings stay');
  for (let i = 0; i < 9; i++) { st.setItem('gn.game.v1', `{"n":${i}}`); Save.copiar(st); }
  assert.equal(Save.copias(st).length, 5); assert.equal(Save.copias(st)[0].dados['gn.game.v1'], '{"n":8}');
});

test('admin story: every mission, name, puzzle and ending goes to any state and back', () => {
  const h = newStory(), clean = JSON.stringify(h.s);
  for (const m of STORY.missoes.missoes) for (const st of ['ativa', 'pronta', 'feita', 'aberta', 'pronta', 'ativa', 'feita']) {
    Estado.porMissao(h, m.id, st);
    assert.equal(h.estadoMissao(m.id), st, `${m.id} -> ${st}`);
  }
  for (const n of STORY.nomes.nomes) {
    assert.ok(Estado.porNome(h, n.id).certo); assert.ok(h.nomes.escrito(n.id));
    Estado.tirarNome(h, n.id); assert.equal(h.nomes.escrito(n.id), null); assert.equal(h.nomes.estado(n.id), 'ok', 'can be written again');
  }
  const king = STORY.nomes.nomes.find((n) => n.escolha);
  for (const o of king.opcoes) { Estado.porNome(h, king.id, o.id); assert.equal(Estado.final(h), o.id); assert.deepEqual(king.opcoes.filter((q) => h.marca(q.marca)), [o], 'one ending at a time'); }
  Estado.tirarNome(h, king.id); assert.equal(Estado.final(h), null); assert.ok(!h.marca('fim'));
  const g = newStory();
  for (const l of Object.keys(STORY.enigmas)) { const e = Estado.porEnigma(g, l, true); assert.ok(e); g.aplicar(e); assert.equal(Estado.porEnigma(g, l, true), null, 'the prize comes once'); Estado.porEnigma(g, l, false); if (e.recompensa) assert.ok(!g.tem(e.recompensa)); }
  assert.equal(JSON.stringify(g.s), clean.replace('"uso":{}', JSON.stringify({ uso: g.s.uso }).slice(1, -1)), 'going back leaves nothing behind');
  assert.ok(Estado.todasAsMarcas(STORY).includes('prologo') || Estado.todasAsMarcas(STORY).includes('moinho'));
});

test('admin hit boxes: what is drawn is what hits', () => {
  const shapes = [{ shape: 'cone', range: 3, angle: 120 }, { shape: 'cone', range: 5, angle: 60, inner: 2 }, { shape: 'sphere', radius: 2, ahead: 1.5 }, { shape: 'line', length: 6, width: 1.4, back: 0.5 }];
  for (const s of shapes) for (const o of contornos(s)) for (const [a, b] of o) {
    const cx = o.reduce((q, r) => q + r[0], 0) / o.length, inX = a + (cx - a) * 0.02;
    assert.ok(inShape(s, 0, 0, 0, b * 0.98, inX, 0.02), `${s.shape} edge ${a.toFixed(2)},${b.toFixed(2)}`);
  }
  assert.ok(contornos({ shape: 'wave', radius: 6, width: 1 }, 0.5)[1].every(([a, b]) => Math.abs(Math.hypot(a, b) - 3.5) < 1e-9));
});
