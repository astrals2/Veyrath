import * as THREE from 'three';
import { opt } from '../util/opt.js';

// Uniforms shared by every material (wind, time). Updated once per frame by main.
export const globalUniforms = {
  uTime: { value: 0 },
  uLuz: { value: new THREE.Color(1, 1, 1) },           // light of the hour for shaders without lights (grass, water): src/world/tempo.js
  uWindDir: { value: new THREE.Vector2(1, 0) },
  uWindStrength: { value: 0.2 },
  uWindSpeed: { value: 1 },
  uWindDir2: { value: new THREE.Vector2(1, 0) },
  uWindBase: { value: 0.3 },
  uGustStrength: { value: 0.5 },
  uGustScale: { value: 40 },
  uGustSpeed: { value: 5 },
  uFocus: { value: new THREE.Vector3(0, -999, 0) },   // player chest: objects between it and the camera dither out
  uNearFade: { value: new THREE.Vector2(0.6, 1.6) },  // dither-out distance range from the camera
};

export const WIND_GLSL = /* glsl */ `
  uniform vec2 uWindDir2; uniform float uWindBase, uGustStrength, uGustScale, uGustSpeed;
  float windGust(vec2 p, float t) {
    float along = dot(p, uWindDir2);
    float across = dot(p, vec2(-uWindDir2.y, uWindDir2.x));
    float q = (along - t * uGustSpeed) / uGustScale;
    float a = sin(q * 6.2831) * 0.5 + 0.5;
    float b = sin(q * 2.7 + across / uGustScale * 3.1 + 1.3) * 0.5 + 0.5;
    return pow(a * b, 1.5);
  }
`;

const DEBUG_MISSING = { color: '#ff00ff', type: 'unlit', outline: false };

const gradientCache = new Map();
/** Toon light in `steps` bands. soft (0..1) is how much of a band the passage to the next one takes (0 = a hard line). */
function gradientMap(steps, soft = 0) {
  const key = `${steps}|${soft}`;
  if (gradientCache.has(key)) return gradientCache.get(key);
  const n = soft > 0 ? 96 : steps, w = Math.max(1e-3, soft * 0.5), data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    let v = i / (steps - 1);
    if (soft > 0) { v = 0; for (let b = 1; b < steps; b++) v += THREE.MathUtils.smoothstep(((i + 0.5) / n) * steps, b - w, b + w) / (steps - 1); }
    data.fill(Math.round(v * 255), i * 4, i * 4 + 3); data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = soft > 0 ? THREE.LinearFilter : THREE.NearestFilter;
  tex.needsUpdate = true;
  gradientCache.set(key, tex);
  return tex;
}

const SWAY_VERTEX = /* glsl */ `
  #ifdef USE_SWAY
    {
      vec4 wp = modelMatrix * vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      #endif
      float ph = uTime * (1.2 + uWindBase) + dot(wp.xz, vec2(0.21, 0.17));
      float gust = windGust(wp.xz, uTime);
      float strength = uWindBase + gust * uGustStrength;
      float w = (strength * 0.7 + (sin(ph) * 0.6 + sin(ph * 2.3 + 1.7) * 0.4) * (0.25 + strength * 0.5)) * aSway;
      // rotate the wind into the instance's local space so foliage bends the same way everywhere
      vec2 wl = uWindDir2;
      #ifdef USE_INSTANCING
        vec3 lx = normalize(vec3(instanceMatrix[0].x, 0.0, instanceMatrix[0].z));
        wl = vec2(dot(vec2(uWindDir2.x, uWindDir2.y), lx.xz), dot(vec2(uWindDir2.x, uWindDir2.y), vec2(-lx.z, lx.x)));
      #endif
      transformed.xz += wl * w;
      transformed.y -= abs(w) * 0.15;
    }
  #endif
`;

