import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { loadTexture } from '../design/assets.js';
import { WAVES_GLSL } from '../world/waves.js';

const MAX_RIPPLES = 16;

// bilinear ground height from the (nearest-filtered, float) terrain height texture; far below the sea outside the map
const GROUND_GLSL = /* glsl */ `
  float groundAt(vec2 xz) {
    vec2 uv = xz / uTerrainSize + 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return uLevel - 50.0;
    float n1 = float(uTerrainN - 1);
    vec2 f = clamp(uv * n1, vec2(0.0), vec2(n1 - 0.001));
    ivec2 i = ivec2(floor(f)); vec2 t = fract(f);
    float a = texelFetch(uHeight, i, 0).r, b = texelFetch(uHeight, i + ivec2(1, 0), 0).r;
    float c = texelFetch(uHeight, i + ivec2(0, 1), 0).r, d = texelFetch(uHeight, i + ivec2(1, 1), 0).r;
    return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
  }`;

const INNER = 512;      // meters covered by the dense, wave-displaced grid that follows the camera
const INNER_SEGS = 256; // 2 m per quad

/**
 * Stylized physical water: Gerstner waves (shared with buoyancy), scrolling detail normals,
 * player ripples, depth tint from the terrain heightfield, shore foam, fresnel + sun glint.
 * A dense grid follows the camera; a flat outer plane (with a hole) reaches the horizon.
 */
