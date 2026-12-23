/**
 * Fire on the sword (SCHEMA §32): flames rising from the blade and the burning arc left by a swing.
 * Both live in world space. The flame sheets are built from where the blade was a moment ago, so they stand up when it
 * is still and stream behind it when it moves. All looks come from `weapon.fire`; the defaults are neutral greys.
 */
import * as THREE from 'three';
import { opt } from '../design/loader.js';

const COLS = 36, ROWS = 14, HISTORY = 64;       // flame sheets
const ARC = 160, RINGS = 8, STEP = 0.07;        // arc ribbon: samples, rows across, max angle (rad) between samples
const SHEETS = [[0.42, 1, 0], [-0.42, 0.86, 7.3]]; // turn around the blade (rad), height factor, noise seed

const NOISE = /* glsl */ `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return vnoise(p) * 0.55 + vnoise(p * 2.07 + 11.3) * 0.29 + vnoise(p * 4.3 + 5.1) * 0.16; }
  uniform vec3 uC0, uC1, uC2, uC3; uniform float uGlow;
  // heat 0..1 -> outer edge, outer, middle, core
  vec3 ramp(float h) {
    vec3 c = mix(uC3, uC2, smoothstep(0.08, 0.32, h));
    c = mix(c, uC1, smoothstep(0.4, 0.66, h));
    return mix(c, uC0, smoothstep(0.76, 0.96, h)) * mix(1.0, uGlow, smoothstep(0.2, 0.8, h));
  }`;

function material(F, uniforms, vertex, fragment) {
  const c = (i, d) => ({ value: new THREE.Color(F.colors?.[i] || d) });
  return new THREE.ShaderMaterial({
    uniforms: { uC0: c(0, '#ffffff'), uC1: c(1, '#bbbbbb'), uC2: c(2, '#888888'), uC3: c(3, '#555555'), uGlow: { value: opt(F.glow, 1) }, uTime: { value: 0 }, ...uniforms },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: vertex, fragmentShader: `${NOISE}${fragment}`,
  });
}

function grid(cols, rows, sheets, attributes) {
  const g = new THREE.BufferGeometry(), n = cols * rows * sheets, idx = [];
  for (const [name, size] of Object.entries(attributes)) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage));
  for (let s = 0; s < sheets; s++) for (let i = 0; i < cols - 1; i++) for (let j = 0; j < rows - 1; j++) {
    const a = s * cols * rows + i * rows + j, b = a + rows;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  g.setIndex(idx);
  return g;
}

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _dir = new THREE.Vector3(), _side = new THREE.Vector3(), _axis = new THREE.Vector3(), _o = new THREE.Vector3(), _m1 = new THREE.Vector3(), _m2 = new THREE.Vector3(), _q = new THREE.Quaternion();

