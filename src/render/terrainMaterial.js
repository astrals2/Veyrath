import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { loadTexture } from '../design/assets.js';
import { globalUniforms, createSurfaceMaterial } from './materials.js';

const LAYERS = ['grass', 'dirt', 'rock', 'sand', 'snow'];

// Vertex displacement shared by the surface and the shadow-depth materials: chunk grids are flat, heights come
// from the R32F height texture (exact texel per vertex at every LOD), skirts drop by aSkirt meters.
const DISPLACE_PARS = /* glsl */ `
  uniform sampler2D uHeightTex;
  uniform float uHalf, uStep; uniform int uN;
  attribute float aSkirt;
  ivec2 terrainCell(vec3 p) {
    vec2 w = (modelMatrix * vec4(p, 1.0)).xz;
    return clamp(ivec2(floor((w + uHalf) / uStep + 0.5)), ivec2(0), ivec2(uN - 1));
  }
`;
const DISPLACE = /* glsl */ `
  transformed = position;
  transformed.y = texelFetch(uHeightTex, terrainCell(position), 0).r - aSkirt;
`;

/**
 * Terrain material for the chunked renderer. Layer colors (regions and paths baked in), splat weights and the
 * smooth normal come from texture arrays built by Terrain; optional detail textures per layer (rock triplanar),
 * caustics under water. Returns { material, depthMaterial } (the depth one casts displaced shadows).
 */
/** Linear luminance of a mean color. */
const lum = ([r, g, b]) => { const c = new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace); return Math.max(0.02, c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722); };
/** Mean sRGB color of an image as [r, g, b] in 0..1 (white when unavailable). */
function meanColor(image) {
  try {
    if (!image) return [1, 1, 1];
    const cv = document.createElement('canvas');
    cv.width = cv.height = 16;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 16, 16);
    const px = ctx.getImageData(0, 0, 16, 16).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < px.length; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; }
    const n = (px.length / 4) * 255;
    return [r / n, g / n, b / n];
  } catch { return [1, 1, 1]; }
}