function injectCommon(shader, opts) {
  Object.assign(shader.uniforms, globalUniforms);
  const header = /* glsl */ `
    uniform float uTime; uniform vec2 uWindDir; uniform float uWindStrength; uniform float uWindSpeed;
    ${WIND_GLSL}
    #ifdef USE_SWAY
      attribute float aSway;
    #endif
  `;
  shader.vertexShader = header + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY_VERTEX}`);
}

function createSurfaceMaterial(def, { sway = false, vertexColors = false } = {}) {
  const type = opt(def.type, 'toon');
  const common = {
    color: new THREE.Color(def.color),
    transparent: opt(def.opacity, 1) < 1,
    opacity: opt(def.opacity, 1),
    side: def.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    vertexColors,
  };
  let mat;
  if (type === 'unlit') {
    mat = new THREE.MeshBasicMaterial(common);
  } else if (type === 'standard') {
    mat = new THREE.MeshStandardMaterial({
      ...common,
      roughness: opt(def.roughness, 0.8),
      metalness: opt(def.metalness, 0),
      emissive: new THREE.Color(opt(def.emissive, '#000000')),
      emissiveIntensity: opt(def.emissiveIntensity, 1),
    });
  } else {
    mat = new THREE.MeshToonMaterial({
      ...common,
      gradientMap: gradientMap(opt(def.shadeSteps, 3), opt(def.shadeSoft, 0)),
      emissive: new THREE.Color(opt(def.emissive, '#000000')),
      emissiveIntensity: opt(def.emissiveIntensity, 1),
    });
  }
  if (sway) mat.defines = { ...(mat.defines || {}), USE_SWAY: '' };

  const base = new THREE.Color(def.color);
  const shadow = def.shadowColor ? new THREE.Color(def.shadowColor) : null;
  const rim = def.rim;
  const isLit = type !== 'unlit';

  mat.onBeforeCompile = (shader) => {
    injectCommon(shader);
    if (!isLit) return;
    shader.uniforms.uShadowColor = { value: shadow || base.clone().multiplyScalar(0.5) };
    shader.uniforms.uUseShadowColor = { value: shadow ? 1 : 0 };
    shader.uniforms.uRimColor = { value: new THREE.Color(rim?.color || '#ffffff') };
    shader.uniforms.uRimStrength = { value: rim ? opt(rim.strength, 0.5) : 0 };
    shader.uniforms.uRimPower = { value: rim ? opt(rim.power, 3) : 3 };
    shader.fragmentShader =
      `uniform vec3 uShadowColor; uniform float uUseShadowColor; uniform vec3 uRimColor; uniform float uRimStrength; uniform float uRimPower;\n` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        {
          float dl = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 1e-3);
          float lit = clamp(dot(outgoingLight, vec3(0.299, 0.587, 0.114)) / dl, 0.0, 1.0);
          vec3 shadowTint = uShadowColor * mix(0.6, 1.0, lit);
          outgoingLight = mix(outgoingLight, shadowTint, (1.0 - lit) * uUseShadowColor);
          vec3 vdir = normalize(vViewPosition);
          float fres = pow(1.0 - clamp(dot(normal, vdir), 0.0, 1.0), uRimPower);
          outgoingLight += uRimColor * fres * uRimStrength * (0.35 + 0.65 * lit);
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => `surf|${type}|${sway}|${!!shadow}|${!!rim}`;
  return mat;
}

function createOutlineMaterial(def, { sway = false, instanced = false } = {}) {
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(opt(def.outlineColor, '#1a1a22')), side: THREE.BackSide });
  const width = opt(def.outlineWidth, 0.012);
  if (sway) mat.defines = { USE_SWAY: '' };
  mat.onBeforeCompile = (shader) => {
    injectCommon(shader);
    shader.uniforms.uOutline = { value: width };
    shader.vertexShader = 'uniform float uOutline;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed += normalize(normal) * uOutline;',
    );
  };
  mat.customProgramCacheKey = () => `outline|${sway}|${instanced}`;
  return mat;
}

/** Material library: caches by name + variant. */
export class MaterialLibrary {
  constructor(defs) {
    this.defs = defs || {};
    this.cache = new Map();
  }
  def(name) {
    const d = this.defs[name];
    if (!d) console.warn(`[design] material "${name}" ausente`);
    return d || DEBUG_MISSING;
  }
  surface(name, variant = {}) {
    const key = `s|${name}|${variant.sway ? 1 : 0}|${variant.vertexColors ? 1 : 0}`;
    if (!this.cache.has(key)) this.cache.set(key, createSurfaceMaterial(this.def(name), variant));
    return this.cache.get(key);
  }
  outline(name, variant = {}) {
    const d = this.def(name);
    if (opt(d.outline, true) === false || opt(d.outlineWidth, 0.012) <= 0) return null;
    const key = `o|${name}|${variant.sway ? 1 : 0}|${variant.instanced ? 1 : 0}`;
    if (!this.cache.has(key)) this.cache.set(key, createOutlineMaterial(d, variant));
    return this.cache.get(key);
  }
}

export { createSurfaceMaterial, createOutlineMaterial };

/** Adds wind sway (needs an aSway attribute) to any three.js material, e.g. GLB foliage. */
export function addWind(mat) {
  mat.defines = { ...(mat.defines || {}), USE_SWAY: '' };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev(shader, r);
    if (!shader.vertexShader.includes('windGust(')) injectCommon(shader);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => `wind|${key ? key() : ''}`;
  mat.needsUpdate = true;
  return mat;
}

const BAYER = /* glsl */ `
  float bayer4(vec2 p) {
    vec2 q = mod(floor(p), 4.0);
    float i = q.x + q.y * 4.0;
    float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
    for (int k = 0; k < 16; k++) if (float(k) == i) return (m[k] + 0.5) / 16.0;
    return 0.5;
  }
`;

/** Dithers a prop out when it is very close to the camera or sits between the camera and the player. */
export function addNearFade(mat) {
  if (mat.userData.nearFade) return mat;
  mat.userData.nearFade = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev(shader, r);
    shader.uniforms.uFocus = globalUniforms.uFocus;
    shader.uniforms.uNearFade = globalUniforms.uNearFade;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNFWorld;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 nfw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            nfw = instanceMatrix * nfw;
          #endif
          vNFWorld = (modelMatrix * nfw).xyz;
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vNFWorld; uniform vec3 uFocus; uniform vec2 uNearFade;
        ${BAYER}`)
      .replace('void main() {', `void main() {
        {
          float dc = distance(vNFWorld, cameraPosition);
          float keep = smoothstep(uNearFade.x, uNearFade.y, dc);
          vec3 seg = uFocus - cameraPosition;
          float len = length(seg);
          if (len > 0.1) {
            float t = clamp(dot(vNFWorld - cameraPosition, seg) / (len * len), 0.0, 1.0);
            float off = distance(vNFWorld, cameraPosition + seg * t);
            keep = min(keep, mix(1.0, smoothstep(0.55, 1.25, off), step(t, 0.92)));
          }
          if (keep < 0.999 && keep < bayer4(gl_FragCoord.xy)) discard;
        }
        #ifdef LEAF
        { // a flat leaf seen from its edge is a dotted thread one pixel wide: it dissolves instead
          vec3 lx = dFdx(vNFWorld), ly = dFdy(vNFWorld);
          float edge = abs(dot(normalize(cross(lx, ly)), normalize(vNFWorld - cameraPosition)));
          if (edge < 0.16 && (edge - 0.04) / 0.12 < bayer4(gl_FragCoord.xy)) discard;
        }
        #endif`);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => `nf|${key ? key() : ''}`;
  mat.needsUpdate = true;
  return mat;
}
