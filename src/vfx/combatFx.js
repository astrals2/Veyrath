/**
 * Combat effects made of meshes with shaders: ground marks and telegraphs, energy crescents, flame walls, blasts,
 * lightning, flame breath, auras, projectile tails, and a small pool of flash lights (SCHEMA §36).
 *
 * Every look is an entry of `effects` in design/vfx/presets.json; the code only knows the types. Instances are pooled:
 * nothing is allocated per frame and no shader is compiled during a fight (see warm()).
 * Output is premultiplied: `cover` 0 adds light (energy), 1 hides what is behind (smoke, acid).
 */
import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { NOISE } from './bladeFire.js';

const LIGHTS = 4, POOL = 10, CARDS = 160, TAIL = 18, BOLT = 26;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _x = new THREE.Vector3(), _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);

const HEAD = /* glsl */ `
  ${NOISE}
  uniform float uTime, uAge, uLife, uSeed, uFill, uOpacity, uCover, uFloor, uFade;
  varying vec3 vW;
  const float PI = 3.14159265;
  // fades in at once, out over the last part of the life; uFade is the handle being released
  float env() { return smoothstep(0.0, min(0.12, uLife * 0.06), uAge) * (1.0 - smoothstep(0.55, 1.0, uAge / uLife)) * uFade; }
  void put(vec3 col, float a) { a = clamp(a, 0.0, 1.0) * uOpacity; if (a < 0.004) discard; gl_FragColor = vec4(col * a, a * uCover); }
  // softens the line where an effect cuts the ground
  float soft(float h) { return smoothstep(0.0, h, vW.y - uFloor); }
`;
const VERT_END = 'vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp;';

// ---------------------------------------------------------------- geometry helpers
function gridGeo(cols, rows, put, extra = {}) {
  const g = new THREE.BufferGeometry(), n = cols * rows, p = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const k = i * rows + j, u = i / (cols - 1), v = j / (rows - 1);
    put(p, k * 3, u, v); uv[k * 2] = u; uv[k * 2 + 1] = v;
    if (i < cols - 1 && j < rows - 1) idx.push(k, k + rows, k + 1, k + 1, k + rows, k + rows + 1);
  }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  Object.assign(g.userData, { cols, rows }, extra);
  return g;
}

