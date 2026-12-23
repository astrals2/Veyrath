/**
 * Puts the story in any state, for testing (pure over Historia; tested in Node). It goes through the same doors as the game
 * (clue, writing, delivery), so what depends on them stays consistent; going back undoes what that step had given.
 * Functions that hand out effects return them, still to be applied by the caller.
 */
const arr = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const tirar = (list, v) => { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); };
const marcasDe = (n) => [...arr(n.efeito?.marca), ...(n.escolha ? ['fim', ...n.opcoes.map((o) => o.marca)] : [])];
const nomeQueMarca = (h, m) => h.nomes.list.find((n) => marcasDe(n).includes(m));

export function porPistas(h, id, sim = true) {
  const S = h.s.nomes;
  for (const p of h.nomes.get(id).pistas) { tirar(S.pistas, p); if (sim) S.pistas.push(p); }
  delete S.secos[id];
  h.mudou();
}
/** Writes the right name, or the chosen option of the king. */
export function porNome(h, id, opcao) {
  const n = h.nomes.get(id);
  tirarNome(h, id); porPistas(h, id);
  return h.escrever(id, opcao ?? (n.escolha ? n.opcoes[0].id : h.nomes.candidatos(id).find((c) => c.texto === n.nome).id));
}
export function tirarNome(h, id) {
  const n = h.nomes.get(id);
  delete h.s.nomes.escritos[id]; delete h.s.nomes.secos[id];
  for (const m of marcasDe(n)) delete h.s.marcas[m];
  h.mudou();
}
/** The ending in force: id of the option written on the king, or null. */
export function final(h) { const n = h.nomes.list.find((q) => q.escolha), t = n && h.nomes.escrito(n.id); return t ? n.opcoes.find((o) => o.texto === t)?.id ?? null : null; }

function porMarca(h, m, sim) {
  const n = nomeQueMarca(h, m);
  if (n) { if (!sim) tirarNome(h, n.id); else if (!h.marca(m)) porNome(h, n.id, n.opcoes?.find((o) => o.marca === m)?.id); } else if (sim) h.s.marcas[m] = true; else delete h.s.marcas[m];
}
export function porChefe(h, id, vencido) { tirar(h.s.chefes, id); if (vencido) h.s.chefes.push(id); h.mudou(); }

function porPasso(h, p, sim) {
  if (p.conta) { for (const c of p.conta) { tirar(h.s.nomes.pistas, c); if (sim) h.s.nomes.pistas.push(c); } return; }
  for (const m of arr(p.quando?.marca)) porMarca(h, m, sim);
  if (p.quando?.chefe) porChefe(h, p.quando.chefe, sim);
}
/** estado: 'aberta' | 'ativa' | 'pronta' | 'feita'. Returns the effects of the delivery when it goes to 'feita', else null. */
export function porMissao(h, id, estado) {
  const m = h.missao(id), antes = h.estadoMissao(id);
  if (!m || antes === estado) return null;
  for (let q = h.missao(m.depois); q; q = h.missao(q.depois)) h.s.missoes[q.id] = 'feita'; // what came before is out of the way
  const pronto = estado === 'pronta' || estado === 'feita';
  if (pronto ? antes !== 'pronta' && antes !== 'feita' : true) for (const p of pronto ? m.passos : [...m.passos].reverse()) porPasso(h, p, pronto);
  if (estado === 'aberta') delete h.s.missoes[id]; else h.s.missoes[id] = 'ativa';
  h.mudou();
  return estado === 'feita' ? h.entregar(id) : null;
}
/** Returns the effects of solving, or null when it goes back to the beginning. */
export function porEnigma(h, local, resolvido) {
  const P = h.d.enigmas[local], era = h.s.enigmas[local] === true;
  if (resolvido) { h.s.enigmas[local] = true; h.mudou(); return era ? null : P.efeitos || {}; }
  delete h.s.enigmas[local];
  for (const m of arr(P.efeitos?.marca)) delete h.s.marcas[m];
  if (P.efeitos?.recompensa) porRecompensa(h, P.efeitos.recompensa, false);
  h.mudou();
  return null;
}
export function porRecompensa(h, id, sim) {
  if (sim) return h.ganhar(id);
  tirar(h.s.recompensas, id);
  for (const t of Object.keys(h.s.uso)) if (h.s.uso[t] === id) h.s.uso[t] = null;
  h.mudou();
  return true;
}
/** Every mark the design mentions, sorted. */
export function todasAsMarcas(d) {
  const out = new Set();
  const ver = (o) => {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) { if (k === 'marca' || k === 'sem') for (const m of arr(v)) if (typeof m === 'string') out.add(m); ver(v); }
  };
  ver(d);
  return [...out].sort();
}
