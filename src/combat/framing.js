/** Fight camera (pure): how far and how high the view goes for what the hero is facing. SCHEMA §6, feel.camera.fight. */
export const FIGHT = { range: 18, distance: 1, perMetre: 0, maxDistance: 1.8, lift: 0, maxLift: 2, side: 0, aside: 0, wide: 1.3, hit: 1, hitTime: 0.25, rate: 3, hitRate: 14 };

/** A move that covers ground: breath, dive, charge, ring. */
export const isWide = (m) => !!m && !!(m.stream || m.rain || m.arcs || m.lunge?.dash || m.lunge?.dive);

/** foe: { height, alt, boss, move, hidden 0..1 (behind the hero, seen from the camera) } or null; punch: a blow has just landed. Returns { distance (factor), lift, side (m) }. */
export function frameFight(C, foe, punch) {
  if (!foe) return { distance: punch ? C.hit : 1, lift: 0, side: 0 };
  const over = Math.max(0, foe.height + foe.alt * 0.5 - 1.7); // taller than the hero
  let distance = Math.min(C.maxDistance, C.distance + over * C.perMetre);
  const wide = foe.boss && isWide(foe.move);
  if (wide) distance *= C.wide; else if (punch) distance *= C.hit;
  return { distance, lift: Math.min(C.maxLift, over * C.lift), side: C.side + (C.aside || 0) * (foe.hidden || 0) };
}
