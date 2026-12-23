/**
 * Look of a fighting body: rim light that separates it from the ground, white flash when hit, embers in the cracks
 * while it prepares a blow, and a dissolve for the death. One shader variant shared by every enemy.
 * Numbers in `look` of design/game/enemies.json (SCHEMA §35).
 */
import * as THREE from 'three';
import { opt } from '../design/loader.js';

export class Skin {
  constructor(root, look = {}) {
    this.U = {
      uFlash: { value: 0 }, uGone: { value: 0 }, uHot: { value: 0 }, uHotColor: { value: new THREE.Color(look.hot || '#888888') },
      uRim: { value: new THREE.Color(look.rim || '#888888') }, uRimK: { value: opt(look.rimStrength, 0) }, uEdge: { value: new THREE.Color(look.dissolve || '#888888') },
    };
    this.glow = [];
    this.power = 1;
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => this.patch(m)) : this.patch(o.material);
    });
  }

  patch(src) {
    const m = src.clone(), U = this.U;
    if (m.emissive && m.emissive.getHex() && /^Brasa/.test(m.name)) this.glow.push({ m, base: m.emissiveIntensity });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = `varying vec3 vRest;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')}`;
      s.fragmentShader = `varying vec3 vRest; uniform float uFlash, uGone, uHot, uRimK; uniform vec3 uRim, uEdge, uHotColor;
        float cell(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float mist(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(cell(i), cell(i + vec3(1,0,0)), f.x), mix(cell(i + vec3(0,1,0)), cell(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(cell(i + vec3(0,0,1)), cell(i + vec3(1,0,1)), f.x), mix(cell(i + vec3(0,1,1)), cell(i + 1.0), f.x), f.y), f.z); }
        ${s.fragmentShader.replace('#include <opaque_fragment>', `
        float rimF = pow(max(0.0001, 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)))), 2.6);
        outgoingLight += uRim * rimF * uRimK + uHotColor * uHot * (0.03 + rimF * 1.25);
        outgoingLight = mix(outgoingLight, vec3(1.6), uFlash);
        if (uGone > 0.0) { float g = mist(vRest * 9.0) * 0.7 + mist(vRest * 23.0) * 0.3 - uGone * 1.1; if (g < 0.0) discard; outgoingLight += uEdge * (1.0 - smoothstep(0.0, 0.09, g)); }
        #include <opaque_fragment>`)}`;
    };
    m.customProgramCacheKey = () => 'fighter-skin';
    return m;
  }

  /** flash 0..1, gone 0..1 (dissolve), hot 0..1 (preparing a blow, fury), power = multiplier of the glowing parts. */
  set(flash, gone, hot, power = 1) {
    this.U.uFlash.value = flash; this.U.uGone.value = gone; this.U.uHot.value = hot;
    if (power !== this.power) { this.power = power; for (const g of this.glow) g.m.emissiveIntensity = g.base * power; }
  }

  dispose() { for (const g of this.glow) g.m.dispose(); }
}
