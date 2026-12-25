import * as THREE from 'three';
import { opt, pick } from '../design/loader.js';
import { CombatFx } from './combatFx.js';

/** Generic sprite shapes the designer can pick by name ("texture" field). */
function spriteTexture(kind) {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.translate(S / 2, S / 2);
  const radial = (r0, stops) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r0);
    stops.forEach(([o, a]) => gr.addColorStop(o, `rgba(255,255,255,${a})`));
    return gr;
  };
  switch (kind) {
    case 'spark':
      g.fillStyle = radial(S / 2, [[0, 1], [0.15, 0.9], [0.4, 0.25], [1, 0]]);
      g.fillRect(-S / 2, -S / 2, S, S);
      break;
    case 'ring':
      g.strokeStyle = 'white'; g.lineWidth = 5; g.shadowColor = 'white'; g.shadowBlur = 8;
      g.beginPath(); g.arc(0, 0, S / 2 - 8, 0, Math.PI * 2); g.stroke();
      break;
    case 'star': {
      g.fillStyle = radial(S / 2, [[0, 1], [0.2, 0.6], [1, 0]]);
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? S * 0.08 : S * 0.48;
        const a = (i / 8) * Math.PI * 2;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath(); g.fill();
      break;
    }
    case 'leaf':
      g.fillStyle = 'white';
      g.beginPath(); g.ellipse(0, 0, S * 0.18, S * 0.42, 0.3, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-S * 0.1, S * 0.35); g.lineTo(S * 0.1, -S * 0.35); g.stroke();
      break;
    case 'drop': // round bead with a bright core and a crisp edge (stretch turns it into a streak)
      g.fillStyle = radial(S * 0.34, [[0, 1], [0.55, 0.85], [0.8, 0.55], [1, 0]]);
      g.fillRect(-S / 2, -S / 2, S, S);
      break;
    case 'grain':
      g.fillStyle = radial(S * 0.3, [[0, 1], [0.75, 1], [1, 0]]);
      g.fillRect(-S / 2, -S / 2, S, S);
      break;
    case 'foam': { // broken spray: separate beads of many sizes with clear gaps, never a solid puff
      let a = 1.7;
      for (let i = 0; i < 22; i++) {
        a += 2.399;
        const q = Math.abs(Math.sin(i * 7.3)), d = Math.sqrt((i + 0.5) / 22) * S * 0.44, r = S * (0.012 + 0.05 * q * q * q);
        g.fillStyle = `rgba(255,255,255,${0.55 + 0.45 * q})`;
        g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, r, 0, Math.PI * 2); g.fill();
      }
      break;
    }
    case 'flame': { // licking tongue: wide at the bottom, torn at the top
      g.fillStyle = radial(S * 0.46, [[0, 1], [0.55, 0.9], [1, 0.15]]);
      g.beginPath(); g.moveTo(0, S * 0.44);
      g.bezierCurveTo(-S * 0.4, S * 0.4, -S * 0.34, 0, -S * 0.12, -S * 0.12);
      g.bezierCurveTo(-S * 0.16, -S * 0.28, -S * 0.04, -S * 0.36, S * 0.04, -S * 0.47);
      g.bezierCurveTo(S * 0.03, -S * 0.3, S * 0.2, -S * 0.22, S * 0.16, -S * 0.06);
      g.bezierCurveTo(S * 0.25, -S * 0.1, S * 0.25, -S * 0.18, S * 0.24, -S * 0.22);
      g.bezierCurveTo(S * 0.44, S * 0.08, S * 0.34, S * 0.4, 0, S * 0.44);
      g.fill();
      break;
    }
    case 'square':
      g.fillStyle = 'white'; g.fillRect(-S * 0.3, -S * 0.3, S * 0.6, S * 0.6);
      break;
    default: // soft
      g.fillStyle = radial(S / 2, [[0, 1], [0.35, 0.65], [1, 0]]);
      g.fillRect(-S / 2, -S / 2, S, S);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _c0 = new THREE.Color(), _c1 = new THREE.Color(), _dir = new THREE.Vector3(), _tmp = new THREE.Vector3(), _side = new THREE.Vector3();

