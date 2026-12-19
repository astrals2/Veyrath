/** Where the cliff rocks go (SCHEMA §28). Pure, so it can be tested without a renderer. */
import * as THREE from 'three';
import { mulberry32 } from '../util/noise.js';

const SUB = 3;        // wall samples per cell side
const WALL_NY = 0.5;  // normal.y below this (steeper than 60°) is a wall

export function cliffSpots(cfg, terrain, blocked) {
  const rng = mulberry32(cfg.seed ?? 7);
  const spacing = Math.max(2, cfg.spacing ?? 5), max = cfg.maxInstances ?? 900, minSlope = cfg.minSlope ?? 0.45;
  const spots = [];
  const half = terrain.half * 0.97;
  const usable = (x, z, y) => y >= terrain.waterLevel - 1.5 && !blocked(x, z);
  for (let x = -half; x < half; x += spacing) {
    for (let z = -half; z < half; z += spacing) {
      const px = x + (rng() - 0.5) * spacing * 0.8, pz = z + (rng() - 0.5) * spacing * 0.8;
      const r = [rng(), rng(), rng()];
      if (terrain.slopeAt(px, pz) < minSlope) continue;
      const y = terrain.heightAt(px, pz);
      if (usable(px, pz, y)) spots.push({ x: px, y, z: pz, r });
    }
  }

  // The grid above is seen from the top, where a near-vertical wall is a thin strip: one rock per cell leaves it bare.
  // Extra rocks make up for the surface a steep slope has beyond its footprint (area = footprint / normal.y).
  const walls = [];
  const wallRng = mulberry32((cfg.seed ?? 7) + 1); // own stream: the layout of the gentler slopes does not move
  const sub = spacing / SUB, n = new THREE.Vector3();
  for (let x = -half; x < half; x += sub) {
    for (let z = -half; z < half; z += sub) {
      const px = x + wallRng() * sub, pz = z + wallRng() * sub;
      const ny = terrain.normalAt(px, pz, n).y;
      if (ny >= WALL_NY || wallRng() >= (1 / ny - 1) / (SUB * SUB)) continue;
      const y = terrain.heightAt(px, pz);
      if (usable(px, pz, y)) walls.push({ x: px, y, z: pz, r: [wallRng(), wallRng(), wallRng()] });
    }
  }

  // over the budget the gentle slopes give up rocks first, the walls show the most
  const thin = (list, keep) => { while (list.length > Math.max(0, keep)) list.splice(Math.floor(rng() * list.length), 1); };
  thin(walls, max);
  thin(spots, max - walls.length);
  return spots.concat(walls);
}