export class BladeFire {
  /** P: weapon.points. `scale` turns the design's metres into world metres. */
  constructor(F, P, scale = 1) {
    this.F = F;
    this.P = P;
    this.scale = scale;
    this.length = (P.tip - P.bladeBase) * scale;
    this.tip = P.tip;         // the blade may be shorter while it leaves the sheath
    this.level = 0;           // 0 out .. 1 fully burning
    this.time = 0;
    this.group = new THREE.Group();
    this.hist = new Float32Array(HISTORY * 7); // age, base xyz, tip xyz; newest first
    this.histN = 0;
    this.body = new THREE.Vector3();
    this.loose = 0;           // 0 carried .. 1 attacking
    this.prev = null;         // blade pose of the previous frame
    this.arcN = 0;
    this.arc = new Float32Array(ARC * 10);     // age, hilt-side xyz, tip xyz, travelled, strength, life; newest first

    this.flames = new THREE.Mesh(grid(COLS, ROWS, SHEETS.length + 1, { position: 3, aFlame: 3 }), material(F, {
      uLevel: { value: 0 }, uScale: { value: opt(F.scale, 9) }, uSpeed: { value: opt(F.speed, 2.2) }, uOpacity: { value: opt(F.opacity, 0.95) }, uLength: { value: this.length },
    }, /* glsl */ `
      attribute vec3 aFlame; varying vec3 vF; // along 0..1, height 0..1, seed
      void main() { vF = aFlame; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, /* glsl */ `
      uniform float uTime, uLevel, uScale, uSpeed, uOpacity, uLength; varying vec3 vF;
      void main() {
        float v = vF.y;
        // streaks lean towards the tip and are folded by two warps: silky tongues with holes instead of blobs
        vec2 p = vec2(vF.x * uLength * uScale * 0.6 - v * 0.9 + vF.z, v * 1.7 - uTime * uSpeed);
        vec2 w = vec2(fbm(p * 1.2 + 3.7), fbm(p * 1.2 + vec2(8.3, 2.8 + uTime * 0.5))) - 0.5;
        float n = fbm(p * vec2(1.0, 1.25) + w * 2.4);
        float tongue = smoothstep(0.25, 0.75, fbm(vec2(p.x * 0.9 + w.x, -uTime * uSpeed * 0.5 + vF.z)));
        float cut = 1.0 - v * (0.2 + 0.75 * tongue); // the tip side leans back and is torn, never a straight edge
        float ends = smoothstep(0.0, 0.08, vF.x) * (1.0 - smoothstep(cut - 0.14, cut, vF.x));
        // the flame swells from the guard and narrows to a point at the tip
        float tall = (0.5 + 0.5 * smoothstep(0.0, 0.25, vF.x)) * (1.0 - 0.75 * smoothstep(0.6, 1.0, vF.x)) * (0.45 + 0.55 * tongue) * (0.4 + 0.6 * uLevel);
        float y = v / max(0.05, tall);
        float h = clamp(0.8 - y * 0.78 + (n - 0.5) * (1.1 + 1.5 * min(1.0, y)) - (1.0 - uLevel) * 0.25
          - smoothstep(0.15, 0.95, v) * (1.6 - n * 1.7), 0.0, 1.0) * mix(0.5, 1.0, ends); // torn end, also when a swing stretches the sheet
        float a = smoothstep(0.05, 0.3, h) * uOpacity * ends * (1.0 - smoothstep(0.8, 1.0, v)) * smoothstep(0.0, 0.15, uLevel);
        if (a < 0.004) discard;
        gl_FragColor = vec4(ramp(h), a);
        #include <colorspace_fragment>
      }`));
    const A = F.arc || {};
    this.arcMesh = new THREE.Mesh(grid(ARC, RINGS, 1, { position: 3, aArc: 4 }), material(F, {
      uScale: { value: opt(A.scale, opt(F.scale, 9) * 0.6) }, uCore: { value: opt(A.core, 0.12) }, uHeat: { value: opt(A.heat, 0) }, uOpacity: { value: opt(A.opacity, 1) },
    }, /* glsl */ `
      attribute vec4 aArc; varying vec4 vA; // travelled (m), across 0..1 (1 = outer edge), age 0..1, strength
      void main() { vA = aArc; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, /* glsl */ `
      uniform float uTime, uScale, uCore, uHeat, uOpacity; varying vec4 vA;
      void main() {
        float r = vA.y, age = vA.z;
        // long streaks along the cut, folded over themselves
        vec2 p = vec2(vA.x * uScale + uTime * 1.2, r * 3.4 - uTime * 1.6);
        vec2 w = vec2(fbm(p + 4.1), fbm(p * 1.1 + vec2(9.2, 1.7))) - 0.5;
        float n = fbm(p * vec2(0.8, 1.5) + w * vec2(1.4, 2.2));
        // outer edge: tongues thrown past the tip; inner edge: torn, and eaten further as the arc ages
        float lick = 0.74 + 0.5 * (fbm(vec2(vA.x * uScale * 2.6, uTime * 2.0) + w * 1.5) - 0.28);
        float outer = 1.0 - smoothstep(lick - 0.12, lick + 0.02, r);
        float body = 0.16 + uHeat + r * 0.62 + (n - 0.5) * 2.1 - age * (0.95 + uHeat);
        float line = abs(r - 0.7) / uCore;
        float core = exp(-line * line) * (1.0 - smoothstep(0.05, 0.45, age));
        float h = clamp(max(body * outer, 0.0) * (1.0 - 0.25 * age) + core * 0.6, 0.0, 1.0);
        float a = smoothstep(0.06, 0.32, h) * uOpacity * vA.w * smoothstep(0.0, 0.25, r) * (1.0 - smoothstep(0.94, 1.0, r)) * (1.0 - smoothstep(0.7, 1.0, age));
        if (a < 0.004) discard;
        gl_FragColor = vec4(ramp(h), a);
        #include <colorspace_fragment>
      }`));
    for (const m of [this.flames, this.arcMesh]) { m.frustumCulled = false; m.renderOrder = 6; m.visible = false; this.group.add(m); }

    // along / height / seed never change
    const S = this.flames.geometry.attributes.aFlame;
    for (let s = 0; s <= SHEETS.length; s++) for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
      S.setXYZ((s * COLS + i) * ROWS + j, i / (COLS - 1), j / (ROWS - 1), SHEETS[s]?.[2] ?? 3.1);
    }
    if (F.light) {
      this.light = new THREE.PointLight(F.light.color || '#ffffff', 0, opt(F.light.distance, 5), 2);
      this.group.add(this.light);
    }
  }

