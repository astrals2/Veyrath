import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { MAX_REGIONS } from '../world/terrain.js';
import { globalUniforms, WIND_GLSL } from './materials.js';
import { mulberry32 } from '../util/noise.js';

const CHUNK = 16;
const MAX_PER_CHUNK = 2600;

/** One tuft = 3 crossed tapered blades. Instanced per chunk; chunks are built around the camera and freed behind it. */
function tuftGeometry() {
  const blades = 3;
  const segs = 3;
  const pos = [], uv = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI + 0.3 * b;
    const cx = Math.cos(a), cz = Math.sin(a);
    const ox = Math.cos(a * 2.7) * 0.06, oz = Math.sin(a * 1.9) * 0.06;
    const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const w = (1 - t) * 0.5;
      pos.push(ox - cx * w, t, oz - cz * w, ox + cx * w, t, oz + cz * w);
      uv.push(0, t, 1, t);
    }
    for (let s = 0; s < segs; s++) {
      const i = base + s * 2;
      idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export class Grass {
  constructor(grass, terrain, lighting, regions = []) {
    this.group = new THREE.Group();
    this.group.name = 'grass';
    this.chunks = new Map(); // "ci,cj" -> { mesh, cx, cz }
    this.terrain = terrain;
    if (!grass) return;
    this.radius = opt(grass.radius, 45);
    this.density = opt(grass.density, 4);
    this.hRange = grass.height || [0.3, 0.5];
    this.maxSlope = opt(grass.maxSlope, 0.4);
    this.seed = opt(terrain.map.seed, 1) * 7919 + 555;
    // per-region grass look (falls back to the global one for fields a region leaves out)
    const gBase = new THREE.Color(grass.baseColor || '#808080'), gTip = new THREE.Color(grass.tipColor || '#a0a0a0');
    this.look = [{ base: gBase, tip: gTip, density: 1, h: this.hRange }];
    this.regionLook = regions.slice(0, MAX_REGIONS).map((r) => ({
      base: r.grass?.baseColor ? new THREE.Color(r.grass.baseColor) : gBase,
      tip: r.grass?.tipColor ? new THREE.Color(r.grass.tipColor) : gTip,
      density: opt(r.grass?.density, 1),
      h: r.grass?.height || this.hRange,
    }));

    this.uniforms = {
      ...globalUniforms,
      uWidth: { value: opt(grass.width, 0.06) / 0.5 * 0.5 },
      uPlayer: { value: new THREE.Vector3(0, -999, 0) },
      uFadeRadius: { value: this.radius },
      uSunDir: { value: new THREE.Vector3(...(lighting.sunDirection || [0, 1, 0])).normalize() },
      uSunColor: { value: new THREE.Color(lighting.sunColor || '#ffffff') },
      uAmbient: { value: new THREE.Color(lighting.ambientSky || '#888888') },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
      side: THREE.DoubleSide,
      fog: true,
      vertexShader: /* glsl */ `
        attribute vec4 iOffset; // xyz, height
        attribute vec2 iParams; // rotation, color variation
        attribute vec3 iBase; attribute vec3 iTip;
        varying vec3 vBase; varying vec3 vTip;
        uniform float uTime, uWidth, uFadeRadius;
        ${WIND_GLSL}
        uniform vec3 uPlayer;
        varying float vT; varying float vVar; varying float vFade; varying float vGust;
        #include <fog_pars_vertex>
        void main() {
          vec3 p = position;
          float t = p.y;
          float dist = distance(iOffset.xz, cameraPosition.xz);
          vFade = 1.0 - smoothstep(uFadeRadius * 0.7, uFadeRadius, dist);
          p.xz *= uWidth * mix(0.0, 1.0, vFade);
          p.y *= iOffset.w;
          float c = cos(iParams.x), s = sin(iParams.x);
          p.xz = mat2(c, -s, s, c) * p.xz;
          vec3 w = iOffset.xyz + p;
          float g = windGust(iOffset.xz, uTime);
          vGust = g;
          float ph = uTime * (1.5 + uWindBase * 2.0) + dot(iOffset.xz, vec2(0.13, 0.11)) + iParams.x;
          float flutter = sin(ph) * 0.5 + sin(ph * 2.7 + 1.3) * 0.25;
          float bend = uWindBase * 0.6 + g * uGustStrength * 1.3 + flutter * (0.15 + uWindBase * 0.3);
          w.xz += uWindDir2 * bend * t * t * iOffset.w * 1.2;
          w.y -= abs(bend) * t * t * iOffset.w * 0.25;
          vec3 toP = w - uPlayer; toP.y = 0.0;
          float pd = length(toP);
          float push = (1.0 - smoothstep(0.2, 1.1, pd)) * t * t;
          w.xz += normalize(toP.xz + 1e-4) * push * 0.6;
          w.y -= push * 0.25 * iOffset.w;
          vT = t; vVar = iParams.y; vBase = iBase; vTip = iTip;
          vec4 mvPosition = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunColor, uAmbient, uLuz;
        varying float vT; varying float vVar; varying float vFade; varying float vGust;
        varying vec3 vBase; varying vec3 vTip;
        #include <fog_pars_fragment>
        void main() {
          vec3 col = mix(vBase, vTip, smoothstep(0.0, 1.0, vT)) * (1.0 + vVar);
          col *= mix(0.55, 1.0, vT);
          // gusts flip the blades and catch the light: visible wind waves across the field
          col *= 1.0 + vGust * 0.35 * vT;
          col = mix(col, uSunColor * 0.9 + col * 0.3, vGust * 0.12 * vT);
          gl_FragColor = vec4(col * uLuz, 1.0);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    Object.assign(mat.uniforms, this.uniforms);
    this.material = mat;

    this.base = tuftGeometry();
  }

  /** Builds one chunk (deterministic per chunk coordinates). */
  buildChunk(ci, cj) {
    const T = this.terrain;
    const x0 = -T.half + ci * CHUNK, z0 = -T.half + cj * CHUNK;
    const rng = mulberry32((this.seed + ci * 92821 + cj * 68917) | 0);
    const count = Math.min(MAX_PER_CHUNK, Math.round(CHUNK * CHUNK * this.density * 3));
    const off = [], prm = [], cb = [], ct = [];
    const rw = new Array(MAX_REGIONS).fill(0);
    const base = new THREE.Color(), tip = new THREE.Color();
    const R = this.regionLook.length;
    for (let k = 0; k < count; k++) {
      const x = x0 + rng() * CHUNK, z = z0 + rng() * CHUNK;
      const keep = rng(), hr = rng(), rot = rng(), vr = rng();
      if (!T.inside(x, z)) continue;
      // blended look of the regions at this point
      let dens = 1, h0 = this.hRange[0], h1 = this.hRange[1];
      base.copy(this.look[0].base); tip.copy(this.look[0].tip);
      if (R) {
        T.regionWeights(x, z, rw);
        let sum = 0;
        for (let r = 0; r < R; r++) sum += rw[r];
        if (sum > 0) {
          const bw = Math.max(0, 1 - sum);
          base.multiplyScalar(bw); tip.multiplyScalar(bw); dens = bw; h0 *= bw; h1 *= bw;
          for (let r = 0; r < R; r++) {
            const w = rw[r]; if (w <= 0) continue;
            const L = this.regionLook[r];
            base.r += L.base.r * w; base.g += L.base.g * w; base.b += L.base.b * w;
            tip.r += L.tip.r * w; tip.g += L.tip.g * w; tip.b += L.tip.b * w;
            dens += L.density * w; h0 += L.h[0] * w; h1 += L.h[1] * w;
          }
        }
      }
      if (keep * 3 > dens) continue; // candidates are generated at 3x density, regions keep a share
      if (T.surfaceAt(x, z) !== 'grass') continue;
      if (T.isCovered(x, z)) continue;
      const y = T.heightAt(x, z);
      if (y < T.waterLevel + 0.15) continue;
      if (T.slopeAt(x, z) > this.maxSlope) continue;
      off.push(x, y - 0.02, z, h0 + (h1 - h0) * hr);
      prm.push(rot * Math.PI, (vr - 0.5) * 0.25);
      cb.push(base.r, base.g, base.b); ct.push(tip.r, tip.g, tip.b);
    }
    if (!off.length) return null;
    const g = new THREE.InstancedBufferGeometry();
    g.index = this.base.index;
    g.attributes.position = this.base.attributes.position;
    g.attributes.uv = this.base.attributes.uv;
    g.setAttribute('iOffset', new THREE.InstancedBufferAttribute(new Float32Array(off), 4));
    g.setAttribute('iParams', new THREE.InstancedBufferAttribute(new Float32Array(prm), 2));
    g.setAttribute('iBase', new THREE.InstancedBufferAttribute(new Float32Array(cb), 3));
    g.setAttribute('iTip', new THREE.InstancedBufferAttribute(new Float32Array(ct), 3));
    g.instanceCount = off.length / 4;
    const cx = x0 + CHUNK / 2, cz = z0 + CHUNK / 2;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, T.heightAt(cx, cz), cz), CHUNK * 0.75 + 6);
    const mesh = new THREE.Mesh(g, this.material);
    mesh.receiveShadow = false;
    this.group.add(mesh);
    return { mesh, cx, cz };
  }

  /** Streams chunks around the camera. budget = chunks built this call (Infinity right after a teleport). */
  update(playerPos, cameraPos, budget = 3) {
    if (!this.uniforms) return;
    this.uniforms.uPlayer.value.copy(playerPos);
    const T = this.terrain, r = this.radius + CHUNK * 0.75;
    const ci0 = Math.floor((cameraPos.x - r + T.half) / CHUNK), ci1 = Math.floor((cameraPos.x + r + T.half) / CHUNK);
    const cj0 = Math.floor((cameraPos.z - r + T.half) / CHUNK), cj1 = Math.floor((cameraPos.z + r + T.half) / CHUNK);
    const max = Math.ceil(T.size / CHUNK) - 1;
    // nearest missing chunks first
    const want = [];
    for (let cj = Math.max(0, cj0); cj <= Math.min(max, cj1); cj++) for (let ci = Math.max(0, ci0); ci <= Math.min(max, ci1); ci++) {
      const cx = -T.half + (ci + 0.5) * CHUNK, cz = -T.half + (cj + 0.5) * CHUNK;
      const d2 = (cx - cameraPos.x) ** 2 + (cz - cameraPos.z) ** 2;
      if (d2 > r * r) continue;
      const key = ci + ',' + cj;
      if (!this.chunks.has(key)) want.push([d2, ci, cj, key]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, ci, cj, key] of want) {
      if (budget-- <= 0) break;
      this.chunks.set(key, this.buildChunk(ci, cj));
    }
    // free chunks well behind the camera
    const far = (r + CHUNK * 2) ** 2;
    for (const [key, c] of this.chunks) {
      if (!c) { continue; }
      const d2 = (c.cx - cameraPos.x) ** 2 + (c.cz - cameraPos.z) ** 2;
      c.mesh.visible = d2 < r * r;
      if (d2 > far) {
        this.group.remove(c.mesh);
        // index/position/uv are shared by every chunk: detach them so dispose() frees only this chunk's buffers
        const g = c.mesh.geometry;
        g.index = null; g.deleteAttribute('position'); g.deleteAttribute('uv');
        g.dispose();
        this.chunks.delete(key);
      }
    }
    // empty chunks (null) are forgotten when far, so they are cheap to re-test later
    for (const [key, c] of this.chunks) if (!c) {
      const [ci, cj] = key.split(',').map(Number);
      const cx = -T.half + (ci + 0.5) * CHUNK, cz = -T.half + (cj + 0.5) * CHUNK;
      if ((cx - cameraPos.x) ** 2 + (cz - cameraPos.z) ** 2 > far) this.chunks.delete(key);
    }
  }
}
