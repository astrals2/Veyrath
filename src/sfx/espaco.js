/**
 * Where a sound comes from, for who listens at `ear` ({x, z, rx, rz}: position and right hand of the camera). Pure (tested).
 * pan: -1 left .. 1 right, never fully on one side; gain: 1 up close, falls to 0 at `range` metres.
 */
export function ouvir(ear, x, z, range = 45) {
  const dx = x - ear.x, dz = z - ear.z, d = Math.hypot(dx, dz);
  const side = d > 1e-3 ? (dx * ear.rx + dz * ear.rz) / d : 0;
  return { pan: side * 0.8 * Math.min(1, d / 3), gain: Math.max(0, Math.min(1, 1.2 * (1 - d / range))) };
}
