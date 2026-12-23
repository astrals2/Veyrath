/** Simple steering for enemies and NPCs: ring slots, keeping apart and going around walls. Pure (tested in Node). */

/** Angle (radians, around the target) of member i of n: keeps the closest order, so nobody crosses the circle. */
export function ringSlots(members, tx, tz) {
  const n = members.length;
  if (!n) return new Map();
  const list = members.map((m) => ({ m, a: Math.atan2(m.pos.x - tx, m.pos.z - tz) })).sort((a, b) => a.a - b.a);
  // rotation of the regular polygon that moves everybody the least
  let sx = 0, sy = 0;
  list.forEach((o, i) => { const d = o.a - (i / n) * Math.PI * 2; sx += Math.cos(d); sy += Math.sin(d); });
  const base = Math.atan2(sy, sx);
  return new Map(list.map((o, i) => [o.m, base + (i / n) * Math.PI * 2]));
}

/** Push away from the neighbours: adds to out {x, z}. */
export function separate(e, list, out, strength = 6) {
  for (const o of list) {
    if (o === e || o.actor?.dead) continue;
    const x = e.pos.x - o.pos.x, z = e.pos.z - o.pos.z, d = Math.hypot(x, z), min = (e.radius + o.radius) * 1.1;
    if (d < min && d > 1e-3) { out.x += (x / d) * (min - d) * strength; out.z += (z / d) * (min - d) * strength; }
  }
  return out;
}

const TRY = [0, 0.6, -0.6, 1.15, -1.15, 1.75, -1.75];
/** First free heading close to `yaw`; free(yaw) tells whether the way is open. `side` keeps the previous choice. */
export function around(yaw, free, side = 1) {
  for (const a of TRY) if (free(yaw + a * side)) return { yaw: yaw + a * side, side: a < 0 ? -side : side };
  return { yaw, side };
}
