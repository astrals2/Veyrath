/** Rain around the camera: one instanced streak mesh moved by the vertex shader; hidden under a roof. Data: design/world/tempo.json → chuva. */
import * as THREE from 'three';
import { opt } from '../util/opt.js';

const UP = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3();

export class Chuva {
  constructor(cfg = {}, scene, world) {
    const n = opt(cfg.gotas, 1200), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(n * 3);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 3));
    g.instanceCount = n;
    this.n = n; this.world = world; this.open = 1; this.t = 0; this.dropT = 0;
    this.u = {
      uTime: { value: 0 }, uK: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2() }, uColor: { value: new THREE.Color(cfg.cor || '#888888') },
      uBox: { value: new THREE.Vector3(opt(cfg.raio, 15), opt(cfg.altura, 12), opt(cfg.queda, 15)) }, uLen: { value: opt(cfg.comprimento, 0.5) }, uAlpha: { value: opt(cfg.opacidade, 0.35) },
    };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed; uniform float uTime, uLen; uniform vec3 uCam, uBox; uniform vec2 uWind; varying float vA; varying float vY;
        void main() {
          float v = uBox.z * (0.85 + aSeed.y * 0.3);
          vec3 vel = vec3(uWind.x, -v, uWind.y);
          vec3 size = vec3(uBox.x * 2.0, uBox.y, uBox.x * 2.0);
          vec3 p = aSeed * size + vel * uTime;
          p = mod(p - uCam + size * vec3(0.5, 0.42, 0.5), size) - size * vec3(0.5, 0.42, 0.5) + uCam; // wraps around the camera
          vec3 dir = normalize(vel), side = normalize(cross(dir, uCam - p));
          float d = distance(p, uCam);
          vec3 w = p - dir * position.y * uLen + side * position.x * (0.007 + d * 0.0011);
          vA = smoothstep(0.6, 2.5, d) * (1.0 - smoothstep(uBox.x * 0.7, uBox.x, length(p.xz - uCam.xz))); vY = position.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uK, uAlpha; varying float vA, vY; void main() { gl_FragColor = vec4(uColor, vA * uK * uAlpha * (1.0 - vY * 0.8)); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; this.mesh.name = 'chuva';
    scene.add(this.mesh);
  }

  update(dt, cam, k, pos) {
    const W = this.world;
    this.mesh.visible = k > 0.02;
    if (!this.mesh.visible || !cam) return;
    if ((this.t -= dt) <= 0) { // a roof over the camera stops it
      this.t = 0.25;
      const hit = W.collision?.bvh ? W.collision.raycast(_p.copy(cam.position), UP, 30) : Infinity;
      this.roof = hit < 30 ? 0 : 1;
    }
    this.open += ((this.roof ?? 1) - this.open) * Math.min(1, dt * 4);
    this.u.uTime.value = (this.u.uTime.value + dt) % 600;
    this.u.uK.value = k * this.open;
    this.u.uCam.value.copy(cam.position);
    this.u.uWind.value.set(W.wind.dir.x, W.wind.dir.y).multiplyScalar(2 + W.w.vento * 5);
    this.mesh.geometry.instanceCount = Math.ceil(this.n * Math.min(1, k));
    if ((this.dropT -= dt) <= 0 && pos) { this.dropT = 0.05; W.waterField?.impact(pos.x + (Math.random() - 0.5) * 14, pos.z + (Math.random() - 0.5) * 14, 0.22, 0.35 * k, 0.02); }
  }
}
