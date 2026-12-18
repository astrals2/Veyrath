import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { globalUniforms } from '../render/materials.js';

/**
 * Global wind: base direction/strength + gust "waves" travelling across the map.
 * Same formula on CPU (cloth, particles, audio) and GPU (grass, foliage) via WIND_GLSL.
 */
export class Wind {
  constructor(map) {
    const w = map.wind || map.grass?.wind || {};
    const d = w.direction || [1, 0];
    const len = Math.hypot(d[0], d[1] || 0) || 1;
    this.dir = new THREE.Vector2(d[0] / len, (d[1] || 0) / len);
    this.strength = opt(w.strength, 0.3);
    this.gustStrength = opt(w.gustStrength, 0.5);
    this.gustScale = opt(w.gustScale, 40);
    this.gustSpeed = opt(w.gustSpeed, opt(w.speed, 1) * 5);
    globalUniforms.uWindDir2.value.copy(this.dir);
    globalUniforms.uWindBase.value = this.strength;
    globalUniforms.uGustStrength.value = this.gustStrength;
    globalUniforms.uGustScale.value = this.gustScale;
    globalUniforms.uGustSpeed.value = this.gustSpeed;
    // legacy uniforms used by prefab sway
    globalUniforms.uWindDir.value.copy(this.dir);
    globalUniforms.uWindStrength.value = this.strength;
    globalUniforms.uWindSpeed.value = Math.max(0.3, this.gustSpeed / 5);
  }

  /** Gust factor 0..1 at a world position and time (matches WIND_GLSL). */
  gust(x, z, t) {
    const along = x * this.dir.x + z * this.dir.y;
    const across = -x * this.dir.y + z * this.dir.x;
    const p = (along - t * this.gustSpeed) / this.gustScale;
    const a = Math.sin(p * 6.2831) * 0.5 + 0.5;
    const b = Math.sin(p * 2.7 + across / this.gustScale * 3.1 + 1.3) * 0.5 + 0.5;
    return Math.pow(a * b, 1.5);
  }

  /** Wind vector (m/s-ish, XZ) at a position. */
  at(x, z, t, out = new THREE.Vector3()) {
    const s = this.strength + this.gust(x, z, t) * this.gustStrength;
    return out.set(this.dir.x * s, 0, this.dir.y * s);
  }
}

export { WIND_GLSL } from '../render/materials.js';