// ---------------------------------------------------------------- types
/** Fragment patterns of `ground`. vL: metres from the attacker (x side, y ahead). d: distance, off: angle off the front, edge: 0 inside..1 on the rim. */
const GROUND = {
  // telegraph: a rim, a soft fill and a front that reaches the rim when the blow lands
  aviso: `
    float rim = smoothstep(1.0 - 0.16 / uSize.x * 2.2, 1.0, edge) * (1.0 - smoothstep(0.985, 1.0, edge));
    float grow = smoothstep(uFill - 0.12, uFill, reach) * (1.0 - step(uFill, reach));
    float hatch = 0.5 + 0.5 * sin((vL.x + vL.y) * 5.0 - uTime * 7.0);
    float body = step(reach, uFill) * (0.26 + 0.12 * hatch) + 0.1;
    float pulse = 0.75 + 0.25 * sin(uTime * (10.0 + 16.0 * uFill));
    put(ramp(0.35 + 0.6 * max(rim, grow)), (rim * 0.95 + grow * 0.75 + body) * inside * pulse * uFade * smoothstep(0.0, 0.1, uAge));`,
  // shockwave: dust and light carried by a front
  onda: `
    float r = reach, f = mix(0.12, 1.0, 1.0 - pow(1.0 - uAge / uLife, 2.4));
    float n = fbm(vec2(off * 5.0 + uSeed, r * 7.0 - uTime * 1.5));
    float front = smoothstep(f - 0.34, f - 0.02, r + (n - 0.5) * 0.16) * (1.0 - smoothstep(f - 0.02, f + 0.015, r));
    float line = exp(-pow((r - f + 0.03) / 0.025, 2.0));
    float streak = smoothstep(0.45, 0.8, vnoise(vec2(off * 22.0 + uSeed, r * 2.0)));
    float a = (front * (0.25 + 0.75 * n) * (0.5 + 0.5 * streak) + line * uDetail) * inside * env();
    put(ramp(clamp(front * n * 0.8 + line * 0.7, 0.0, 1.0)), a);`,
  // glowing cracks opened by a heavy blow
  racha: `
    vec2 p = vL * uDetail + uSeed; float best = 9.0, second = 9.0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 c = floor(p) + vec2(i, j), o = c + vec2(hash(c), hash(c + 7.7)); float q = length(o - p);
      if (q < best) { second = best; best = q; } else if (q < second) second = q;
    }
    float w = second - best + 0.09 * smoothstep(0.35, 0.7, vnoise(p * 1.7 + 9.0)), open = smoothstep(reach, reach + 0.25, uAge * 6.0);
    float cut = (1.0 - smoothstep(0.02, 0.075 * (1.35 - reach), w)) * smoothstep(1.0, 0.55, reach + 0.3 * vnoise(p)) * open;
    float cool = smoothstep(0.1, 0.8, uAge / uLife);
    float halo = (1.0 - smoothstep(0.0, 0.3, w)) * smoothstep(0.9, 0.2, reach) * open * (1.0 - cool) * 0.35;
    float h = clamp(0.66 - reach * 0.2 - cool * 0.7, 0.0, 1.0);
    vec3 col = mix(vec3(0.02, 0.016, 0.02), ramp(h), smoothstep(0.02, 0.25, h));
    float a = max(cut, halo) * env() * inside * uOpacity; if (a < 0.004) discard;
    gl_FragColor = vec4(col * a, a * max(uCover, cool * cut));`,
  // liquid: torn border, bubbles, a lit rim
  poca: `
    float part = uLife > 500.0 ? min(uAge / 0.9, 1.0) * 0.3 : uAge / uLife; // held: opens in under a second and stays open
    float grow = smoothstep(0.0, 0.18, part) * (1.0 - 0.35 * smoothstep(0.75, 1.0, part));
    float n = fbm(vL * 1.4 + uSeed), m = vnoise(vL * 3.2 + vec2(uTime * 0.3, uSeed));
    float r = reach + (n - 0.5) * 0.55, lim = 0.86 * grow;
    float body = 1.0 - smoothstep(lim - 0.05, lim, r), rim = smoothstep(lim - 0.16, lim - 0.03, r) * body;
    vec2 cell = floor(vL * 3.0), q = fract(vL * 3.0) - 0.5 - (vec2(hash(cell), hash(cell + 3.1)) - 0.5) * 0.5;
    float life = fract(uTime * (0.5 + hash(cell + 9.0)) + hash(cell)), rad = 0.24 * life;
    float bubble = smoothstep(0.05, 0.0, abs(length(q) - rad)) * step(0.45, hash(cell + 5.0)) * (1.0 - life);
    float shine = smoothstep(0.62, 0.8, vnoise(vL * 2.0 + vec2(uTime * 0.4, -uTime * 0.25)));
    put(ramp(clamp(0.3 + 0.35 * m + 0.4 * rim + bubble * 0.5 + shine * 0.45, 0.0, 1.0)), body * mix(uBody, 1.0, rim) * smoothstep(0.0, 0.04, part) * (1.0 - smoothstep(0.8, 1.0, part)) * uFade * inside);`,
  // burnt ground with a crawling ember edge
  queimado: `
    float n = fbm(vL * 1.7 + uSeed), r = reach + (n - 0.5) * 0.7, cool = uAge / uLife;
    float body = 1.0 - smoothstep(0.55, 0.85, r);
    float ember = smoothstep(0.5, 0.62, n) * (1.0 - smoothstep(0.62, 0.72, n)) * (1.0 - smoothstep(0.1, 0.65, cool));
    float a = body * env() * uOpacity * inside; if (a < 0.004) discard;
    gl_FragColor = vec4(ramp(0.5 + 0.5 * ember) * ember * a + vec3(0.012, 0.01, 0.012) * a, a * 0.72);`,
  // a circle drawn with a brush: the stroke runs around in uDetail seconds, wet at the start and dry at the end
  pincel: `
    float ang = fract(off / 6.2831853 + 0.52), go = min(1.0, uAge / max(0.02, uDetail)) * 0.95;
    float mid = 0.79 + 0.035 * sin(ang * 6.28 + uSeed), w = mix(0.2, 0.075, ang) * (0.8 + 0.4 * vnoise(vec2(ang * 9.0, uSeed)));
    float q = (reach - mid) / w, hair = vnoise(vec2(q * 7.0 + uSeed, ang * 11.0)), fine = vnoise(vec2(q * 19.0 + uSeed, ang * 26.0));
    float dry = smoothstep(ang * 0.8 - 0.1, ang * 0.8 + 0.2, 0.25 + 0.65 * hair + 0.2 * fine);
    float band = (1.0 - smoothstep(0.72, 1.0, abs(q) + (fine - 0.5) * 0.4)) * dry;
    float hot = exp(-max(0.0, go - ang) * 7.0) * (1.0 - step(0.949, go) * smoothstep(0.0, 0.3, uAge - uDetail) * 0.6), edge2 = smoothstep(0.45, 0.8, abs(q));
    put(ramp(clamp(0.22 + 0.3 * hair + 0.3 * edge2 + hot * 0.7, 0.0, 1.0)), band * step(ang, go) * smoothstep(0.0, 0.015, ang) * env() * inside);`,
  // light laid on the ground
  luz: `
    float ray = 0.6 + 0.4 * smoothstep(0.35, 0.75, vnoise(vec2(off * 9.0 + uSeed, uTime * 2.0)));
    float a = pow(max(0.0001, 1.0 - reach), 1.6) * ray * env() * inside;
    put(ramp(clamp(a * 1.6, 0.0, 1.0)), a);`,
};
const ground = (pattern) => ({
  geo: () => gridGeo(40, 12, () => {}), // refilled by place(): polar disc or strip, laid on the terrain
  uniforms: { uSize: { value: new THREE.Vector2(1, 1) }, uAngle: { value: Math.PI }, uStrip: { value: 0 }, uDetail: { value: 1 }, uBody: { value: 0.72 } },
  vert: `uniform vec2 uSize; varying vec2 vL; attribute vec2 aL; void main() { vL = aL; vec4 wp = modelMatrix * vec4(position, 1.0); ${VERT_END} }`,
  frag: `uniform vec2 uSize; uniform float uAngle, uStrip, uDetail, uBody; varying vec2 vL;
    void main() {
      float d = length(vL), off = atan(vL.x, vL.y);
      float reach = mix(d / uSize.x, vL.y / uSize.x, uStrip);
      float across = mix(abs(off) / uAngle, abs(vL.x) / (uSize.y * 0.5), uStrip);
      float side = uAngle > 3.1 && uStrip < 0.5 ? 0.0 : 1.0 - (1.0 - across) * mix(max(0.3, d) / uSize.x * uAngle, uSize.y * 0.5 / uSize.x, uStrip);
      float edge = max(reach, side), inside = step(reach, 1.0) * step(across, 1.0);
      ${GROUND[pattern]}
      #include <colorspace_fragment>
    }`,
  place(fx, o, h) { layOnGround(h, o, h.flat ? null : fx.height); },
  move(h) { if (h.turn) { h.turn = 0; layOnGround(h, h.o, h.flat ? null : h.fx.height); } },
});

