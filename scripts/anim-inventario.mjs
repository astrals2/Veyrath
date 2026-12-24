// Inventário reprodutível de referências reais e trilhas de animação. Não precisa do Vite.
// node scripts/anim-inventario.mjs [--original=58d976d] [--md=pasta/inventario.md] [--exigir-v2]
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';

const op = Object.fromEntries(process.argv.slice(2).map((x) => x.replace(/^--/, '').split('=')));
const json = (nome) => JSON.parse(readFileSync(`design/${nome}.json`, 'utf8'));
const a = json('character/hero').animations, w = json('character/weapon');
const { enemies } = json('game/enemies'), { npcs } = json('game/npcs');
const original = op.original || '58d976d', exigir = Object.hasOwn(op, 'exigir-v2');
const antes = (f) => execFileSync('git', ['show', `${original}:design/${f}`], { maxBuffer: 64 * 1024 * 1024 });
const inicial = JSON.parse(antes('character/hero.json')).animations;
const cache = new Map(), antigos = new Set(), erros = [];
const digest = () => createHash('sha256');
const verificar = (ok, p) => { if (!ok) erros.push(p); };
function abrir(f, base = false) {
  const chave = `${base}/${f}`;
  if (cache.has(chave)) return cache.get(chave);
  const buf = base ? antes(f) : readFileSync(`design/${f}`);
  assert.equal(buf.subarray(0, 4).toString(), 'glTF', f);
  assert.equal(buf.readUInt32LE(8), buf.byteLength, f);
  const fim = 20 + buf.readUInt32LE(12), g = JSON.parse(buf.subarray(20, fim));
  const dados = buf.subarray(fim + 8);
  const bloco = (i) => {
    const v = g.bufferViews[i];
    return dados.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  };
  const numeros = (i) => {
    const acc = g.accessors[i], b = bloco(acc.bufferView);
    assert.equal(acc.componentType, 5126, f);
    const mult = { SCALAR: 1, VEC3: 3, VEC4: 4 }[acc.type];
    assert.ok(mult && !g.bufferViews[acc.bufferView].byteStride, f);
    return new Float32Array(b.buffer, b.byteOffset + (acc.byteOffset || 0), mult * acc.count);
  };
  const clipes = new Map();
  for (const c of g.animations) {
    const d = digest(), trilhas = new Map();
    for (const { sampler, target: { node, path } } of c.channels) {
      const s = c.samplers[sampler], nome = `${g.nodes[node].name}/${path}`;
      const tempos = numeros(s.input), valores = numeros(s.output);
      d.update(nome).update(tempos).update(valores);
      assert.ok(!trilhas.has(nome), `${f} / ${c.name} / ${nome}`);
      trilhas.set(nome, { tempos, valores, interpolacao: s.interpolation || 'LINEAR' });
    }
    assert.ok(!clipes.has(c.name), f);
    clipes.set(c.name, { trilhas, hash: d.digest('hex') });
  }
  // Só comparar conteúdo referenciado pelo modelo, independente da posição do BIN de animações.
  const corpo = digest();
  corpo.update(JSON.stringify([g.scenes, g.nodes, g.meshes, g.skins, g.materials, g.images, g.textures, g.samplers]));
  const verificarDados = (i) => {
    const { bufferView, ...acc } = g.accessors[i];
    corpo.update(JSON.stringify(acc)).update(bloco(bufferView));
  };
  for (const m of g.meshes || []) for (const p of m.primitives) {
    if (p.indices != null) verificarDados(p.indices);
    for (const t of [p.attributes, ...(p.targets || [])]) for (const i of Object.values(t)) verificarDados(i);
  }
  for (const s of g.skins || []) if (s.inverseBindMatrices != null) verificarDados(s.inverseBindMatrices);
  for (const i of g.images || []) if (i.bufferView != null) corpo.update(bloco(i.bufferView));
  const glb = { g, clipes, corpo: corpo.digest('hex') };
  cache.set(chave, glb);
  return glb;
}
for (const s of inicial.sources) for (const c of abrir(s.file, true).clipes.values()) antigos.add(c.hash);
const lacos = new Set('idle walk run sprint fall plummet air swimIdle swim swimSprint glide climbIdle climb climbSide slide helm stance.guard stance.carry'.split(' '));
const mapa = inicial.sources[0].boneMap;
const papeis = [];
for (const [r, info] of Object.entries(a.clips)) {
  if (r === 'idleVariants') for (const v of info) papeis.push([`idle:${v.clip}`, v]);
  else papeis.push([r, info]);
}
for (const r of ['guard', 'carry']) papeis.push([`stance.${r}`, { source: r === "carry" ? w.stance.carrySource ?? w.stance.source : w.stance.source, clip: w.stance[r] }]);
for (const [r, m] of Object.entries(w.moves)) papeis.push([`move:${r}`, m.clip]);
const md = ['# Inventário de animações', '', `Comparação com \`${original}\`. Contagem inclui os dois extremos. Laços conferidos em pose, sinal e velocidade.\n`,
  '| Papel | Fonte | Arquivo | Clipe | Quadros | Nova |', '|---|---|---|---|---:|---|'];
