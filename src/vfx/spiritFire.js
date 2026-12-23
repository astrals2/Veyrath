/**
 * The heroine's blue spirit fire (SCHEMA §36): volumetric flames on the body, the travelling crescent, shock rings,
 * eruption pillars and one shared light. Everything is pooled; all looks come from `vfx.spirit`.
 */
import * as THREE from 'three';
import { opt } from '../design/loader.js';

const NOISE = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { return noise(p) * 0.57 + noise(p * 2.13 + 7.1) * 0.29 + noise(p * 4.4 + 3.3) * 0.14; }`;

// heat 0..1: violet fringe -> deep blue -> blue -> cyan -> white
const RAMP = /* glsl */ `
  uniform vec3 uViolet, uDeep, uBlue, uCyan, uWhite;
  vec3 ramp(float h) {
    vec3 c = mix(uViolet, uDeep, smoothstep(0.02, 0.22, h));
    c = mix(c, uBlue, smoothstep(0.22, 0.46, h));
    c = mix(c, uCyan, smoothstep(0.46, 0.7, h));
    return mix(c, uWhite, smoothstep(0.72, 0.95, h));
  }`;

// Teardrop of revolution (base at 0, tip at 1): the shader tears it into tongues.
function teardrop() {
  const pts = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    pts.push(new THREE.Vector2(Math.max(0.002, Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.09)) * (1 - t * t)), t));
  }
  return new THREE.LatheGeometry(pts, 28);
}

const FLAME_VERT = /* glsl */ `
  uniform float uTime, uSeed; uniform vec3 uLean; varying vec3 vP, vN, vV; varying float vY;
  ${NOISE}
  void main() {
    vec3 p = position; float y = p.y;
    float n = fbm(vec3(p.x * 2.2, y * 2.6 - uTime * 2.7, p.z * 2.2) + uSeed) - 0.5;
    float m = noise(vec3(p.x * 4.0 + 9.0, y * 4.0 - uTime * 3.9, p.z * 4.0) + uSeed) - 0.5;
    p.xz *= 1.0 + (n * 1.9 + m * 0.8) * (0.25 + y);
    p.x += sin(y * 5.0 - uTime * 6.0 + uSeed) * 0.22 * y * y;
    p.y *= 1.0 + n * 0.85 * y;
    vec4 w = modelMatrix * vec4(p, 1.0);
    w.xyz += uLean * y * y;
    vP = position; vY = y;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = cameraPosition - w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const FLAME_FRAG = /* glsl */ `
  uniform float uTime, uSeed, uPower, uHeat, uOpacity; varying vec3 vP, vN, vV; varying float vY;
  ${NOISE} ${RAMP}
  void main() {
    float n = fbm(vec3(vP.x * 3.4, vP.y * 2.3 - uTime * 3.1, vP.z * 3.4) + uSeed);
    float facing = abs(dot(normalize(vN), normalize(vV)));
    // holes open towards the tip, the silhouette dissolves instead of ending on the mesh edge
    float body = smoothstep(vY * 0.62 - 0.04, vY * 0.62 + 0.2, n) * smoothstep(0.02, 0.5, facing) * (1.0 - smoothstep(0.7, 1.0, vY));
    float a = body * uOpacity * uPower * smoothstep(0.0, 0.12, vY);
    if (a < 0.004) discard;
    float heat = clamp((1.0 - vY) * 0.36 + (n - 0.5) * 1.5 + facing * 0.1 + uHeat, 0.0, 1.0);
    gl_FragColor = vec4(ramp(heat), a);
    #include <colorspace_fragment>
  }`;

const SHAPE_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// crescent: uv.x along the arc, uv.y from the inner to the outer edge
const CRESCENT_FRAG = /* glsl */ `
  uniform float uTime, uPower, uSeed; varying vec2 vUv;
  ${NOISE} ${RAMP}
  void main() {
    float ends = sin(vUv.x * 3.14159);
    float n = fbm(vec3(vUv.x * 9.0, vUv.y * 3.0 + uTime * 6.0, uSeed));
    float edge = exp(-pow((vUv.y - 0.86) / 0.09, 2.0));
    float trail = smoothstep(0.0, 0.75, vUv.y + (n - 0.5) * 0.9) * (1.0 - smoothstep(0.9, 1.0, vUv.y));
    float a = clamp(trail * 0.85 + edge, 0.0, 1.0) * ends * uPower;
    if (a < 0.004) discard;
    gl_FragColor = vec4(ramp(clamp(trail * 0.55 + edge * 0.8 + (n - 0.5) * 0.5, 0.0, 1.0)), a);
    #include <colorspace_fragment>
  }`;

// ground shock: uv of a flat ring, radius = uv.y
const RING_FRAG = /* glsl */ `
  uniform float uTime, uPower, uSeed; varying vec2 vUv;
  ${NOISE} ${RAMP}
  void main() {
    float n = fbm(vec3(cos(vUv.x * 6.28318) * 5.0, sin(vUv.x * 6.28318) * 5.0, vUv.y * 4.0 - uTime * 3.0 + uSeed));
    float front = exp(-pow((vUv.y - 0.88) / 0.08, 2.0));
    float wake = smoothstep(0.25, 0.9, vUv.y) * smoothstep(0.42, 0.75, n);
    float a = clamp(front + wake * 0.8, 0.0, 1.0) * uPower * (1.0 - smoothstep(0.93, 1.0, vUv.y));
    if (a < 0.004) discard;
    gl_FragColor = vec4(ramp(clamp(front * 0.85 + wake * 0.4, 0.0, 1.0)), a);
    #include <colorspace_fragment>
  }`;

/** Ring sector in the XY plane with uv = (along, across). */
function sector(inner, outer, angle, segments = 48, rows = 6) {
  const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments, a = Math.PI / 2 + (u - 0.5) * angle;
    // thinner towards the tips: a blade-like crescent
    const thin = Math.sin(Math.PI * u) ** 0.8;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, r = outer - (outer - inner) * (1 - v) * thin;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, 0);
      uv.push(u, v);
    }
  }
  for (let i = 0; i < segments; i++) for (let j = 0; j < rows; j++) {
    const a = i * (rows + 1) + j, b = a + rows + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

const DEFAULT_COLORS = ['#555555', '#666666', '#888888', '#bbbbbb', '#ffffff']; // violet, deep, blue, cyan, white
const _v = new THREE.Vector3();

export class SpiritFire {
  constructor(cfg = {}, scene) {
    this.cfg = cfg;
    this.group = new THREE.Group();
    this.group.name = 'spiritFire';
    scene.add(this.group);
    this.time = 0;
    this.colors = DEFAULT_COLORS.map((d, i) => new THREE.Color(cfg.colors?.[i] || d));
    const flame = teardrop();
    // persistent flames on the body: name -> { outer, core, power }
    this.body = new Map();
    this.flameGeo = flame;
    this.puffs = Array.from({ length: opt(cfg.maxFlames, 28) }, () => this.makeFlame());
    this.crescentGeo = sector(0.3, 1, Math.PI * 1.05);
    const ringGeo = new THREE.RingGeometry(0.05, 1, 72, 8);
    // RingGeometry uv is planar; rebuild as (angle, radius)
    const P = ringGeo.attributes.position, U = ringGeo.attributes.uv;
    for (let i = 0; i < P.count; i++) U.setXY(i, (Math.atan2(P.getY(i), P.getX(i)) / (Math.PI * 2) + 1) % 1, Math.hypot(P.getX(i), P.getY(i)));
    this.crescents = Array.from({ length: 6 }, () => this.makeShape(this.crescentGeo, CRESCENT_FRAG));
    this.rings = Array.from({ length: 6 }, () => this.makeShape(ringGeo, RING_FRAG));
    this.light = new THREE.PointLight(cfg.light?.color || '#888888', 0, opt(cfg.light?.distance, 7), 2);
    this.group.add(this.light);
    this.flash = 0;
    this.lightWant = 0;
  }

  uniforms(extra) {
    const [violet, deep, blue, cyan, white] = this.colors;
    return { uViolet: { value: violet }, uDeep: { value: deep }, uBlue: { value: blue }, uCyan: { value: cyan }, uWhite: { value: white }, uTime: { value: 0 }, uPower: { value: 0 }, uSeed: { value: Math.random() * 40 }, ...extra };
  }

  makeFlame() {
    const make = (blending, heat, opacity) => {
      const m = new THREE.Mesh(this.flameGeo, new THREE.ShaderMaterial({
        uniforms: this.uniforms({ uHeat: { value: heat }, uOpacity: { value: opacity }, uLean: { value: new THREE.Vector3() } }),
        vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide,
      }));
      m.frustumCulled = false;
      m.renderOrder = blending === THREE.AdditiveBlending ? 8 : 7;
      m.visible = false;
      this.group.add(m);
      return m;
    };
    // the normal-blended shell keeps the silhouette readable in daylight; the additive core gives the incandescence
    return { outer: make(THREE.NormalBlending, -0.02, opt(this.cfg.opacity, 0.72)), core: make(THREE.AdditiveBlending, 0.22, opt(this.cfg.coreOpacity, 0.45)), age: 0, life: 0 };
  }

  makeShape(geo, frag) {
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms(), vertexShader: SHAPE_VERT, fragmentShader: frag,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    mesh.visible = false;
    this.group.add(mesh);
    return { mesh, age: 0, life: 0 };
  }

  poseFlame(f, pos, radius, height, power, lean) {
    for (const [m, k] of [[f.outer, 1], [f.core, 0.55]]) {
      m.visible = power > 0.01;
      m.position.copy(pos);
      m.position.y -= height * 0.16 * k;
      m.scale.set(radius * k, height * (k === 1 ? 1 : 0.7), radius * k);
      const u = m.material.uniforms;
      u.uPower.value = power; u.uTime.value = this.time;
      if (lean) u.uLean.value.copy(lean); else u.uLean.value.set(0, 0, 0);
    }
  }

  /** Flame that stays on a body part; call every frame with the wanted intensity (0 fades out). */
  attach(name, pos, radius, height, want, dt, lean, shellOnly = false) {
    let f = this.body.get(name);
    if (!f) { if (want <= 0) return; f = this.makeFlame(); f.power = 0; this.body.set(name, f); }
    f.power += (want - f.power) * (1 - Math.exp(-(want > f.power ? 14 : 5) * dt));
    this.poseFlame(f, pos, radius * (0.75 + 0.25 * f.power), height * (0.6 + 0.4 * f.power), f.power, lean);
    if (shellOnly) f.core.visible = false;
  }

  /** Short-lived flame left in the world (dash, wave wake, eruption). */
  puff(pos, radius, height, life, vel) {
    const f = this.puffs.find((p) => p.life <= 0) || this.puffs.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b));
    f.age = 0; f.life = life; f.radius = radius; f.height = height;
    (f.pos ||= new THREE.Vector3()).copy(pos);
    (f.vel ||= new THREE.Vector3()).copy(vel || _v.set(0, 0, 0));
    this.poseFlame(f, f.pos, radius * 0.4, height * 0.4, 0.01);
  }

  /** Flat shock ring growing on the ground. */
  ring(pos, radius, life = 0.5) {
    const r = this.rings.find((x) => x.age >= x.life) || this.rings[0];
    r.age = 0; r.life = life; r.radius = radius;
    r.mesh.position.copy(pos).y += 0.08;
    r.mesh.rotation.set(-Math.PI / 2, 0, 0);
    r.mesh.visible = true;
    r.mesh.material.uniforms.uPower.value = 0;
  }

  /** Crescent of fire flying along `yaw`. Returns the slot so the caller can follow it. */
  crescent(pos, yaw, size, speed, life, roll = 0.35) {
    const c = this.crescents.find((x) => x.age >= x.life) || this.crescents[0];
    c.age = 0; c.life = life; c.size = size; c.speed = speed; c.yaw = yaw; c.wake = 0;
    c.mesh.position.copy(pos);
    // lying almost flat, convex side forward, slightly banked like the cut that launched it
    c.mesh.rotation.set(Math.PI / 2 - 0.75, yaw, roll, 'YXZ');
    c.mesh.visible = true;
    return c;
  }

  /** Eruption: a ring of tongues around a tall central column, two shock rings and a flash. */
  pillar(pos, radius, height) {
    this.ring(pos, radius, 0.6);
    this.ring(pos, radius * 0.6, 0.35);
    this.puff(pos, radius * 0.34, height, 0.85);
    this.puff(pos, radius * 0.18, height * 1.25, 0.6);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.3, d = radius * (0.45 + 0.25 * (i % 3) / 2);
      _v.set(pos.x + Math.cos(a) * d, pos.y, pos.z + Math.sin(a) * d);
      this.puff(_v.clone(), radius * 0.13, height * (0.35 + 0.2 * (i % 2)), 0.5 + 0.12 * (i % 3), new THREE.Vector3(Math.cos(a) * radius * 0.7, 0.4, Math.sin(a) * radius * 0.7));
    }
    this.light.position.copy(pos).y += 1.4;
    this.flash = 1;
  }

  /** Base glow of the shared light (awakened state, charge). */
  glow(pos, power) {
    this.lightWant = power;
    if (this.flash < 0.05) this.light.position.copy(pos);
  }

  update(dt) {
    this.time += dt;
    for (const f of this.body.values()) for (const m of [f.outer, f.core]) m.material.uniforms.uTime.value = this.time;
    for (const f of this.puffs) {
      if (f.life <= 0) continue;
      f.age += dt;
      const k = f.age / f.life;
      if (k >= 1) { f.life = 0; f.outer.visible = f.core.visible = false; continue; }
      f.pos.addScaledVector(f.vel, dt);
      f.vel.multiplyScalar(Math.exp(-3 * dt));
      // fast rise, slow dissipation: grows while the alpha falls
      const grow = 1 - (1 - k) ** 3;
      this.poseFlame(f, f.pos, f.radius * (0.55 + 0.75 * grow), f.height * (0.45 + 0.55 * grow), Math.min(1, k * 9) * (1 - k) ** 1.3 * 1.25);
    }
    for (const c of this.crescents) {
      if (c.age >= c.life) continue;
      c.age += dt;
      const k = c.age / c.life;
      if (k >= 1) { c.mesh.visible = false; continue; }
      c.mesh.position.x += Math.sin(c.yaw) * c.speed * dt;
      c.mesh.position.z += Math.cos(c.yaw) * c.speed * dt;
      c.mesh.scale.setScalar(c.size * (0.55 + 0.6 * Math.min(1, k * 3)));
      const u = c.mesh.material.uniforms;
      u.uTime.value = this.time; u.uPower.value = Math.min(1, k * 12) * (1 - Math.max(0, k - 0.6) / 0.4);
      c.wake -= dt;
      if (c.wake <= 0) {
        c.wake = 0.055;
        const side = (Math.random() - 0.5) * c.size * 1.3;
        _v.set(c.mesh.position.x + Math.cos(c.yaw) * side, c.mesh.position.y - 0.45, c.mesh.position.z - Math.sin(c.yaw) * side);
        this.puff(_v.clone(), 0.16, 0.8, 0.32);
      }
    }
    for (const r of this.rings) {
      if (r.age >= r.life) continue;
      r.age += dt;
      const k = r.age / r.life;
      if (k >= 1) { r.mesh.visible = false; continue; }
      r.mesh.scale.setScalar(r.radius * (1 - (1 - k) ** 3));
      const u = r.mesh.material.uniforms;
      u.uTime.value = this.time; u.uPower.value = (1 - k) ** 0.8;
    }
    this.flash = Math.max(0, this.flash - dt * 2.4);
    const L = this.cfg.light || {};
    this.light.intensity = opt(L.intensity, 6) * this.lightWant * (0.85 + 0.15 * Math.sin(this.time * 23) * Math.sin(this.time * 13)) + opt(L.flash, 40) * this.flash * this.flash;
  }
}
