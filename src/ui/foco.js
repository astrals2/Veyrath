/**
 * Which control gets the focus when a direction is pressed (pure, tested). Works on the boxes on the screen, so lists, grids and tabs need
 * no map of their own: the nearest one that way, counting a step to the side twice.
 * list: boxes as `getBoundingClientRect()` gives them ({ x, y, width, height }); at: index of the current one (-1: none).
 * Vertical moves go round the ends; -1 = nothing that way.
 */
export function vizinho(list, at, dx, dy) {
  if (!list.length) return -1;
  if (at < 0) return dy < 0 || dx < 0 ? list.length - 1 : 0;
  const a = list[at], ax = a.x + a.width / 2, ay = a.y + a.height / 2;
  const gap = (p, s, q, r) => Math.max(0, p - (q + r), q - (p + s)); // empty space between two spans
  let best = -1, low = Infinity;
  list.forEach((b, i) => {
    if (i === at) return;
    const ahead = dx ? (b.x + b.width / 2 - ax) * dx : (b.y + b.height / 2 - ay) * dy;
    if (ahead < (dx ? Math.min(a.width, b.width) : Math.min(a.height, b.height)) * 0.4) return; // beside it, not that way
    const side = dx ? gap(a.y, a.height, b.y, b.height) : gap(a.x, a.width, b.x, b.width), off = dx ? Math.abs(b.y + b.height / 2 - ay) : Math.abs(b.x + b.width / 2 - ax);
    if (dx && side > 0) return; // to the sides only along the same line
    const score = ahead + side * 2 + off * 0.05;
    if (score < low) { low = score; best = i; }
  });
  if (best >= 0 || dx) return best;
  // past the end: round to the other one, in the same column
  list.forEach((b, i) => {
    if (i === at) return;
    const far = (b.y + b.height / 2) * dy, score = far * 4 + gap(a.x, a.width, b.x, b.width) * 2 + Math.abs(b.x + b.width / 2 - ax) * 0.05;
    if (score < low) { low = score; best = i; }
  });
  return best;
}