const vistos = new Set();
let novas = 0;
for (const [r, info] of papeis) {
  const s = a.sources[info.source], { g, clipes } = abrir(s.file), c = clipes.get(info.clip);
  assert.ok(c, `${r} sem clipe em ${s.file} / ${info.clip}`);
  const v2 = /^assets\/anims\/v2_.*\.glb$/.test(s.file) && !antigos.has(c.hash);
  const n = c.trilhas.values().next().value.tempos.length;
  md.push(`| ${r} | ${info.source} | ${s.file} | ${info.clip} | ${n} | ${v2 ? 'sim' : 'pendente'} |`);
  if (exigir) verificar(v2, `${r} ainda usa a base`);
  if (!v2) continue;
  novas++;
  verificar(!vistos.has(c.hash), `${r} repete o movimento de outro papel`);
  vistos.add(c.hash);
  assert.deepEqual(s.boneMap, mapa);
  assert.deepEqual(g.nodes.map((b) => b.name).sort(), Object.keys(mapa).sort());
  assert.equal(c.trilhas.size, 23);
  assert.ok(c.trilhas.has('pelvis/translation') && Object.keys(mapa).every((h) => c.trilhas.has(`${h}/rotation`)));
  for (const [h, { tempos, valores, interpolacao }] of c.trilhas) {
    const q = h.endsWith('/rotation'), dim = q ? 4 : 3, id = `${r} / ${h}`;
    assert.ok(n > 2 && tempos.length === n && valores.length === n * dim && interpolacao === 'LINEAR', id);
    assert.ok(tempos.every((t, i) => Math.abs(t - i / 60) < 1e-6) && valores.every(Number.isFinite), id);
    const prod = (i, j) => valores[i] * valores[j] + valores[i+1] * valores[j+1] + valores[i+2] * valores[j+2] + valores[i+3] * valores[j+3];
    if (q) for (let i = 0; i < valores.length; i += dim) {
      assert.ok(Math.abs(prod(i, i) - 1) < 1e-5 && (!i || prod(i, i-dim) >= 0), `${id} q${i / dim}`);
    }
    if (!lacos.has(r)) continue;
    const fim = dim * (n - 1), sinal = q && prod(0, fim) < 0 ? -1 : 1;
    for (let k = 0; k < dim; k++) {
      const ponta = valores[fim+k] * sinal;
      const inicial = valores[k+dim] - valores[k], final = ponta - valores[fim+k-dim] * sinal;
      verificar(Math.abs(valores[k] - ponta) < 1e-5, `${id} laço aberto`);
      // Diferenças finitas nos dois lados não são idênticas em trajetórias curvas.
      // Comparar derivadas de segunda ordem nos extremos para separar aceleração e degrau de velocidade.
      const v0 = 2 * inicial - (valores[k+2*dim] - valores[k]) / 2;
      const v1 = 2 * final - (ponta - valores[fim+k-2*dim] * sinal) / 2;
      verificar(Math.abs(v0-v1) < (q ? 0.002 : 0.0005), `${id} degrau na velocidade do laço ${(60 * (v0-v1)).toFixed(4)}`);
    }
  }
}
if (exigir) {
  verificar(a.clips.idleVariants.length >= 6, 'Faltam gestos de espera');
  for (const r of Object.keys(inicial.clips)) verificar(!!a.clips[r], `${r} retirado`);
  for (const r of Object.keys(JSON.parse(antes('character/weapon.json')).moves)) verificar(!!w.moves[r], `${r} retirado`);
}
md.push('', `Iara · ${novas} de ${papeis.length} referências novas.\n`,
  '| Grupo | Arquivo | Corpo e esqueleto | Clipes diferentes ou novos | Referências por papel |', '|---|---|---|---:|---|');
for (const [grupo, modelos, quantidade] of [['Inimigos', enemies, 12], ['Habitantes', npcs, 28]]) {
  assert.equal(Object.keys(modelos).length, quantidade);
  for (const [id, m] of Object.entries(modelos)) {
    const base = abrir(m.model, true), agora = abrir(m.model);
    assert.equal(agora.corpo, base.corpo, `Modelo modificado em ${id}`);
    const refs = { ...m.animations };
    for (const [r, golpe] of Object.entries(m.moves || {})) if (golpe.clip) refs['golpe.' + r] = golpe.clip;
    for (const [r, clipe] of Object.entries(refs)) assert.ok(agora.clipes.has(clipe), `${id} / ${r} / ${clipe}`);
    for (const nome of base.clipes.keys()) verificar(agora.clipes.has(nome), `${id} perdeu ${nome}`);
    const novos = [...agora.clipes].filter(([nome, c]) => c.hash !== base.clipes.get(nome)?.hash);
    if (exigir && grupo === 'Inimigos') {
      verificar(novos.length === agora.clipes.size, `${id} ainda tem clipes antigos`);
      if (['golem', 'skeleton'].includes(id)) verificar(refs.deathBack === 'DeathTras', `${id} sem DeathTras`);
      if (id.startsWith('dragon')) verificar(refs.rest === 'Vigia', `${id} sem Vigia`);
    }
    md.push(`| ${grupo} | ${m.model} | idênticos | ${novos.length}/${agora.clipes.size} | ${Object.entries(refs).map(([k,v]) => k+' → '+v).join(', ')} |`);
  }
}
if (op.md) writeFileSync(op.md, md.join('\n') + '\n');
else console.log(md.join('\n'));
console.log(`Iara ${novas}/${papeis.length} · 12 inimigos · 28 habitantes · ${erros.length} divergências`);
if (erros.length) { console.error(erros.join('\n')); process.exitCode = 1; }
