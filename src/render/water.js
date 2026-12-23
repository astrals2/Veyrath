import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { globalUniforms } from './materials.js';
import { loadTexture } from '../design/assets.js';
import { WAVES_GLSL } from '../world/waves.js';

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
 * Stylized physical water: Gerstner waves (shared with buoyancy), an interactive wave field around the player
 * (WaterField), three scales of scrolling detail normals, depth tint from the terrain heightfield, lacy foam,
 * fresnel, light through the crests and sun glitter. Three meshes: a fine patch on the player, a 2 m grid on the
 * camera and a flat plane to the horizon.
 */
export async function createWater(water, terrain, sky, waves, field) {
  const geo = new THREE.PlaneGeometry(INNER, INNER, INNER_SEGS, INNER_SEGS);
  geo.rotateX(-Math.PI / 2);
  const outerSize = Math.max(terrain.size * 3, terrain.viewDistance * 4, 2000);
  const outerGeo = new THREE.PlaneGeometry(outerSize, outerSize, 8, 8);
  outerGeo.rotateX(-Math.PI / 2);
  const normalMap = water.normalMap ? await loadTexture(water.normalMap, { srgb: false }) : null;
  const rip = water.ripples || {};
  const SF = water.surface || {};
  const patchHalf = Math.floor((field.range / 2 - 2) / 2) * 2; // whole 2 m quads, inside the simulated window
  const SH = water.shore || {};
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uLuz: globalUniforms.uLuz,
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
    uField: { value: null }, // set after the merge (UniformsUtils.merge would clone the texture)
    uFieldInfo: { value: new THREE.Vector4(1e6, 1e6, field.range, 1 / 192) }, // center x, z, size, texel
    uPatch: { value: new THREE.Vector3(1e6, 1e6, patchHalf) },
    uDetail: { value: opt(SF.detail, 1) },
    uDetailFade: { value: opt(SF.detailFade, 120) },
    uScatterColor: { value: new THREE.Color(SF.scatterColor || water.shallowColor || '#5a8a9a') },
    uScatter: { value: opt(SF.scatter, 0.5) },
    uSparkle: { value: opt(SF.sparkle, 1) },
    uReflection: { value: opt(SF.reflection, 0.75) },
    uCrestFoam: { value: opt(SF.crestFoam, 0.4) },
    uFoamScale: { value: opt(SF.foamScale, 1.6) },
    uAmp: { value: Math.max(0.01, waves.list.reduce((s, q) => s + q.a, 0)) },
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
  uniforms.uField.value = field.texture;
  uniforms.uHeight.value = terrain.heightTexture();
  if (normalMap) uniforms.uNormalMap.value = normalMap;
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    fog: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime, uLevel, uTerrainSize, uShoreWaves, uInnerHalf;
      uniform int uTerrainN;
      uniform sampler2D uHeight, uField; uniform vec4 uFieldInfo; uniform vec3 uPatch;
      ${WAVES_GLSL}
      ${GROUND_GLSL}
      varying vec3 vWorld; varying vec2 vParam; varying float vLift;
      #include <fog_pars_vertex>
      vec3 swell(vec2 xz, float edge) {
        vec3 n;
        return gerstnerLod(xz, uTime, 2.0, n) * smoothstep(0.0, uShoreWaves, uLevel - groundAt(xz)) * edge;
      }
      void main() {
        vec3 p = position; p.y = uLevel;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vParam = w.xz; vLift = 0.0;
        #ifdef PATCH
          // fine mesh: every wave + the interactive field. Its border follows the 2 m grid exactly (no cracks).
          float rim = max(abs(w.x - uPatch.x), abs(w.z - uPatch.y));
          float in1 = 1.0 - smoothstep(uPatch.z - 2.0, uPatch.z - 0.01, rim);
          vec3 n;
          vec3 fine = gerstnerLod(w.xz, uTime, 0.15, n) * smoothstep(0.0, uShoreWaves, uLevel - groundAt(w.xz));
          vec2 fd = abs(w.xz - uFieldInfo.xy) / uFieldInfo.z;
          float ff = 1.0 - smoothstep(0.38, 0.48, max(fd.x, fd.y));
          float lift = texture2D(uField, w.xz / uFieldInfo.z).r * ff;
          fine.y += lift; vLift = lift * in1;
          if (in1 < 1.0) {
            vec2 b = floor(w.xz * 0.5) * 2.0, t = (w.xz - b) * 0.5;
            vec3 c10 = swell(b + vec2(2.0, 0.0), 1.0), c01 = swell(b + vec2(0.0, 2.0), 1.0), far;
            if (t.x + t.y <= 1.0) { vec3 c = swell(b, 1.0); far = c + (c10 - c) * t.x + (c01 - c) * t.y; }
            else { vec3 c = swell(b + 2.0, 1.0); far = c + (c01 - c) * (1.0 - t.x) + (c10 - c) * (1.0 - t.y); }
            fine = mix(far, fine, in1);
          }
          w.xyz += fine;
        #elif !defined(OUTER)
          // waves die out in shallow water and at the border of the moving grid (seamless with the far plane)
          w.xyz += swell(w.xz, 1.0 - smoothstep(uInnerHalf - 40.0, uInnerHalf - 4.0, max(abs(position.x), abs(position.z))));
        #endif
        vWorld = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLevel, uOpacity, uDepthFade, uTerrainSize, uUseNormalMap, uNormalScale, uRippleStrength;
      uniform float uShoreWaves, uSwashPeriod, uSwashReach, uShoreAlpha, uFoamAmount;
      uniform float uDetail, uDetailFade, uScatter, uSparkle, uReflection, uCrestFoam, uFoamScale, uAmp;
      uniform int uTerrainN; uniform vec3 uInner; uniform vec3 uPatch; uniform vec4 uFieldInfo;
      ${WAVES_GLSL}
      uniform vec3 uLuz, uShallow, uDeep, uFoam, uSky, uZenith, uSunDir, uSunColor, uRippleColor, uScatterColor;
      uniform sampler2D uHeight, uField, uNormalMap;
      varying vec3 vWorld; varying vec2 vParam; varying float vLift;
      #include <fog_pars_fragment>
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
      vec2 nm(vec2 p) {
        vec2 r;
        if (uUseNormalMap > 0.5) r = texture2D(uNormalMap, p).xy * 2.0 - 1.0;
        else { float h = vnoise(p * 6.0); r = vec2(h - vnoise(p * 6.0 + vec2(0.3, 0.0)), h - vnoise(p * 6.0 + vec2(0.0, 0.3))); }
        return r;
      }
      // slope of the surface detail: three scales, each rotated and drifting its own way so no tiling or marching shows
      vec2 detailSlope(vec2 p, float dist) {
        float nearK = 1.0 - smoothstep(uDetailFade * 0.15, uDetailFade * 0.6, dist);
        float midK = 1.0 - smoothstep(uDetailFade * 0.5, uDetailFade * 2.0, dist);
        vec2 q = p / uNormalScale;
        vec2 big = nm(rot(0.7) * q * 0.23 + vec2(uTime * 0.009, uTime * 0.006)) * rot(0.7);
        vec2 mid = nm(q * 0.83 + vec2(uTime * 0.021, -uTime * 0.016)) + nm(rot(2.1) * q * 0.61 + vec2(-uTime * 0.018, uTime * 0.013)) * rot(2.1);
        vec2 fine = nm(rot(1.3) * q * 2.7 + vec2(uTime * 0.045, uTime * 0.037)) * rot(1.3);
        return big * 0.22 + mid * 0.26 * mix(0.25, 1.0, midK) + fine * 0.24 * nearK;
      }
      float cells(vec2 p) {
        vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y)), q = i + g;
          vec2 o = 0.5 + 0.4 * sin(uTime * 0.5 + 6.2831 * vec2(hash(q), hash(q + 31.7)));
          float d = length(g + o - f);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
        return 1.0 - smoothstep(0.0, 0.32, d2 - d1);
      }
      // foam pattern: thin warped cells (lace) that fills up as the amount grows
      float lace(vec2 p, float amount) {
        p /= uFoamScale;
        vec2 wp = p * 2.2 + vec2(vnoise(p * 1.3 + uTime * 0.12), vnoise(p * 1.3 - uTime * 0.1 + 7.0)) * 1.1;
        // walls between bubbles (distance to the cell borders), eaten away by fine noise
        float v = cells(wp) * 0.7 + cells(wp * 2.7 + 3.1) * 0.45;
        v *= 0.55 + 0.75 * vnoise(p * 5.0 - uTime * 0.2);
        float th = mix(1.0, 0.12, clamp(amount, 0.0, 1.0));
        return smoothstep(th, th + 0.22, v) * smoothstep(0.0, 0.15, amount);
      }
      ${GROUND_GLSL}
      void main() {
        #ifdef OUTER
          if (abs(vParam.x - uInner.x) < uInner.z && abs(vParam.y - uInner.y) < uInner.z) discard;
        #elif !defined(PATCH)
          if (abs(vParam.x - uPatch.x) < uPatch.z && abs(vParam.y - uPatch.y) < uPatch.z) discard;
        #endif
        vec2 uv = vWorld.xz / uTerrainSize + 0.5;
        bool inside = uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0;
        float depth = max(uLevel - groundAt(vWorld.xz), 0.0);
        vec3 toCam = cameraPosition - vWorld;
        float dist = length(toCam);
        vec3 V = toCam / dist;

        // --- surface normal: swell + detail + interactive field
        vec3 gN = vec3(0.0, 1.0, 0.0);
        float crest = 0.0;
        #ifndef OUTER
          float shoal = smoothstep(0.0, uShoreWaves, depth);
          vec3 gd = gerstner(vParam, uTime, gN); // per-pixel wave normal: no faceting from the grid
          gN = normalize(mix(vec3(0.0, 1.0, 0.0), gN, shoal));
          crest = clamp(gd.y / uAmp, -1.0, 1.0) * shoal;
        #endif
        vec2 slope = gN.xz / gN.y + detailSlope(vWorld.xz, dist) * uDetail;
        float fieldFoam = 0.0, fieldH = 0.0;
        vec2 fd = abs(vWorld.xz - uFieldInfo.xy) / uFieldInfo.z;
        float ff = 1.0 - smoothstep(0.38, 0.48, max(fd.x, fd.y));
        if (ff > 0.0) {
          vec2 fuv = vWorld.xz / uFieldInfo.z; float e = uFieldInfo.w;
          vec2 c = texture2D(uField, fuv).rg;
          float hx = texture2D(uField, fuv + vec2(e, 0.0)).r - texture2D(uField, fuv - vec2(e, 0.0)).r;
          float hz = texture2D(uField, fuv + vec2(0.0, e)).r - texture2D(uField, fuv - vec2(0.0, e)).r;
          slope -= vec2(hx, hz) / (2.0 * e * uFieldInfo.z) * ff * (0.6 + uRippleStrength);
          fieldFoam = c.g * ff; fieldH = c.r * ff;
        }
        vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
        vec3 L = normalize(uSunDir);

        // --- body color: light absorbed along the way through the water
        float path = depth * (1.0 + 0.6 * (1.0 - clamp(V.y, 0.0, 1.0)));
        vec3 col = mix(uShallow, uDeep, 1.0 - exp(-path * 2.2 / uDepthFade));
        col *= 0.86 + 0.28 * clamp(dot(N, L), 0.0, 1.0);
        // light coming through raised water (crests, the pile-up in front of a swimmer)
        float thin = clamp(crest * 0.5 + 0.5, 0.0, 1.0) * 0.6 + clamp(fieldH * 6.0, 0.0, 1.0);
        float back = pow(clamp(dot(V, -normalize(L + N * 0.6)) * 0.5 + 0.5, 0.0, 1.0), 2.0);
        col += uScatterColor * uScatter * thin * (0.25 + 0.75 * back) * (0.35 + 0.65 * length(slope));
        col *= uLuz; // hour of the day

        // --- reflection and sun
        float ndv = max(dot(N, V), 0.0);
        float fres = 0.03 + 0.97 * pow(1.0 - ndv, 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 skyCol = mix(uSky, uZenith, pow(clamp(R.y, 0.0, 1.0), 0.55));
        col = mix(col, skyCol, clamp(fres, 0.0, uReflection));
        float rl = max(dot(R, L), 0.0);
        float spec = pow(rl, 420.0) * 3.5 + pow(rl, 60.0) * 0.10;
        // glitter: facets catching the sun, broken by the finest normals
        float glint = smoothstep(0.55, 0.95, vnoise(vWorld.xz * 9.0 + slope * 14.0 + uTime * 0.9)) * pow(rl, 26.0) * (1.0 - smoothstep(60.0, 260.0, dist));
        col += uSunColor * (spec + glint * 1.4) * uSparkle;

        // --- foam: swash lines, waterline, crests and the trail of bodies
        float foam = 0.0;
        if (depth < uSwashReach * 1.3) {
          float site = vnoise(vWorld.xz * 0.045) * 1.7;
          float lines = 0.0, wash = 0.0;
          for (int k = 0; k < 2; k++) {
            float ph = fract(uTime / uSwashPeriod + site + float(k) * 0.5);
            float at = (1.0 - ph) * uSwashReach * (0.85 + 0.3 * vnoise(vWorld.xz * 0.5 + float(k) * 9.0));
            float life = smoothstep(0.0, 0.2, ph) * (1.0 - smoothstep(0.7, 1.0, ph));
            float x = (depth - at) / (0.03 + 0.06 * ph);
            lines = max(lines, exp(-x * x) * life);
            wash = max(wash, smoothstep(at, at + 0.35, depth) * (1.0 - smoothstep(at + 0.1, at + 0.6, depth)) * life); // lace left behind the front
          }
          foam = max(lines * smoothstep(0.25, 0.6, vnoise(vWorld.xz * 1.7 + uTime * 0.2)), lace(vWorld.xz, wash * 0.5));
          foam = max(foam, (1.0 - smoothstep(0.0, 0.07, depth)) * smoothstep(0.25, 0.6, vnoise(vWorld.xz * 3.4 + uTime * 0.35)) * 0.85);
          foam *= uFoamAmount;
        }
        #ifndef OUTER
          float cf = smoothstep(0.45, 1.0, crest) * uCrestFoam * smoothstep(0.35, 0.7, vnoise(vWorld.xz * 0.11 - uTime * 0.05));
          if (cf > 0.01) foam = max(foam, lace(vWorld.xz, cf * 0.75) * 0.8);
        #endif
        if (fieldFoam > 0.01) foam = max(foam, max(lace(vWorld.xz * 1.6, fieldFoam), smoothstep(0.65, 1.0, fieldFoam)));
        foam = clamp(foam, 0.0, 1.0);
        col = mix(col, uFoam * uLuz * (0.82 + 0.22 * clamp(dot(N, L), 0.0, 1.0)), foam * 0.9);
        float ring = clamp(abs(fieldH) * 14.0, 0.0, 1.0) * clamp(length(slope) * 1.6, 0.0, 1.0);
        col = mix(col, uRippleColor, ring * 0.22 * uRippleStrength);

        // --- clear in the shallows, denser with depth; dissolves at the waterline (no hard rim)
        float body = mix(uShoreAlpha, uOpacity, smoothstep(0.0, uDepthFade, depth));
        body = mix(body, 1.0, smoothstep(uDepthFade, uDepthFade * 4.0, depth)); // deep sea: opaque, matches the open sea
        float alpha = mix(body, 1.0, fres * 0.5);
        alpha = max(alpha, foam * 0.85);
        alpha = max(alpha, ring * 0.35);
        alpha *= smoothstep(0.0, 0.05, depth + max(fieldH, 0.0) * 0.5);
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

  // fine patch on the player
  const segs = Math.round((patchHalf * 2) / 0.16);
  const patchGeo = new THREE.PlaneGeometry(patchHalf * 2, patchHalf * 2, segs, segs);
  patchGeo.rotateX(-Math.PI / 2);
  const patchMat = mat.clone();
  patchMat.uniforms = uniforms;
  patchMat.defines = { PATCH: '' };
  const patch = new THREE.Mesh(patchGeo, patchMat);
  patch.name = 'waterPatch';
  patch.renderOrder = 1;
  patch.frustumCulled = false;
  mesh.add(patch);
  /** Keeps the fine patch and the field uniforms on the player. Call after follow(). */
  mesh.userData.followPlayer = (p) => {
    const x = Math.round(p.x / 2) * 2, z = Math.round(p.z / 2) * 2;
    patch.position.set(x - mesh.position.x, 0, z - mesh.position.z);
    uniforms.uPatch.value.set(x, z, patchHalf);
    uniforms.uFieldInfo.value.x = field.center.x;
    uniforms.uFieldInfo.value.y = field.center.y;
  };
  return mesh;
}