export async function createWater(water, terrain, sky, waves) {
  const geo = new THREE.PlaneGeometry(INNER, INNER, INNER_SEGS, INNER_SEGS);
  geo.rotateX(-Math.PI / 2);
  const outerSize = Math.max(terrain.size * 3, terrain.viewDistance * 4, 2000);
  const outerGeo = new THREE.PlaneGeometry(outerSize, outerSize, 8, 8);
  outerGeo.rotateX(-Math.PI / 2);
  const normalMap = water.normalMap ? await loadTexture(water.normalMap, { srgb: false }) : null;
  const rip = water.ripples || {};
  const SH = water.shore || {};
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 },
    uLevel: { value: opt(water.level, 0) },
    uShallow: { value: new THREE.Color(water.shallowColor || '#5a8a9a') },
    uDeep: { value: new THREE.Color(water.deepColor || '#30505a') },
    uFoam: { value: new THREE.Color(water.foamColor || '#ffffff') },
    uSky: { value: new THREE.Color(sky.horizon || '#a0a0a0') },
    uZenith: { value: new THREE.Color(sky.zenith || '#a0a0a0') },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color('#ffffff') },
    uOpacity: { value: opt(water.opacity, 0.85) },
    uDepthFade: { value: opt(water.depthFade, 3) },
    uHeight: { value: terrain.heightTexture() },
    uTerrainSize: { value: terrain.size },
    uTerrainN: { value: terrain.N },
    uInner: { value: new THREE.Vector3(0, 0, INNER / 2 - 0.5) }, // center x, z, half size (outer plane hole)
    uNormalMap: { value: normalMap },
    uUseNormalMap: { value: normalMap ? 1 : 0 },
    uNormalScale: { value: opt(water.normalScale, 4) },
    uRipples: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -100, 0)) },
    uRippleColor: { value: new THREE.Color(rip.color || water.foamColor || '#ffffff') },
    uRippleStrength: { value: opt(rip.strength, 1) },
    uWaves: { value: waves.uWaves.map((w) => new THREE.Vector4(...w)) },
    uWaveSpeeds: { value: waves.uSpeeds },
    uShoreWaves: { value: opt(SH.waveDepth, 1.6) },
    uSwashPeriod: { value: opt(SH.period, 5.5) },
    uSwashReach: { value: opt(SH.reach, 0.7) },
    uShoreAlpha: { value: opt(SH.clarity, 0.25) },
    uFoamAmount: { value: opt(SH.foam, 1) },
    uInnerHalf: { value: INNER / 2 },
  }]);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    fog: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime, uLevel, uTerrainSize, uShoreWaves, uInnerHalf;
      uniform int uTerrainN;
      uniform sampler2D uHeight;
      ${WAVES_GLSL}
      ${GROUND_GLSL}
      varying vec3 vWorld; varying vec3 vNormalW;
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position; p.y = uLevel;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vec3 n = vec3(0.0, 1.0, 0.0);
        #ifndef OUTER
          // waves die out in shallow water and at the border of the moving grid (seamless with the far plane)
          float att = smoothstep(0.0, uShoreWaves, uLevel - groundAt(w.xz));
          att *= 1.0 - smoothstep(uInnerHalf - 40.0, uInnerHalf - 4.0, max(abs(position.x), abs(position.z)));
          vec3 g = gerstner(w.xz, uTime, n);
          w.xyz += g * att;
          n = normalize(mix(vec3(0.0, 1.0, 0.0), n, att));
        #endif
        vNormalW = n;
        vWorld = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLevel, uOpacity, uDepthFade, uTerrainSize, uUseNormalMap, uNormalScale, uRippleStrength;
      uniform float uShoreWaves, uSwashPeriod, uSwashReach, uShoreAlpha, uFoamAmount;
      uniform int uTerrainN; uniform vec3 uInner;
      ${WAVES_GLSL}
      uniform vec3 uShallow, uDeep, uFoam, uSky, uZenith, uSunDir, uSunColor, uRippleColor;
      uniform sampler2D uHeight; uniform sampler2D uNormalMap;
      uniform vec4 uRipples[${MAX_RIPPLES}];
      varying vec3 vWorld; varying vec3 vNormalW;
      #include <fog_pars_fragment>
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      vec3 detailNormal(vec2 p) {
        if (uUseNormalMap > 0.5) {
          vec3 a = texture2D(uNormalMap, p / uNormalScale + vec2(uTime * 0.021, uTime * 0.013)).xzy * 2.0 - 1.0;
          vec3 b = texture2D(uNormalMap, p / (uNormalScale * 1.9) - vec2(uTime * 0.017, -uTime * 0.011)).xzy * 2.0 - 1.0;
          return normalize(vec3(a.x + b.x, 2.5, a.z + b.z));
        }
        float e = 0.15;
        float h0 = vnoise(p * 1.7 + uTime * 0.35) + vnoise(p * 3.1 - uTime * 0.27) * 0.5;
        float hx = vnoise((p + vec2(e, 0.0)) * 1.7 + uTime * 0.35) + vnoise((p + vec2(e, 0.0)) * 3.1 - uTime * 0.27) * 0.5;
        float hz = vnoise((p + vec2(0.0, e)) * 1.7 + uTime * 0.35) + vnoise((p + vec2(0.0, e)) * 3.1 - uTime * 0.27) * 0.5;
        return normalize(vec3((h0 - hx) * 0.6, e * 2.0, (h0 - hz) * 0.6));
      }
      ${GROUND_GLSL}
      void main() {
        #ifdef OUTER
          if (abs(vWorld.x - uInner.x) < uInner.z && abs(vWorld.z - uInner.y) < uInner.z) discard;
        #endif
        vec2 uv = vWorld.xz / uTerrainSize + 0.5;
        bool inside = uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0;
        float ground = groundAt(vWorld.xz);
        float depth = max(uLevel - ground, 0.0);
        float df = clamp(depth / uDepthFade, 0.0, 1.0);

        // ripples from the player (expanding rings)
        vec2 rippleN = vec2(0.0); float ring = 0.0;
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          vec4 r = uRipples[i];
          float age = uTime - r.z;
          if (age < 0.0 || age > 2.5 || r.w <= 0.0) continue;
          vec2 d = vWorld.xz - r.xy;
          float dist = length(d);
          float radius = age * 1.4;
          float x = dist - radius;
          float fade = (1.0 - age / 2.5); fade *= fade;
          float env = exp(-x * x * 40.0) * fade * r.w;
          float wv = sin(x * 14.0) * env;
          rippleN += normalize(d + 1e-4) * wv * 0.35;
          ring = max(ring, exp(-x * x * 160.0) * fade * r.w);
        }

        vec3 gN = vNormalW;
        #ifndef OUTER
          gerstner(vWorld.xz, uTime, gN); // per-pixel wave normal: no faceting from the 2 m grid
          gN = normalize(mix(vec3(0.0, 1.0, 0.0), gN, smoothstep(0.0, uShoreWaves, depth)));
        #endif
        vec3 N = normalize(gN + (detailNormal(vWorld.xz) - vec3(0.0, 1.0, 0.0)) * 0.7);
        N = normalize(N + vec3(rippleN.x, 0.0, rippleN.y) * uRippleStrength);
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 5.0) * 0.9 + 0.04;

        vec3 col = mix(uShallow, uDeep, smoothstep(0.0, 1.0, df));
        vec3 R = reflect(-V, N);
        vec3 skyCol = mix(uSky, uZenith, clamp(R.y * 1.5, 0.0, 1.0));
        col = mix(col, skyCol, clamp(fres, 0.0, 0.75));
        vec3 L = normalize(uSunDir);
        float spec = pow(max(dot(R, L), 0.0), 380.0) * 3.0 + pow(max(dot(R, L), 0.0), 40.0) * 0.12;
        col += uSunColor * spec;

        // shore: foam lines roll in towards the beach and fade (phase varies along the coast),
        // broken up by noise; a thin lacy line marks the waterline
        float foam = 0.0;
        if (depth < uSwashReach * 1.3) {
          float site = vnoise(vWorld.xz * 0.045) * 1.7;
          float lines = 0.0;
          for (int k = 0; k < 2; k++) {
            float ph = fract(uTime / uSwashPeriod + site + float(k) * 0.5);
            float at = (1.0 - ph) * uSwashReach;
            float w = 0.03 + 0.06 * ph;
            float x = (depth - at) / w;
            lines = max(lines, exp(-x * x) * smoothstep(0.0, 0.2, ph) * (1.0 - smoothstep(0.7, 1.0, ph)));
          }
          float brk = vnoise(vWorld.xz * 1.7 + vec2(uTime * 0.21, -uTime * 0.15)) * 0.65 + vnoise(vWorld.xz * 5.3) * 0.35;
          lines *= smoothstep(0.32, 0.62, brk);
          float edge = (1.0 - smoothstep(0.0, 0.06, depth)) * smoothstep(0.25, 0.6, vnoise(vWorld.xz * 3.4 + uTime * 0.35));
          foam = clamp(max(lines, edge * 0.85), 0.0, 1.0) * uFoamAmount;
        }
        col = mix(col, uFoam, foam * 0.85);
        col = mix(col, uRippleColor, clamp(ring, 0.0, 1.0) * 0.3 * uRippleStrength);

        // clear in the shallows, denser with depth; dissolves at the waterline (no hard rim)
        float body = mix(uShoreAlpha, uOpacity, smoothstep(0.0, uDepthFade, depth));
        body = mix(body, 1.0, smoothstep(uDepthFade, uDepthFade * 4.0, depth)); // deep sea: opaque, matches the open sea
        float alpha = mix(body, 1.0, fres * 0.5);
        alpha = max(alpha, foam * 0.8);
        alpha = max(alpha, clamp(ring, 0.0, 1.0) * 0.35);
        alpha *= smoothstep(0.0, 0.05, depth);
        if (!inside) alpha = 1.0; // open sea beyond the map: opaque
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'water';
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  const outerMat = mat.clone();
  outerMat.uniforms = uniforms; // same uniform objects
  outerMat.defines = { OUTER: '' };
  const outer = new THREE.Mesh(outerGeo, outerMat);
  outer.name = 'waterFar';
  outer.renderOrder = 1;
  outer.frustumCulled = false;
  outer.position.y = 0;
  mesh.add(outer);
  const cell = INNER / INNER_SEGS;
  /** Keeps the dense grid under the camera (snapped to whole quads so vertices do not swim). */
  mesh.userData.follow = (cam) => {
    const x = Math.round(cam.x / cell) * cell, z = Math.round(cam.z / cell) * cell;
    mesh.position.set(x, 0, z);
    uniforms.uInner.value.set(x, z, INNER / 2 - 0.5);
  };

  let next = 0;
  mesh.userData.addRipple = (x, z, strength = 1) => {
    uniforms.uRipples.value[next].set(x, z, uniforms.uTime.value, strength);
    next = (next + 1) % MAX_RIPPLES;
  };
  return mesh;
}
