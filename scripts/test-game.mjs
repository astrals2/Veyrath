// Tests of the pure gameplay rules (no browser): node --test scripts/test-game.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { SwordState } from '../src/game/swordState.js';
import { solveTwoBone } from '../src/character/ik.js';
import { DIFFICULTY, ENEMIES, ENEMY_DAMAGE, GROUPS, PLAYER } from '../src/game/catalog.js';
import { Actor } from '../src/combat/actor.js';
import { Fighter } from '../src/combat/fighter.js';
import { ouvir } from '../src/sfx/espaco.js';
import { ACTIONS, Input, PAD, Repeat, padBrand, stick } from '../src/core/input.js';
import { Ajustes, ITENS, OPCOES, PADRAO, acerta, completos, muda } from '../src/core/ajustes.js';
import { vizinho } from '../src/ui/foco.js';
import { arruma, desvia, forca } from '../src/ui/rotulos.js';
import { Brain, Turns } from '../src/combat/brain.js';
import { Focus } from '../src/combat/focus.js';
import { inShape, prepareMoves } from '../src/combat/moves.js';
import { homeIn, ringSlots } from '../src/combat/steer.js';
import { Projectiles } from '../src/combat/projectiles.js';
import { rollCoins, damageTaken, inArc, tierAt, pickWeighted } from '../src/game/rules.js';
import { Wallet } from '../src/game/economy.js';
import { Historia } from '../src/game/historia.js';
import { Fluxo, RITMO } from '../src/ui/fluxo.js';
import { Roteiro, escuro, numero, ponto } from '../src/game/roteiro.js';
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
import { Inercia } from '../src/character/inercia.js';
import { ClimbLimbs } from '../src/character/climbLimbs.js';
import { FIGHT, frameFight } from '../src/combat/framing.js';
import { Flow, Fall, FALL, crossing, falls, flies, threatens } from '../src/combat/duel.js';
import { Senses, NOISE } from '../src/combat/senses.js';
import { SHAKE, Shake } from '../src/player/shake.js';
import { FINISH_VIEW, finishView, TALK, talkFov, talkShot, talkSide } from '../src/player/shots.js';
import { Skirt } from '../src/character/skirt.js';
import { Sole } from '../src/character/sole.js';
import { Footing } from '../src/character/footing.js';
import { VILLAGER, react, nextBeat, pauseOf } from '../src/game/villager.js';
import { casca, cascaPronta, contorno, recorta, traco } from '../src/render/contorno.js';
import { copies, instanced, lodReady } from '../src/world/lod.js';
import { still, whenShown } from '../src/util/parado.js';
import { roofTriangles } from '../src/world/telhado.js';

const seeded = (s = 7) => () => (s = (s * 16807) % 2147483647) / 2147483647;

const ENEMY_DESIGN = JSON.parse(readFileSync(new URL('../design/game/enemies.json', import.meta.url), 'utf8'));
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
const STORY = Object.fromEntries(['nomes', 'interacoes', 'missoes', 'enigmas', 'recompensas', 'borrados'].map((f) => [f, story(f)]));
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
const heroFile = JSON.parse(readFileSync(new URL('../design/character/hero.json', import.meta.url)));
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

test('every move of the weapon file is a clip of the sword file, as long as the move', () => {
  const file = new URL(`../design/${heroFile.animations.sources[weaponFile.stance.source].file}`, import.meta.url), b = readFileSync(file);
  const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
  const dur = Object.fromEntries(g.animations.map((a) => [a.name, g.accessors[a.samplers[0].input].max[0]]));
  for (const [name, m] of Object.entries(weaponFile.moves)) {
    assert.ok(Math.abs(dur[m.clip.clip] - m.duration) < 0.02, `${name}: ${dur[m.clip.clip]} s`);
    if (m.finish) continue; // the finishing blow: the wound opens after the pose
    // the damage falls inside the window in which the blade cuts
    const cuts = [m.trail].flat(typeof m.trail?.[0] === 'number' ? 0 : 1).filter(Boolean);
    [m.hit].flat().forEach((h) => { if (h !== undefined) assert.ok(cuts.some((w) => h >= w[0] && h <= w[1]), `${name} hit ${h}`); });
  }
  assert.ok(dur[weaponFile.stance.guard] > 1 && dur[weaponFile.stance.carry] > 0);
});

test('inertia: no jump when the clip changes, and it lands exactly on the new clip', () => {
  const n = new THREE.Object3D(), I = new Inercia([n], n), axis = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < 5; i++) { n.quaternion.setFromAxisAngle(axis, i * 0.02); I.update(1 / 60); }
  const before = n.quaternion.clone();
  I.pede(0.2);
  let last = before, worst = 0;
  for (let i = 0; i < 14; i++) { n.quaternion.setFromAxisAngle(axis, -1.2); n.position.y = 1; I.update(1 / 60); worst = Math.max(worst, last.angleTo(n.quaternion)); last = n.quaternion.clone(); }
  assert.ok(worst < 0.25, `jump ${worst}`);
  assert.ok(n.quaternion.angleTo(new THREE.Quaternion().setFromAxisAngle(axis, -1.2)) < 1e-6 && Math.abs(n.position.y - 1) < 1e-9);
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
  const late = (ease) => { const q = new SwordState(combat); q.ease = ease; q.block(true); step(q, 0.25); return q.guard(); }; // 0.05 s after the window of 0.2
  assert.equal(late(1), 'block'); assert.equal(late(1.5), 'deflect', 'an easier difficulty holds it open longer');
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
  const slow = new Governor({ warmup: 0 }, 1); run(slow, () => 40, 4000); assert.equal(slow.ratio, 0.7); assert.equal(slow.shadowEvery, 2); assert.equal(slow.samples, 0);
  const fast = new Governor({ warmup: 0 }, 1); assert.equal(run(fast, () => 16.7, 4000).length, 0); fast.push(900); assert.equal(fast.ratio, 1); assert.equal(fast.samples, 4);
  // smooth edges are the first thing to go, before any pixel; they come back at most once, so a machine on the edge does not see-saw
  const edge = new Governor({ warmup: 0 }, 1); let flips = 0, was = 4;
  for (let i = 0; i < 9000; i++) if (edge.push(edge.samples ? 22 : 16.7) && edge.samples !== was) { was = edge.samples; flips++; }
  assert.equal(edge.ratio, 1); assert.equal(edge.samples, 0); assert.equal(flips, 3);
});

