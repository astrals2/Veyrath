/**
 * Look of a fighting body: rim light that separates it from the ground, a flash when hit that lights the edges more than the middle
 * (the shape stays readable), embers in the cracks
 * while it prepares a blow, a dissolve for the death, and the ink that covers whoever swallowed a name (SCHEMA §48).
 * One shader variant shared by every enemy.
 * Numbers in `look` of design/game/enemies.json (SCHEMA §35).
 */
import * as THREE from 'three';
import { opt } from '../util/opt.js';
import { FIGURA_GLSL, figuraUniforms } from '../render/figura.js';

// The first copy of each material stays alive for good: it holds the compiled shader, so the next enemy of the kind appears without a hitch.
const KEEP = new WeakMap();

const MIST = `float cell(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float mist(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(cell(i), cell(i + vec3(1,0,0)), f.x), mix(cell(i + vec3(0,1,0)), cell(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(cell(i + vec3(0,0,1)), cell(i + vec3(1,0,1)), f.x), mix(cell(i + vec3(0,1,1)), cell(i + 1.0), f.x), f.y), f.z); }
        float fades(vec3 p, float gone) { return mist(p * 9.0) * 0.7 + mist(p * 23.0) * 0.3 - gone * 1.1; } // below zero: that point is gone`;

export class Skin {
  constructor(root, look = {}) {
    const F = look.flash || {};
    this.U = {
      uFlashC: { value: new THREE.Color(F.color || '#888888') }, uFlashK: { value: new THREE.Vector3(opt(F.core, 0.35), opt(F.edge, 0.8), opt(F.gain, 1)) },
      uFlash: { value: 0 }, uGone: { value: 0 }, uHot: { value: 0 }, uHotColor: { value: new THREE.Color(look.hot || '#888888') },
      uRim: { value: new THREE.Color(look.rim || '#888888') }, uRimK: { value: opt(look.rimStrength, 0) }, uEdge: { value: new THREE.Color(look.dissolve || '#888888') },
      uInk: { value: 0 }, uInkT: { value: Math.random() * 20 }, uInkA: { value: new THREE.Color(look.ink || '#888888') }, uInkB: { value: new THREE.Color(look.inkEdge || '#888888') },
      ...figuraUniforms(look),
    };
    this.some = { U: { uGone: this.U.uGone }, GLSL: `uniform float uGone;\n${MIST}`, MAIN: 'if (uGone > 0.0 && fades(vRest, uGone) < 0.0) discard;' }; // the line of the body goes with it (render/contorno.js)
    this.inkCover = opt(look.inkCover, 0.85);
    this.glow = [];
    this.mats = [];
    this.power = 1;
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => this.patch(m)) : this.patch(o.material);
    });
  }

  patch(src) {
    const m = src.clone(), U = this.U;
    if (KEEP.has(src)) this.mats.push(m); else KEEP.set(src, m);
    const ember = !!(m.emissive && m.emissive.getHex() && /^Brasa/.test(m.name));
    if (ember) this.glow.push({ m, base: m.emissiveIntensity });
    const wet = { value: ember ? 0 : 1 }; // eyes and embers stay lit through the ink
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U, { uWet: wet });
      s.vertexShader = `varying vec3 vRest;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')}`;
      s.fragmentShader = `varying vec3 vRest; uniform float uFlash, uGone, uHot, uRimK, uInk, uInkT, uWet; uniform vec3 uFlashK; uniform float uFill; uniform vec3 uBorda, uRim, uEdge, uHotColor, uFlashC, uInkA, uInkB;
        ${MIST}
        ${s.fragmentShader.replace('#include <opaque_fragment>', `
        float side = max(0.0001, 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)))), rimF = pow(side, 2.6);${FIGURA_GLSL}
        if (uInk * uWet > 0.0) { // wet ink running down over the body, broken here and there, with a lit border
          float flow = mist(vRest * 4.0 + vec3(0.0, uInkT * 0.3, 0.0)) * 0.6 + mist(vRest * vec3(13.0, 4.5, 13.0) + vec3(0.0, uInkT * 1.1, 0.0)) * 0.4;
          float on = uInk * 1.05 - flow, up = normalize(normal).y;
          vec3 wet = uInkA * (0.75 + 0.6 * up) + uInkB * (smoothstep(0.52, 0.8, up * 0.75 + (flow - 0.5) * 1.1) * 0.22 + pow(side, 3.2) * 0.5);
          outgoingLight = mix(outgoingLight, wet, smoothstep(0.0, 0.04, on)) + uInkB * (1.0 - smoothstep(0.0, 0.045, abs(on))) * 0.9;
        }
        outgoingLight += uRim * rimF * uRimK + uHotColor * uHot * (0.03 + rimF * 1.25);
        outgoingLight = mix(outgoingLight, uFlashC * uFlashK.z, uFlash * mix(uFlashK.x, uFlashK.y, smoothstep(0.15, 0.8, side)));
        if (uGone > 0.0) { float g = fades(vRest, uGone); if (g < 0.0) discard; outgoingLight += uEdge * (1.0 - smoothstep(0.0, 0.09, g)); }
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

  /** k: 0..1 how much of the ink is still on the body. */
  ink(k, dt) { this.U.uInk.value = k * this.inkCover; this.U.uInkT.value += dt; }

  dispose() { for (const m of this.mats) m.dispose(); this.mats.length = 0; }
}
