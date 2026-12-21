/** Can the hero stand here? Pure: tested in Node. */

/**
 * probes = [{ y, normal }] under the feet (centre first), feetY = height of the feet, limit = 1 - normal.y above which the
 * ground is too steep. One flat enough spot at the height of the feet is a foothold. Returns the normal to slide on, or null.
 */
export function slideNormal(probes, feetY, limit) {
  let steep = null;
  for (const p of probes) {
    if (!p || Math.abs(p.y - feetY) > 0.3) continue;
    if (1 - p.normal.y <= limit) return null;
    steep ||= p.normal;
  }
  return steep;
}

/** Horizontal velocity while sliding down: gravity along the slope up to maxSpeed, a little sideways steering, no uphill. */
export function slideVelocity(vel, n, wish, { gravity, friction, maxSpeed, steer }, dt) {
  const l = Math.hypot(n.x, n.z) || 1, dx = n.x / l, dz = n.z / l, sx = -dz, sz = dx;
  let down = vel.x * dx + vel.z * dz, side = vel.x * sx + vel.z * sz;
  const top = maxSpeed * n.y; // maxSpeed is measured along the slope
  down = Math.min(top, Math.max(0, down) + gravity * l * n.y * (1 - friction) * dt);
  const want = (wish.x * sx + wish.z * sz) * steer;
  side += (want - side) * (1 - Math.exp(-5 * dt));
  vel.x = dx * down + sx * side; vel.z = dz * down + sz * side;
  return down;
}