function layOnGround(h, o, heightAt) {
  const g = h.mesh.geometry, { cols, rows } = g.userData, P = g.attributes.position;
  if (!g.attributes.aL) g.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(cols * rows * 2), 2));
  const L = g.attributes.aL, U = h.mat.uniforms, strip = o.length !== undefined, yaw = o.yaw || 0, s = Math.sin(yaw), c = Math.cos(yaw);
  const R = strip ? o.length : opt(o.radius, h.def.radius ?? 2), W = opt(o.width, h.def.width ?? 1), A = strip ? 1 : Math.min(Math.PI, ((o.angle ?? 360) * Math.PI) / 360);
  U.uSize.value.set(R, W); U.uAngle.value = A; U.uStrip.value = strip ? 1 : 0; U.uDetail.value = opt(h.def.detail, 1.4); U.uBody.value = opt(h.def.body, 0.72);
  const base = h.pos.y;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const k = i * rows + j, u = i / (cols - 1), v = j / (rows - 1);
    const x = strip ? (v - 0.5) * W : Math.sin((u * 2 - 1) * A) * v * R, z = strip ? u * R : Math.cos((u * 2 - 1) * A) * v * R;
    const wx = h.pos.x + x * c + z * s, wz = h.pos.z - x * s + z * c;
    let y = heightAt ? heightAt(wx, wz) : base;
    if (Math.abs(y - base) > 3) y = base;
    P.setXYZ(k, wx - h.pos.x, y - base + 0.05, wz - h.pos.z);
    L.setXY(k, x, z);
  }
  P.needsUpdate = L.needsUpdate = true;
}

