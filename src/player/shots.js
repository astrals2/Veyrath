/** Directed views (pure, tested): where the camera stands for a talk or a cutscene. SCHEMA §6 (feel.camera.talk) and §47. */
export const TALK = { back: 1.25, side: 0.62, height: 0.97, aim: 0.88, lead: 0.1, fov: 34, time: 0.7, far: 3.2 };
export const ease = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (x * 6 - 15) + 10); };

/**
 * Over the shoulder: the listener on one edge, whoever speaks in the middle. a = listener, b = speaker: { x, y, z, height }.
 * side: +1 = camera to the right of the listener. Writes { pos, look, fov } into out ([x, y, z] arrays).
 */
export function talkShot(a, b, C, side, out) {
  let ux = b.x - a.x, uz = b.z - a.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
  const rx = -uz * side, rz = ux * side, back = C.back - Math.max(0, d - C.far); // far apart: the camera walks past the listener instead of zooming
  out.pos[0] = a.x - ux * back + rx * C.side; out.pos[1] = a.y + a.height * C.height; out.pos[2] = a.z - uz * back + rz * C.side;
  out.look[0] = b.x + rx * C.lead; out.look[1] = b.y + b.height * C.aim; out.look[2] = b.z + rz * C.lead;
  out.fov = C.fov;
  return out;
}
