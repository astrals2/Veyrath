/** Timing helpers of the climb (SCHEMA §27.1). Pure: tested in Node. */

/** True when `phase` (0-1) is inside one of the [from, to] windows. */
export function inWindows(windows, phase) {
  return (windows || []).some(([a, b]) => phase >= a && phase <= b);
}

/** Piecewise-linear value of column `col` of rows [t, ...] at t (clamped at the ends). */
export function keyAt(rows, t, col = 1) {
  if (t <= rows[0][0]) return rows[0][col];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    if (t <= b[0]) return a[col] + (b[col] - a[col]) * ((t - a[0]) / Math.max(1e-6, b[0] - a[0]));
  }
  return rows[rows.length - 1][col];
}

/** `pace` rows as a function phase -> speed multiplier whose mean over the cycle is 1. */
export function paceCurve(rows) {
  if (!Array.isArray(rows) || !rows.length) return () => 1;
  // the cycle wraps: repeat the last key before 0 and the first one after 1
  const first = rows[0], last = rows[rows.length - 1];
  const keys = [[last[0] - 1, last[1]], ...rows, [first[0] + 1, first[1]]];
  const N = 200;
  let sum = 0;
  for (let i = 0; i < N; i++) sum += keyAt(keys, (i + 0.5) / N);
  const mean = Math.max(1e-3, sum / N);
  return (phase) => keyAt(keys, ((phase % 1) + 1) % 1) / mean;
}

export const MANTLE_PATH = [[0, 0, 0], [0.45, 0.05, 0.62], [0.7, 0.5, 1], [1, 1, 1]];