  /** Fresnel shell with moving noise around the blade meshes under `root`; it follows their morphs and the fire level. */
  addAura(root) {
    const A = this.F.aura;
    if (!A) return;
    const meshes = [];
    root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    this.auraMat = material(this.F, { uLevel: { value: 0 }, uWidth: { value: opt(A.width, 0.012) }, uPower: { value: opt(A.power, 2.2) }, uOpacity: { value: opt(A.opacity, 0.5) }, uSpeed: { value: opt(A.speed, 1.4) } }, /* glsl */ `
      #include <common>
      #include <morphtarget_pars_vertex>
      uniform float uWidth; varying vec3 vN, vV, vP;
      void main() {
        #include <beginnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        vP = transformed;
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        vN = normalize(normalMatrix * objectNormal);
        mv.xyz += vN * uWidth;
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`, /* glsl */ `
      uniform float uTime, uLevel, uPower, uOpacity, uSpeed; varying vec3 vN, vV, vP;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPower);
        vec2 p = vec2(vP.x * 9.0 - uTime * uSpeed, (vP.y + vP.z) * 26.0);
        float n = fbm(p + fbm(p * 1.7 + uTime));
        float a = smoothstep(0.25, 0.75, n + f * 0.5) * f * uOpacity * uLevel;
        if (a < 0.004) discard;
        gl_FragColor = vec4(ramp(0.35 + n * 0.5), a);
        #include <colorspace_fragment>
      }`);
    this.auraMat.blending = THREE.AdditiveBlending;
    this.auraMat.side = THREE.FrontSide;
    this.auraMeshes = meshes.map((m) => {
      const shell = new THREE.Mesh(m.geometry, this.auraMat);
      shell.morphTargetInfluences = m.morphTargetInfluences;
      shell.morphTargetDictionary = m.morphTargetDictionary;
      shell.frustumCulled = false;
      shell.visible = false;
      m.add(shell);
      return shell;
    });
  }

  clear() { this.auraMeshes?.forEach((m) => { m.visible = false; }); this.histN = 0; this.arcN = 0; this.prev = null; this.level = 0; this.flames.visible = this.arcMesh.visible = false; if (this.light) this.light.intensity = 0; }

  /** World position of the flame at `u` along the blade as it was `age` seconds ago. */
  past(u, age, out) {
    const H = this.hist;
    let i = 0;
    while (i < this.histN - 1 && H[(i + 1) * 7] < age) i++;
    const j = Math.min(i + 1, this.histN - 1), p = i * 7, q = j * 7;
    const k = j > i ? Math.min(1, Math.max(0, (age - H[p]) / Math.max(1e-5, H[q] - H[p]))) : 0;
    const at = (c) => { const x = H[p + 1 + c] + (H[p + 4 + c] - H[p + 1 + c]) * u, y = H[q + 1 + c] + (H[q + 4 + c] - H[q + 1 + c]) * u; return x + (y - x) * k; };
    return out.set(at(0), at(1), at(2));
  }

