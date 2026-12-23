// Small helpers to read optional values with neutral debug defaults.
export const opt = (v, d) => (v === undefined || v === null ? d : v);
export const deg = (v) => (v * Math.PI) / 180;
export const vec3 = (v, d = [0, 0, 0]) => (Array.isArray(v) && v.length === 3 ? v : d);
export function pick(range, rng = Math.random) {
  if (typeof range === 'number') return range;
  if (!Array.isArray(range)) return 0;
  return range[0] + (range[1] - range[0]) * rng();
}
