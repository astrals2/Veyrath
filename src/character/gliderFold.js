/**
 * Unfolding of the glider (SCHEMA §27): the rest mesh bent at hinge lines, so the same model goes from a closed bundle to
 * the open wing. Pure: works on plain arrays, tested in Node.
 *
 * Space of the model: X along the wings, Y up, Z along the spine (nose +Z). Points below `grip` (the bar the hands hold)
 * do not fold with the cloth; the struts between them follow in proportion.
 */
const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** 0 closed, 1 open, going past 1 and settling (a spring that snaps open). */
export function snap(p, [from, to], overshoot) {
  const t = Math.min(1, Math.max(0, (p - from) / Math.max(1e-4, to - from)));
  return t >= 1 ? 1 : smooth(t) + overshoot * Math.sin(Math.PI * t) * t * t;
}

/** Angles (radians) of every hinge at moment p (0-1). */
export function foldState(F, p) {
  const rad = Math.PI / 180, over = F.overshoot ?? 0.1;
  return {
    wings: F.wings.map((h) => ({ at: h.at, angle: h.angle * rad * (1 - snap(p, h.time, over)) })),
    spine: (F.spine || []).map((h) => ({ at: h.at, angle: h.angle * rad * (1 - snap(p, h.time, over)) })),
    bar: F.bar ? F.bar.closed + (1 - F.bar.closed) * snap(p, F.bar.time, 0) : 1,
  };
}

/**
 * Writes the bent positions and normals. `flutter` = { amount, time }: metres the trailing edge moves in the wind.
 * Beyond `gripWidth` from the spine everything folds, however low it hangs (ribbons).
 * grip = [y below which nothing folds, y above which everything does].
 */
export function bend(rest, normals, outP, outN, F, state, flutter) {
  const [g0, g1] = F.grip || [0.08, 0.34], y0 = F.height ?? 0.55, reach = F.gripWidth ?? 0.5;
  for (let i = 0; i < rest.length; i += 3) {
    const x = rest[i], y = rest[i + 1], z = rest[i + 2], side = x < 0 ? -1 : 1, ax = Math.abs(x);
    const w = Math.max(smooth((y - g0) / (g1 - g0)), smooth((ax - reach) / 0.3));
    let nx = normals[i] * side, ny = normals[i + 1], nz = normals[i + 2];
    // wings: walk along the panels, turning at each hinge
    let px = 0, py = 0, turn = 0, from = 0;
    for (const h of state.wings) {
      if (ax <= h.at) break;
      px += (h.at - from) * Math.cos(turn); py += (h.at - from) * Math.sin(turn);
      from = h.at; turn += h.angle;
    }
    const c = Math.cos(turn), s = Math.sin(turn), dy = y - y0;
    let X = px + (ax - from) * c - dy * s, Y = y0 + py + (ax - from) * s + dy * c, Z = z;
    [nx, ny] = [nx * c - ny * s, nx * s + ny * c];
    // spine: nose and tail fold over the middle
    for (const h of state.spine) {
      if (h.at >= 0 ? Z <= h.at : Z >= h.at) continue;
      const a = h.angle, k = Math.cos(a), q = Math.sin(a), ry = Y - y0, rz = Z - h.at;
      Y = y0 + ry * k - rz * q; Z = h.at + ry * q + rz * k;
      [ny, nz] = [ny * k - nz * q, ny * q + nz * k];
    }
    if (w < 1) { X = ax * state.bar * (1 - w) + X * w; Y = y * (1 - w) + Y * w; Z = z * (1 - w) + Z * w; }
    if (flutter?.amount) {
      // nothing at the nose, most at the trailing edge, tips and ribbons
      const k = w * flutter.amount * smooth((0.75 - z) / 2.2) * (0.35 + 0.65 * Math.min(1.2, ax / 1.5));
      Y += k * (Math.sin(flutter.time * 13 + z * 4.2 + x * 1.7) + 0.5 * Math.sin(flutter.time * 21 + z * 7 - x * 3.1));
    }
    outP[i] = X * side; outP[i + 1] = Y; outP[i + 2] = Z;
    outN[i] = nx * side; outN[i + 1] = ny; outN[i + 2] = nz;
  }
}
