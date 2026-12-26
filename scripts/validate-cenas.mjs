// Checks of the scenes (SCHEMA §50), called by validate-historia.mjs: every shot has where to look, everything it calls exists and every subtitle can be read.
import { BOSS_BY_ANCHOR } from '../src/game/catalog.js';

const LEITURA = 17; // letters a second a subtitle may ask of who reads
const CENA = ['hora', 'clima', 'volta', 'folga', 'nu', 'laco', 'musica', 'planos'];
const PLANO = ['tempo', 'quando', 'em', 'olho', 'alvo', 'alto', 'lente', 'suave', 'passagem', 'texto', 'quem', 'segue', 'entra', 'sai', 'mao', 'livre', 'sombra', 'acoes'];
const ACAO = ['t', 'som', 'volume', 'efeito', 'onde', 'escala', 'raio', 'tremor', 'hora', 'clima', 'texto', 'quem', 'nome', 'titulo', 'centro', 'creditos', 'chefe', 'dura', 'npc', 'gesto', 'leva', 'heroina'];
const has = (set, v) => (set.has ? set.has(v) : v in (set || {}));

export function validateCenas({ load, err, num, vec, quando, climas, L, anchors, nomes, sfx, boneNames }) {
  const S = load('design/game/cenas.json', false);
  if (!S) return;
  const V = load('design/vfx/presets.json', false) || {}, EN = load('design/game/enemies.json', false)?.enemies || {}, NPC = load('design/game/npcs.json', false)?.npcs || {}, clips = load('design/character/hero.json', false)?.animations?.clips || {}, MU = load('design/sfx/sounds.json', false)?.music || {};
  const known = (p, o, list) => { for (const k of Object.keys(o)) if (!list.includes(k)) err(`${p}.${k}`, `campo desconhecido (${list.join(', ')})`); };
  const ref = (p, set, v, what) => { if (!has(set, v)) err(p, `${what} "${v}" não existe`); };
  const clima = (p, v) => { if (v !== undefined && !climas.includes(v)) err(p, `clima "${v}" (${climas.join(', ')})`); };
  const ponto = (p, v) => (Array.isArray(v?.[0]) ? (v.length === 2 ? v.forEach((q, i) => vec(`${p}[${i}]`, q, 3, true)) : err(p, 'um ponto [x, y, z] ou dois')) : vec(p, v, 3, true));
  const texto = (p, v) => { if (v === null) return; if (typeof v !== 'string' || !v.trim()) return err(p, 'texto vazio'); for (const [, n] of v.matchAll(/\{([^}]+)\}/g)) ref(p, nomes, n, 'nome'); };

  const cena = (p, C, chefe) => {
    known(p, C, CENA); clima(`${p}.clima`, C.clima);
    if (C.musica !== undefined && !MU[C.musica]?.file) err(`${p}.musica`, `"${C.musica}" não está em sounds.json → music`);
    num(`${p}.hora`, C.hora, { min: 0, max: 24, required: false }); num(`${p}.volta`, C.volta, { min: 0, max: 5, required: false }); num(`${p}.folga`, C.folga, { min: 0, max: 5, required: false });
    if (!C.planos?.length) return err(`${p}.planos`, 'pelo menos um');
    const D = chefe && EN[BOSS_BY_ANCHOR[chefe]], bones = D ? boneNames(D.model) : null;
    C.planos.forEach((P, i) => {
      const q = `${p}.planos[${i}]`, n = (f, min, max) => num(`${q}.${f}`, P[f], { min, max, required: false });
      known(q, P, PLANO); num(`${q}.tempo`, P.tempo, { min: 0.3, max: 120 }); quando(`${q}.quando`, P.quando);
      n('alto', -5, 5); n('passagem', 0, 10); n('entra', 0, P.tempo); n('sai', 0, P.tempo); n('mao', 0, 3); n('sombra', 10, 120);
      for (const v of [P.lente].flat()) num(`${q}.lente`, v, { min: 12, max: 90, required: false });
      if (['chefe', 'duelo'].includes(P.em)) { if (!chefe) err(`${q}.em`, `"${P.em}" só vale em chefes.*`); } else if (P.em !== undefined && P.em !== 'heroina') ref(`${q}.em`, L, P.em, 'local');
      ponto(`${q}.olho`, P.olho);
      if (typeof P.alvo === 'string') {
        const [who, bone] = P.alvo.split(':');
        if (who !== 'heroina' && !(who === 'chefe' && chefe)) err(`${q}.alvo`, 'um ponto, "heroina" ou, em chefes.*, "chefe:<osso>"');
        if (bone && !bones?.has(bone)) err(`${q}.alvo`, `o modelo não tem o osso "${bone}"`);
      } else ponto(`${q}.alvo`, P.alvo);

      const falas = [];
      if (P.texto !== undefined) { texto(`${q}.texto`, P.texto); falas.push([0, P.texto]); }
      let last = 0;
      (P.acoes || []).forEach((a, j) => {
        const r = `${q}.acoes[${j}]`, t = a.t ?? 0;
        known(r, a, ACAO); num(`${r}.t`, t, { min: 0, max: P.tempo }); if (t < last) err(`${r}.t`, 'as ações vão em ordem de tempo'); last = t;
        if (a.som) ref(`${r}.som`, sfx, a.som, 'evento de som'); if (a.efeito) ref(`${r}.efeito`, V.events || {}, a.efeito, 'evento de VFX');
        if (a.onde) vec(`${r}.onde`, a.onde, 3); clima(`${r}.clima`, a.clima);
        for (const [f, min, max] of [['volume', 0, 2], ['escala', 0.1, 5], ['raio', 0.1, 20], ['tremor', 0, 2], ['hora', 0, 24], ['creditos', 5, 120], ['dura', 0.2, 60]]) num(`${r}.${f}`, a[f], { min, max, required: false });
        if (a.texto !== undefined) { texto(`${r}.texto`, a.texto); falas.push([t, a.texto]); }
        if (a.nome === true) { if (!chefe) err(`${r}.nome`, 'true é o nome do chefe: só em chefes.*'); } else if (a.nome !== undefined) texto(`${r}.nome`, a.nome);
        if (a.chefe && !(a.chefe === 'surge' || D?.animations?.[a.chefe] || (a.chefe.startsWith('move:') && D?.moves?.[a.chefe.slice(5)]))) err(`${r}.chefe`, `"${a.chefe}": use surge, um papel de animations ou move:<golpe>`);
        if (a.npc) { if (anchors.get(a.npc)?.kind !== 'npc') err(`${r}.npc`, `personagem "${a.npc}" não existe`); else if (!NPC[a.npc]?.animations?.[a.gesto || 'talk']) err(`${r}.gesto`, `"${a.gesto || 'talk'}" não existe em animations`); }
        if (a.leva) { ref(`${r}.leva.em`, L, a.leva.em, 'local'); vec(`${r}.leva.ponto`, a.leva.ponto, a.leva.ponto?.length > 2 ? 3 : 2, true); num(`${r}.leva.rotacao`, a.leva.rotacao, { min: -360, max: 360, required: false }); }
        if (a.heroina && a.heroina !== 'saque') ref(`${r}.heroina`, clips, a.heroina, 'clipe');
      });
      falas.forEach(([t, s], j) => {
        const next = falas[j + 1], end = next ? next[0] : C.planos[i + 1]?.segue ? Infinity : P.tempo;
        if (typeof s === 'string' && s.length / (end - t) > LEITURA) err(`${q}.texto`, `"${s.slice(0, 40)}…" fica ${(end - t).toFixed(1)} s; precisa de ${(s.length / LEITURA).toFixed(1)} s para ser lido`);
      });
    });
  };
  if (S.titulo && !(S.titulo.nu && S.titulo.laco)) err('cenas.titulo', 'a tela inicial precisa de "nu" e "laco" (SCHEMA §51)');
  for (const [id, C] of Object.entries(S)) {
    if (C.planos) cena(`cenas.${id}`, C);
    else for (const [k, X] of Object.entries(C)) { if (id === 'chefes' && !(k in BOSS_BY_ANCHOR)) err(`cenas.chefes.${k}`, 'chefe não existe'); cena(`cenas.${id}.${k}`, X, id === 'chefes' ? k : null); }
  }
}
