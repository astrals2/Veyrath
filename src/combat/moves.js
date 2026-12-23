/**
 * Attack moves as data, shared by the hero, the enemies and the bosses (SCHEMA §35). Pure: tested in Node.
 *
 * telegraph -> active -> recover (seconds). Hit shapes, measured from the attacker on the ground plane:
 *   cone   {range, angle, inner}      slice in front of the attacker
 *   sphere {radius, ahead}            circle `ahead` metres in front
 *   line   {length, width, back}      strip in front
 *   wave   {radius, width, inner}     ring that grows during the active time; a jump clears it
 */
export const SHAPES = ['cone', 'sphere', 'line', 'wave'];
const DEFAULTS = { telegraph: 0.6, active: 0.15, recover: 0.6, cooldown: 1.5, weight: 1, range: [0, 3], knock: 5, poise: 20, hitStop: 0, shake: 0, track: 6 };
const RAD = Math.PI / 180;

/** Fills defaults and attaches the damage from the catalog. */
export function prepareMoves(moves = {}, damage = {}) {
  const out = {};
  for (const [name, m] of Object.entries(moves)) out[name] = { ...DEFAULTS, ...m, name, damage: damage[name] ?? 0 };
  return out;
}

export const angleTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * Is a target (tx, tz, body radius tr, feet `lift` metres above the attacker's floor) inside the shape?
 * u: 0..1 of the active time (only waves use it).
 */
export function inShape(s, x, z, yaw, tx, tz, tr = 0.35, lift = 0, u = 1) {
  if (!s) return false;
  const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz);
  if (lift > (s.height ?? (s.shape === 'wave' ? 0.7 : 2.6))) return false;
  if (s.shape === 'wave') {
    const r = (s.inner ?? 0) + (s.radius - (s.inner ?? 0)) * u;
    return Math.abs(d - r) <= (s.width ?? 1) / 2 + tr;
  }
  const fx = Math.sin(yaw), fz = Math.cos(yaw), ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
  if (s.shape === 'sphere') return Math.hypot(ahead - (s.ahead ?? 0), side) <= s.radius + tr;
  if (s.shape === 'line') return ahead >= -(s.back ?? 0) - tr && ahead <= s.length + tr && side <= s.width / 2 + tr;
  if (d > s.range + tr || d < (s.inner ?? 0) - tr) return false;
  if (d <= tr) return true;
  const off = Math.abs(angleTo(yaw, Math.atan2(dx, dz)));
  return off <= (s.angle * RAD) / 2 + Math.asin(Math.min(1, tr / d)); // the body, not only its centre
}

/** Farthest distance a shape reaches (camera, AI spacing). */
export const reachOf = (s) => (!s ? 0 : s.shape === 'cone' ? s.range : s.shape === 'line' ? s.length : s.radius + (s.ahead ?? 0));