export async function createTerrainMaterial(map, terrain, materialsDef, sand) {
  const t = map.terrain || {};
  const tex = t.textures || {};
  const base = materialsDef.terrain || { color: '#ffffff', type: 'toon', outline: false };
  const loaded = {};
  for (const L of LAYERS) {
    if (!tex[L]?.albedo) continue;
    loaded[L] = {
      albedo: await loadTexture(tex[L].albedo),
      normal: tex[L].normal ? await loadTexture(tex[L].normal, { srgb: false }) : null,
      scale: opt(tex[L].scale, 4),
    };
  }
  const mat = createSurfaceMaterial(base, {});
  const water = map.water || {};
  const caustics = water.caustics;
  const prevCompile = mat.onBeforeCompile;
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;
  const flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  flat.needsUpdate = true;
  // mean color of each detail texture (the map image multiplies the layer colors by it, like the shader does)
  terrain.layerTints = ['grass', 'dirt', 'rock', 'sand', 'snow'].map((L) => meanColor(loaded[L]?.albedo?.image));
  const surf = terrain.surfaceTextures();
  const shared = {
    uHeightTex: { value: terrain.heightTexture() },
    uHalf: { value: terrain.half },
    uStep: { value: terrain.step },
    uN: { value: terrain.N },
  };

  mat.onBeforeCompile = (shader, renderer) => {
    prevCompile(shader, renderer);
    Object.assign(shader.uniforms, shared, {
      uTime: globalUniforms.uTime,
      uData: { value: surf.data },
      uCols: { value: surf.colors },
      uWaterLevel: { value: opt(water.level, -1000) },
      uCaustics: { value: caustics ? opt(caustics.intensity, 0.6) : 0 },
      uCausticColor: { value: new THREE.Color(caustics?.color || '#ffffff') },
      uCausticScale: { value: opt(caustics?.scale, 2.5) },
      uWetness: { value: opt(water.shore?.wetness, 1) },
      uSandRipples: { value: opt(tex.sand?.ripples, 1) },
      uLum: { value: new THREE.Vector4(...terrain.layerTints.slice(0, 4).map(lum)) },
      uEdge: { value: new THREE.Vector2(opt(t.edge?.width, 1), opt(t.edge?.relief, 0)) },
      uFar: { value: new THREE.Vector4(...(tex.rock?.far?.distance || [1e5, 1e6]), opt(tex.rock?.far?.scale, 4), opt(tex.rock?.far?.tone, 0)) },
      uSandTex: { value: sand.texture },
      uSandInfo: { value: new THREE.Vector3(sand.cell, 0, sand.size) },
      uSandSun: sandSun,
      uSandCenter: { value: sand.center },
      uSandShade: { value: sand.shade },
    });
    for (const L of LAYERS) {
      const l = loaded[L];
      shader.uniforms[`uT_${L}`] = { value: l?.albedo || white };
      shader.uniforms[`uN_${L}`] = { value: l?.normal || flat };
      shader.uniforms[`uS_${L}`] = { value: l ? 1 / l.scale : 1 };
    }

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        ${DISPLACE_PARS}
        uniform highp sampler2DArray uData;
        varying vec3 vWPos;`)
      .replace('#include <beginnormal_vertex>', `
        vec3 objectNormal = normalize(texelFetch(uData, ivec3(terrainCell(position), 0), 0).xyz * 2.0 - 1.0);
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(1.0, 0.0, 0.0);
        #endif`)
      .replace('#include <begin_vertex>', `vec3 transformed;\n${DISPLACE}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);

    const decl = LAYERS.map((L) => `uniform sampler2D uT_${L}; uniform sampler2D uN_${L}; uniform float uS_${L};`).join('\n');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${decl}
        uniform highp sampler2DArray uData; uniform highp sampler2DArray uCols;
        uniform float uHalf, uStep; uniform int uN;
        uniform float uWaterLevel, uCaustics, uCausticScale, uTime, uWetness, uSandRipples; uniform vec4 uLum, uFar; uniform vec2 uEdge;
        float tHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float tNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(tHash(i), tHash(i + vec2(1, 0)), f.x), mix(tHash(i + vec2(0, 1)), tHash(i + vec2(1, 1)), f.x), f.y); }
        // wind ripples on sand: warped stripes (value and slope along the stripe normal)
        vec2 sandRipple(vec2 p) {
          vec2 q = p + vec2(tNoise(p * 0.31), tNoise(p * 0.31 + 17.3)) * 2.2;
          float a = q.x * 2.6 + q.y * 1.1;
          return vec2(sin(a) * 0.5 + 0.5, cos(a));
        }
        uniform vec3 uCausticColor;
        // trodden sand (SandField): height in m and slope, fading out at the border of the simulated window
        uniform sampler2D uSandTex; uniform vec3 uSandInfo; uniform vec2 uSandCenter; uniform float uSandShade; uniform vec3 uSandSun;
        vec3 sandMark(vec2 p) {
          vec2 d = abs(p - uSandCenter) / uSandInfo.z;
          float f = 1.0 - smoothstep(0.36, 0.48, max(d.x, d.y));
          if (f <= 0.0) return vec3(0.0);
          vec2 uv = p / uSandInfo.z; float e = uSandInfo.x / uSandInfo.z;
          float h = texture2D(uSandTex, uv).r;
          float hx = texture2D(uSandTex, uv + vec2(e, 0.0)).r - texture2D(uSandTex, uv - vec2(e, 0.0)).r;
          float hz = texture2D(uSandTex, uv + vec2(0.0, e)).r - texture2D(uSandTex, uv - vec2(0.0, e)).r;
          return vec3(h, vec2(hx, hz) / (2.0 * uSandInfo.x)) * f;
        }
        varying vec3 vWPos;
        vec4 triplanar(sampler2D t, vec3 p, vec3 n, float s) {
          vec3 b = pow(abs(n), vec3(4.0)); b /= (b.x + b.y + b.z);
          return texture2D(t, p.zy * s) * b.x + texture2D(t, p.xz * s) * b.y + texture2D(t, p.xy * s) * b.z;
        }
        // the same with the mip level given (free of derivatives, so it may sit behind a condition)
        vec3 triplanarLod(sampler2D t, vec3 p, vec3 n, float s, float l) {
          vec3 b = pow(abs(n), vec3(4.0)); b /= (b.x + b.y + b.z);
          return textureLod(t, p.zy * s, l).rgb * b.x + textureLod(t, p.xz * s, l).rgb * b.y + textureLod(t, p.xy * s, l).rgb * b.z;
        }
        float caustic(vec2 p, float t) {
          vec2 i = p; float c = 1.0; float inten = 0.005;
          for (int n = 0; n < 4; n++) {
            float tt = t * (1.0 - (3.5 / float(n + 1)));
            i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
            c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
          }
          c /= 4.0; c = 1.17 - pow(c, 1.4);
          return pow(max(c, 0.0), 8.0); // the sum explodes near the world origin: negative means no light, not a flash
        }
        vec2 terrainUV() { return ((vWPos.xz + uHalf) / uStep + 0.5) / float(uN); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 tWN;
        vec4 tW;
        vec3 tMark = vec3(0.0);
        {
          vec2 suv = terrainUV();
          tWN = normalize(texture(uData, vec3(suv, 0.0)).xyz * 2.0 - 1.0);
          tW = texture(uData, vec3(suv, 1.0));
          float snow = texture(uData, vec3(suv, 2.0)).x;
          tW /= max(tW.x + tW.y + tW.z + tW.w, 1e-3);
          vec2 uvw = vWPos.xz;
          vec3 gT = texture2D(uT_grass, uvw * uS_grass).rgb, dT = texture2D(uT_dirt, uvw * uS_dirt).rgb, rT = triplanar(uT_rock, vWPos, tWN, uS_rock).rgb;
          // far rock: the same stone several times larger, so the tile does not repeat over a whole mountain, plus broad stains
          float away = distance(vWPos, cameraPosition), far = smoothstep(uFar.x, uFar.y, away) * step(0.01, tW.z);
          if (far > 0.0) rT = mix(rT, triplanarLod(uT_rock, vWPos + 7.3, tWN, uS_rock / uFar.z, log2(max(1.0, away * uS_rock / uFar.z * 1.3)) + 0.4), far * 0.75);
          if (tW.z > 0.01) rT *= 1.0 + (tNoise(uvw * 0.043 + vWPos.y * 0.06) + tNoise(uvw * 0.17 - vWPos.y * 0.11) * 0.5 - 0.75) * uFar.w;
          vec3 g = texture(uCols, vec3(suv, 0.0)).rgb * gT;
          vec3 d = texture(uCols, vec3(suv, 1.0)).rgb * dT;
          vec3 r = texture(uCols, vec3(suv, 2.0)).rgb * rT;
          // sand: mean texture color (removes the tiled blotches) + a little of its detail, procedural grain,
          // wind ripples and broad tone variation
          vec3 sAvg = textureLod(uT_sand, vec2(0.5), 12.0).rgb;
          vec3 sTex = texture2D(uT_sand, uvw * uS_sand).rgb;
          vec2 rp = sandRipple(uvw);
          float sGrain = tHash(floor(uvw * 30.0)) - 0.5;
          float sTone = tNoise(uvw * 0.045) - 0.5;
          vec3 s = texture(uCols, vec3(suv, 3.0)).rgb * mix(sAvg, sTex, 0.22)
                 * (1.0 + sTone * 0.12 + (rp.x - 0.5) * 0.07 * uSandRipples + sGrain * 0.045);
          vec3 sn = texture(uCols, vec3(suv, 4.0)).rgb * texture2D(uT_snow, uvw * uS_snow).rgb;
          // where two layers meet, the lighter bumps of each texture win: the border follows stones and tufts instead of a blur
          vec4 e = tW + (vec4(dot(gT, vec3(0.2126, 0.7152, 0.0722)), dot(dT, vec3(0.2126, 0.7152, 0.0722)), dot(rT, vec3(0.2126, 0.7152, 0.0722)), dot(sTex, vec3(0.2126, 0.7152, 0.0722))) / uLum - 1.0) * uEdge.y * step(0.004, tW);
          e = max(e - max(max(e.x, e.y), max(e.z, e.w)) + uEdge.x, 0.0);
          tW = e / (e.x + e.y + e.z + e.w);
          tMark = tW.w > 0.02 ? sandMark(uvw) * smoothstep(0.25, 0.7, tW.w) * (1.0 - snow) : vec3(0.0);
          // pits are darker (packed, less sky), the loose rim catches more light
          s *= 1.0 + clamp(tMark.x * 9.0, -0.42, 0.14) * uSandShade;
          // relief lit by the sun: the toon ramp flattens small slopes, so the marks are shaded here
          s *= 1.0 + clamp(-dot(tMark.yz, uSandSun.xz / max(uSandSun.y, 0.25)) * 0.55, -0.45, 0.22) * uSandShade;
          vec3 c = g * tW.x + d * tW.y + r * tW.z + s * tW.w;
          diffuseColor.rgb *= mix(c, sn, snow);
          // wet band along the waterline (darker sand/dirt), rising and falling with the swash
          float above = vWPos.y - uWaterLevel;
          float swash = 0.2 + 0.12 * sin(uTime * 1.1 + tNoise(uvw * 0.05) * 6.283);
          float wet = (1.0 - smoothstep(swash * 0.5, swash + 0.3, above)) * max(tW.w, tW.y * 0.7) * uWetness;
          diffuseColor.rgb *= mix(1.0, 0.7, clamp(wet, 0.0, 1.0));
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 uvw = vWPos.xz;
          vec3 tn = (texture2D(uN_grass, uvw * uS_grass).xyz * 2.0 - 1.0) * tW.x
                  + (texture2D(uN_dirt, uvw * uS_dirt).xyz * 2.0 - 1.0) * tW.y
                  + (triplanar(uN_rock, vWPos, tWN, uS_rock).xyz * 2.0 - 1.0) * tW.z
                  + (texture2D(uN_sand, uvw * uS_sand).xyz * 2.0 - 1.0) * tW.w * 0.35;
          vec2 rpn = sandRipple(uvw);
          tn.xy -= vec2(2.6, -1.1) * rpn.y * 0.09 * tW.w * uSandRipples;
          vec3 wn = normalize(tWN + vec3(tn.x, 0.0, -tn.y) * 0.6 - vec3(tMark.y, 0.0, tMark.z) * uSandShade);
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`)
      .replace('#include <opaque_fragment>', `
        if (uCaustics > 0.0 && vWPos.y < uWaterLevel) {
          float depth = uWaterLevel - vWPos.y;
          float fade = smoothstep(0.0, 0.25, depth) * (1.0 - smoothstep(1.0, 4.0, depth));
          float cst = caustic(vWPos.xz / uCausticScale, uTime * 0.6);
          outgoingLight = outgoingLight * mix(vec3(1.0), vec3(0.75, 0.9, 1.0), smoothstep(0.0, 1.5, depth))
            + uCausticColor * cst * uCaustics * fade;
        }
        #include <opaque_fragment>`);
  };
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `terrain6|${prevKey()}`;

  const sandSun = { value: new THREE.Vector3(...(map.lighting?.sunDirection || [0.4, 1, 0.3])).normalize() };
  const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${DISPLACE_PARS}`)
      .replace('#include <begin_vertex>', `vec3 transformed;\n${DISPLACE}`);
  };
  depthMaterial.customProgramCacheKey = () => 'terrain3-depth';
  return { material: mat, depthMaterial, sandSun };
}
