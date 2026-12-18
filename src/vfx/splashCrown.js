import * as THREE from 'three';
import { opt } from '../design/loader.js';

const POOL = 3;

/** Sheet of water thrown up by an impact: a ring that rises, opens, breaks into teeth and falls (map.water.splash). */
export class SplashCrown {
  constructor(cfg, scene) {
    this.cfg = cfg || null;
    if (!cfg) return;
    const geo = new THREE.CylinderGeometry(1, 1, 1, 192, 14, true);
    geo.translate(0, 0.5, 0);
    this.items = Array.from({ length: POOL }, () => {
      const mat = new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
          uT: { value: 1 }, uSeed: { value: 0 }, uR: { value: opt(cfg.radius, 0.7) }, uH: { value: opt(cfg.height, 0.9) },
          uColor: { value: new THREE.Color(cfg.color || '#ffffff') }, uOpacity: { value: opt(cfg.opacity, 0.8) },
        }]),
        transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
        vertexShader: /* glsl */ `
          uniform float uT, uSeed, uR, uH;
          varying float vY; varying float vTooth; varying vec2 vP;
          #include <fog_pars_vertex>
          float h1(float n) { return fract(sin(n * 91.345 + uSeed) * 47453.5); }
          float n1(float x, float m) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(mod(i, m)), h1(mod(i + 1.0, m)), f); }
          void main() {
            float a = uv.x;
            // broad swells of the sheet with thin fingers on top of them
            float finger = pow(n1(a * 34.0, 34.0), 3.0);
            vTooth = n1(a * 9.0, 9.0) * 0.45 + n1(a * 21.0, 21.0) * 0.2 + finger * 0.6 * position.y;
            float y = position.y;
            float rise = 4.0 * uT * (1.0 - uT);                         // ballistic: up and back down
            float open = uR * (0.45 + 1.1 * sqrt(uT)) * (1.0 + 0.45 * y * y * (0.6 + uT));
            vec3 p = vec3(position.x * open, y * uH * rise * (0.45 + 0.9 * vTooth), position.z * open);
            p.xz *= 1.0 + (vTooth - 0.5) * 0.16 * y;
            vY = y; vP = vec2(a * 64.0, y * 2.2 - uT * 4.0);
            vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader: /* glsl */ `
          uniform float uT, uOpacity; uniform vec3 uColor;
          varying float vY; varying float vTooth; varying vec2 vP;
          #include <fog_pars_fragment>
          float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
          void main() {
            // the sheet tears from the top down as it falls
            float hole = n2(vP) * 0.65 + n2(vP * 2.3) * 0.35;
            float tear = smoothstep(0.15, 1.0, uT) * 0.75 + vY * vY * 0.35;
            float a = smoothstep(tear - 0.05, tear + 0.06, hole + 0.12) * uOpacity * (1.0 - smoothstep(0.75, 1.0, uT));
            // clear film below, dense where the water gathers: vertical threads, the rim and the edges of the holes
            float thread = smoothstep(0.45, 0.8, n2(vec2(vP.x * 1.4, vP.y * 0.35)));
            float edge = 1.0 - smoothstep(0.0, 0.16, hole + 0.12 - tear);
            float rim = smoothstep(0.8, 1.0, vY);
            a *= clamp(0.16 + 0.5 * thread + 0.7 * edge + 0.8 * rim, 0.0, 1.0) * smoothstep(0.0, 0.2, vY);
            if (a < 0.01) discard;
            gl_FragColor = vec4(uColor, a);
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 4;
      scene.add(mesh);
      return { mesh, t: 1, dur: 1 };
    });
    this.next = 0;
  }

  /** strength 0..1 scales height, width and duration. */
  fire(x, y, z, strength = 1) {
    if (!this.cfg) return;
    const it = this.items[this.next = (this.next + 1) % POOL];
    const s = 0.45 + 0.75 * strength;
    it.t = 0; it.dur = opt(this.cfg.duration, 0.7) * (0.7 + 0.4 * strength);
    it.mesh.position.set(x, y - 0.03, z);
    it.mesh.scale.set(s, s, s);
    it.mesh.rotation.y = Math.random() * 6.28;
    it.mesh.material.uniforms.uSeed.value = Math.random() * 50;
    it.mesh.visible = true;
  }

  update(dt) {
    if (!this.cfg) return;
    for (const it of this.items) {
      if (!it.mesh.visible) continue;
      it.t += dt / it.dur;
      it.mesh.material.uniforms.uT.value = Math.min(1, it.t);
      if (it.t >= 1) it.mesh.visible = false;
    }
  }
}
