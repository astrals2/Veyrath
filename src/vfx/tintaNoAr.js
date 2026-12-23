/** Ink written in the air: the guide of the gesture, the part already drawn, a flash when it takes, drips when it does not (SCHEMA §39). */
import * as THREE from 'three';

const MAX = 12;

export class TintaNoAr {
  constructor(scene, cfg = {}) {
    this.pts = Array.from({ length: MAX }, () => new THREE.Vector3()); // x, y, length so far
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, premultipliedAlpha: true, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uPts: { value: this.pts }, uN: { value: 0 }, uTotal: { value: 1 }, uDone: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 }, uDrip: { value: 0 }, uShow: { value: 0 }, uWarn: { value: 0 },
        uInk: { value: new THREE.Color(cfg.cor || '#222222') }, uRim: { value: new THREE.Color(cfg.borda || '#888888') }, uGuide: { value: new THREE.Color(cfg.guia || '#ffffff') },
      },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uPts[${MAX}]; uniform int uN; uniform float uTotal, uDone, uTime, uFlash, uDrip, uShow, uWarn; uniform vec3 uInk, uRim, uGuide; varying vec2 vP;
        float hash(float n) { return fract(sin(n) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); float n = i.x + i.y * 57.0; return mix(mix(hash(n), hash(n+1.0), f.x), mix(hash(n+57.0), hash(n+58.0), f.x), f.y); }
        // x: distance to a..b, y: 0..1 along it
        vec2 seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; float k = clamp(dot(p - a, d) / max(1e-5, dot(d, d)), 0.0, 1.0); return vec2(length(p - a - d * k), k); }
        void main() {
          vec2 p = vP + vec2(noise(vP * 9.0) - 0.5, noise(vP * 9.0 + 31.0) - 0.5) * 0.03;
          p.y += uDrip * (0.25 + 0.75 * noise(vec2(vP.x * 14.0, 3.0))) * 1.1;
          float ink = 9.0, guide = 9.0, at = 0.0, drip = 9.0;
          for (int i = 0; i < ${MAX - 1}; i++) {
            if (i >= uN - 1) break;
            vec2 a = uPts[i].xy, b = uPts[i + 1].xy; float s0 = uPts[i].z, len = uPts[i + 1].z - s0;
            float k = clamp((uDone - s0) / len, 0.0, 1.0);
            vec2 g = seg(vP, a, b);
            if (g.x < guide) { guide = g.x; at = s0 + g.y * len; }
            if (k > 0.0) {
              vec2 q = seg(p, a, mix(a, b, k)); float u = s0 + q.y * len * k;
              // a brush: swells in the middle of the stroke, thins at the corners, splits when dry
              float w = 0.05 + 0.035 * sin(3.1416 * clamp(q.y * k, 0.0, 1.0)) + 0.018 * (noise(vec2(u * 7.0, 1.0)) - 0.5);
              ink = min(ink, q.x - w);
              // ink that runs down from the stroke
              float cx = floor(p.x * 11.0), h = hash(cx + 3.0);
              if (h > 0.72) { vec2 t = mix(a, b, k); float x = (cx + 0.5) / 11.0, lo = min(a.x, t.x), hi = max(a.x, t.x);
                if (x > lo && x < hi) { float y = a.y + (b.y - a.y) * (x - a.x) / (abs(b.x - a.x) < 1e-4 ? 1e-4 : b.x - a.x); float l = 0.05 + 0.2 * hash(cx) ;
                  drip = min(drip, length(vec2(p.x - x, p.y - clamp(p.y, y - l, y))) - 0.012); } }
            }
          }
          ink = min(ink, drip);
          float body = smoothstep(0.012, -0.012, ink), rim = smoothstep(0.02, 0.0, abs(ink + 0.002)) * 0.95, glow = exp(-max(ink, 0.0) * 16.0) * 0.28 * step(0.0, ink) * step(ink, 1.0);
          float pulse = fract(uTime * 0.8), ahead = at - uDone;
          float dash = smoothstep(0.35, 0.5, abs(fract(at * 5.0) - 0.5) * 2.0);
          float line = smoothstep(0.02, 0.006, guide) * step(0.0, ahead) * (0.45 + 0.35 * dash);
          float runner = smoothstep(0.055, 0.0, length(vec2(guide, max(0.0, abs(ahead - pulse * 0.6) - 0.05)))) * step(0.0, ahead) * (1.0 - pulse);
          vec3 rimc = mix(uRim, vec3(1.0, 0.25, 0.2), uWarn);
          vec3 col = uInk * body * (1.0 - uFlash) + rimc * (rim + glow + uFlash * body * 1.8) + uGuide * (line * 0.8 + runner);
          float a = max(body, max(line * 0.55, runner * 0.8)) ;
          float fade = uShow * (1.0 - smoothstep(0.55, 1.0, uDrip));
          gl_FragColor = vec4(col * fade, a * fade);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), this.mat);
    this.mesh.renderOrder = 30; this.mesh.frustumCulled = false; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  get u() { return this.mat.uniforms; }

  /** pontos in a square of side 2; pos: centre; yaw: where the writer looks; tamanho: half height in metres. */
  abrir(pontos, pos, yaw, tamanho) {
    let s = 0;
    pontos.forEach(([x, y], i) => { if (i) s += Math.hypot(x - pontos[i - 1][0], y - pontos[i - 1][1]); this.pts[i].set(x, y, s); });
    const u = this.u;
    u.uN.value = pontos.length; u.uTotal.value = s; u.uDone.value = 0; u.uFlash.value = u.uDrip.value = u.uShow.value = u.uWarn.value = 0;
    this.mesh.position.copy(pos); this.mesh.rotation.set(0, yaw + Math.PI, 0); this.mesh.scale.setScalar(tamanho);
    this.mesh.visible = true;
    this.mesh.updateMatrixWorld();
  }
  /** World position of a point of the drawing. */
  ponto(p, out) { return out.set(p[0], p[1], 0).applyMatrix4(this.mesh.matrixWorld); }
  fechar() { this.mesh.visible = false; }
}