/** One pool of billboard quads per preset. */
class Emitter {
  constructor(name, def, scene, texCache, owner) {
    this.owner = owner; // VFX: ground / water queries for colliding particles
    this.collide = def.collide && def.collide !== 'none' ? def.collide : null;
    this.bounce = opt(def.bounce, 0.3);
    this.name = name;
    this.def = def;
    this.max = Math.min(200, opt(def.maxParticles, 120));
    this.alive = 0;
    const n = this.max;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3);
    this.age = new Float32Array(n); this.life = new Float32Array(n);
    this.floor = new Float32Array(n); // height of the deck it was born over
    this.size0 = new Float32Array(n); this.rot = new Float32Array(n); this.rotV = new Float32Array(n);
    this.colorStart = new THREE.Color(def.colorStart || '#ffffff');
    this.colorEnd = new THREE.Color(def.colorEnd || def.colorStart || '#ffffff');
    const op = def.opacity || [1, 0];
    this.op0 = op[0]; this.op1 = op[1];
    this.sizeEnd = opt(def.sizeEnd, 1);
    this.gravity = opt(def.gravity, 0);
    this.drag = opt(def.drag, 0);
    this.stretch = opt(def.stretch, 0);
    this.rateAcc = 0;
    this.windK = opt(def.wind, 0);
    this.windVec = new THREE.Vector3();

    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.attributes.position = quad.attributes.position;
    geo.attributes.uv = quad.attributes.uv;
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aVel = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aSR = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', this.aPos);
    geo.setAttribute('iVel', this.aVel);
    geo.setAttribute('iCol', this.aCol);
    geo.setAttribute('iSR', this.aSR);
    geo.instanceCount = 0;
    this.geo = geo;
    const tk = def.texture || 'soft';
    if (!texCache[tk]) texCache[tk] = spriteTexture(tk);
    const additive = (def.blending || 'additive') === 'additive';
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texCache[tk] }, uStretch: { value: this.stretch } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iCol; attribute vec2 iSR;
        uniform float uStretch;
        varying vec2 vUv; varying vec4 vCol;
        void main() {
          vUv = uv; vCol = iCol;
          vec4 mv = viewMatrix * vec4(iPos, 1.0);
          vec2 q = position.xy * iSR.x;
          if (uStretch > 0.0) {
            vec3 vv = (viewMatrix * vec4(iVel, 0.0)).xyz;
            float sp = length(vv.xy);
            vec2 d = sp > 1e-4 ? vv.xy / sp : vec2(0.0, 1.0);
            vec2 n = vec2(d.y, -d.x); // keeps the quad front-facing
            q = n * position.x * iSR.x + d * position.y * iSR.x * (1.0 + sp * uStretch);
          } else {
            float c = cos(iSR.y), s = sin(iSR.y);
            q = mat2(c, s, -s, c) * q;
          }
          mv.xy += q;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying vec2 vUv; varying vec4 vCol;
        void main() {
          vec4 t = texture2D(uMap, vUv);
          gl_FragColor = vec4(vCol.rgb * t.rgb, vCol.a * t.a);
          if (gl_FragColor.a < 0.003) discard;
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }

  spawn(origin, dirOverride, count, area) {
    const d = this.def, floor = this.collide && this.owner.floor ? this.owner.floor(origin.x, origin.z, origin.y) : -Infinity;
    for (let k = 0; k < count; k++) {
      if (this.alive >= this.max) return;
      const i = this.alive++;
      this.floor[i] = floor;
      // position
      if (area) {
        _tmp.set((Math.random() - 0.5) * area[0], (Math.random() - 0.5) * area[1], (Math.random() - 0.5) * area[2]);
      } else {
        const r = opt(d.emitRadius, 0.1) * Math.cbrt(Math.random());
        _tmp.randomDirection().multiplyScalar(r);
      }
      this.p[i * 3] = origin.x + _tmp.x; this.p[i * 3 + 1] = origin.y + _tmp.y; this.p[i * 3 + 2] = origin.z + _tmp.z;
      // velocity inside a cone around direction
      _dir.fromArray(dirOverride || d.direction || [0, 1, 0]).normalize();
      const spread = ((opt(d.spread, 30) * Math.PI) / 180) * Math.sqrt(Math.random());
      const ang = Math.random() * Math.PI * 2;
      const ortho = Math.abs(_dir.y) < 0.9 ? _c0.set(0, 1, 0) : _c0.set(1, 0, 0);
      const u = _tmp.set(ortho.r, ortho.g, ortho.b).cross(_dir).normalize();
      const v = _side.crossVectors(_dir, u);
      const sp = pick(d.speed || [0, 0]);
      const cs = Math.cos(spread), sn = Math.sin(spread);
      this.v[i * 3] = (_dir.x * cs + (u.x * Math.cos(ang) + v.x * Math.sin(ang)) * sn) * sp;
      this.v[i * 3 + 1] = (_dir.y * cs + (u.y * Math.cos(ang) + v.y * Math.sin(ang)) * sn) * sp;
      this.v[i * 3 + 2] = (_dir.z * cs + (u.z * Math.cos(ang) + v.z * Math.sin(ang)) * sn) * sp;
      this.age[i] = 0;
      this.life[i] = Math.max(0.01, pick(d.lifetime || [0.5, 1]));
      this.size0[i] = pick(d.size || [0.2, 0.2]);
      this.rot[i] = d.rotation ? (pick(d.rotation) * Math.PI) / 180 : Math.random() * Math.PI * 2;
      this.rotV[i] = pick(d.rotationSpeed || [0, 0]);
    }
  }

  /** Contact with the ground or the water surface. */
  touch(i) {
    const O = this.owner, x = this.p[i * 3], z = this.p[i * 3 + 2], y = this.p[i * 3 + 1];
    if (!O.ground) return;
    const g = Math.max(O.ground(x, z), this.floor[i]), w = O.water ? O.water(x, z) : -Infinity;
    if (w > g && y < w) { // falls into the water: gone, leaving a tiny ring
      this.age[i] = this.life[i];
      O.onDrop?.(x, z, this.size0[i]);
      return;
    }
    if (y > g) return;
    this.p[i * 3 + 1] = g + 0.004;
    if (this.collide === 'die') { this.age[i] = Math.max(this.age[i], this.life[i] * 0.92); this.v.fill(0, i * 3, i * 3 + 3); return; }
    const b = this.collide === 'bounce' ? this.bounce : 0;
    this.v[i * 3 + 1] *= -b;
    this.v[i * 3] *= b ? 0.7 : 0; this.v[i * 3 + 2] *= b ? 0.7 : 0;
    if (b < 0.02 || Math.abs(this.v[i * 3 + 1]) < 0.25) this.v.fill(0, i * 3, i * 3 + 3);
    this.rotV[i] = 0;
  }

  update(dt) {
    const drag = Math.exp(-this.drag * dt);
    let i = 0;
    while (i < this.alive) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        const last = --this.alive;
        if (i !== last) {
          for (let k = 0; k < 3; k++) { this.p[i * 3 + k] = this.p[last * 3 + k]; this.v[i * 3 + k] = this.v[last * 3 + k]; }
          this.age[i] = this.age[last]; this.life[i] = this.life[last]; this.size0[i] = this.size0[last]; this.floor[i] = this.floor[last];
          this.rot[i] = this.rot[last]; this.rotV[i] = this.rotV[last];
        }
        continue;
      }
      this.v[i * 3] = this.v[i * 3] * drag + this.windVec.x * this.windK * dt;
      this.v[i * 3 + 1] = this.v[i * 3 + 1] * drag + this.gravity * dt;
      this.v[i * 3 + 2] = this.v[i * 3 + 2] * drag + this.windVec.z * this.windK * dt;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      this.rot[i] += this.rotV[i] * dt;
      if (this.collide && this.v[i * 3 + 1] < 0) this.touch(i);
      i++;
    }
    const P = this.aPos.array, V = this.aVel.array, C = this.aCol.array, SR = this.aSR.array;
    for (let j = 0; j < this.alive; j++) {
      const t = this.age[j] / this.life[j];
      P[j * 3] = this.p[j * 3]; P[j * 3 + 1] = this.p[j * 3 + 1]; P[j * 3 + 2] = this.p[j * 3 + 2];
      V[j * 3] = this.v[j * 3]; V[j * 3 + 1] = this.v[j * 3 + 1]; V[j * 3 + 2] = this.v[j * 3 + 2];
      _c1.copy(this.colorStart).lerp(this.colorEnd, t);
      const fadeIn = Math.min(1, this.age[j] / 0.06);
      C[j * 4] = _c1.r; C[j * 4 + 1] = _c1.g; C[j * 4 + 2] = _c1.b; C[j * 4 + 3] = (this.op0 + (this.op1 - this.op0) * t) * fadeIn;
      SR[j * 2] = this.size0[j] * (1 + (this.sizeEnd - 1) * t);
      SR[j * 2 + 1] = this.rot[j];
    }
    this.geo.instanceCount = this.alive;
    if (this.alive) {
      this.aPos.needsUpdate = this.aVel.needsUpdate = this.aCol.needsUpdate = this.aSR.needsUpdate = true;
    }
  }
}

