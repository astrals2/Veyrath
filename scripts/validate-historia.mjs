// Checks of the story files (SCHEMA §39-§44), called by validate-design.mjs: every reference exists and every name can be deduced.
import { combina } from '../src/game/nomes.js';
import { NOMES_ICONES } from '../src/world/pintura.js';
import { ACTIONS } from '../src/core/input.js';

const CONDICOES = ['marca', 'sem', 'item', 'semItem', 'pista', 'semPista', 'nomes', 'noite', 'clima', 'semClima', 'chefe', 'chefeVivo', 'nunca', 'semPego', 'marcaOuItem', 'missao'];
const EFEITOS = ['marca', 'item', 'gasta', 'pista', 'recompensa', 'missao', 'folego', 'mikis', 'pocoes', 'cura', 'foco', 'hora', 'tempo', 'escrever', 'chefe', 'som', 'abrir', 'viagem', 'porDia', 'texto'];
const DICA_QUANDO = ['sempre', 'andando', 'perto', 'ferida', 'inimigo', 'postura', 'espreita', 'foco', 'missao', 'caindo'];
const DICA_FEITO = ['andou', 'olhou', 'correu', 'pulou', 'interagiu', 'bebeu', 'atacou', 'travou', 'defendeu', 'desviou', 'esquivou', 'carregou', 'arrematou', 'surpreendeu', 'especial', 'caderno', 'mapa', 'planou'];
export const CLIMAS = ['limpo', 'vento', 'chuva'];
const arr = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export function validateHistoria({ load, err, num, color, file, vec }) {
  const N = load('design/game/nomes.json', false), I = load('design/game/interacoes.json', false), M = load('design/game/missoes.json', false), E = load('design/game/enigmas.json', false);
  const R = load('design/game/recompensas.json', false), C = load('design/world/cenario.json', false), T = load('design/world/tempo.json', false), D = load('design/ui/dicas.json', false);
  const locs = load('design/world/locations.json', false)?.locations || [], sfx = load('design/sfx/sounds.json', false)?.events || {};
  if (!N || !I || !M || !E || !R) return;
  const L = new Set(locs.map((l) => l.id)), anchors = new Map(locs.flatMap((l) => (l.anchors || []).map((a) => [`${l.id}/${a.id}`, a])));
  for (const p of C?.pecas || []) if (p.acao) anchors.set(`${p.local}/${p.acao.id}`, { kind: p.acao.tipo || 'pista', ...p.acao });
  const nomes = new Set(N.nomes.map((n) => n.id)), pistas = N.pistas, itens = I.itens, missoes = new Set(M.missoes.map((m) => m.id));
  const bosses = new Set([...anchors].filter(([, a]) => a.kind === 'boss').map(([k]) => k.split('/')[1]));
  const premios = new Set(['golpes', 'laminas', 'planador'].flatMap((k) => Object.keys(R[k] || {})));
  const text = (p, v) => { if (typeof v !== 'string' || !v.trim()) err(p, 'texto obrigatório'); };
  const ref = (p, set, v, what) => { if (!(set.has ? set.has(v) : v in set)) err(p, `${what} "${v}" não existe`); };
  const marcasDadas = new Set(['avisos', 'prologo', 'fim']), marcasPedidas = [];

  const quando = (p, c) => {
    if (c === undefined) return;
    for (const [k, v] of Object.entries(c)) {
      if (!CONDICOES.includes(k)) { err(`${p}.${k}`, `condição desconhecida (${CONDICOES.join(', ')})`); continue; }
      if (k === 'marca' || k === 'sem') arr(v).forEach((m) => marcasPedidas.push([`${p}.${k}`, m]));
      if (k === 'pista' || k === 'semPista') arr(v).forEach((q) => ref(`${p}.${k}`, pistas, q, 'pista'));
      if (k === 'item') (typeof v === 'string' ? [v] : Object.keys(v)).forEach((q) => ref(`${p}.item`, itens, q, 'item'));
      if (k === 'semItem') arr(v).forEach((q) => ref(`${p}.semItem`, itens, q, 'item'));
      if (k === 'clima' || k === 'semClima') arr(v).forEach((q) => { if (!CLIMAS.includes(q)) err(`${p}.${k}`, `clima "${q}" (${CLIMAS.join(', ')})`); });
      if (k === 'chefe' || k === 'chefeVivo') ref(`${p}.${k}`, bosses, v, 'chefe');
      if (k === 'nunca' || k === 'semPego') ref(`${p}.${k}`, anchors, v, 'âncora');
      if (k === 'missao') ref(`${p}.missao`, missoes, v, 'missão');
      if (k === 'noite' && typeof v !== 'boolean') err(`${p}.noite`, 'true ou false');
    }
  };
  const efeitos = (p, e) => {
    for (const [k, v] of Object.entries(e || {})) {
      if (!EFEITOS.includes(k)) { err(`${p}.${k}`, `efeito desconhecido (${EFEITOS.join(', ')})`); continue; }
      if (k === 'marca') arr(v).forEach((m) => marcasDadas.add(m));
      if (k === 'item' || k === 'gasta') Object.keys(v).forEach((q) => ref(`${p}.${k}`, itens, q, 'item'));
      if (k === 'pista') ref(`${p}.pista`, pistas, v, 'pista');
      if (k === 'recompensa') ref(`${p}.recompensa`, premios, v, 'recompensa');
      if (k === 'missao') ref(`${p}.missao`, missoes, v, 'missão');
      if (k === 'escrever') ref(`${p}.escrever`, nomes, v, 'nome');
      if (k === 'chefe') ref(`${p}.chefe`, bosses, v, 'chefe');
      if (k === 'som') ref(`${p}.som`, sfx, v, 'evento de som');
      if (k === 'tempo' && !CLIMAS.includes(v)) err(`${p}.tempo`, `clima "${v}"`);
      if (['mikis', 'pocoes', 'folego'].includes(k)) num(`${p}.${k}`, v, { min: 1, max: 2000 });
      if (k === 'hora') num(`${p}.hora`, v, { min: 0, max: 24 });
    }
  };

  // names: every clue rules out exactly one candidate, so all of them together (and nothing less) leave only the right one
  for (const n of N.nomes) {
    const p = `nomes.${n.id}`;
    text(`${p}.oQue`, n.oQue); ref(`${p}.local`, L, n.local, 'local'); ref(`${p}.escrita`, anchors, n.escrita, 'âncora');
    n.pistas.forEach((q) => ref(`${p}.pistas`, pistas, q, 'pista'));
    if (!Array.isArray(n.gesto) || n.gesto.length < 3 || n.gesto.length > 12) err(`${p}.gesto`, 'de 3 a 12 pontos');
    else n.gesto.forEach((g, i) => { if (!Array.isArray(g) || g.some((v) => Math.abs(v) > 1)) err(`${p}.gesto[${i}]`, '[x, y] entre -1 e 1'); });
    if (n.escolha) { if (n.opcoes?.length !== 3) err(`${p}.opcoes`, 'são 3'); for (const o of n.opcoes || []) { for (const k of ['texto', 'sentido', 'fala', 'mundo', 'marca']) text(`${p}.opcoes.${o.id}.${k}`, o[k]); marcasDadas.add(o.marca); } continue; }
    arr(n.efeito?.marca).forEach((m) => marcasDadas.add(m));
    text(`${p}.confirmacao`, n.confirmacao); text(`${p}.efeitoTexto`, n.efeitoTexto);
    if (!n.candidatos.includes(n.nome)) err(`${p}.candidatos`, 'falta o nome certo');
    if (n.pistas.length < 3) err(`${p}.pistas`, 'pelo menos 3');
    const fora = n.pistas.map((q) => n.candidatos.filter((c) => !combina(c, pistas[q]?.regra)));
    fora.forEach((f, i) => { if (f.length !== 1 || f[0] === n.nome) err(`${p}.pistas.${n.pistas[i]}`, `precisa eliminar exatamente um candidato errado (eliminou: ${f.join(', ') || 'nenhum'})`); });
    if (new Set(fora.flat()).size !== n.candidatos.length - 1) err(`${p}.pistas`, 'as pistas juntas precisam deixar só o nome certo');
    if (n.chefe) ref(`${p}.chefe`, bosses, n.chefe, 'chefe');
  }
  for (const [id, q] of Object.entries(pistas)) { text(`nomes.pistas.${id}.titulo`, q.titulo); text(`nomes.pistas.${id}.texto`, q.texto); if (!N.nomes.some((n) => n.pistas.includes(id))) err(`nomes.pistas.${id}`, 'não pertence a nenhum nome'); }

  // interactions: every point answers something, and the last case always holds
  for (const [id, x] of Object.entries(I.interacoes)) {
    const p = `interacoes.${id}`;
    ref(p, anchors, id, 'âncora');
    if (!x.casos?.length) { err(p, 'sem casos'); continue; }
    x.casos.forEach((c, i) => { quando(`${p}.casos[${i}].quando`, c.quando); efeitos(`${p}.casos[${i}].efeitos`, c.efeitos); if (!c.efeitos?.escrever && !c.efeitos?.abrir) text(`${p}.casos[${i}].texto`, c.texto); });
    if (x.casos.at(-1).quando) err(`${p}.casos`, 'o último caso não pode ter condição (senão o ponto fica mudo)');
  }
  for (const [id, a] of anchors) if (['interact', 'item', 'door'].includes(a.kind) && !I.interacoes[id] && !a.escrever) err(`interacoes.${id}`, 'ponto sem efeito registrado');
  for (const [id, b] of Object.entries(I.baus || {})) { ref(`interacoes.baus.${id}`, anchors, id, 'baú'); efeitos(`interacoes.baus.${id}`, b); }
  for (const [id, b] of Object.entries(I.chefes || {})) { ref(`interacoes.chefes.${id}`, bosses, id, 'chefe'); efeitos(`interacoes.chefes.${id}`, b); }
  (I.trocas || []).forEach((t, i) => { const p = `interacoes.trocas[${i}]`; ref(`${p}.npc`, anchors, t.npc, 'personagem'); quando(`${p}.quando`, t.quando); efeitos(`${p}.efeitos`, t.efeitos); text(`${p}.rotulo`, t.rotulo); text(`${p}.texto`, t.texto); });
  (I.travessias || []).forEach((id) => { if (!locs.find((l) => l.id === id)?.waypoint) err('interacoes.travessias', `"${id}" não tem ponto de chegada`); });

  // missions: a chain, each one tied to a name
  for (const m of M.missoes) {
    const p = `missoes.${m.id}`;
    ref(`${p}.nome`, nomes, m.nome, 'nome'); ref(`${p}.de`, anchors, m.de, 'personagem'); ref(`${p}.local`, L, m.local, 'local');
    text(`${p}.titulo`, m.titulo); text(`${p}.inicio`, m.inicio); if (m.nome !== 'rei') text(`${p}.fim`, m.fim);
    if (m.depois) ref(`${p}.depois`, missoes, m.depois, 'missão');
    if (!m.passos?.length) err(`${p}.passos`, 'pelo menos um');
    m.passos?.forEach((s, i) => { text(`${p}.passos[${i}].texto`, s.texto); if (s.conta) s.conta.forEach((q) => ref(`${p}.passos[${i}].conta`, pistas, q, 'pista')); else if (!s.quando) err(`${p}.passos[${i}]`, 'precisa de conta ou quando'); quando(`${p}.passos[${i}].quando`, s.quando); if (s.local) ref(`${p}.passos[${i}].local`, L, s.local, 'local'); });
    efeitos(`${p}.efeitos`, m.efeitos);
  }
  (M.falas || []).forEach((f, i) => { const p = `missoes.falas[${i}]`; ref(`${p}.npc`, anchors, f.npc, 'personagem'); quando(`${p}.quando`, f.quando); text(`${p}.texto`, f.texto); if (f.pista) ref(`${p}.pista`, pistas, f.pista, 'pista'); });
  (M.moradas || []).forEach((f, i) => { const p = `missoes.moradas[${i}]`; ref(`${p}.npc`, anchors, f.npc, 'personagem'); quando(`${p}.quando`, f.quando); if (f.local) { ref(`${p}.local`, L, f.local, 'local'); vec(`${p}.posicao`, f.posicao, 2, true); } else if (!f.nome) err(p, 'local ou nome'); });

  // puzzles: one fixed order, one visible clue
  const mech = new Map();
  for (const [id, a] of anchors) if (a.kind === 'puzzle') { const [l, k] = id.split('/'); if (!mech.has(l)) mech.set(l, new Set()); mech.get(l).add(k); }
  for (const [l, ids] of mech) if (!E[l]) err(`enigmas.${l}`, `mecanismos sem enigma: ${[...ids].join(', ')}`);
  for (const [l, q] of Object.entries(E)) {
    const p = `enigmas.${l}`;
    ref(p, L, l, 'local');
    q.ordem.forEach((k) => ref(`${p}.ordem`, mech.get(l) || new Set(), k, 'mecanismo'));
    for (const k of mech.get(l) || []) if (!q.ordem.includes(k)) err(`${p}.ordem`, `"${k}" nunca é usado`);
    if (q.certo.length !== q.ordem.length - 1) err(`${p}.certo`, `são ${q.ordem.length - 1} frases`);
    for (const k of ['titulo', 'pista', 'errado', 'resolvido']) text(`${p}.${k}`, q[k]);
    quando(`${p}.pistaQuando`, q.pistaQuando); efeitos(`${p}.efeitos`, q.efeitos);
    if (C && !C.pecas.some((x) => x.acao?.enigma === l && x.desenho)) err(p, 'sem desenho com a pista em design/world/cenario.json');
  }

  // rewards
  for (const k of ['golpes', 'laminas', 'planador']) for (const [id, r] of Object.entries(R[k] || {})) { text(`recompensas.${k}.${id}.nome`, r.nome); text(`recompensas.${k}.${id}.descricao`, r.descricao); color(`recompensas.${k}.${id}.cor`, r.cor, false); }
  for (const [id, r] of Object.entries(R.laminas || {})) { if (r.paleta?.colors?.length !== 4) err(`recompensas.laminas.${id}.paleta.colors`, 'são 4 cores'); else r.paleta.colors.forEach((c, i) => color(`recompensas.laminas.${id}.paleta.colors[${i}]`, c)); color(`recompensas.laminas.${id}.paleta.light`, r.paleta?.light); }
  (R.loja || []).forEach((x, i) => { ref(`recompensas.loja[${i}].id`, premios, x.id, 'recompensa'); num(`recompensas.loja[${i}].preco`, x.preco, { min: 1, max: 5000 }); quando(`recompensas.loja[${i}].quando`, x.quando); arr(x.em).forEach((n) => ref(`recompensas.loja[${i}].em`, anchors, n, 'personagem')); });
  const ganhas = new Set([...Object.values(I.baus || {}), ...Object.values(I.chefes || {}), ...Object.values(E).map((q) => q.efeitos), ...(I.trocas || []).map((t) => t.efeitos), ...Object.values(I.interacoes).flatMap((x) => x.casos.map((c) => c.efeitos))].map((e) => e?.recompensa).concat((R.loja || []).map((x) => x.id)));
  for (const id of premios) if (!ganhas.has(id)) err(`recompensas.${id}`, 'ninguém dá nem vende');

  // scenery
  if (C) {
    file('cenario.modelo', C.modelo);
    const ids = new Set();
    C.pecas.forEach((x) => {
      const p = `cenario.${x.id}`;
      if (ids.has(x.id)) err(p, 'id repetido'); ids.add(x.id);
      ref(`${p}.local`, L, x.local, 'local'); quando(`${p}.quando`, x.quando); quando(`${p}.abre.quando`, x.abre?.quando); quando(`${p}.gira.quando`, x.gira?.quando); quando(`${p}.acao.quando`, x.acao?.quando); quando(`${p}.luz.quando`, x.luz?.quando);
      if (x.ancora) ref(`${p}.ancora`, anchors, `${x.local}/${x.ancora}`, 'âncora'); else if (!x.estrutura && !x.copias) vec(`${p}.posicao`, x.posicao, 2, true);
      if (x.estrutura) file(`${p}.estrutura`, x.estrutura);
      if (x.acao) { text(`${p}.acao.texto`, x.acao.texto); if (x.acao.pista) ref(`${p}.acao.pista`, pistas, x.acao.pista, 'pista'); if (x.acao.escrever) ref(`${p}.acao.escrever`, nomes, x.acao.escrever, 'nome'); if (x.acao.enigma) ref(`${p}.acao.enigma`, E, x.acao.enigma, 'enigma'); efeitos(`${p}.acao.efeitos`, x.acao.efeitos); }
      for (const d of [x.letreiro, x.desenho].filter(Boolean)) { num(`${p}.largura`, d.largura, { min: 0.1, max: 10 }); num(`${p}.altura`, d.altura, { min: 0.1, max: 10 }); color(`${p}.cor`, d.cor, false); quando(`${p}.desenho.quando`, d.quando); (d.textos || []).forEach((t) => quando(`${p}.textos`, t.quando)); (d.icones || []).forEach((k) => { if (!NOMES_ICONES.includes(k)) err(`${p}.icones`, `"${k}" (${NOMES_ICONES.join(', ')})`); }); }
      if (x.luz) color(`${p}.luz.cor`, x.luz.cor, false);
    });
    // every clue is somewhere: scenery, an interaction or someone's words
    const onde = new Set([...C.pecas.map((x) => x.acao?.pista), ...Object.values(I.interacoes).flatMap((x) => x.casos.map((c) => c.efeitos?.pista)), ...(M.falas || []).map((f) => f.pista)]);
    for (const id of Object.keys(pistas)) if (!onde.has(id)) err(`nomes.pistas.${id}`, 'não aparece em lugar nenhum do mundo');
  }

  if (T) {
    num('tempo.duracao.dia', T.duracao?.dia, { min: 30, max: 7200 }); num('tempo.duracao.noite', T.duracao?.noite, { min: 30, max: 7200 });
    (T.paleta || []).forEach((k, i, a) => { const p = `tempo.paleta[${i}]`; num(`${p}.hora`, k.hora, { min: 0, max: 24 }); if (i && k.hora <= a[i - 1].hora) err(`${p}.hora`, 'em ordem crescente'); for (const c of ['zenite', 'horizonte', 'chao', 'luz', 'ceu', 'solo', 'nevoa', 'nuvem']) color(`${p}.${c}`, k[c]); });
    if (T.paleta?.[0]?.hora !== 0 || T.paleta?.at(-1)?.hora !== 24) err('tempo.paleta', 'vai da hora 0 à hora 24');
    (T.paleta || []).forEach((k, i) => { for (const c of ['forca', 'ambiente', 'exposicao']) num(`tempo.paleta[${i}].${c}`, k[c], { min: 0, max: 6 }); color(`tempo.paleta[${i}].relva`, k.relva); });
    for (const k of CLIMAS) if (!T.climas?.[k]) err(`tempo.climas.${k}`, 'obrigatório');
    for (const [k, c] of Object.entries(T.climas || {})) { if (!CLIMAS.includes(k)) err(`tempo.climas.${k}`, `clima desconhecido; válidos: ${CLIMAS.join(', ')}`); text(`tempo.climas.${k}.nome`, c.nome); vec(`tempo.climas.${k}.dura`, c.dura, 2); for (const f of ['nuvens', 'luz', 'chuva', 'vento', 'rajada']) num(`tempo.climas.${k}.${f}`, c[f], { min: 0, max: 2 }); }
    for (const [k, f] of Object.entries(T.finais || {})) { if (!N.nomes.at(-1).opcoes?.some((o) => o.id === k)) err(`tempo.finais.${k}`, 'não é um dos nomes do rei'); if (f.local) ref(`tempo.finais.${k}.local`, L, f.local, 'local'); }
  }
  if (D) (D.etapas || []).forEach((x, i) => { text(`dicas.etapas[${i}].texto`, x.texto); if (!x.id) err(`dicas.etapas[${i}].id`, 'obrigatório');
    if (!DICA_QUANDO.includes(x.quando)) err(`dicas.etapas[${i}].quando`, `válidos: ${DICA_QUANDO.join(', ')}`);
    if (!DICA_FEITO.includes(x.feito)) err(`dicas.etapas[${i}].feito`, `válidos: ${DICA_FEITO.join(', ')}`);
    if (!(Array.isArray(x.teclas) && x.teclas.length)) err(`dicas.etapas[${i}].teclas`, 'obrigatório');
    for (const k of x.teclas || []) if (k !== 'look' && !ACTIONS.some((a) => a.id === k)) err(`dicas.etapas[${i}].teclas`, `ação "${k}" não existe`); });
  for (const [p, m] of marcasPedidas) if (!marcasDadas.has(m)) err(p, `ninguém dá a marca "${m}"`);
}
