import { deg } from '../design/loader.js';

/**
 * Local frame of a location: relative [x, z] -> world, rotated by the location's Y rotation
 * (same convention as Object3D.rotation.y: +angle turns +X toward -Z, counter-clockwise seen from above).
 */
export function makeFrame(position = [0, 0], rotationDeg = 0) {
  const yaw = deg(rotationDeg || 0);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const [cx, cz] = position;
  return {
    yaw,
    x: cx,
    z: cz,
    point(lx = 0, lz = 0) { return [cx + lx * c + lz * s, cz - lx * s + lz * c]; },
  };
}

export const IDENTITY_FRAME = makeFrame([0, 0], 0);
