/** Directed views (pure, tested): where the camera stands for a talk (SCHEMA §6, feel.camera.talk) and for the finishing blow (§47). */
export const TALK = { back: 1.25, side: 0.62, height: 0.97, aim: 0.88, lead: 0.1, fov: 34, time: 0.7, far: 3.2, turns: [0, 28, 55, 80], near: 2.6, frame: 0.64, maxFov: 56 };
export const ease = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (x * 6 - 15) + 10); };

/**
 * Over the shoulder: the listener on one edge, whoever speaks in the middle. a = listener, b = speaker: { x, y, z, height }.
 * side: +1 = camera to the right of the listener; turn: degrees around the speaker, away from the listener, for when a wall is behind.
 * Writes { pos, look, fov } into out ([x, y, z] arrays).
 */
export function talkShot(a, b, C, side, out, turn = 0) {
  let ux = b.x - a.x, uz = b.z - a.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
  const rx = -uz * side, rz = ux * side, back = C.back - Math.max(0, d - C.far); // far apart: the camera walks past the listener instead of zooming
  out.pos[0] = a.x - ux * back + rx * C.side; out.pos[1] = a.y + a.height * C.height; out.pos[2] = a.z - uz * back + rz * C.side;
  if (turn) {
    const t = turn * side * Math.PI / 180, s = Math.sin(t), c = Math.cos(t), x = out.pos[0] - b.x, z = out.pos[2] - b.z;
    out.pos[0] = b.x + x * c + z * s; out.pos[2] = b.z - x * s + z * c;
  }
  out.look[0] = b.x + rx * C.lead; out.look[1] = b.y + b.height * C.aim; out.look[2] = b.z + rz * C.lead;
  out.fov = C.fov;
  return out;
}
/** Side and turn with the best view of a talk. room(side, turn) = free metres between the speaker and the camera; near = side the camera comes from. */
export function talkSide(C, near, room) {
  let best = null, top = -Infinity;
  (C.turns || [0]).forEach((turn, i) => {
    for (const side of [near, -near]) {
      const k = Math.min(C.near, room(side, turn)) - i * 0.15 - (side === near ? 0 : 0.1);
      if (k > top + 1e-6) { top = k; best = { side, turn }; }
    }
  });
  return best;
}
/** Lens that still holds head and shoulders when a wall brought the camera to `d` metres of the face. */
export const talkFov = (C, d) => Math.min(Math.max(C.fov, C.maxFov), Math.max(C.fov, (Math.atan(C.frame / Math.max(0.1, d)) * 360) / Math.PI));

/**
 * rush: from the side, far enough to hold the whole crossing and the enemy; pose: ahead of her, the enemy behind her shoulder. Metres.
 * body: how much a big enemy pushes the camera away; room: air at both ends of the crossing; far: how far the camera may go for it;
 * hand: side of the pose (-1 = her left, where the blade does not pass before her face).
 */
export const FINISH_VIEW = {
  rush: { along: -0.3, side: 3.1, height: 0.8, aim: 1.05, body: 1.2, fov: 46, room: 1.15, far: 7 },
  pose: { along: 2.1, side: 1.5, height: 1.05, aim: 1.12, body: 0.35, lead: -0.7, fov: 40, hand: -1 },
};
/**
 * D: { from {x, y, z}, x, z (unit way of the rush), way { distance }, side (+1 / -1) }, foe: { pos, radius, height }.
 * aspect: width / height of the picture. Writes { pos, look, fov } into out.
 */
export function finishView(kind, D, foe, C, out, aspect = 16 / 9) {
  const V = C[kind], pose = kind === 'pose', hand = (pose && V.hand) || D.side, rx = -D.z * hand, rz = D.x * hand, wide = V.body * Math.max(0, foe.radius - 0.4), y = D.from.y;
  let on = D.way.distance, s = V.side + wide; const a = V.along + (pose ? wide * 0.5 : -wide * 0.3); // on: metres from the start, along the way, that the view turns around
  if (!pose) {
    const room = V.room ?? 1.15, foeAt = (foe.pos.x - D.from.x) * D.x + (foe.pos.z - D.from.z) * D.z, end = Math.max(D.way.distance, foeAt + foe.radius) + room;
    on = (end - room) / 2;
    s = Math.max(s, Math.min(V.far ?? 7, (end + room) / 2 / (Math.tan(V.fov * Math.PI / 360) * aspect)));
  }
  const bx = D.from.x + D.x * on, bz = D.from.z + D.z * on;
  out.pos[0] = bx + D.x * a + rx * s; out.pos[1] = y + V.height; out.pos[2] = bz + D.z * a + rz * s;
  const l = V.lead ?? 0;
  out.look[0] = bx + D.x * l; out.look[1] = y + V.aim + (pose ? 0 : Math.max(0, foe.height - 1.6) * 0.25); out.look[2] = bz + D.z * l;
  out.fov = V.fov;
  return out;
}