const TYPES = {
  // half moon that flies: white line on the leading edge, streaks torn behind it
  crescent: {
    geo: () => gridGeo(48, 8, (p, k, u, v) => { p[k] = u * 2 - 1; p[k + 1] = v; p[k + 2] = 0; }),
    uniforms: { uRadius: { value: 1.5 }, uWidth: { value: 0.6 }, uSpan: { value: 1.4 }, uBody: { value: 1 }, uBack: { value: 0.55 } },
    vert: `uniform float uRadius, uWidth, uSpan, uBack; varying vec2 vC;
      void main() { float a = position.x * uSpan, w = uWidth * pow(max(0.0001, cos(position.x * 1.5708)), 0.75);
        float r = uRadius - w * (1.0 - position.y); vC = vec2(position.x, position.y);
        vec4 wp = modelMatrix * vec4(sin(a) * r, 0.0, cos(a) * r - uRadius * uBack, 1.0); ${VERT_END} }`,
    frag: `varying vec2 vC; uniform float uRadius, uBody;
      void main() {
        float tip = 1.0 - abs(vC.x), r = vC.y;
        float n = fbm(vec2(vC.x * 6.0 + uSeed, r * 2.2 + uTime * 5.0)), n2 = vnoise(vec2(vC.x * 26.0, r * 1.5 + uTime * 9.0));
        float line = exp(-pow((r - 0.9) / 0.085, 2.0)) * smoothstep(0.0, 0.25, tip);
        float body = pow(max(0.0001, r), 1.5) * (0.35 + 0.9 * n) * smoothstep(0.0, 0.3, tip) * (1.0 - smoothstep(0.93, 1.0, r)) * uBody;
        float tear = smoothstep(0.5, 0.85, n2) * r * 0.5;
        float h = clamp(line + min(body / max(0.5, uBody), 1.0) * 0.62 + tear * 0.25, 0.0, 1.0);
        h *= mix(1.0, 0.45, smoothstep(0.35, 0.95, uAge / uLife)); // cools to its deep colour instead of fading to grey
        put(ramp(h), (line + body + tear * body) * env() * soft(0.12));
        #include <colorspace_fragment>
      }`,
    place(fx, o, h) {
      const U = h.mat.uniforms;
      U.uRadius.value = opt(o.radius, h.def.radius ?? 1.5); U.uWidth.value = opt(h.def.width, 0.6); U.uBody.value = opt(h.def.body, 1); U.uBack.value = opt(h.def.back, 0.55); U.uSpan.value = (opt(o.angle, h.def.angle ?? 160) * Math.PI) / 360;
      _q.setFromAxisAngle(UP, o.yaw || 0); h.mesh.quaternion.copy(_q).multiply(_tilt.setFromAxisAngle(FWD, (opt(o.roll, h.def.roll ?? 0) * Math.PI) / 180));
    },
  },
  // ring of flame or energy that opens on the ground
  wall: {
    geo: () => gridGeo(72, 8, (p, k, u, v) => { p[k] = u; p[k + 1] = v; p[k + 2] = 0; }),
    uniforms: { uR: { value: new THREE.Vector2(0.5, 4) }, uHeight: { value: 1 }, uSlope: { value: new THREE.Vector2() }, uEase: { value: 2 } },
    vert: `uniform vec2 uR, uSlope; uniform float uHeight, uEase; varying vec2 vC; varying float vR;
      uniform float uAge, uLife, uSeed, uFill;
      void main() { float a = position.x * 6.2831853, u = uFill >= 0.0 ? uFill : 1.0 - pow(1.0 - min(1.0, uAge / uLife), uEase);
        float r = mix(uR.x, uR.y, u) - position.y * position.y * uHeight * 0.35; vR = r; vC = position.xy;
        vec2 q = vec2(sin(a), cos(a)) * r;
        vec4 wp = modelMatrix * vec4(q.x, dot(q, uSlope) + position.y * uHeight, q.y, 1.0); ${VERT_END.replace('vW', 'vWp')} vW2 = wp.xyz; }`,
    frag: `varying vec2 vC; varying float vR; uniform float uHeight;
      void main() {
        float v = vC.y, x = vC.x * max(6.0, floor(vR * 3.2));
        // seamless around the ring: the noise is sampled on a cylinder
        vec2 c = vec2(sin(vC.x * 6.2831853), cos(vC.x * 6.2831853)) * vR * 0.9;
        float n = fbm(c * 1.5 + vec2(uSeed, v * 1.6 - uTime * 2.6)), t = fbm(c * 0.8 + vec2(-uTime * 0.9, uSeed + v));
        float y = v / (0.35 + 0.75 * t);
        float h = clamp(0.8 - y * 0.72 + (n - 0.5) * 1.8, 0.0, 1.0); // white only in a few tongues
        put(ramp(h), smoothstep(0.1, 0.4, h) * smoothstep(0.0, 0.07, v) * (1.0 - smoothstep(0.8, 1.0, v)) * env());
        #include <colorspace_fragment>
      }`,
    place(fx, o, h) {
      const U = h.mat.uniforms, R = opt(o.radius, h.def.radius ?? 4), p = h.pos, g = h.flat ? () => p.y : fx.height;
      U.uR.value.set(opt(h.def.inner, 0.4), R); U.uHeight.value = opt(h.def.height, 1); U.uEase.value = opt(h.def.ease, 2.2);
      const k = R * 0.6; U.uSlope.value.set((g(p.x + k, p.z) - g(p.x - k, p.z)) / (2 * k), (g(p.x, p.z + k) - g(p.x, p.z - k)) / (2 * k));
      if (U.uSlope.value.length() > 0.6) U.uSlope.value.setLength(0);
    },
  },
  // explosion: puffs thrown from the centre, each one going from white heat to dark smoke
  blast: {
    geo: () => {
      const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), n = 34, r = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { // even directions over the upper two thirds of a sphere; the last puffs are the rising column
        const y = -0.25 + 1.25 * ((i + 0.5) / n), a = i * 2.399963, k = Math.sqrt(Math.max(0, 1 - y * y)), col = i > n - 7 ? 0.35 : 1;
        r.set([Math.cos(a) * k * col, y, Math.sin(a) * k * col, (i * 0.618034) % 1], i * 4);
      }
      g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
      g.setAttribute('aPuff', new THREE.InstancedBufferAttribute(r, 4)); g.instanceCount = n;
      return g;
    },
    uniforms: { uRadius: { value: 1.5 }, uSmoke: { value: new THREE.Color('#222222') }, uRise: { value: 0.6 } },
    vert: `attribute vec4 aPuff; uniform float uRadius, uRise, uAge, uLife, uSeed; varying vec2 vUv2; varying float vU, vS, vTop;
      void main() { float s = fract(aPuff.w + uSeed), u = clamp(uAge / uLife * (0.85 + 0.45 * s), 0.0, 1.0); vU = u; vS = s; vUv2 = uv; vTop = aPuff.y;
        float out_ = (1.0 - pow(1.0 - min(1.0, u * 1.5), 3.5)) * (0.45 + 0.5 * s);
        vec3 p = (modelMatrix * vec4(aPuff.xyz * out_ * uRadius + vec3(0.0, uRise * uRadius * u * (0.5 + s), 0.0), 1.0)).xyz;
        float a = s * 6.28 + u * (s - 0.5) * 2.5, z = uRadius * mix(0.45, 1.15, sqrt(u)) * (0.7 + 0.5 * fract(s * 7.3));
        vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * z;
        vW = p + vec3(0.0, position.y * z, 0.0); gl_Position = projectionMatrix * mv; }`,
    frag: `uniform vec3 uSmoke; varying vec2 vUv2; varying float vU, vS, vTop;
      void main() { vec2 q = vUv2 * 2.0 - 1.0; float d = length(q);
        float n = fbm(q * 1.4 + vec2(vS * 40.0, vS * 17.0 - uTime * 0.9)), m = fbm(q * 2.8 + vec2(vS * 9.0, uTime * 0.7));
        float body = 1.0 - smoothstep(0.3, 0.92, d + (n - 0.5) * 0.95);
        float heat = clamp(1.08 - vU * 2.1 + (m - 0.5) * 1.1 - d * 0.3, 0.0, 1.0);
        vec3 col = mix(uSmoke * (0.75 + 0.6 * (n - 0.3) + 0.25 * vTop), ramp(heat), smoothstep(0.04, 0.26, heat));
        float a = body * smoothstep(0.0, 0.05, vU) * (1.0 - smoothstep(0.45, 1.0, vU)) * mix(0.42, 0.8, heat) * uFade * uOpacity * soft(0.3);
        if (a < 0.004) discard;
        gl_FragColor = vec4(col * a, a * mix(1.0, uCover, heat));
        #include <colorspace_fragment>
      }`,
    place(fx, o, h) { const U = h.mat.uniforms; U.uRadius.value = opt(o.radius, h.def.radius ?? 1.5) * (o.radius ? opt(h.def.fit, 1) : 1); U.uRise.value = opt(h.def.rise, 0.5); U.uSmoke.value.set(h.def.smoke || '#222222'); },
  },
  // lightning between two points; the shape jumps `rate` times a second
  bolt: {
    geo: () => {
      const g = new THREE.InstancedBufferGeometry().copy(gridGeo(BOLT, 2, (p, k, u, v) => { p[k] = u; p[k + 1] = v * 2 - 1; p[k + 2] = 0; }));
      g.setAttribute('aStrand', new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 2, 3]), 1));
      g.instanceCount = 3;
      return g;
    },
    uniforms: { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(0, 1, 0) }, uWidth: { value: 0.05 }, uRough: { value: 0.3 }, uRate: { value: 18 }, uArch: { value: 0 } },
    vert: `uniform vec3 uA, uB; uniform float uWidth, uRough, uRate, uArch, uTime, uSeed; attribute float aStrand; varying vec2 vC; varying float vS;
      float h1(float n) { return fract(sin(n * 127.1) * 43758.5453) * 2.0 - 1.0; }
      vec3 at(float u) { float k = floor(uTime * uRate + aStrand * 0.37) + uSeed * 31.0 + aStrand * 17.0, i = u * 7.0, a = floor(i), f = fract(i);
        vec3 r0 = vec3(h1(a + k), h1(a + k + 40.0), h1(a + k + 80.0)), r1 = vec3(h1(a + 1.0 + k), h1(a + 41.0 + k), h1(a + 81.0 + k));
        float j = u * 23.0, b = floor(j); vec3 s0 = vec3(h1(b + k * 3.0), h1(b + k * 3.0 + 9.0), h1(b + k * 3.0 + 19.0));
        float len = distance(uA, uB);
        return mix(uA, uB, u) + (mix(r0, r1, f) + s0 * 0.22) * uRough * len * sin(u * 3.14159) * (0.6 + 0.5 * aStrand) + vec3(0.0, uArch * len * sin(u * 3.14159), 0.0); }
      void main() { vec3 p = at(position.x), q = at(min(1.0, position.x + 0.03)), o = at(max(0.0, position.x - 0.03));
        vec3 t = normalize(q - o + 1e-5), s = normalize(cross(t, cameraPosition - p) + 1e-5);
        vC = position.xy; vS = aStrand;
        vec4 wp = vec4(p + s * position.y * uWidth * (aStrand < 0.5 ? 1.0 : 0.55) * (1.0 - 0.6 * position.x), 1.0); ${VERT_END.replace('vW', 'vWp')} vW2 = wp.xyz; }`,
    frag: `varying vec2 vC; varying float vS;
      void main() { float d = abs(vC.y), core = 1.0 - smoothstep(0.05, 0.2, d), halo = pow(max(0.0001, 1.0 - d), 2.2);
        put(ramp(clamp(halo * 0.55 + core * 0.8, 0.0, 1.0)), (halo * 0.7 + core) * env() * (vS < 0.5 ? 1.0 : 0.65));
        #include <colorspace_fragment>
      }`,
    place(fx, o, h) {
      const U = h.mat.uniforms; h.mesh.position.set(0, 0, 0); h.world = true;
      U.uA.value.copy(o.pos); if (o.to) U.uB.value.copy(o.to);
      U.uWidth.value = opt(h.def.width, 0.08); U.uRough.value = opt(h.def.rough, 0.12); U.uRate.value = opt(h.def.rate, 18); U.uArch.value = opt(h.def.arch, 0);
    },
  },
  // ribbons of energy winding up around a body
  aura: {
    geo: () => {
      const g = new THREE.InstancedBufferGeometry().copy(gridGeo(40, 3, (p, k, u, v) => { p[k] = u; p[k + 1] = v * 2 - 1; p[k + 2] = 0; }));
      g.setAttribute('aStrand', new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 2, 3, 4]), 1));
      g.instanceCount = 5;
      return g;
    },
    uniforms: { uRadius: { value: 0.7 }, uHeight: { value: 1.8 }, uWidth: { value: 0.09 }, uTurns: { value: 1.2 }, uSpeed: { value: 1.6 } },
    vert: `uniform float uRadius, uHeight, uWidth, uTurns, uSpeed, uTime, uSeed; attribute float aStrand; varying vec2 vC; varying float vRun;
      void main() { float s = aStrand / 5.0, run = fract(uTime * uSpeed * (0.8 + 0.3 * s) + s * 1.7 + uSeed), u = run * 1.5 - 0.5 + position.x * 0.5;
        float a = (u * uTurns + s) * 6.2831853 + uTime * uSpeed * 2.0, r = uRadius * (1.0 + 0.25 * sin(s * 9.0)) * (1.15 - 0.45 * clamp(u, 0.0, 1.0));
        vRun = clamp(u, 0.0, 1.0); vC = position.xy;
        float w = uWidth * sin(position.x * 3.14159);
        vec4 wp = modelMatrix * vec4(sin(a) * r, u * uHeight + position.y * w, cos(a) * r, 1.0); ${VERT_END.replace('vW', 'vWp')} vW2 = wp.xyz; }`,
    frag: `varying vec2 vC; varying float vRun;
      void main() { float d = abs(vC.y), l = sin(vC.x * PI);
        float core = 1.0 - smoothstep(0.1, 0.45, d), halo = 1.0 - d;
        put(ramp(clamp(core * 0.8 + halo * 0.4 * vC.x, 0.0, 1.0)), (core + halo * 0.5) * l * smoothstep(0.0, 0.15, vRun) * (1.0 - smoothstep(0.7, 1.0, vRun)) * env());
        #include <colorspace_fragment>
      }`,
    place(fx, o, h) { const U = h.mat.uniforms; for (const [k, d] of [['Radius', 0.7], ['Height', 1.8], ['Width', 0.09], ['Turns', 1.2], ['Speed', 1.6]]) U[`u${k}`].value = opt(o[k.toLowerCase()], h.def[k.toLowerCase()] ?? d); },
  },
  // ribbon left by something that flies
  /** Glow over a line: o.line(a, b) writes its ends every frame (guard and tip of the blade). */
  blade: {
    geo: () => gridGeo(12, 2, (p, k, u, v) => { p[k] = u; p[k + 1] = v * 2 - 1; p[k + 2] = 0; }),
    uniforms: { uWidth: { value: 0.3 }, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() } },
    vert: `uniform float uWidth; uniform vec3 uA, uB; varying vec2 vC;
      void main() { vC = position.xy; vec3 d = uB - uA, p = uA + d * (position.x * 1.3 - 0.12), s = normalize(cross(d, cameraPosition - p) + 1e-5);
        vec4 wp = vec4(p + s * position.y * uWidth, 1.0); ${VERT_END} }`,
    frag: `varying vec2 vC;
      void main() { float d = abs(vC.y), along = smoothstep(0.0, 0.18, vC.x) * (1.0 - smoothstep(0.72, 1.0, vC.x));
        float n = fbm(vec2(vC.x * 5.0 - uTime * 3.5, vC.y * 2.0 + uSeed)), beat = 0.85 + 0.15 * sin(uTime * 22.0);
        float core = exp(-d * d * 60.0), halo = pow(max(0.0, 1.0 - d), 2.2) * (0.35 + 0.9 * n);
        put(ramp(clamp(core + halo * 0.6, 0.0, 1.0)), (core + halo) * along * beat * smoothstep(0.0, 0.35, uAge) * uFade);
        #include <colorspace_fragment>
      }`,
    place(fx, o, h) { h.world = true; h.mesh.position.set(0, 0, 0); h.end = (h.end || new THREE.Vector3()).copy(h.pos); h.mat.uniforms.uWidth.value = opt(h.def.width, 0.3); },
    move(h) { h.o.line?.(h.pos, h.end); h.mat.uniforms.uA.value.copy(h.pos); h.mat.uniforms.uB.value.copy(h.end); },
  },
  tail: {
    geo: () => {
      const g = gridGeo(TAIL, 2, () => {});
      g.setAttribute('aPrev', new THREE.BufferAttribute(new Float32Array(TAIL * 6), 3));
      return g;
    },
    uniforms: { uWidth: { value: 0.1 } },
    vert: `uniform float uWidth; attribute vec3 aPrev; varying vec2 vC;
      void main() { vC = uv; vec3 t = normalize(position - aPrev + 1e-5), s = normalize(cross(t, cameraPosition - position) + 1e-5);
        vec4 wp = vec4(position + s * (uv.y * 2.0 - 1.0) * uWidth * (1.0 - uv.x), 1.0); ${VERT_END} }`,
    frag: `varying vec2 vC;
      void main() { float d = abs(vC.y * 2.0 - 1.0), k = 1.0 - vC.x;
        float n = fbm(vec2(vC.x * 5.0 - uTime * 6.0, vC.y * 2.0 + uSeed));
        float core = 1.0 - smoothstep(0.1, 0.5, d);
        put(ramp(clamp(core * k + (n - 0.35) * k, 0.0, 1.0)), (core * 0.8 + (1.0 - d) * n) * k * uFade * smoothstep(0.0, 0.05, uAge));
        #include <colorspace_fragment>
      }`,
    place(fx, o, h) {
      h.world = true; h.mesh.position.set(0, 0, 0); h.mat.uniforms.uWidth.value = opt(o.width, h.def.width ?? 0.1);
      const P = h.mesh.geometry.attributes.position.array; for (let i = 0; i < P.length; i += 3) { P[i] = o.pos.x; P[i + 1] = o.pos.y; P[i + 2] = o.pos.z; }
    },
    move(h) {
      const G = h.mesh.geometry, P = G.attributes.position.array, Q = G.attributes.aPrev.array;
      P.copyWithin(6, 0, P.length - 6);
      for (let j = 0; j < 2; j++) { P[j * 3] = h.pos.x; P[j * 3 + 1] = h.pos.y; P[j * 3 + 2] = h.pos.z; }
      for (let i = 0; i < TAIL; i++) { const n = Math.min(TAIL - 1, i + 1); for (let j = 0; j < 2; j++) for (let k = 0; k < 3; k++) Q[(i * 2 + j) * 3 + k] = P[(n * 2 + j) * 3 + k]; }
      G.attributes.position.needsUpdate = G.attributes.aPrev.needsUpdate = true;
    },
  },
  // stream of flame cards; each card is simulated in the vertex shader from where and when it was born
  breath: {
    geo: () => {
      const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
      g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
      for (const [n, s] of [['aBorn', 4], ['aVel', 4]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(CARDS * s).fill(-99), s).setUsage(THREE.DynamicDrawUsage));
      g.instanceCount = CARDS;
      return g;
    },
    uniforms: { uCard: { value: 0.8 }, uSize: { value: new THREE.Vector2(0.3, 2.2) }, uSmoke: { value: new THREE.Color('#222222') }, uLiftV: { value: 1 }, uDragV: { value: 1.2 } },
    vert: `attribute vec4 aBorn, aVel; uniform float uFloor, uCard, uTime, uLiftV, uDragV; uniform vec2 uSize; varying vec2 vUv2; varying float vU, vS;
      void main() { float age = uTime - aBorn.w, u = age / uCard; vU = u; vS = aVel.w; vUv2 = uv;
        if (u < 0.0 || u > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vW = vec3(0.0); return; }
        vec3 p = aBorn.xyz + aVel.xyz * (1.0 - exp(-uDragV * age)) / uDragV + vec3(0.0, uLiftV * age * age, 0.0);
        float a = aVel.w * 6.28 + age * (aVel.w - 0.5) * 4.0, s = mix(uSize.x, uSize.y, sqrt(u)) * (0.75 + 0.5 * fract(aVel.w * 7.3));
        p.y = max(p.y, uFloor + s * (0.18 + 0.25 * aVel.w)); // rolls along the ground it meets
        vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * s;
        vW = p + vec3(0.0, position.y * s, 0.0); gl_Position = projectionMatrix * mv; }`,
    frag: `uniform vec3 uSmoke; varying vec2 vUv2; varying float vU, vS;
      void main() { vec2 q = vUv2 * 2.0 - 1.0; float d = length(q);
        float n = fbm(q * 1.5 + vec2(vS * 40.0, vS * 17.0 - uTime * 1.8)), m = fbm(q * 3.0 + vec2(vS * 9.0, uTime * 1.2));
        float body = 1.0 - smoothstep(0.35, 0.95, d + (n - 0.5) * 0.9);
        float heat = clamp(1.15 - vU * 1.35 + (m - 0.5) * 1.2 - d * 0.35, 0.0, 1.0);
        vec3 col = mix(uSmoke, ramp(heat), smoothstep(0.05, 0.3, heat));
        float a = body * smoothstep(0.0, 0.08, vU) * (1.0 - smoothstep(0.55, 1.0, vU)) * mix(0.45, 0.85, heat) * uOpacity * soft(0.35);
        if (a < 0.004) discard;
        gl_FragColor = vec4(col * a, a * mix(1.0, uCover, heat));
        #include <colorspace_fragment>
      }`,
    place(fx, o, h) {
      const U = h.mat.uniforms, D = h.def; h.world = true; h.mesh.position.set(0, 0, 0); h.next = 0; h.acc = 0;
      U.uCard.value = opt(D.card, 0.8); U.uSize.value.fromArray(D.size || [0.3, 2.2]); U.uSmoke.value.set(D.smoke || '#222222'); U.uLiftV.value = opt(D.rise, 0.8); U.uDragV.value = opt(D.drag, 1.2);
      h.mesh.geometry.attributes.aBorn.array.fill(-99); h.mesh.geometry.attributes.aBorn.needsUpdate = true;
    },
    move(h, dt, time) {
      if (h.fading) return;
      const D = h.def, B = h.mesh.geometry.attributes.aBorn, V = h.mesh.geometry.attributes.aVel, sp = opt(D.speed, 16), k = Math.tan((opt(D.spread, 14) * Math.PI) / 180);
      h.acc += opt(D.rate, 140) * dt;
      for (; h.acc >= 1; h.acc--) {
        const i = h.next, r = Math.random; h.next = (i + 1) % CARDS;
        _w.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(2 * k).add(h.dir).multiplyScalar(sp * (0.75 + 0.5 * r()));
        B.setXYZW(i, h.pos.x, h.pos.y, h.pos.z, time - dt * r()); V.setXYZW(i, _w.x, _w.y, _w.z, r());
      }
      B.needsUpdate = V.needsUpdate = true;
    },
  },
};
for (const k of Object.keys(GROUND)) TYPES[k] = ground(k);
const _tilt = new THREE.Quaternion();

