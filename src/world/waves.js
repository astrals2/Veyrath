import { opt } from '../design/loader.js';

/** Gerstner waves from map.water.waves (max 4). CPU version mirrors WAVES_GLSL for buoyancy. */
export class Waves {
  constructor(water = {}) {
    this.level = opt(water.level, 0);
    const list = (water.waves || []).slice(0, 4);
    if (!list.length && water.waveHeight) list.push({ direction: [1, 0.3], wavelength: 8, amplitude: water.waveHeight, speed: opt(water.waveSpeed, 0.6) * 2 });
    this.list = list.map((w) => {
      const d = w.direction || [1, 0];
      const l = Math.hypot(d[0], d[1] || 0) || 1;
      const k = (2 * Math.PI) / Math.max(0.5, opt(w.wavelength, 6));
      return { dx: d[0] / l, dz: (d[1] || 0) / l, k, a: opt(w.amplitude, 0.05), c: opt(w.speed, Math.sqrt(9.8 / k)) };
    });
    // uniform arrays: vec4(dirX, dirZ, k, amplitude), speed
    this.uWaves = Array.from({ length: 4 }, (_, i) => {
      const w = this.list[i];
      return w ? [w.dx, w.dz, w.k, w.a] : [1, 0, 1, 0];
    });
    this.uSpeeds = Array.from({ length: 4 }, (_, i) => this.list[i]?.c || 0);
  }

  /** Surface height at (x, z) and time t (vertical part of the Gerstner sum; good enough for buoyancy). */
  height(x, z, t) {
    let y = 0;
    for (const w of this.list) y += w.a * Math.sin(w.k * (w.dx * x + w.dz * z) - w.k * w.c * t);
    if (this.ground) {
      // same shallow-water attenuation as the water shader
      const d = Math.min(1, Math.max(0, (this.level - this.ground(x, z)) / this.shoreDepth));
      y *= d * d * (3 - 2 * d);
    }
    return this.level + y;
  }

  /** Waves fade out where the water is shallower than shoreDepth (m). */
  setShore(ground, shoreDepth) { this.ground = ground; this.shoreDepth = Math.max(0.05, shoreDepth); }
}

export const WAVES_GLSL = /* glsl */ `
  uniform vec4 uWaves[4]; uniform float uWaveSpeeds[4];
  // Gerstner displacement + normal
  // cell = vertex spacing of the mesh (0 for per-pixel use): waves too short for the grid are left to the normals
  vec3 gerstnerLod(vec2 p, float t, float cell, out vec3 nrm) {
    vec3 disp = vec3(0.0);
    vec3 n = vec3(0.0, 1.0, 0.0);
    for (int i = 0; i < 4; i++) {
      vec4 w = uWaves[i];
      if (w.w <= 0.0) continue;
      vec2 d = w.xy; float k = w.z; float a = w.w;
      a *= smoothstep(2.2, 4.0, 6.28318 / (k * max(cell, 1e-3)));
      if (a <= 1e-5) continue;
      float f = k * dot(d, p) - k * uWaveSpeeds[i] * t;
      float steep = min(0.85 / (k * a * 4.0 + 1e-4), 1.0) * 0.6;
      disp.xz += d * (steep * a * cos(f));
      disp.y += a * sin(f);
      n.xz -= d * (k * a * cos(f));
      n.y -= steep * k * a * sin(f);
    }
    nrm = normalize(n);
    return disp;
  }
  vec3 gerstner(vec2 p, float t, out vec3 nrm) { return gerstnerLod(p, t, 0.0, nrm); }
`;
