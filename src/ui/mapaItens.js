/** What the maps may show (pure; tested in Node). Distances: hud.json → map (SCHEMA §46). */

/**
 * list: the locations; o: { descoberto(id), revelados: Set of ids, x, z (the hero), perto (m), longe (the map is zoomed out) }.
 * Returns [{ L, estado }]: 'conhecido', or 'indicio' for a place that is close or that a clue or mission pointed to.
 * Everything else is left out, and no undiscovered place gives its name away.
 */
export function locaisVisiveis(list, o) {
  const out = [];
  for (const L of list) {
    if (o.descoberto(L.id)) { out.push({ L, estado: 'conhecido' }); continue; }
    if (o.longe) continue;
    const d = Math.hypot(L.position[0] - o.x, L.position[1] - o.z);
    if (d < o.perto || o.revelados?.has(L.id)) out.push({ L, estado: 'indicio' });
  }
  return out;
}

/** Keeps the most important of the items whose circles touch. items: [{ x, y, r, peso }]; the order of the result is the drawing order. */
export function semSobrepor(items) {
  const kept = [];
  for (const it of [...items].sort((a, b) => b.peso - a.peso)) {
    if (it.fixo || kept.every((k) => Math.hypot(k.x - it.x, k.y - it.y) >= k.r + it.r)) kept.push(it);
  }
  return kept.reverse();
}

/** Regions whose name is known: the hero is there, or a discovered place lies in it. at(x, z) → index of the region. */
export function regioesConhecidas(list, descoberto, at, x, z) {
  const known = new Set([at(x, z)]);
  for (const L of list) if (descoberto(L.id)) known.add(at(L.position[0], L.position[1]));
  known.delete(-1);
  return known;
}