export class CombatFx {
  /** height(x, z): terrain; floor(x, z, y): highest floor under a point, structures included. */
  constructor(presets, scene, height, floor = height) {
    this.presets = presets || {};
    this.scene = scene;
    this.height = height; this.floor = floor;
    this.time = 0;
    this.glare = 1; // strength of the flash lights (option "menos clarões")
    this.group = new THREE.Group(); this.group.name = 'combat-fx';
    scene.add(this.group);
    this.pools = {}; this.live = []; this.geos = {};
    this.lights = Array.from({ length: LIGHTS }, () => { // always in the scene: a changing number of lights would recompile every material
      const l = new THREE.PointLight('#ffffff', 0, 10, 2); l.userData = { t: 1, life: 1, power: 0 }; this.group.add(l); return l;
    });
    this.heat = []; // sources of hot air for the post pass: {pos, radius, k}
  }

  make(type) {
    const T = TYPES[type], shared = { uTime: { value: 0 }, uAge: { value: 0 }, uLife: { value: 1 }, uSeed: { value: 0 }, uFill: { value: -1 }, uOpacity: { value: 1 }, uCover: { value: 0 }, uFloor: { value: -1e4 }, uFade: { value: 1 }, uGlow: { value: 1 } };
    for (let i = 0; i < 4; i++) shared[`uC${i}`] = { value: new THREE.Color('#888888') };
    const uniforms = { ...shared, ...THREE.UniformsUtils.clone(T.uniforms || {}) };
    const fix = (s) => s.replaceAll('vWp = wp.xyz;', '').replaceAll('vW2', 'vW');
    const mat = new THREE.ShaderMaterial({
      uniforms, vertexShader: `varying vec3 vW; ${fix(T.vert)}`, fragmentShader: `${HEAD}${T.frag}`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const own = GROUND[type] || type === 'tail' || type === 'breath';
    const mesh = new THREE.Mesh(own ? T.geo() : (this.geos[type] ||= T.geo()), mat);
    mesh.frustumCulled = false; mesh.visible = false;
    mesh.renderOrder = GROUND[type] ? 3 : 7;
    this.group.add(mesh);
    return { mesh, mat, type, pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1), busy: false, id: 0 };
  }

  /**
   * Starts an effect. o: { pos, yaw, dir, to, radius, angle, length, width, life, scale, fill, hold }
   * hold = stays until stop(). Returns the handle: pos and dir may be moved, fill set (telegraphs), then stop().
   */
  play(name, o = {}) {
    const def = this.presets[name];
    if (!def) return null;
    if (def.type === 'light') { this.flash(o.pos, def, o.scale); return null; }
    if (!TYPES[def.type]) return null;
    const pool = (this.pools[def.type] ||= []);
    let h = pool.find((x) => !x.busy);
    if (!h) {
      if (pool.length < POOL) pool.push((h = this.make(def.type)));
      else { const old = (q) => q.age + (q.hold && !q.fading ? 0 : 1e4); h = pool.reduce((a, b) => (old(a) > old(b) ? a : b)); this.live.splice(this.live.indexOf(h), 1); } // the oldest gives way, held ones last
    }
    Object.assign(h, { busy: true, def, age: 0, life: opt(o.life, opt(def.life, 0.5)), hold: !!o.hold, fading: 0, world: false, vel: null, id: h.id + 1, turn: 0, heat: null });
    if (o.scale && o.scale !== 1 && o.radius === undefined && def.radius) o.radius = def.radius * o.scale;
    h.pos.copy(o.pos); h.pos.y += opt(def.lift, 0);
    if (o.dir) h.dir.copy(o.dir).normalize(); else h.dir.set(Math.sin(o.yaw || 0), 0, Math.cos(o.yaw || 0));
    const U = h.mat.uniforms, C = def.colors || [];
    for (let i = 0; i < 4; i++) U[`uC${i}`].value.set(C[i] || C.at(-1) || '#888888');
    U.uGlow.value = opt(def.glow, 1); U.uOpacity.value = opt(def.opacity, 1); U.uCover.value = opt(def.cover, 0.25); U.uSeed.value = Math.random() * 40;
    U.uLife.value = h.hold ? 1e3 : h.life; U.uAge.value = 0; U.uFade.value = 1; U.uFill.value = opt(o.fill, -1); U.uTime.value = this.time;
    h.mesh.position.copy(h.pos); h.mesh.quaternion.identity();
    const floor = opt(o.floor, this.floor(h.pos.x, h.pos.z, h.pos.y));
    U.uFloor.value = floor;
    h.flat = floor - this.height(h.pos.x, h.pos.z) > 0.15; // on a deck or a floor slab
    if (GROUND[def.type]) h.pos.y = floor;
    h.fx = this;
    if (def.speed && def.type !== 'breath' && !o.still) h.vel = h.vel0 = (h.vel0 || new THREE.Vector3()).copy(h.dir).multiplyScalar(def.speed);
    h.o = { ...o, pos: h.pos };
    h.track = o.track || null; // live position to stay on (held effects), read when the frame is drawn
    TYPES[def.type].place?.(this, h.o, h);
    h.mesh.visible = true;
    if (def.heat) h.heat = { pos: h.pos, radius: def.heat.radius * (o.scale || 1), k: def.heat.strength };
    this.live.push(h);
    return h;
  }

  /** Turns a ground mark that is still aiming. */
  aim(h, yaw) { if (h?.busy && Math.abs(h.o.yaw - yaw) > 0.015) { h.o.yaw = yaw; h.turn = 1; } }

  /** Lets a held effect go: it fades in `t` seconds. Pass the id when the handle may have been reused. */
  stop(h, t = 0.15) { if (h?.busy && !h.fading) { h.fading = Math.max(0.01, t); h.fadeT = t; } }

  flash(pos, def, scale = 1) {
    const l = this.lights.reduce((a, b) => (a.userData.t / a.userData.life > b.userData.t / b.userData.life ? a : b));
    l.color.set(def.color || '#ffffff'); l.distance = opt(def.distance, 12); l.position.copy(pos); l.position.y += opt(def.lift, 1);
    l.userData.t = 0; l.userData.life = opt(def.life, 0.3); l.userData.power = opt(def.intensity, 20) * scale * this.glare;
  }

  /** dt: seconds of the world; own: seconds of the hero, for the effects of her own blade (`clock: "hero"`), which do not hang in slow time. */
  update(dt, own = dt) {
    this.time += dt;
    this.heat.length = 0;
    for (const l of this.lights) { const d = l.userData; d.t += dt; const k = Math.max(0, 1 - d.t / d.life); l.intensity = d.power * k * k; }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const h = this.live[i], U = h.mat.uniforms, step = h.def.clock === 'hero' ? own : dt;
      h.age += step;
      if (h.fading) { h.fadeT -= step; U.uFade.value = Math.max(0, h.fadeT / h.fading); }
      const breath = h.def.type === 'breath' ? opt(h.def.card, 0.8) : 0;
      if ((!h.hold && h.age >= h.life) || (h.fading && h.fadeT <= -breath)) { h.busy = false; h.mesh.visible = false; this.live.splice(i, 1); continue; }
      if (h.vel) h.pos.addScaledVector(h.vel, step);
      if (h.track && !h.world && !h.fading) { h.pos.copy(h.track); h.pos.y += opt(h.def.lift, 0); }
      U.uTime.value = this.time; U.uAge.value = h.age;
      if (!h.world) h.mesh.position.copy(h.pos);
      TYPES[h.def.type].move?.(h, step, this.time);
      if (h.heat && h.heat.k) this.heat.push(h.heat);
    }
  }

  /** Builds one instance of every type used by the presets, so the first explosion does not stall on a compile. */
  warm(renderer, camera) {
    for (const t of new Set(Object.values(this.presets).map((d) => d.type))) if (TYPES[t] && !this.pools[t]) { this.pools[t] = [this.make(t)]; this.pools[t][0].mesh.visible = true; }
    renderer.compile(this.scene, camera);
    for (const p of Object.values(this.pools)) for (const h of p) if (!h.busy) h.mesh.visible = false;
  }

  clear() { for (const h of this.live) { h.busy = false; h.mesh.visible = false; } this.live.length = 0; }
}
