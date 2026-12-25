import * as THREE from 'three';
import { opt } from '../util/opt.js';
import { MAX_REGIONS } from '../world/terrain.js';
import { globalUniforms, WIND_GLSL } from './materials.js';
import { mulberry32 } from '../util/noise.js';

const CHUNK = 16;
const KEEP = 3;   // blades of a clump that survive far away; the others shrink to nothing first

/**
 * One clump: `blades` curved blades around a centre. position = (side -0.5..0.5, 0..1 up the blade, order of the blade), aBlade = root x and z
 * (in clump radii), yaw, height. The far clump is the first KEEP blades of the near one, as single triangles.
 */
function clumpGeometry(blades, segs) {
  const pos = [], blade = [], idx = [], rng = mulberry32(91);
  for (let b = 0; b < blades; b++) {
    const a = b * 2.39996, r = b ? 0.25 + 0.75 * Math.sqrt(b / blades) : 0.1, yaw = a + (rng() - 0.5) * 1.6, h = b < KEEP ? 0.85 + rng() * 0.15 : 0.55 + rng() * 0.4;
    const at = pos.length / 3, put = (x, t) => { pos.push(x, t, b); blade.push(Math.cos(a) * r, Math.sin(a) * r, yaw, h); };
    for (let s = 0; s < segs; s++) { const t = s / segs, w = 0.5 * (1 - t ** 1.6); put(-w, t); put(w, t); }
    put(0, 1);
    for (let s = 0; s < segs - 1; s++) { const i = at + s * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    const i = at + (segs - 1) * 2; idx.push(i, i + 1, i + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aBlade', new THREE.Float32BufferAttribute(blade, 4));
  g.setIndex(idx);
  return g;
}

/**
 * Grass around the camera: instanced clumps in chunks of 16 m, lit like the ground under them (same toon light, same shadow, read once per
 * clump), so it follows the hour, the shade of the trees and the lamps by itself. Data: map.json → grass (SCHEMA §4).
 */
export class Grass {
  constructor(grass, terrain, ground = {}, regions = []) {
    this.group = new THREE.Group();
    this.group.name = 'grass';
    this.chunks = new Map(); // key -> { near, far, mesh, n, cx, cz } or null where nothing grows
    this.terrain = terrain;
    if (!grass) return;
    this.radius = opt(grass.radius, 45);
    this.density = opt(grass.density, 4);
    this.hRange = grass.height || [0.3, 0.5];
    this.maxSlope = opt(grass.maxSlope, 0.4);
    this.seed = opt(terrain.map.seed, 1) * 7919 + 555;
    const lod = grass.lod || [10, 20];
    this.lodFar = lod[1]; this.share = opt(grass.farShare, 0.5);
    this.quality = 1; // 0..1 of the clumps near the camera (governor)
    // per-region grass look (falls back to the global one for fields a region leaves out)
    const gBase = new THREE.Color(grass.baseColor || '#808080'), gTip = new THREE.Color(grass.tipColor || '#a0a0a0');
    this.look = { base: gBase, tip: gTip };
    this.regionLook = regions.slice(0, MAX_REGIONS).map((r) => ({
      base: r.grass?.baseColor ? new THREE.Color(r.grass.baseColor) : gBase,
      tip: r.grass?.tipColor ? new THREE.Color(r.grass.tipColor) : gTip,
      density: opt(r.grass?.density, 1),
      h: r.grass?.height || this.hRange,
    }));
    this.maxDensity = Math.max(1, ...this.regionLook.map((r) => r.density));
    const T = terrain.layerTints?.[0] || [1, 1, 1];
    this.ground = new THREE.Color().setRGB(T[0], T[1], T[2], THREE.SRGBColorSpace); // mean of the ground texture

    this.uniforms = {
      ...globalUniforms,
      uWidth: { value: opt(grass.width, 0.03) },
      uClump: { value: opt(grass.clump, 0.16) },
      uBlend: { value: new THREE.Vector2(...(grass.blend || [0.8, 0.35])) },
      uGlow: { value: opt(grass.backlight, 0.3) },
      uSoft: { value: Math.max(0.01, opt(ground.shadeSoft, 0) / 3) },
      uLod: { value: new THREE.Vector4(lod[0], lod[1], this.share, opt(grass.farWidth, 1.8)) },
      uPlayer: { value: new THREE.Vector3(0, -999, 0) },
      uFadeRadius: { value: this.radius },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights]),
      side: THREE.DoubleSide,
      fog: true, lights: true,
      vertexShader: /* glsl */ `
        attribute vec4 aBlade;
        attribute vec4 iOffset; // xyz, height
        attribute vec4 iParams; // rotation, tone, order in the chunk 0..1, stiffness
        attribute vec2 iSlope;  // rise of the ground per metre in x and z
        attribute vec3 iBase; attribute vec3 iTip; attribute vec3 iGround;
        varying vec3 vRoot; varying vec3 vTip; varying vec3 vLight; varying vec3 vSun; varying float vT; varying float vGust;
        uniform float uTime, uWidth, uClump, uFadeRadius, uGlow, uSoft; uniform vec2 uBlend; uniform vec4 uLod; uniform vec3 uPlayer;
        ${WIND_GLSL}
        #include <common>
        #include <packing>
        #if NUM_DIR_LIGHTS > 0
          struct DirectionalLight { vec3 direction; vec3 color; };
          uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];
        #endif
        #if NUM_HEMI_LIGHTS > 0
          struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
          uniform HemisphereLight hemisphereLights[NUM_HEMI_LIGHTS];
        #endif
        #if NUM_POINT_LIGHTS > 0
          struct PointLight { vec3 position; vec3 color; float distance; float decay; };
          uniform PointLight pointLights[NUM_POINT_LIGHTS];
        #endif
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
          uniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
          float shade(vec3 p) {
            vec4 c = directionalShadowMatrix[0] * vec4(p, 1.0); vec3 q = c.xyz / c.w;
            if (q.x <= 0.0 || q.x >= 1.0 || q.y <= 0.0 || q.y >= 1.0 || q.z >= 1.0) return 1.0;
            float s = 0.0; const float e = 1.5 / 2048.0;
            s += step(q.z - 0.0012, unpackRGBAToDepth(texture2D(directionalShadowMap[0], q.xy + vec2(e, e))));
            s += step(q.z - 0.0012, unpackRGBAToDepth(texture2D(directionalShadowMap[0], q.xy + vec2(-e, e))));
            s += step(q.z - 0.0012, unpackRGBAToDepth(texture2D(directionalShadowMap[0], q.xy + vec2(e, -e))));
            s += step(q.z - 0.0012, unpackRGBAToDepth(texture2D(directionalShadowMap[0], q.xy + vec2(-e, -e))));
            return s * 0.25;
          }
        #else
          float shade(vec3 p) { return 1.0; }
        #endif
        float ramp(float d) { return 0.5 * (smoothstep(-0.3333 - uSoft, -0.3333 + uSoft, d) + smoothstep(0.3333 - uSoft, 0.3333 + uSoft, d)); } // the three bands of the ground
        #include <fog_pars_vertex>
        void main() {
          vec3 root = iOffset.xyz;
          float dist = distance(root.xz, cameraPosition.xz), near = 1.0 - smoothstep(uLod.x, uLod.y, dist), t = position.y;
          // far away: fewer clumps, fewer and wider blades. All of them shrink into the ground, nothing pops
          float show = clamp((mix(uLod.z, 1.001, near) - iParams.z) * 9.0, 0.0, 1.0) * (1.0 - smoothstep(uFadeRadius * 0.72, uFadeRadius, dist));
          if (position.z >= ${KEEP}.0) show *= near;
          float h = iOffset.w * aBlade.w * show;
          float c = cos(iParams.x), s = sin(iParams.x);
          vec2 at = mat2(c, s, -s, c) * aBlade.xy * uClump;
          float yaw = iParams.x + aBlade.z; vec2 side = vec2(cos(yaw), sin(yaw)), face = vec2(-side.y, side.x);
          vec3 w = root + vec3(at.x, dot(iSlope, at), at.y);
          w.xz += side * position.x * uWidth * mix(uLod.w, 1.0, near) * min(1.0, show * 2.0) + face * t * t * h * (0.25 + 0.3 * fract(aBlade.z * 3.7));
          w.y += t * h;
          float g = windGust(root.xz, uTime);
          vGust = g;
          float ph = uTime * (1.5 + uWindBase * 2.0) + dot(root.xz, vec2(0.13, 0.11)) + iParams.x + position.z * 0.7;
          float flutter = sin(ph) * 0.5 + sin(ph * 2.7 + 1.3) * 0.25;
          float bend = (uWindBase * 0.6 + g * uGustStrength * 1.3 + flutter * (0.15 + uWindBase * 0.3)) * iParams.w;
          w.xz += uWindDir2 * bend * t * t * h * 1.2;
          w.y -= abs(bend) * t * t * h * 0.25;
          vec3 toP = w - uPlayer;
          float push = (1.0 - smoothstep(0.15, 0.85, length(toP.xz))) * (1.0 - smoothstep(0.6, 1.4, abs(toP.y))) * t;
          w.xz += normalize(toP.xz + 1e-4) * push * 0.32;
          w.y -= push * 0.55 * h;
          vT = t;
          vec3 body = iBase * (1.0 + iParams.y), tip = iTip * (1.0 + iParams.y * 0.7);
          vRoot = mix(body, iGround, uBlend.x) * 0.86; vTip = mix(mix(body, tip, 0.45 + 0.55 * fract(position.z * 0.618 + iParams.x)), iGround * 1.12, uBlend.y);
          // light, once per blade root
          vLight = vec3(0.0); vSun = vec3(0.0);
          vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          vec4 mvPosition = viewMatrix * vec4(w, 1.0);
          #if NUM_DIR_LIGHTS > 0
            vec3 sun = directionalLights[0].color * shade(root + vec3(at.x, 0.12, at.y));
            vLight += sun * ramp(dot(up, directionalLights[0].direction));
            vSun = sun * pow(max(0.0, dot(normalize(mvPosition.xyz), directionalLights[0].direction)), 5.0) * uGlow; // sun behind the blades
          #endif
          #if NUM_HEMI_LIGHTS > 0
            vLight += hemisphereLights[0].skyColor;
          #endif
          #if NUM_POINT_LIGHTS > 0
            vec3 here = (viewMatrix * vec4(root + vec3(0.0, 0.1, 0.0), 1.0)).xyz;
            for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
              vec3 l = pointLights[i].position - here; float d = length(l), k = pointLights[i].distance;
              float a = 1.0 / max(pow(d, pointLights[i].decay), 0.01);
              if (k > 0.0) a *= pow2(saturate(1.0 - pow4(d / k)));
              vLight += pointLights[i].color * a * ramp(dot(up, l / max(d, 1e-3)));
            }
          #endif
          vLight *= RECIPROCAL_PI; vSun *= RECIPROCAL_PI;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vRoot; varying vec3 vTip; varying vec3 vLight; varying vec3 vSun; varying float vT; varying float vGust;
        #include <fog_pars_fragment>
        void main() {
          vec3 col = mix(vRoot, vTip, smoothstep(0.0, 1.0, vT));
          // gusts flip the blades and catch the light: visible wind waves across the field
          col *= 1.0 + vGust * 0.4 * vT;
          gl_FragColor = vec4(col * vLight + vTip * vSun * vT, 1.0);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    Object.assign(mat.uniforms, this.uniforms);
    this.material = mat;
    this.near = clumpGeometry(opt(grass.blades, 7), 2);
    this.far = clumpGeometry(KEEP, 1);
    const max = Math.ceil(CHUNK * CHUNK * this.density * this.maxDensity);
    this.count = max;
    this.buf = { off: new Float32Array(max * 4), prm: new Float32Array(max * 4), slope: new Float32Array(max * 2), base: new Float32Array(max * 3), tip: new Float32Array(max * 3), ground: new Float32Array(max * 3) };
    this.last = new THREE.Vector2(1e6, 1e6); this.busy = true;
  }

  /** Builds one chunk (deterministic per chunk coordinates). */
  buildChunk(ci, cj) {
    const T = this.terrain, B = this.buf, R = this.regionLook.length, E = 0.4;
    const x0 = -T.half + ci * CHUNK, z0 = -T.half + cj * CHUNK;
    const rng = mulberry32((this.seed + ci * 92821 + cj * 68917) | 0);
    let n = 0;
    for (let k = 0; k < this.count; k++) {
      const x = x0 + rng() * CHUNK, z = z0 + rng() * CHUNK;
      const keep = rng() * this.maxDensity, hr = rng(), rot = rng(), vr = rng(), st = rng();
      if (!T.inside(x, z) || T.surfaceAt(x, z) !== 'grass' || T.isCovered(x, z)) continue;
      // blended look of the regions at this point
      let dens = 1, h0 = this.hRange[0], h1 = this.hRange[1];
      _b.copy(this.look.base); _t.copy(this.look.tip);
      if (R) {
        T.regionWeights(x, z, _rw);
        let sum = 0;
        for (let r = 0; r < R; r++) sum += _rw[r];
        if (sum > 0) {
          const bw = Math.max(0, 1 - sum);
          _b.multiplyScalar(bw); _t.multiplyScalar(bw); dens = bw; h0 *= bw; h1 *= bw;
          for (let r = 0; r < R; r++) {
            const w = _rw[r]; if (w <= 0) continue;
            const L = this.regionLook[r];
            _b.r += L.base.r * w; _b.g += L.base.g * w; _b.b += L.base.b * w;
            _t.r += L.tip.r * w; _t.g += L.tip.g * w; _t.b += L.tip.b * w;
            dens += L.density * w; h0 += L.h[0] * w; h1 += L.h[1] * w;
          }
        }
      }
      if (keep > dens) continue;
      const y = T.heightAt(x, z);
      if (y < T.waterLevel + 0.15) continue;
      const sx = (T.heightAt(x + E, z) - T.heightAt(x - E, z)) / (2 * E), sz = (T.heightAt(x, z + E) - T.heightAt(x, z - E)) / (2 * E);
      if (1 - 1 / Math.sqrt(1 + sx * sx + sz * sz) > this.maxSlope) continue;
      const tall = T.colorNoise(x * 0.09, z * 0.09) * 0.5 + 0.5; // patches of taller grass
      B.off[n * 4] = x; B.off[n * 4 + 1] = y - 0.02; B.off[n * 4 + 2] = z; B.off[n * 4 + 3] = (h0 + (h1 - h0) * hr) * (0.75 + 0.6 * tall);
      B.prm[n * 4] = rot * 6.283; B.prm[n * 4 + 1] = (vr - 0.5) * 0.28 + (tall - 0.5) * 0.16; B.prm[n * 4 + 3] = 0.8 + st * 0.4;
      B.slope[n * 2] = sx; B.slope[n * 2 + 1] = sz;
      _b.toArray(B.base, n * 3); _t.toArray(B.tip, n * 3); T.colorAt('grass', x, z, _g).multiply(this.ground).toArray(B.ground, n * 3);
      n++;
    }
    if (!n) return null;
    for (let k = 0; k < n; k++) B.prm[k * 4 + 2] = k / n;
    const own = {};
    for (const [name, a, size] of [['iOffset', B.off, 4], ['iParams', B.prm, 4], ['iSlope', B.slope, 2], ['iBase', B.base, 3], ['iTip', B.tip, 3], ['iGround', B.ground, 3]]) own[name] = new THREE.InstancedBufferAttribute(a.slice(0, n * size), size);
    const cx = x0 + CHUNK / 2, cz = z0 + CHUNK / 2, ball = new THREE.Sphere(new THREE.Vector3(cx, T.heightAt(cx, cz), cz), CHUNK * 0.75 + 6);
    const make = (shape) => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = shape.index; g.attributes.position = shape.attributes.position; g.attributes.aBlade = shape.attributes.aBlade;
      for (const k in own) g.setAttribute(k, own[k]);
      g.boundingSphere = ball;
      return g;
    };
    const near = make(this.near), far = make(this.far), mesh = new THREE.Mesh(near, this.material);
    this.group.add(mesh);
    return { mesh, near, far, n, cx, cz };
  }

  free(c) {
    this.group.remove(c.mesh);
    // the shape of the clump is shared by every chunk: detach it so dispose() frees only this chunk's buffers
    for (const g of [c.far, c.near]) { g.index = null; g.deleteAttribute('position'); g.deleteAttribute('aBlade'); g.dispose(); }
  }

  /** Streams chunks around the camera. budget = chunks built this call (Infinity right after a teleport). */
  update(playerPos, cameraPos, budget = 2) {
    if (!this.uniforms) return;
    this.uniforms.uPlayer.value.copy(playerPos);
    if (!this.busy && budget !== Infinity && (cameraPos.x - this.last.x) ** 2 + (cameraPos.z - this.last.y) ** 2 < 1) return; // nothing changes within a metre
    this.last.set(cameraPos.x, cameraPos.z); this.busy = false;
    const T = this.terrain, r = this.radius + CHUNK * 0.75, max = Math.ceil(T.size / CHUNK) - 1;
    const c0 = (v) => Math.max(0, Math.floor((v - r + T.half) / CHUNK)), c1 = (v) => Math.min(max, Math.floor((v + r + T.half) / CHUNK));
    // nearest missing chunks first
    const want = [];
    for (let cj = c0(cameraPos.z); cj <= c1(cameraPos.z); cj++) for (let ci = c0(cameraPos.x); ci <= c1(cameraPos.x); ci++) {
      const d2 = (-T.half + (ci + 0.5) * CHUNK - cameraPos.x) ** 2 + (-T.half + (cj + 0.5) * CHUNK - cameraPos.z) ** 2;
      if (d2 <= r * r && !this.chunks.has(cj * 4096 + ci)) want.push([d2, ci, cj]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, ci, cj] of want) {
      if (budget-- <= 0) { this.busy = true; break; }
      this.chunks.set(cj * 4096 + ci, this.buildChunk(ci, cj));
    }
    const drop = (r + CHUNK * 2) ** 2;
    for (const [key, c] of this.chunks) {
      const cx = -T.half + ((key % 4096) + 0.5) * CHUNK, cz = -T.half + (Math.floor(key / 4096) + 0.5) * CHUNK, d2 = (cx - cameraPos.x) ** 2 + (cz - cameraPos.z) ** 2;
      if (d2 > drop) { if (c) this.free(c); this.chunks.delete(key); continue; }
      if (!c) continue;
      c.mesh.visible = d2 < r * r;
      // nearest corner of the chunk decides its level; the shader has already shrunk what the far shape leaves out
      const d = Math.max(0, Math.sqrt(d2) - CHUNK * 0.71 - 1), far = d > this.lodFar;
      c.mesh.geometry = far ? c.far : c.near;
      c.mesh.geometry.instanceCount = Math.ceil(c.n * (far ? this.share : this.quality));
    }
  }
}
const _rw = new Array(MAX_REGIONS).fill(0), _b = new THREE.Color(), _t = new THREE.Color(), _g = new THREE.Color();
