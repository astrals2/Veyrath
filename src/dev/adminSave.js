/**
 * Save tools of the admin panel (pure over a Storage; tested in Node): take, check, restore, erase and keep backups.
 * Everything the game stores starts with `gn.`; the copies of the panel start with `gn.admin.` and are never part of a save.
 */
const COPIAS = 'gn.admin.copias', MAX = 5;
export const PROGRESSO = ['gn.game.v1', 'gn.world.v1']; // the rest is keys and camera settings

/** Something to tell the player, not a fault of the code. */
const recado = (t) => Object.assign(new Error(t), { recado: true });
const doJogo = (k) => k.startsWith('gn.') && !k.startsWith('gn.admin.');
const chaves = (st) => Array.from({ length: st.length }, (_, i) => st.key(i)).filter(doJogo);

export const juntar = (st) => Object.fromEntries(chaves(st).sort().map((k) => [k, st.getItem(k)]));
export const exportar = (st, quando = new Date()) => JSON.stringify({ jogo: 'veyrath', versao: 1, quando: quando.toISOString(), dados: juntar(st) }, null, 1);

/** Text of an exported file -> its data. Throws a sentence for the player when it is not one. */
export function ler(texto) {
  let o;
  try { o = JSON.parse(texto); } catch { throw recado('Isto não é um save: o texto não é JSON.'); }
  const d = o?.dados;
  if (o?.jogo !== 'veyrath' || !d || typeof d !== 'object' || Array.isArray(d)) throw recado('Isto não é um save do Veyrath.');
  for (const [k, v] of Object.entries(d)) {
    if (!doJogo(k) || typeof v !== 'string') throw recado(`Save com campo estranho: ${k}`);
    let x; try { x = JSON.parse(v); } catch { throw recado(`Save estragado em ${k}`); }
    if (!x || typeof x !== 'object') throw recado(`Save estragado em ${k}`);
  }
  if (!PROGRESSO.some((k) => k in d)) throw recado('O arquivo não tem progresso do jogo.');
  return d;
}

/** The storage becomes exactly this save. */
export function aplicar(st, dados) {
  for (const k of chaves(st)) if (!(k in dados)) st.removeItem(k);
  for (const [k, v] of Object.entries(dados)) st.setItem(k, v);
}
export function resetar(st) { for (const k of PROGRESSO) st.removeItem(k); }

export function copias(st) { try { const l = JSON.parse(st.getItem(COPIAS)); return Array.isArray(l) ? l : []; } catch { return []; } }
/** Keeps a copy, newest first; the same content is not kept twice in a row. */
export function copiar(st, motivo = 'ao abrir', quando = new Date()) {
  const l = copias(st), dados = juntar(st);
  if (!Object.keys(dados).length || (l[0] && JSON.stringify(l[0].dados) === JSON.stringify(dados))) return false;
  st.setItem(COPIAS, JSON.stringify([{ quando: quando.toISOString(), motivo, dados }, ...l].slice(0, MAX)));
  return true;
}