export class VFX {
  constructor(cfg, scene, { ground = null, water = null, onDrop = null, floor = null } = {}) {
    this.fx = new CombatFx(cfg?.effects, scene, ground || (() => 0), floor || ground || (() => 0));
    this.ground = ground; this.water = water; this.onDrop = onDrop; this.floor = floor;
    this.cfg = cfg || {};
    this.events = this.cfg.events || {};
    this.emitters = {};
    const tex = {};
    for (const [name, def] of Object.entries(this.cfg.presets || {})) this.emitters[name] = new Emitter(name, def, scene, tex, this);
    this.continuous = []; // { emitter, getPos, active }
    const amb = this.events.ambient;
    this.ambient = (Array.isArray(amb) ? amb : amb ? [amb] : []).map((n) => this.emitters[n]).filter(Boolean);
  }

  /**
   * Fire a burst for a gameplay event: particle presets and mesh effects (vfx.events mixes both).
   * area: { radius, yaw, angle, length, width } sizes the mesh effects like the blow they belong to.
   */
  emit(event, pos, dir, scale = 1, area = null) {
    const names = this.events[event];
    for (const name of Array.isArray(names) ? names : [names]) {
      const e = name && this.emitters[name];
      if (name && !e) this.fx.play(name, { pos, scale, yaw: dir ? Math.atan2(dir[0], dir[2]) : 0, ...area });
      if (e) e.spawn(pos, dir, Math.max(1, Math.round(opt(e.def.count, 10) * scale)), null);
    }
  }

