/**
 * Which names can be read over the heads (pure, tested): the nearest has the space, the far ones fade away, and a name never shows through a
 * wall. Marks ("!", "?") and speech do not depend on this: they always show.
 */
export const LONGE = [10, 24]; // m: up to here a name is whole; from here on it is gone

/** Strength of a name at `d` metres (0..1). */
export const forca = (d) => { const k = Math.min(1, Math.max(0, (LONGE[1] - d) / (LONGE[1] - LONGE[0]))); return k * k * (3 - 2 * k); };

/** Where to write a name of `w` × `h` px centred at x, y without covering the discs of `r` px in `discos` ([x, y]) nor the names already `postos`
 * ({ x, y, w, h }): the nearest free place, or the least covered one. Returns [dx, dy] from the centre. */
export function desvia(x, y, w, h, discos, r, postos = []) {
  let best = [0, 0], low = Infinity;
  for (const [dx, dy] of PASSOS) {
    let bad = 0;
    for (const [cx, cy] of discos) { const ox = Math.max(0, Math.abs(x + dx - cx) - w / 2), oy = Math.max(0, Math.abs(y + dy - cy) - h / 2), d = Math.hypot(ox, oy); if (d < r) bad += r - d; }
    for (const p of postos) { const ox = (w + p.w) / 2 + 6 - Math.abs(x + dx - p.x), oy = (h + p.h) / 2 + 2 - Math.abs(y + dy - p.y); if (ox > 0 && oy > 0) bad += Math.min(ox, oy) + 8; }
    if (!bad) return [dx, dy];
    if (bad < low) { low = bad; best = [dx, dy]; }
  }
  return best;
}
const PASSOS = [0, 1, 2, 3, 4].flatMap((j) => [0, 1, 2, 3].flatMap((i) => [[i, j], [-i, j], [i, -j], [-i, -j]])).map(([i, j]) => [i * 26, j * 15]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

const bate = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 6 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
/** list: { x, y (centre, px), w, h }, the nearest first; `fixos`: places of the screen already taken. Sets `cabe`: false when something is there. */
export function arruma(list, fixos = []) {
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    a.cabe = !fixos.some((b) => bate(a, b));
    for (let j = 0; a.cabe && j < i; j++) if (list[j].cabe && bate(a, list[j])) a.cabe = false;
  }
  return list;
}