test('camera: smooth shocks that die out, a push along the blow, and talk views on both sides', () => {
  const S = new Shake(); let last = 0, jump = 0, peak = 0;
  S.power = 1;
  for (let i = 0; i < 60; i++) { const o = S.update(1 / 60); jump = Math.max(jump, Math.abs(o.yaw - last)); peak = Math.max(peak, Math.abs(o.yaw)); last = o.yaw; }
  assert.ok(peak > 0.1 && jump < 0.45 * SHAKE.turn, `no white noise: ${jump}`); assert.ok(Math.abs(S.update(1 / 60).yaw) < 1e-6);
  const push = (fps) => { const k = new Shake(); k.kick(1, 0, 1); let far = 0; for (let i = 0; i < fps; i++) far = Math.min(far, k.update(1 / fps).yaw); return [far, k.update(1 / fps).yaw]; };
  const [a, rest] = push(60), [b] = push(20);
  assert.ok(a < -0.4 && a > -2, `turns to the side of the blow: ${a}`); assert.ok(Math.abs(rest) < 0.02); assert.ok(Math.abs(a - b) < 0.25, 'about the same at 20 fps');
  const off = new Shake(); off.scale = 0; off.power = 1; off.kick(1, 1); const o = off.update(1 / 60); assert.ok(Object.values(o).every((v) => Math.abs(v) < 1e-9), 'the player can turn it off');
  const out = { pos: [0, 0, 0], look: [0, 0, 0] }, me = { x: 0, y: 0, z: 0, height: 1.6 }, you = { x: 0, y: 0, z: 2, height: 1.7 };
  talkShot(me, you, TALK, 1, out); const right = out.pos[0]; assert.ok(out.pos[2] < 0 && out.look[2] > 1.9 && right < 0); // facing +Z, the right hand is -X
  talkShot(me, you, TALK, -1, out); assert.equal(out.pos[0], -right);
  const far = Math.hypot(out.pos[0] - 0, out.pos[2] - 2);
  talkShot(me, you, TALK, 1, out, 55); assert.ok(out.pos[0] < right - 1.5 && Math.abs(Math.hypot(out.pos[0], out.pos[2] - 2) - far) < 1e-6, 'walks around the speaker, on its own side, at the same distance');
  assert.deepEqual(talkSide(TALK, 1, () => 3.5), { side: 1, turn: 0 }, 'free on both sides: it stays where it comes from');
  assert.deepEqual(talkSide(TALK, 1, (s) => (s > 0 ? 1 : 3.5)), { side: -1, turn: 0 }, 'a wall on this side');
  assert.deepEqual(talkSide(TALK, 1, (s, t) => (t < 50 ? 1 : 3)), { side: 1, turn: 55 }, 'walls behind: it walks around');
  assert.equal(talkFov(TALK, 3.3), TALK.fov); assert.ok(talkFov(TALK, 1.2) > 50 && talkFov(TALK, 0.3) === TALK.maxFov, 'close to the face the lens opens');
  assert.equal(frameFight({ ...FIGHT, side: 0.5, aside: 0.4 }, { height: 1.4, alt: 0, hidden: 1 }).side, 0.9);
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

/** A fighter with a body of one bone and still clips, in a world that only counts what it is told. */
function dummy(id = 'goblin', extra = {}, small = null) {
  const log = { died: 0, said: [] }, D = ENEMY_DESIGN.enemies[id];
  const bone = new THREE.Bone(); bone.name = 'Root';
  const scene = new THREE.Group(); scene.add(bone);
  const names = new Set([...Object.values(D.animations), ...Object.values(D.moves).map((m) => m.clip).filter(Boolean)]);
  const animations = [...names].map((n) => new THREE.AnimationClip(n, 1, [new THREE.QuaternionKeyframeTrack('Root.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])]));
  const M = { look: ENEMY_DESIGN.look, list: [], turns: new Turns(2), hero: { pos: new THREE.Vector3(0, 0, 4), alive: true }, heroMove: { name: null, age: 9 },
    fx: { play: () => null, stop() {}, aim() {} }, vfx: { emit() {}, stream() {} }, say: (ev) => log.said.push(ev), shake() {}, ground: () => 0, slowOf: () => 1, allies: () => [], hasAlly: () => false, open: () => true,
    nav: { heading: () => null }, moveBody: (e, x, z) => { e.pos.x = x; e.pos.z = z; }, onDeath: () => { log.died++; }, ...extra };
  const e = new Fighter(M, ENEMIES[id], D, { scene, animations }, prepareMoves(D.moves, ENEMY_DAMAGE[id]), 0, 0, 0, null, small);
  M.list.push(e);
  e.wander = false; e.idleT = 1e9; // stands still: a stroll at random could turn its back on the hero, or bump into her
  return { e, M, log, run: (s) => { for (let i = 0; i < Math.round(s * 60); i++) e.update(1 / 60, M.hero); } };
}
test('an enemy killed while it lies on the ground still counts as defeated', () => {
  for (const id of ['goblin', 'wolf', 'goblin_armored', 'slime_green']) {
    const { e, log, run } = dummy(id);
    e.hurt({ damage: 1, poise: 999, heavy: true, dx: 0, dz: -1, knock: 14 }); run(0.7);
    assert.equal(e.state, 'knockdown', id);
    e.hurt({ damage: 1e6, poise: 0, dx: 0, dz: -1, knock: 0 });
    assert.equal(log.died, 1, id);
    assert.ok(e.dead);
  }
});
test('a body thrown by the last blow falls with one gravity, not two', () => {
  const { e, run } = dummy('goblin');
  e.hurt({ damage: 1e6, poise: 0, heavy: true, dx: 0, dz: -1, knock: 10 });
  const v = e.rise; let t = 0; run(1 / 60);
  while (e.alt > 0 && t < 2) { run(1 / 60); t += 1 / 60; }
  assert.ok(Math.abs(t - (2 * v) / 20) < 0.06, `in the air for ${t.toFixed(2)} s, ${((2 * v) / 20).toFixed(2)} expected`);
});

test('a sound comes from its side of the screen and dies with the distance', () => {
  const ear = { x: 10, z: 5, rx: 1, rz: 0 };
  assert.ok(ouvir(ear, 20, 5).pan > 0.7 && ouvir(ear, 0, 5).pan < -0.7);
  assert.ok(Math.abs(ouvir(ear, 10, 25).pan) < 1e-6);         // straight ahead: both ears
  assert.ok(Math.abs(ouvir(ear, 10.3, 5).pan) < 0.1);         // at the feet it does not jump to one ear
  assert.equal(ouvir(ear, 12, 5).gain, 1);
  assert.ok(ouvir(ear, 40, 5).gain < 0.45 && ouvir(ear, 40, 5).gain > 0.2);
  assert.equal(ouvir(ear, 200, 5).gain, 0);
});
test('options: every default is a value the item accepts, and what was saved is made whole', () => {
  for (const [id, i] of ITENS) assert.equal(acerta(i, i.padrao), i.padrao, id);
  assert.equal(new Set(OPCOES.flatMap((a) => a.itens.map((i) => i.id))).size, ITENS.size, 'no id twice');
  // a save from before the options: what it had stays, the rest is the default
  assert.deepEqual(completos({ sensitivity: 1.5, invertY: true, autoResolution: false }), { ...PADRAO, sensitivity: 1.5, invertY: true, autoResolution: false });
  assert.deepEqual(completos(null), PADRAO);
  assert.deepEqual(completos({ sensitivity: 'x', shake: 9, music: -1, difficulty: 'nada', calm: 1 }), { ...PADRAO, shake: 1, music: 0 });
});

test('options: presses stop at the ends of a scale, go round a choice, and are kept', () => {
  const mem = {}, store = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }, seen = [];
  const A = new Ajustes(store); A.aoMudar = (v, id) => seen.push(id);
  const S = ITENS.get('shake'), D = ITENS.get('difficulty'), I = ITENS.get('invertY');
  assert.equal(muda(S, 1, 1), 1); assert.equal(muda(S, 0.3, -1), 0.2); assert.equal(muda(S, 0, -1), 0);
  assert.equal(muda(D, 'desafio', 1), 'historia'); assert.equal(muda(D, 'historia', -1), 'desafio'); assert.equal(muda(I, false, 1), true);
  let v = 0.2; for (let i = 0; i < 56; i++) v = muda(ITENS.get('sensitivity'), v, 1);
  assert.equal(v, 3); // steps add up without crumbs
  A.por('music', 0.5); A.por('music', 0.5); A.por('difficulty', 'desafio');
  assert.deepEqual(seen, ['music', 'difficulty']);
  const B = new Ajustes(store); assert.equal(B.v.music, 0.5); assert.equal(B.v.difficulty, 'desafio');
  B.restaurar('som'); assert.equal(B.v.music, 1); assert.equal(B.v.difficulty, 'desafio');
  assert.deepEqual(new Ajustes({ getItem() { throw new Error('private'); }, setItem() { throw new Error('private'); } }).v, PADRAO);
});

test('focus: the nearest control that way, in lists and in grids', () => {
  // the boxes carry the names of a DOMRect: the menu hands over what getBoundingClientRect() returns
  const lista = [0, 1, 2, 3].map((i) => ({ x: 0, y: i * 40, width: 200, height: 36 }));
  assert.equal(vizinho(lista, -1, 0, 1), 0); assert.equal(vizinho(lista, 0, 0, 1), 1); assert.equal(vizinho(lista, 3, 0, 1), 0); assert.equal(vizinho(lista, 0, 0, -1), 3);
  assert.equal(vizinho(lista, 1, 1, 0), -1, 'nothing to the side of a list');
  // two columns of actions, two keys each
  const grade = []; for (let r = 0; r < 3; r++) for (const x of [100, 160, 400, 460]) grade.push({ x, y: r * 30, width: 50, height: 24 });
  assert.equal(vizinho(grade, 0, 1, 0), 1); assert.equal(vizinho(grade, 1, 1, 0), 2); assert.equal(vizinho(grade, 2, -1, 0), 1);
  assert.equal(vizinho(grade, 5, 0, 1), 9); assert.equal(vizinho(grade, 9, 0, 1), 1, 'round in the same column'); assert.equal(vizinho(grade, 3, 1, 0), -1);
  // from the last row to a wide button under the grid, and back
  const g2 = [...grade, { x: 100, y: 100, width: 200, height: 30 }];
  assert.equal(vizinho(g2, 8, 0, 1), 12); assert.equal(vizinho(g2, 11, 0, 1), 12); assert.equal(vizinho(g2, 12, 0, -1), 9);
});

test('gamepad: names by brand, one step at once and then a steady pace, every button known', () => {
  assert.equal(padBrand('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'sony');
  assert.equal(padBrand('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), 'nintendo');
  assert.equal(padBrand('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'xbox'); assert.equal(padBrand(), 'xbox');
  for (const [a, list] of Object.entries(PAD)) { assert.ok(a === 'menu' || ACTIONS.some((x) => x.id === a), a); for (const b of list) assert.ok(b >= 0 && b < 16); }
  const R = new Repeat({ first: 0.36, every: 0.11 }); let n = 0;
  for (let i = 0; i < 60; i++) n += R.step(1, 1 / 60);
  assert.equal(n, 7); // 1 at once, then at 0.36 s and every 0.11 s until 1 s
  assert.equal(R.step(0, 1 / 60), 0); assert.equal(R.step(-1, 1 / 60), -1);
});

/** A browser just big enough for Input: events, capture of the mouse and gamepads. `volta()` takes it away again. */
function navegador() {
  const ev = {}, dv = {}, on = (m) => (t, f) => { (m[t] ||= []).push(f); }, dispara = (m, t, e = {}) => { for (const f of m[t] || []) f({ preventDefault() {}, ...e }); };
  const pads = [], antes = {}, treme = [];
  const document = { addEventListener: on(dv), pointerLockElement: null, exitPointerLock() { document.pointerLockElement = null; dispara(dv, 'pointerlockchange'); } };
  const canvas = { requestPointerLock() { document.pointerLockElement = canvas; dispara(dv, 'pointerlockchange'); } };
  const mundo = { addEventListener: on(ev), document, navigator: { getGamepads: () => pads }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  for (const [k, value] of Object.entries(mundo)) { antes[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value, configurable: true, writable: true }); }
  const controle = (axes = [0, 0, 0, 0]) => { const p = { connected: true, mapping: 'standard', id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', axes, buttons: Array.from({ length: 17 }, () => ({ pressed: false })), vibrationActuator: { playEffect: (_, o) => { treme.push(o); } } }; pads.push(p); return p; };
  const volta = () => { for (const [k, d] of Object.entries(antes)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; };
  return { canvas, controle, treme, volta, evento: (t, e) => dispara(ev, t, e) };
}

test('input: the mouse is captured, keys count once, and leaving lets every key go', () => {
  const B = navegador();
  try {
    const I = new Input(B.canvas), vivo = []; I.onLive = (v) => vivo.push(v);
    B.evento('mousedown', { button: 0 }); assert.ok(!I.tapped('attack'), 'a click outside the game does not attack');
    I.lock(); assert.ok(I.live && I.locked);
    B.evento('keydown', { code: 'KeyW' }); B.evento('mousedown', { button: 0 }); B.evento('mousemove', { movementX: 5, movementY: -2 });
    assert.ok(I.tapped('attack') && I.held('forward')); assert.deepEqual(I.axes(), { x: 0, y: 1 }); assert.deepEqual(I.lookDelta(), { dx: 5, dy: -2 });
    I.sens.mouse = 2; assert.equal(I.lookDelta().dx, 10);
    I.endFrame(); assert.ok(!I.tapped('attack') && I.held('attack')); assert.equal(I.lookDelta().dx, 0);
    B.evento('keydown', { code: 'KeyW', repeat: true }); assert.ok(!I.hit('KeyW'), 'the repeat of the keyboard is not a press');
    I.unlock(); assert.ok(!I.live && !I.held('forward')); assert.deepEqual(vivo, [true, false]);
    // rebinding takes the key from whoever had it, and Esc is only a key while capturing
    I.bind('jump', 0, 'KeyF'); assert.deepEqual(I.bindings.interact, ['KeyE']); assert.equal(I.label('jump'), 'F'); assert.equal(I.label('interact'), 'E');
  } finally { B.volta(); }
});

test('input: in a slow frame no tap of a menu is lost, and a held key still counts once', () => {
  const B = navegador();
  try {
    const I = new Input(B.canvas), toque = (code) => { B.evento('keydown', { code }); B.evento('keyup', { code }); };
    toque('ArrowDown'); assert.equal(I.nav().y, 1, 'pressed and let go before the frame'); I.endFrame();
    toque('ArrowDown'); assert.equal(I.nav().y, 1, 'and again in the next one'); I.endFrame();
    assert.equal(I.nav().y, 0); I.endFrame();
    B.evento('keydown', { code: 'ArrowUp' }); assert.equal(I.nav().y, -1); I.endFrame(); assert.equal(I.nav().y, 0, 'still down'); I.endFrame(); B.evento('keyup', { code: 'ArrowUp' });
    toque('Enter'); assert.ok(I.nav().ok); I.endFrame(); assert.ok(!I.nav().ok);
  } finally { B.volta(); }
});

test('input: a gamepad plays without capture, menus take their presses, and pedals at rest are not hands', () => {
  const B = navegador();
  try {
    const P = B.controle([-1, 0, -1, 0]), I = new Input(B.canvas), vivo = []; I.onLive = (v) => vivo.push(v);
    const quadro = () => { I.endFrame(); };
    I.nav(); assert.equal(I.device, 'keys', 'axes that rest away from zero say nothing'); quadro();
    P.axes = [0, 0, 0, 0]; P.id = 'Xbox outro'; I.nav(); quadro();
    P.buttons[0].pressed = true; assert.ok(I.nav().ok, 'A confirms'); assert.equal(I.device, 'pad'); assert.equal(I.label('jump'), 'A');
    I.lock(); assert.ok(I.live && I.padLead && !I.locked); assert.ok(!I.jump(), 'the press that closed the menu does not jump');
    quadro(); assert.ok(!I.jump()); quadro();
    P.buttons[0].pressed = false; I.gamepad(); quadro(); P.buttons[0].pressed = true; assert.ok(I.jump(), 'the next one does'); quadro(); assert.ok(!I.jump() && I.jumpHeld());
    P.buttons[0].pressed = false; I.gamepad(); quadro();
    P.axes = [0, 1, 0, 0]; let n = 0; for (let i = 0; i < 30; i++) { n += I.nav().y; quadro(); } assert.equal(n, 3, 'half a second down the list: three steps');
    assert.ok(I.axes().y < -0.99);
    I.rumble(0.5, 0.2, 0.1); assert.deepEqual(B.treme, [{ startDelay: 0, duration: 100, strongMagnitude: 0.5, weakMagnitude: 0.2 }]);
    I.vibrate = false; I.rumble(1); assert.equal(B.treme.length, 1);
    B.evento('blur'); assert.ok(!I.live); assert.deepEqual(vivo, [true, false]);
    P.axes = [0, 0, 0, 0]; I.gamepad(); quadro(); I.gamepad(); B.evento('keydown', { code: 'KeyD' }); assert.equal(I.device, 'keys'); I.rumble(1); assert.equal(B.treme.length, 1);
  } finally { B.volta(); }
});

test('difficulty: the middle one changes nothing, the others pull to their side', () => {
  assert.deepEqual(DIFFICULTY.equilibrado, { hurt: 1, window: 1, turns: 0, regen: 1 });
  const { historia: H, desafio: D } = DIFFICULTY;
  assert.ok(H.hurt < 1 && H.window > 1 && H.turns < 0 && H.regen > 1); assert.ok(D.hurt > 1 && D.window < 1 && D.turns > 0 && D.regen < 1);
  assert.deepEqual(Object.keys(DIFFICULTY), ITENS.get('difficulty').valores.map(([id]) => id), 'the options offer each of them');
});

test('names over the heads: the nearest has the space, far ones fade, and names of the map leave the badges free', () => {
  assert.equal(forca(5), 1); assert.equal(forca(30), 0); assert.ok(forca(14) > forca(20));
  const nome = (x, y) => ({ x, y, w: 60, h: 18 }), l = arruma([nome(100, 100), nome(120, 104), nome(120, 130), nome(170, 104)]);
  assert.deepEqual(l.map((q) => q.cabe), [true, false, true, true], 'one that gave way does not push the next');
  assert.deepEqual(arruma([nome(100, 100), nome(400, 100)], [{ x: 380, y: 90, w: 90, h: 90 }]).map((q) => q.cabe), [true, false], 'the minimap was there first');
  assert.deepEqual(desvia(100, 100, 80, 18, [[300, 100]], 20), [0, 0]);
  const [dx, dy] = desvia(100, 100, 80, 18, [[100, 100]], 20); assert.ok(Math.abs(dx) >= 60 || Math.abs(dy) >= 29, 'clear of the badge');
  const p = desvia(100, 100, 80, 18, [], 20, [{ x: 100, y: 100, w: 80, h: 18 }]); assert.ok(Math.abs(p[1]) >= 20 || Math.abs(p[0]) >= 86);
});

test('stick: round dead zone, no jump at its edge, full at the end', () => {
  assert.deepEqual(stick(0.1, 0.1), { x: 0, y: 0 });
  const near = stick(0.17, 0); assert.ok(near.x > 0 && near.x < 0.03);
  const d = stick(0.7071, -0.7071); assert.ok(Math.abs(Math.hypot(d.x, d.y) - 1) < 1e-3 && d.x > 0 && d.y < 0);
  assert.ok(stick(0.5, 0, 0.16, 1.6).x < stick(0.5, 0).x);
});

// ---- the duel (SCHEMA §47)
test('the dash cut really steps: a lunge at 0 s fires once, on the first frame', () => {
  const s = new SwordState(weaponFile);
  s.press(); for (let i = 0; i < 60; i++) s.update(1 / 60);
  s.press({ dash: true });
  const seen = [];
  for (let i = 0; i < 20; i++) seen.push(...s.update(1 / 60).filter((e) => e.type === 'lunge'));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].distance, weaponFile.moves.dashcut.lunge.distance);
});

test('threats: who would be hit by a blow in the next instants, and who would not', () => {
  const cone = { hit: { shape: 'cone', range: 2, angle: 90 }, active: 0.2 }, at = { x: 0, z: 0 };
  assert.ok(threatens(cone, 0.2, 0, at, null, 0, 0, 1.8, 0.28));
  assert.ok(!threatens(cone, 0.4, 0, at, null, 0, 0, 1.8, 0.28), 'too early');
  assert.ok(!threatens(cone, 0.1, 0, at, null, 0, 0, -1.8, 0.28), 'behind it');
  assert.ok(!threatens({ ...cone, tick: 0.2 }, 0, 0, at, null, 0, 0, 1, 0.28), 'a breath is not dodged by timing');
  assert.ok(!threatens({ active: 0.2 }, 0, 0, at, null, 0, 0, 1, 0.28), 'a shout does not hit');
  const leap = { hit: { shape: 'cone', range: 1.6, angle: 120 }, active: 0.5 }, land = { x: 0, z: 8 };
  assert.ok(threatens(leap, 0, 0.1, at, land, 0, 0, 5, 0.28), 'on its way');
  assert.ok(!threatens(leap, 0, 0, at, land, 0, 0, 8, 0.1), 'still far');
  assert.ok(!threatens({ ...leap, lands: true }, 0, 0.1, at, land, 0, 0, 5, 0.28), 'only the landing hurts');
  assert.ok(threatens({ ...leap, lands: true }, 0, 0.3, at, land, 0, 0, 8.5, 0.28));
  const wave = { hit: { shape: 'wave', radius: 8, width: 1.4, height: 0.7 }, active: 1 };
  assert.ok(!threatens(wave, 0, 0, at, null, 0, 0, 4.5, 0.28), 'the ring is not there yet');
  assert.ok(threatens(wave, 0, 0.3, at, null, 0, 0, 4.5, 0.28));
  assert.ok(!threatens(wave, 0, 0.3, at, null, 0, 0, 4.5, 0.28, 2), 'jumped over');
  assert.ok(!threatens(wave, 0, 0.8, at, null, 0, 0, 4.5, 0.2), 'already past');
});

test('threats: arrows and announced blasts', () => {
  const p = { pos: new THREE.Vector3(0, 1, 0), vel: new THREE.Vector3(0, 0, 20), radius: 0.35 };
  assert.ok(flies(p, 0, 0, 5, 0.28));
  assert.ok(!flies(p, 0, 0, 10, 0.28), 'still far');
  assert.ok(!flies(p, 2, 0, 5, 0.28), 'to the side');
  assert.ok(!flies(p, 0, 3, 5, 0.28), 'over the ground below');
  assert.ok(!flies(p, 0, 0, -3, 0.28), 'already gone');
  const s = { pos: { x: 0, z: 0 }, delay: 1, t: 0.8, radius: 2 };
  assert.ok(falls(s, 1, 1, 0.28));
  assert.ok(!falls({ ...s, t: 0.5 }, 1, 1, 0.28));
  assert.ok(!falls(s, 3, 3, 0.28));
});

test('time: the world slows, the hero does not, and it comes back without a jump', () => {
  const F = new Flow();
  assert.equal(F.update(1 / 60), 1);
  F.slowTo(0.22, 0.9, 0.5, { tone: 1 });
  for (let i = 0; i < 30; i++) F.update(1 / 60);
  assert.equal(F.world, 0.22); assert.equal(F.hero, 1); assert.ok(F.mood > 0.9);
  let last = F.world, step = 0;
  for (let i = 0; i < 80; i++) { F.update(1 / 60); step = Math.max(step, F.world - last); assert.ok(F.world >= last - 1e-9); last = F.world; }
  assert.equal(F.world, 1); assert.ok(step < 0.06); assert.equal(F.mood, 0);
  F.slowTo(0.16, 0.4, 0.3, { all: true }); F.update(1 / 60);
  assert.equal(F.hero, F.world);
  F.stop(); assert.equal(F.world * F.hero, 1);
});

test('thrown to the ground: lies, gets up by itself, or at once when asked', () => {
  const run = (wants) => { const f = new Fall(); f.start(); let up = null, t = 0; for (; t < 6; t += 1 / 60) { const r = f.update(1 / 60, wants(t)); if (r === 'up') up = { t, speed: f.speed }; if (r === 'end') break; } return { up, end: t }; };
  const slow = run(() => false), fast = run((t) => t > 0.5 && t < 0.52), early = run((t) => t < 0.1);
  assert.ok(Math.abs(slow.up.t - (FALL.down + FALL.lie)) < 0.03); assert.equal(slow.up.speed, 1);
  assert.ok(Math.abs(fast.up.t - FALL.down) < 0.03, 'a press while falling is remembered'); assert.equal(fast.up.speed, FALL.rush);
  assert.ok(fast.end < slow.end - 0.8);
  assert.equal(early.up.speed, 1, 'not the press of before the blow');
});

test('finishing blow: goes through when there is room, stops in front when there is not', () => {
  const open = crossing(2, 0.5, 99), wall = crossing(2, 0.5, 2.6);
  assert.ok(open.through); assert.ok(open.distance > 2 + 0.5 + 1);
  assert.ok(!wall.through); assert.ok(wall.distance <= 2 - 0.5);
  assert.equal(crossing(1, 0.8, 0.4).distance, 0);
});

test('a broken enemy stands open: takes more, loses nothing else, and the finishing blow ignores armour and shield', () => {
  const make = () => new Actor({ hp: 1000, poise: 50, armor: 0.5, breakTime: 2.4, exposed: 1.25, staggerTime: 0.8, parts: [{ id: 's', type: 'shield', arc: [0, 70], hits: 3 }] });
  const a = make();
  const first = a.hurt({ damage: 100, poise: 60, angle: 180 });
  assert.ok(first.broken && a.broken); assert.equal(a.end, 2.4); assert.equal(first.damage, 50);
  a.invuln = 0;
  const more = a.hurt({ damage: 100, poise: 60, angle: 0 });
  assert.ok(!more.blocked, 'the shield is down'); assert.equal(more.damage, 63); assert.ok(!more.staggered); assert.ok(a.broken);
  const end = a.hurt({ damage: 100, angle: 0, finish: true });
  assert.equal(end.damage, 100); assert.ok(!a.broken); assert.equal(a.poise, a.maxPoise);
  const b = make(); b.open();
  let ended = null;
  for (let i = 0; i < 200 && !ended; i++) ended = b.update(1 / 60);
  assert.equal(ended.type, 'end'); assert.equal(b.poise, b.maxPoise); assert.ok(!b.broken);
  const c = make();
  assert.ok(!c.shove(30)); assert.ok(c.shove(30), 'deflects add up'); assert.ok(c.broken);
  assert.ok(!new Actor({ hp: 10, poise: 5 }).shove(99), 'common enemies do not stand open');
});

test('sword in hand and hit: a press waits for its moment, a broken guard asks for the button again', () => {
  const s = new SwordState(weaponFile), run = (n, held = false) => { const out = []; for (let i = 0; i < n; i++) out.push(...s.update(1 / 60, held)); return out; };
  assert.equal(s.reel('golpeada'), false, 'nothing to knock aside in the sheath');
  s.press(); run(90);
  assert.ok(s.reel('golpeada'));
  s.press(); run(10);
  assert.equal(s.state, 'golpeada');
  run(20); assert.equal(s.state, 'slash1');
  run(90); s.block(true); assert.equal(s.state, 'block');
  assert.ok(s.reel('guardaQuebrada')); assert.ok(!s.guarding);
  s.block(true); assert.ok(!s.guarding, 'still held from before'); s.block(false); run(70); s.block(true); assert.ok(s.guarding);
  s.block(false); run(5); assert.ok(s.finish());
  s.block(true); assert.ok(!s.guarding);
  const hits = run(130).filter((e) => e.type === 'hit');
  assert.equal(hits.length, 1); assert.equal(hits[0].move, 'arremate');
});

test('senses: behind and quiet is safe, face to face is not, a noise only makes them wonder', () => {
  const look = (sec, dist, seen, noise, s = new Senses()) => { let t = 0; const said = []; for (; t < sec; t += 1 / 60) { const r = s.update(1 / 60, dist, 12, seen, noise); if (r) said.push([r, t]); if (r === 'sure') break; } return { s, said, t }; };
  assert.equal(look(10, 2, false, 0).said.length, 0);
  assert.ok(look(3, 2, true, 0).t < 0.3);
  const far = look(5, 11.5, true, 0); assert.ok(far.t > 1 && far.t < 1.6); assert.equal(far.said[0][0], 'doubt');
  const ears = look(6, 4, false, NOISE.run); assert.ok(ears.said.some(([r]) => r === 'doubt')); assert.ok(!ears.said.some(([r]) => r === 'sure'));
  assert.equal(look(6, 9, false, NOISE.run).said.length, 0, 'too far to hear');
  assert.equal(look(6, 2, false, NOISE.walk).said.length, 0, 'walking up to it');
  look(12, 30, false, 0, ears.s); assert.equal(ears.s.level, 0, 'forgets');
  const S = new Senses({ cone: 90 }); assert.ok(S.inView(0, 0.7)); assert.ok(!S.inView(0, 0.9));
});

test('an enemy at rest: nothing from behind, a surprise blow counts double and wakes the others', () => {
  const { e, M, log } = dummy('goblin'), mate = dummy('goblin').e;
  M.allies = () => [mate]; M.sees = () => true; M.hero.pos.set(0, 0, -3); M.hero.noise = 0;
  for (let i = 0; i < 300; i++) { e.yaw = 0; e.wander = false; e.idleT = 9; e.update(1 / 60, M.hero); }
  assert.ok(e.unaware);
  const r = e.hurt({ damage: 10, poise: 5, dx: 0, dz: 1, knock: 2 });
  assert.ok(r.surprise); assert.equal(r.damage, 20); assert.ok(e.engaged && mate.engaged);
  const s = dummy('goblin'); s.M.sees = () => true; s.e.yaw = 0; s.M.hero.pos.set(0, 0, 3); s.run(1);
  assert.ok(s.e.engaged); assert.ok(s.log.said.includes('enemyNotice')); assert.equal(log.died, 0);
  const wall = dummy('goblin'); wall.M.sees = () => false; wall.M.hero.pos.set(0, 0, 3); wall.run(3);
  assert.ok(!wall.e.engaged, 'does not see through a wall');
});

test('an enemy knows when its own blow is about to land (perfect dodge)', () => {
  const { e, M } = dummy('goblin'); M.hero.pos.set(0, 0, 1.4); e.yaw = 0; e.wakeUp();
  e.update(1 / 60, M.hero);
  const m = e.moves.corte1; e.begin(m); e.yaw = 0;
  assert.ok(!e.menace(M.hero.pos, 0.2));
  let first = null;
  for (let t = 0; t < 2 && !e.struck; t += 1 / 60) { M.onHurtPlayer = () => 'dodge'; if (first === null && e.menace(M.hero.pos, 0.28)) first = e.actor.end - e.actor.t; e.update(1 / 60, M.hero); }
  assert.ok(first !== null && first <= 0.28 && first > 0.2);
});

test('golpe final: a câmera de lado mostra o trajeto inteiro e o inimigo; a de frente fica à esquerda dela e olha para trás', () => {
  const out = () => ({ pos: [0, 0, 0], look: [0, 0, 0], fov: 0 });
  const inside = (V, x, z, aspect) => { // is the point inside the picture, sideways?
    const fx = V.look[0] - V.pos[0], fz = V.look[2] - V.pos[2], n = Math.hypot(fx, fz), dx = x - V.pos[0], dz = z - V.pos[2];
    const ahead = (dx * fx + dz * fz) / n, side = Math.abs(dx * fz - dz * fx) / n;
    return ahead > 0 && side < ahead * Math.tan((V.fov * Math.PI) / 360) * aspect;
  };
  for (const [yaw, gap, radius, side, aspect] of [[0, 2.6, 0.45, 1, 16 / 9], [2.1, 3.6, 1.1, -1, 16 / 9], [-1.2, 3, 0.5, 1, 4 / 3]]) {
    const x = Math.sin(yaw), z = Math.cos(yaw), foe = { pos: { x: 5 + x * gap, y: 0, z: -3 + z * gap }, radius, height: 1.6 };
    const D = { from: { x: 5, y: 0, z: -3 }, x, z, side, way: { distance: gap + radius + 2.2 } }, end = [5 + x * D.way.distance, -3 + z * D.way.distance];
    const rush = finishView('rush', D, foe, FINISH_VIEW, out(), aspect);
    for (const [a, b, who] of [[5, -3, 'saída'], [foe.pos.x, foe.pos.z, 'inimigo'], [...end, 'chegada']]) assert.ok(inside(rush, a, b, aspect), `${who} fora do quadro (yaw ${yaw}, ${aspect.toFixed(2)})`);
    const pose = finishView('pose', D, foe, FINISH_VIEW, out(), aspect), ahead = (pose.pos[0] - end[0]) * x + (pose.pos[2] - end[1]) * z, left = (pose.pos[0] - end[0]) * z - (pose.pos[2] - end[1]) * x;
    assert.ok(ahead > 1 && left > 0.8, 'à frente e à esquerda, qualquer que seja o lado de onde veio');
    assert.ok(inside(pose, ...end, aspect) && inside(pose, foe.pos.x, foe.pos.z, aspect), 'ela e o inimigo no mesmo quadro');
  }
});

// ---- those that swallowed a name (SCHEMA §48)
const INKED = STORY.borrados;
test('small names: asked or seen, won, given back; the owner speaks of it afterwards', () => {
  const save = {}, h = newStory(save), b = INKED.borrados.find((q) => q.id === 'fagulha'), said = (n) => h.trocas(n).filter((t) => t.miudo || t.rotulo === b.pergunta.rotulo);
  assert.equal(h.estadoMiudo(b.id), 'calado');
  const [ask] = said(b.dono); assert.equal(ask.texto, b.pergunta.texto); assert.ok(!ask.miudo);
  h.aplicar(ask.efeitos); assert.equal(h.estadoMiudo(b.id), 'ouvido'); assert.equal(said(b.dono).length, 0, 'asked once');
  assert.ok(h.soltar(b.id)); assert.ok(!h.soltar(b.id), 'a name is freed once'); assert.equal(h.estadoMiudo(b.id), 'solto');
  const [give] = said(b.dono); assert.equal(give.miudo, b.id); assert.ok(give.rotulo.includes(b.nome));
  assert.equal(h.fala(b.dono)?.texto === b.depois, false);
  const out = h.aplicar(give.efeitos); assert.equal(h.estadoMiudo(b.id), 'entregue'); assert.equal(h.entregues, 1); assert.equal(said(b.dono).length, 0);
  assert.ok(JSON.stringify(out).includes('nomeEntregue'), 'it is heard');
  assert.equal(newStory(JSON.parse(JSON.stringify(save))).estadoMiudo(b.id), 'entregue', 'kept in the save');
  assert.ok([b.depois, ...STORY.missoes.falas.filter((f) => f.npc === b.dono).map((f) => f.texto)].includes(h.fala(b.dono).texto));
});
// ---- what people say (SCHEMA §40)
test('lines: a clue first, then what is new, then around; the save remembers what was heard', () => {
  const D = { ...STORY, missoes: { missoes: [], falas: [
    { npc: 'a', quando: { marca: 'x' }, texto: 'Nova.' }, { npc: 'a', quando: { noite: true }, texto: 'Pista.', pista: 'ronco' }, { npc: 'a', texto: 'Velha.' }, { npc: 'b', quando: { marca: 'x' }, texto: 'Só depois.' }] }, borrados: null };
  const save = {}, box = { noite: false }, h = new Historia(D, save, () => {}, () => box), ouvir = (n) => { const l = h.fala(n); h.disse(n, l); return l?.texto; };
  assert.equal(h.novidade('a'), false, 'nobody calls whoever never talked to them');
  assert.deepEqual([ouvir('a'), ouvir('a')], ['Velha.', 'Velha.']); assert.equal(ouvir('b'), undefined); assert.equal(h.novidade('a'), false);
  h.aplicar({ marca: 'x' }); assert.ok(h.novidade('a') && h.novidade('b'));
  assert.deepEqual([ouvir('a'), ouvir('a'), ouvir('a'), ouvir('a')], ['Nova.', 'Velha.', 'Nova.', 'Velha.']); assert.equal(h.novidade('a'), false);
  box.noite = true; assert.equal(ouvir('a'), 'Pista.'); assert.equal(ouvir('a'), 'Pista.', 'until the clue is read'); h.aplicar({ pista: 'ronco' });
  assert.deepEqual([ouvir('a'), ouvir('a'), ouvir('a')], ['Velha.', 'Nova.', 'Pista.']);
  const again = new Historia(D, JSON.parse(JSON.stringify(save)), () => {}, () => box); assert.equal(again.novidade('a'), false); assert.ok(again.novidade('b'));
});
test('lines: every chapter gives the people of the world something new to say', () => {
  const save = {}, h = newStory(save), gente = [...new Set(STORY.missoes.falas.map((f) => f.npc))], ouvirTudo = () => { for (const n of gente) for (let i = 0; i < 9; i++) h.disse(n, h.fala(n)); };
  const vila = gente.filter((n) => n.startsWith('avelume/')), novos = {};
  ouvirTudo();
  for (const m of [['moinho'], ['ponte'], ['farol'], ['bento', 'mina'], ['astronomo'], ['selo'], ['fim', 'fim-ninguem']]) {
    h.aplicar({ marca: m }); const quem = gente.filter((n) => h.novidade(n)); novos[m[0]] = quem.length;
    assert.ok(quem.length >= 2 && (m[0] === 'selo' || quem.some((n) => vila.includes(n))), `${m[0]}: ${quem.join(', ') || 'ninguém'}`);
    ouvirTudo();
  }
  assert.ok(novos.fim >= 8, `o final muda o mundo: ${JSON.stringify(novos)}`);
  const textos = STORY.missoes.falas.map((f) => f.texto); assert.equal(new Set(textos).size, textos.length, 'fala repetida');
});
test('speech: letters come out at the pace of the voice, resting at the full stops', () => {
  const falar = (texto, contado) => { const F = new Fluxo(texto, null, contado); let t = 0, n = 0; while (!F.fim && t < 60) { if (F.anda(1 / 60)) n++; t += 1 / 60; } return { t, n, F }; };
  const seco = falar('a'.repeat(52)), pausa = falar(`${'a'.repeat(25)}. ${'a'.repeat(25)}`), virgula = falar(`${'a'.repeat(25)}, ${'a'.repeat(25)}`);
  assert.ok(Math.abs(seco.t - 1) < 0.06, `${seco.t}`); assert.ok(pausa.t - seco.t > RITMO.ponto * 0.9 && virgula.t - seco.t < RITMO.ponto * 0.6);
  assert.ok(seco.n >= 6 && seco.n <= 9, `${seco.n} sílabas em 1 s`);
  assert.equal(falar('bcdfg').n, 0); assert.equal(falar('◆ Vá até o moinho').n, 0, 'a task has no voice');
  const conto = falar('Ele abre a mão. “Era meu.” Vai embora.', true), so = falar('Era meu.'); assert.ok(conto.n >= 1 && conto.n <= so.n + 1, 'only what is said aloud sounds');
  const F = new Fluxo('Uma frase inteira.'); F.anda(0.05); F.completa(); assert.ok(F.fim && !F.voz); assert.equal(F.anda(1), 0);
  const largo = new Fluxo('Uma frase. Outra frase.'); largo.anda(30); assert.ok(largo.fim, 'one slow frame loses nothing');
});

// ---- scenes (SCHEMA §50)
test('scenes: shots in order, each action once at its time, whatever the frame rate; a loop comes back to the start', () => {
  const planos = [{ tempo: 1, acoes: [{ t: 0, id: 'a' }, { t: 0.5, id: 'b' }] }, { tempo: 0.5, acoes: [{ id: 'c' }, { t: 0.4, id: 'd' }] }, { tempo: 1 }];
  for (const dt of [1 / 144, 1 / 60, 1 / 12, 0.3]) {
    const R = new Roteiro(planos), feitas = []; let novos = 0, t = 0;
    while (!R.fim && t < 9) { const o = R.anda(dt); novos += o.novo; feitas.push(...o.acoes.map((a) => a.id)); t += dt; }
    assert.equal(novos, 3); assert.equal(feitas.join(''), 'abcd', `dt ${dt}`); assert.ok(t < 2.5 + 4 * dt + 0.3);
  }
  const L = new Roteiro(planos.slice(1), true); for (let i = 0; i < 600; i++) L.anda(1 / 60); assert.ok(!L.fim);
  const P = new Roteiro(planos); P.anda(0.1); const o = P.passa(); assert.ok(o.novo); assert.deepEqual(o.acoes.map((a) => a.id), ['c'], 'the next shot begins whole'); P.passa(); P.passa(); assert.ok(P.fim);
  assert.deepEqual(ponto([[0, 0, 0], [2, 4, 6]], 0.5), [1, 2, 3]); assert.deepEqual(ponto([1, 2, 3], 0.7), [1, 2, 3]); assert.equal(numero([40, 30], 0.5), 35); assert.equal(numero(42, 0.5), 42);
  const E = { tempo: 4, entra: 1, sai: 2 }; assert.equal(escuro(E, 0), 1); assert.equal(escuro(E, 1.5), 0); assert.equal(escuro(E, 4), 1); assert.equal(escuro({ tempo: 4 }, 0), 0);
});

test('small names: won before being asked for, the owner can still take it back', () => {
  for (const b of INKED.borrados) {
    const h = newStory(); h.soltar(b.id);
    const give = h.trocas(b.dono).filter((t) => t.miudo); assert.equal(give.length, 1, b.id); h.aplicar(give[0].efeitos);
    assert.equal(h.estadoMiudo(b.id), 'entregue'); assert.equal(h.premioMiudo(), null, 'one name is no set');
  }
});
test('small names: the prizes come at their count, once each, and the last one closes the set', () => {
  const h = newStory(), got = [];
  INKED.borrados.forEach((b, i) => {
    h.soltar(b.id); const t = h.trocas(b.dono).find((q) => q.miudo === b.id); h.aplicar(t.efeitos);
    const P = h.premioMiudo(); if (P) { got.push(i + 1); h.aplicar(P.efeitos); }
  });
  assert.deepEqual(got, Object.keys(INKED.premios).map(Number)); assert.equal(got.at(-1), INKED.borrados.length);
  assert.ok(h.marca('todos-miudos')); for (const r of ['reticencias', 'pano-de-recados', 'letra-miuda']) assert.ok(h.s.recompensas.includes(r), r);
});

/** An inked fighter that only uses the powers given. */
function inked(id, poderes, extra = {}) {
  const b = { id: 'x', nome: 'X', poderes }, log = { strikes: [], hurt: [], name: 0 };
  const d = dummy(id, { tinta: INKED, strikeAt: (o) => log.strikes.push(o), stand: () => 0, onHurtPlayer: (n) => log.hurt.push(n), onName: () => { log.name++; }, ...extra }, { ...INKED.corpo, tinta: b });
  Object.assign(d.M.hero, { yaw: 0 }); d.e.yaw = 0; d.e.actor.set('aggro'); d.e.brain.rest = 1e9;
  return { ...d, ink: log, T: d.e.ink };
}
test('ink: nothing touches it while it rises from the pool or dives, and it comes up behind the hero', () => {
  const { e, run, T, M } = inked('goblin', ['mergulho']), hit = { damage: 5, poise: 1, dx: 0, dz: -1, knock: 0 };
  T.rise(); assert.ok(e.away); assert.equal(e.hurt(hit), null, 'under the ink'); run(1); assert.ok(!e.away); assert.equal(T.sunk, 0);
  for (let i = 0; i < INKED.mergulho.golpes; i++) { run(0.35); assert.ok(e.hurt(hit)); }
  let t = 0; while (!e.away && t < 1) { run(1 / 60); t += 1 / 60; }
  assert.ok(e.away, 'hit enough times, it sinks'); assert.equal(e.hurt(hit), null);
  t = 0; while (e.away && t < 3) { run(1 / 60); t += 1 / 60; }
  const { desce, some, sobe } = INKED.mergulho; assert.ok(Math.abs(t - (desce + some + sobe)) < 0.05, `${t}`);
  assert.ok(e.pos.z < M.hero.pos.z - 1.5 && Math.abs(e.pos.x - M.hero.pos.x) < 0.2, 'behind her'); run(0.1); assert.ok(e.hurt(hit), 'and it can be hit again');
});
test('ink: a blot opens where the hero stood, with time to leave', () => {
  const { e, run, ink, T, M } = inked('goblin', ['respingo']); T.blotT = 0;
  run(INKED.respingo.passo * INKED.respingo.quantos + 0.1); assert.equal(ink.strikes.length, INKED.respingo.quantos);
  for (const s of ink.strikes) { assert.ok(s.delay >= 0.6 && Math.hypot(s.pos.x - M.hero.pos.x, s.pos.z - M.hero.pos.z) < 0.01 && s.zone && s.warn); assert.equal(s.source, e); }
});
test('ink: the echo gives the same blow again where it was, and misses whoever left', () => {
  for (const [away, hits] of [[0, 1], [6, 0]]) {
    const { e, run, ink, M, T } = inked('goblin', ['eco']); M.hero.pos.set(0, 0, 1.2);
    const m = Object.values(e.moves).find((q) => q.hit?.shape === 'cone'); T.echo(m); assert.equal(T.echoes.length, 1);
    M.hero.pos.z += away; run(INKED.eco.atraso + 0.1); assert.equal(ink.hurt.length, hits, `${away} m away`); assert.equal(T.echoes.length, 0);
    if (hits) assert.ok(Math.abs(ink.hurt[0] - m.damage * INKED.eco.dano * INKED.corpo.damage) < 1e-6, 'weaker than the blow itself');
  }
});
test('ink: it runs off a dying body and frees the name once', () => {
  const { e, run, ink, T, log } = inked('skeleton', ['eco']);
  e.hurt({ damage: 1e6, poise: 0, dx: 0, dz: -1, knock: 2 }); assert.equal(log.died, 1); assert.ok(e.dead); assert.equal(ink.name, 0);
  let last = 1; for (let i = 0; i < 240 && !T.freed; i++) { run(1 / 60); assert.ok(T.cover <= last + 1e-9); last = T.cover; }
  assert.equal(T.cover, 0); assert.equal(ink.name, 1); run(1); assert.equal(ink.name, 1);
});
test('a flying dot turns, finds who missed the blow and never orbits', () => {
  for (const [x, z] of [[0, 3], [2, 1], [-1, 6], [0, -2]]) for (const side of [-1, 0, 1]) {
    const p = new THREE.Vector3(0, 1.35, 0), a = Math.PI + side * 0.9, v = new THREE.Vector3(Math.sin(a), 0.8, Math.cos(a)).setLength(6), goal = new THREE.Vector3(x, 0.8, z);
    let age = 0, hit = false; for (; age < 2.6 && !hit; age += 1 / 60) { homeIn(v, p, goal, age, 1 / 60, 17, 2.6); p.addScaledVector(v, 1 / 60); hit = p.distanceTo(goal) < 0.8; }
    assert.ok(hit && age < 1.1, `${x},${z} side ${side}: ${age.toFixed(2)} s`);
  }
});
test('an arrow sent back bursts on whoever it hits', () => {
  const { e, M } = dummy('goblin'), burst = []; M.group = new THREE.Group(); M.vfx.emit = (ev) => burst.push(ev); M.heroSize = 0.35;
  M.terrain = { heightAt: () => -50 }; M.collision = { raycast: () => Infinity }; M.onDeflected = (foe, n, dx, dz) => foe.hurt({ damage: n, poise: 1, dx, dz, knock: 0 });
  const P = new Projectiles(M, ENEMY_DESIGN.projectiles); M.projectiles = P;
  P.add({ kind: 'flecha', team: 'hero', pos: new THREE.Vector3(0, 0.9, 3), vel: new THREE.Vector3(0, 0, -20), gravity: 0, radius: 0.3, life: 2, burst: 'arrowHit', damage: 12 });
  const hp = e.actor.hp; for (let i = 0; i < 30 && P.list.length; i++) P.update(1 / 60, M.hero);
  assert.ok(e.actor.hp < hp, 'it hurts'); assert.ok(burst.includes('arrowHit'), 'and it is seen'); assert.equal(P.list.length, 0);
});

// ---------------------------------------------------------------- feet on the ground (SCHEMA §49)
const PE = { footLock: 0.12, footBrush: 4 }, QUADRO = 1 / 60;
/** One frame of a sole whose pose wants the ankle at x (up: m above a planted foot); returns where the ankle really is. */
const pisa = (s, x, { up = 0, base = 0, turning = false, free = false } = {}) => {
  s.update({ x, y: base + 0.144 + up, z: 0 }, { x, y: base + 0.06 + up, z: 0.13 }, base, QUADRO, PE, turning, free);
  return x + s.dx;
};

test('a planted sole does not slide with the pose', () => {
  const s = new Sole();
  for (let i = 0; i <= 20; i++) assert.ok(Math.abs(pisa(s, i * 0.0025)) < 1e-9);
  assert.ok(s.on);
});

test('a pose that jumps 20 cm away becomes a short step: slow to leave, lifted, and it holds where it lands', () => {
  const s = new Sole(); pisa(s, 0); pisa(s, 0);
  let last = 0, most = 0, high = 0;
  for (let i = 0; i < 14; i++) { const x = pisa(s, 0.2); if (i < 2) assert.ok(Math.abs(x) < 0.015, `quadro ${i}: ${x}`); most = Math.max(most, Math.abs(x - last)); high = Math.max(high, s.up); last = x; }
  assert.ok(most < 0.05, `maior passo num quadro: ${most}`);
  assert.ok(high > 0.04 && s.up === 0);
  assert.ok(Math.abs(last - 0.2) < 0.005 && s.on);
  assert.ok(Math.abs(pisa(s, 0.23) - last) < 1e-9);
});

test('a planted sole forgives a 2 cm rise of the clip and lets go of a real step', () => {
  const s = new Sole(); pisa(s, 0);
  pisa(s, 0.01, { up: 0.02 }); assert.ok(s.on);
  pisa(s, 0.02, { up: 0.05 }); assert.ok(!s.on);
  pisa(s, 0.02, { up: 0.02 }); assert.ok(!s.on); // to plant again it has to come down for real
});

test('on stairs the foot goes to its own step, once: nothing is added on top of it', () => {
  const s = new Sole(), escada = (x) => (x > 0.3 ? 0.18 : 0); let off = 0;
  for (let i = 0; i < 30; i++) { pisa(s, 0.4); off = s.feel(escada, 0.4, 0, 0, 0.13, 0, QUADRO); }
  assert.ok(Math.abs(off - 0.18) < 0.002 && s.rise === 0 && s.on);
  for (let i = 0; i < 40; i++) { pisa(s, 0.4); s.feel((x, z) => (z > 0.05 ? 0.18 : 0), 0.4, 0, 0, 0.13, 0, QUADRO); }
  assert.ok(Math.abs(s.g - 0.18) < 0.002 && Math.abs(s.tilt) < 0.01, 'toes over the edge: the sole stands on the higher side, level');
});

test('the sole lies along the slope', () => {
  const s = new Sole(), k = Math.tan(0.35); // 20 degrees up ahead
  for (let i = 0; i < 40; i++) { pisa(s, 0); s.feel((x, z) => z * k, 0, 0, 0, 0.13, 0, QUADRO); }
  assert.ok(Math.abs(s.tilt - 0.35) < 0.01 && Math.abs(s.roll) < 0.01);
});

/** A body of 1.7 m with two legs (or none), as the enemies are built. */
function corpo(pernas) {
  const o = new THREE.Object3D(), osso = {}, por = (pai, nome, x, y, z) => { const b = new THREE.Object3D(); b.position.set(x, y, z); pai.add(b); return (osso[nome] = b); };
  if (pernas) for (const s of [-1, 1]) por(por(por(por(o, `Raiz${s}`, 0, 0, 0), `Coxa${s}`, s * 0.13, 0.9, 0), `Joelho${s}`, 0, -0.42, 0.03), `Pé${s}`, 0, -0.38, -0.03);
  return { o, osso, f: new Footing(o, (n) => osso[n], 1.7, 0.45) };
}
const apoia = (b, chao, yaw = 0, n = 60) => {
  const W = { ground: (x, z) => chao(x, z) }, pos = new THREE.Vector3();
  const limpa = Object.values(b.osso).map((x) => x.quaternion.clone());
  for (let i = 0; i < n; i++) { b.o.position.copy(pos); b.o.rotation.y = yaw; Object.values(b.osso).forEach((x, j) => x.quaternion.copy(limpa[j])); b.f.update(QUADRO, pos, yaw, W, true); }
  b.o.updateMatrixWorld(true);
};

test('two legs on a hillside: each foot reaches its own ground and the body stays upright', () => {
  const b = corpo(true), k = Math.tan(0.35), chao = (x) => x * k;
  apoia(b, chao);
  for (const s of [-1, 1]) { const p = b.osso[`Pé${s}`].getWorldPosition(new THREE.Vector3()); assert.ok(Math.abs(p.y - 0.1 - chao(p.x)) < 0.012, `pé ${s}: ${p.y - 0.1 - chao(p.x)}`); }
  assert.ok(b.o.rotation.x === 0 && b.o.rotation.z === 0 && b.f.drop < -0.02);
});

test('on level ground the footing does not touch the clip', () => {
  const b = corpo(true); apoia(b, () => 0);
  for (const x of Object.values(b.osso)) assert.ok(x.quaternion.angleTo(new THREE.Quaternion()) < 1e-6);
  assert.equal(b.o.position.y, 0);
});

test('without legs the whole body leans with the slope, and a ledge is not a slope', () => {
  const k = Math.tan(0.35), sobe = corpo(false); apoia(sobe, (x, z) => z * k);
  assert.ok(Math.abs(sobe.o.rotation.x + 0.35) < 0.01 && Math.abs(sobe.o.rotation.z) < 0.01);
  const lado = corpo(false); apoia(lado, (x, z) => z * k, Math.PI / 2); // facing +x, the hill rises to its right
  assert.ok(Math.abs(lado.o.rotation.x) < 0.01 && Math.abs(Math.abs(lado.o.rotation.z) - 0.35) < 0.01);
  const borda = corpo(false); apoia(borda, (x, z) => (z > 0.2 ? 3 : 0));
  assert.ok(Math.abs(borda.o.rotation.x) < 1e-6);
});

test('changing clips, the hips sink together with the knees: the foot stays near the ground', () => {
  /** Largest distance from the foot to the ground while standing turns into a deep crouch. */
  const run = (placed) => {
    const root = new THREE.Object3D(), hips = new THREE.Object3D(), knee = new THREE.Object3D(), foot = new THREE.Object3D(), X = new THREE.Vector3(1, 0, 0);
    root.add(hips); hips.add(knee); knee.position.y = -0.5; knee.add(foot); foot.position.y = -0.5;
    const pose = (a) => { hips.position.y = Math.cos(a); hips.quaternion.setFromAxisAngle(X, a); knee.quaternion.setFromAxisAngle(X, -2 * a); };
    const I = new Inercia([root, hips, knee], root, [], placed ? [hips] : []); let worst = 0;
    pose(0); I.update(QUADRO); pose(0); I.update(QUADRO); I.pede(0.8);
    for (let i = 0; i < 60; i++) { pose(1); I.update(QUADRO); root.updateMatrixWorld(true); worst = Math.max(worst, Math.abs(foot.getWorldPosition(new THREE.Vector3()).y)); }
    assert.ok(Math.abs(hips.position.y - Math.cos(1)) < 1e-3); // the new clip in the end
    return worst;
  };
  const before = run(false), now = run(true); // what is left is the curve of the leg itself (angles and height change along different lines)
  assert.ok(before > 0.4, `sem suavizar o quadril: ${before}`);
  assert.ok(now < 0.12, `pé a ${now} m do chão`);
});

// ---------------------------------------------------------------- the ink line and the light shadow of the bodies (SCHEMA §52)
/** A geometry bound to two bones: the first below y = 0, the second above. */
const bound = (g) => {
  const P = g.attributes.position, j = new Uint16Array(P.count * 4), w = new Float32Array(P.count * 4);
  for (let i = 0; i < P.count; i++) { const up = P.getY(i) > 0; j[i * 4] = up ? 1 : 0; j[i * 4 + 1] = up ? 0 : 1; w[i * 4] = 0.75; w[i * 4 + 1] = 0.25; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(j, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
  return g;
};
const inkOf = (r, k = 1) => (i, out) => { out[0] = r; out[1] = out[2] = 0; out[3] = k; };

test('shell: a hard-edged box is welded and its corners point outwards, so the line does not open there', async () => {
  await cascaPronta;
  const g = casca([{ geometry: bound(new THREE.BoxGeometry(1, 1, 1)), ink: inkOf(1) }], { ratio: 1, error: 0 }), P = g.attributes.position, N = g.attributes.normal;
  assert.equal(P.count, 8, 'eight corners instead of twenty-four');
  assert.equal(g.index.count / 3, 12);
  for (let i = 0; i < 8; i++) assert.ok(Math.abs(N.getX(i) * Math.sign(P.getX(i)) - 1 / Math.sqrt(3)) < 1e-3 && Math.abs(N.getY(i) * Math.sign(P.getY(i)) - 1 / Math.sqrt(3)) < 1e-3, 'along the diagonal');
});

test('shell: two pieces become one light mesh that keeps the shape, the bones and the ink of each', async () => {
  await cascaPronta;
  const far = new THREE.SphereGeometry(0.5, 48, 32).translate(3, 0, 0), all = 2 * new THREE.SphereGeometry(0.5, 48, 32).index.count / 3;
  const g = casca([{ geometry: bound(new THREE.SphereGeometry(0.5, 48, 32)), ink: inkOf(1, 1) }, { geometry: bound(far), ink: inkOf(0.2, 0.4) }], { ratio: 0.3, error: 0.02 });
  const { position: P, normal: N, skinIndex: J, skinWeight: W, aTraco: A } = g.attributes;
  assert.ok(g.index.count / 3 <= all * 0.31, `${g.index.count / 3} of ${all}`);
  for (let i = 0; i < P.count; i++) {
    const two = P.getX(i) > 1.5, x = P.getX(i) - (two ? 3 : 0), r = Math.hypot(x, P.getY(i), P.getZ(i));
    assert.ok(Math.abs(r - 0.5) < 0.021, 'on the sphere');
    assert.ok((N.getX(i) * x + N.getY(i) * P.getY(i) + N.getZ(i) * P.getZ(i)) / r > 0.97, 'the normal points out');
    assert.equal(J.getX(i), P.getY(i) > 0 ? 1 : 0, 'its strongest bone comes first'); assert.ok(Math.abs(W.getX(i) - 0.75) < 1e-6);
    assert.ok(Math.abs(A.getX(i) - (two ? 0.2 : 1)) < 0.01 && Math.abs(A.getW(i) - (two ? 0.4 : 1)) < 0.01, 'colour and width of its own piece');
  }
});

test('shell: cloth cut by its texture is cut in the shell too', () => {
  const g = recorta(bound(new THREE.PlaneGeometry(1, 1, 4, 4)), (u) => u < 0.6), P = g.attributes.position, W = g.attributes.skinWeight, I = g.index;
  const v = (i) => new THREE.Vector3().fromBufferAttribute(P, I.getX(i)); let area = 0;
  for (let i = 0; i < I.count; i += 3) { const t = new THREE.Triangle(v(i), v(i + 1), v(i + 2)); area += t.getArea(); assert.ok(Math.max(t.a.x, t.b.x, t.c.x) < 0.1 + 1 / 32 + 1e-6, 'nothing beyond the cut'); }
  assert.ok(Math.abs(area - 0.6) < 0.02, `area ${area}`);
  for (let i = 0; i < W.count; i++) assert.ok(Math.abs(W.getX(i) + W.getY(i) + W.getZ(i) + W.getW(i) - 1) < 1e-6);
});

test('shell: it follows the skeleton of the body, takes over its shadow and can be left out', async () => {
  await cascaPronta;
  const bones = [new THREE.Bone(), new THREE.Bone()], root = new THREE.Group(); bones[0].add(bones[1]); root.add(bones[0]); root.updateMatrixWorld(true);
  const parts = [0, 2].map((x) => { const m = new THREE.SkinnedMesh(bound(new THREE.BoxGeometry(1, 1, 1).translate(x, 0, 0)), new THREE.MeshStandardMaterial()); m.castShadow = true; root.add(m); m.bind(new THREE.Skeleton(bones), new THREE.Matrix4()); return m; });
  assert.equal(contorno(root, traco(undefined)), null, 'no numbers, no shell');
  assert.equal(contorno(root, traco({ width: 1 }, false)), null, 'one kind can go without');
  assert.ok(parts.every((m) => m.castShadow));
  const shell = contorno(root, traco({ color: '#102030', ratio: 1, error: 0 }, { width: 2 }));
  assert.equal(shell.skeleton, parts[0].skeleton); assert.equal(parts[1].skeleton, parts[0].skeleton, 'one skeleton for all');
  assert.ok(shell.castShadow && parts.every((m) => !m.castShadow));
  assert.equal(shell.geometry.attributes.position.count, 16);
  assert.equal(contorno(root, traco({ color: '#102030', ratio: 1, error: 0 }, { width: 5 })).geometry, shell.geometry, 'the same shape is made once');
});

// ---------------------------------------------------------------- light copies of plants and rocks, and what never moves (SCHEMA §37)
test('light copies: each step has fewer triangles, and every tree is drawn exactly once, by the copy of its distance', async () => {
  await lodReady;
  const tree = new THREE.SphereGeometry(1, 40, 30), far = [{ distance: 40, ratio: 0.4 }, { distance: 90, ratio: 0.1 }], lights = copies(tree, far);
  const T = (g) => g.index.count / 3; assert.ok(T(lights[0]) < T(tree) * 0.5 && T(lights[1]) < T(lights[0]) * 0.5, `${T(tree)} ${T(lights[0])} ${T(lights[1])}`);
  const places = Array.from({ length: 30 }, (_, i) => new THREE.Matrix4().makeTranslation(i * 5, 0, 0));
  const { meshes, lod } = instanced(tree, lights, new THREE.MeshBasicMaterial(), places, null, { far, castShadow: true });
  const where = () => meshes.map((m) => Array.from({ length: m.count }, (_, i) => m.instanceMatrix.array[i * 16 + 12] / 5));
  lod.update(new THREE.Vector3(0, 0, 0)); lod.show(true);
  assert.deepEqual(where().map((w) => w.length), [9, 10, 11], 'nearer than 40 (+2.5), than 90 (+2.5), and the rest');
  assert.deepEqual(where().flat().sort((a, b) => a - b), places.map((_, i) => i), 'nobody missing, nobody twice');
  lod.update(new THREE.Vector3(150, 0, 0)); assert.deepEqual(where()[0].slice().sort((a, b) => a - b), [23, 24, 25, 26, 27, 28, 29], 'the near ones are now at the other end (coming back takes 2.5 m more)');
  lod.update(new THREE.Vector3(1000, 0, 0)); lod.show(true); assert.deepEqual(meshes.map((m) => m.visible), [false, false, true], 'all far: one draw');
});

test('light copies: a step back of a metre does not swap the copy again', () => {
  const g = new THREE.BoxGeometry(), one = [new THREE.Matrix4()], { lod } = instanced(g, [g, g], new THREE.MeshBasicMaterial(), one, null, { far: [{ distance: 40 }, { distance: 90 }], castShadow: false });
  const at = (d) => { lod.update(new THREE.Vector3(d, 0, 0)); return lod.step[0]; };
  assert.deepEqual([at(30), at(41.5), at(44), at(39), at(36), at(91), at(95), at(88.5), at(80)], [0, 0, 1, 1, 0, 1, 2, 2, 1]);
});

test('what never moves is left alone; what is hidden waits, and is in place again when it shows', () => {
  const scene = new THREE.Scene(), rock = new THREE.Group(), stone = new THREE.Object3D(), man = new THREE.Group(), hand = new THREE.Object3D();
  scene.matrixAutoUpdate = false; rock.add(stone); stone.position.set(1, 2, 3); man.add(hand); hand.position.y = 1; scene.add(still(rock), whenShown(man)); scene.updateMatrixWorld();
  assert.equal(stone.matrixWorld.elements[13], 2); assert.equal(hand.matrixWorld.elements[13], 1);
  man.visible = false; man.position.x = 5; stone.position.y = 9; scene.updateMatrixWorld();
  assert.equal(hand.matrixWorld.elements[12], 0); assert.equal(stone.matrixWorld.elements[13], 2);
  man.visible = true; scene.updateMatrixWorld(); assert.equal(hand.matrixWorld.elements[12], 5);
});

test('roofs: the two slopes hold, the ceiling under them, the low table and the walls do not', () => {
  const quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
  const slopes = [...quad([0, 3, 0], [0, 3, 4], [2, 5, 4], [2, 5, 0]), ...quad([2, 5, 0], [2, 5, 4], [4, 3, 4], [4, 3, 0])];
  const rest = [...quad([0, 2.9, 0], [0, 2.9, 4], [4, 2.9, 4], [4, 2.9, 0]), ...quad([6, 1, 0], [6, 1, 2], [8, 1, 2], [8, 1, 0]), ...quad([0, 0, 0], [0, 3, 0], [4, 3, 0], [4, 0, 0])];
  assert.deepEqual([...roofTriangles(new Float32Array([...slopes, ...rest]), () => 0, () => 0)], slopes);
  assert.equal(roofTriangles(new Float32Array(slopes), (x, z, y) => y - 0.3, () => 0).length, 0, 'already solid: nothing to add');
});