  /** Continuous emission for an event while `active` (rate from preset). */
  stream(event, pos, dt, active, dir) {
    if (!active) return;
    const names = this.events[event];
    for (const name of Array.isArray(names) ? names : [names]) {
      const e = name && this.emitters[name];
      if (!e) continue;
      e.rateAcc += opt(e.def.rate, 20) * dt;
      const n = Math.floor(e.rateAcc);
      if (n > 0) { e.rateAcc -= n; e.spawn(pos, dir, n, null); }
    }
  }

  /** Continuous emission of a preset by name (location effects). state keeps the per-source accumulator. */
  streamPreset(name, pos, dt, rate, state) {
    const e = this.emitters[name];
    if (!e) return;
    state.acc = (state.acc || 0) + opt(e.def.rate, 20) * rate * dt;
    const n = Math.floor(state.acc);
    if (n > 0) { state.acc -= n; e.spawn(pos, null, n, null); }
  }

  /** dt: seconds of the world; own: seconds of the hero's clock (SCHEMA §47), for the effects of her blade. */
  update(dt, playerPos, wind, own = dt) {
    this.fx.update(dt, own);
    for (const e of this.ambient) {
      e.rateAcc += opt(e.def.rate, 5) * dt;
      const n = Math.floor(e.rateAcc);
      if (n > 0) { e.rateAcc -= n; e.spawn(playerPos, null, n, e.def.area || [30, 8, 30]); }
    }
    for (const e of Object.values(this.emitters)) { if (wind) e.windVec.copy(wind); e.update(dt); }
  }
}
