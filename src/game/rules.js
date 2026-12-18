// Pure helpers (also used by the Node tests).
export const rollCoins = (def, rng = Math.random) => def.coins[0] + Math.floor(rng() * (def.coins[1] - def.coins[0] + 1));
export const damageTaken = (raw, armor = 0) => Math.max(1, Math.round(raw * (1 - armor)));

/** Is (tx, tz) within `range` and inside the `arcDeg` cone in front of (x, z)? yaw 0 faces +Z. */
export function inArc(x, z, yaw, tx, tz, range, arcDeg) {
  const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz);
  if (d > range) return false;
  if (d < 0.3) return true;
  return (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d >= Math.cos((arcDeg * Math.PI) / 360);
}

/** Threat tier from the distance (m) to the starting point. */
export const tierAt = (dist) => (dist < 160 ? 1 : dist < 320 ? 2 : 3);

export function pickWeighted(list, rng = Math.random) {
  let r = rng() * list.reduce((s, e) => s + e.weight, 0);
  for (const e of list) if (e.weight > 0 && (r -= e.weight) <= 0) return e;
  return list[list.length - 1];
}