  /**
   * pos/quat: world transform of the sword. target: wanted fire level 0..1. swing: null, or the strength of the arc being cut.
   * body: world position of the character, whose own travel must not stretch the flame. attacking: lets it stream further.
   */
  update(dt, pos, quat, target, swing, body = pos, attacking = false) {
    const F = this.F, P = this.P, s = this.scale;
    this.time += dt;
    const tau = target > this.level ? opt(F.ignite, 0.25) : opt(F.extinguish, 0.4);
    this.level += Math.sign(target - this.level) * Math.min(Math.abs(target - this.level), dt / Math.max(0.01, tau));
    this.updateArc(dt, pos, quat, swing);

    const on = this.level > 0.01;
    this.flames.visible = on;
    if (this.auraMat) {
      this.auraMeshes.forEach((m) => { m.visible = on; });
      this.auraMat.uniforms.uTime.value = this.time;
      this.auraMat.uniforms.uLevel.value = this.level;
    }
    if (this.light) this.light.intensity = 0;
    if (!on) { this.histN = 0; return; }
    const axis = _axis.set(1, 0, 0).applyQuaternion(quat);
    _a.copy(pos).addScaledVector(axis, P.bladeBase * s);
    _b.copy(pos).addScaledVector(axis, this.tip * s);
    const H = this.hist, n = Math.min(this.histN, HISTORY - 1);
    // the flame travels with the character (`drift` = share of that travel it still feels): only the swing bends it
    if (this.histN) {
      const k = 1 - opt(F.drift, 0.1), dx = (body.x - this.body.x) * k, dy = (body.y - this.body.y) * k, dz = (body.z - this.body.z) * k;
      for (let i = 0; i < this.histN; i++) { const p = i * 7; H[p + 1] += dx; H[p + 2] += dy; H[p + 3] += dz; H[p + 4] += dx; H[p + 5] += dy; H[p + 6] += dz; }
    }
    this.body.copy(body);
    this.loose += ((attacking ? 1 : 0) - this.loose) * (1 - Math.exp(-14 * dt));
    const S = F.stretch || [0.12, 1.5], limit = Math.max(0.01, (S[0] + (S[1] - S[0]) * this.loose) * s);
    // a teleport must not stretch the flames across the map
    if (n && Math.hypot(H[1] - _a.x, H[2] - _a.y, H[3] - _a.z) > 4) this.histN = 0;
    else { H.copyWithin(7, 0, n * 7); for (let i = 1; i <= n; i++) H[i * 7] += dt; this.histN = n; }
    H[0] = 0; H[1] = _a.x; H[2] = _a.y; H[3] = _a.z; H[4] = _b.x; H[5] = _b.y; H[6] = _b.z;
    this.histN++;

    // flames leave the back of the blade and bend upwards
    const spine = _side.set(0, 1, 0).applyQuaternion(quat);
    const flow = _dir.copy(UP).addScaledVector(axis, -axis.y).addScaledVector(spine, 0.45).normalize();
    const height = opt(F.height, 0.2) * s, lag = opt(F.lag, 0.12), rise = opt(F.rise, 0.6) * s;
    const A = this.flames.geometry.attributes.position, v3 = _o, d = _b;
    for (let k = 0; k <= SHEETS.length; k++) {
      const under = k === SHEETS.length;
      if (under) d.copy(spine).negate().addScaledVector(UP, 0.15);
      else d.copy(flow).applyQuaternion(_q.setFromAxisAngle(axis, SHEETS[k][0]));
      const h = height * (under ? opt(F.under, 0.25) : SHEETS[k][1]) * (0.4 + 0.6 * this.level);
      for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
        const v = j / (ROWS - 1), age = lag * v * (under ? 0.4 : 1);
        const u = i / (COLS - 1), bx = H[1] + (H[4] - H[1]) * u, by = H[2] + (H[5] - H[2]) * u, bz = H[3] + (H[6] - H[3]) * u;
        this.past(u, age, v3);
        // soft limit to how far the tail trails behind the blade
        const gap = Math.hypot(v3.x - bx, v3.y - by, v3.z - bz), g = gap > 1e-5 ? (limit * Math.tanh(gap / limit)) / gap : 1;
        v3.set(bx + (v3.x - bx) * g, by + (v3.y - by) * g, bz + (v3.z - bz) * g).addScaledVector(d, h * v);
        A.setXYZ((k * COLS + i) * ROWS + j, v3.x, v3.y + rise * age, v3.z);
      }
    }
    A.needsUpdate = true;
    const U = this.flames.material.uniforms;
    U.uTime.value = this.time; U.uLevel.value = this.level;
    if (this.light) {
      this.light.position.copy(pos).addScaledVector(axis, (P.bladeBase + P.tip) * 0.5 * s);
      this.light.intensity = opt(F.light.intensity, 2) * this.level * (0.88 + 0.12 * Math.sin(this.time * 31) * Math.sin(this.time * 17));
    }
  }

  pushArc(origin, axis, travelled, strength, age, life) {
    const R = this.arc, n = Math.min(this.arcN, ARC - 1), P = this.P, s = this.scale, A = this.F.arc || {};
    R.copyWithin(10, 0, n * 10);
    const inner = (P.bladeBase + (this.tip - P.bladeBase) * opt(A.inner, 0.3)) * s, outer = (this.tip + opt(A.reach, 0.2) * strength) * s;
    R[0] = age;
    R[1] = origin.x + axis.x * inner; R[2] = origin.y + axis.y * inner; R[3] = origin.z + axis.z * inner;
    R[4] = origin.x + axis.x * outer; R[5] = origin.y + axis.y * outer; R[6] = origin.z + axis.z * outer;
    R[7] = travelled; R[8] = strength; R[9] = life;
    this.arcN = n + 1;
  }

  updateArc(dt, pos, quat, swing) {
    const R = this.arc, A = this.F.arc || {};
    for (let i = 0; i < this.arcN; i++) R[i * 10] += dt;
    while (this.arcN && R[(this.arcN - 1) * 10] > R[(this.arcN - 1) * 10 + 9]) this.arcN--;
    if (swing) {
      const prev = this.prev, life = opt(A.life, 0.3);
      if (!prev?.cutting) this.travelled = 0;
      if (!prev?.cutting && this.arcN) this.pushArc(pos, _axis.set(1, 0, 0).applyQuaternion(quat), 0, 0, 0, life); // invisible joint between two cuts
      if (prev) {
        // in-between blades keep the arc round at any frame rate
        const angle = prev.quat.angleTo(quat), steps = Math.min(40, Math.max(1, Math.ceil(angle / STEP)));
        for (let i = 1; i <= steps; i++) {
          const u = i / steps;
          this.travelled += (angle / steps) * this.length;
          // Hermite com a velocidade do quadro anterior: o caminho da empunhadura não faz quina
          const u2 = u * u, u3 = u2 * u, h01 = -2 * u3 + 3 * u2, h10 = u3 - 2 * u2 + u, h11 = u3 - u2;
          const m0 = prev.cutting ? prev.vel : _m1.subVectors(pos, prev.pos);
          _o.copy(prev.pos).multiplyScalar(1 - h01).addScaledVector(pos, h01).addScaledVector(m0, h10)
            .addScaledVector(_m2.subVectors(pos, prev.pos), h11);
          this.pushArc(_o, _axis.set(1, 0, 0).applyQuaternion(_q.slerpQuaternions(prev.quat, quat, u)), this.travelled, swing, dt * (1 - u), life);
        }
      }
    }
    this.prev ||= { pos: new THREE.Vector3().copy(pos), quat: new THREE.Quaternion(), cutting: false, vel: new THREE.Vector3() };
    this.prev.vel.subVectors(pos, this.prev.pos);
    this.prev.pos.copy(pos); this.prev.quat.copy(quat); this.prev.cutting = !!swing;

    const G = this.arcMesh.geometry;
    this.arcMesh.visible = this.arcN > 1;
    if (this.arcN < 2) return;
    const V = G.attributes.position, C = G.attributes.aArc, grow = opt(A.expand, 0.5) * this.scale, rise = opt(A.rise, 0.3) * this.scale;
    for (let i = 0; i < this.arcN; i++) {
      const p = i * 10, age = R[p], k = age / R[p + 9];
      // the first samples of a cut come in gradually, so the arc has a pointed tail
      const strength = Math.min(1, R[p + 8]) * Math.min(1, R[p + 7] / opt(A.taper, 0.25));
      for (let j = 0; j < RINGS; j++) {
        const r = j / (RINGS - 1), e = r * (1 + grow * age);
        V.setXYZ(p / 10 * RINGS + j, R[p + 1] + (R[p + 4] - R[p + 1]) * e, R[p + 2] + (R[p + 5] - R[p + 2]) * e + rise * age, R[p + 3] + (R[p + 6] - R[p + 3]) * e);
        C.setXYZW(p / 10 * RINGS + j, R[p + 7], r, k, strength);
      }
    }
    G.setDrawRange(0, (this.arcN - 1) * (RINGS - 1) * 6);
    V.needsUpdate = C.needsUpdate = true;
    this.arcMesh.material.uniforms.uTime.value = this.time;
  }
}
