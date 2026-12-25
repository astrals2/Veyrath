/**
 * Scenery the story moves: clues, signs, gates, the missing deck of a bridge. Data: design/world/cenario.json (SCHEMA §41).
 * A piece is a node of a .glb, or a node of a structure that is already in the world (`estrutura`). It appears, opens, turns and
 * becomes solid according to conditions (`quando`), looked at only when the story, the hour or the weather change.
 */
import * as THREE from 'three';
import { opt, deg } from '../design/loader.js';
import { loadModel } from '../design/assets.js';
import { toToon } from './locations.js';
import { globalUniforms } from '../render/materials.js';
import { makeFrame } from './frame.js';
import { pintar } from './pintura.js';

const APPEAR = 0.9; // s
const GEM = new THREE.OctahedronGeometry(0.11).scale(1, 1.6, 1);
const ease = (t) => t * t * (3 - 2 * t);

export class Cenario {
  constructor(cfg, { locations, collision, terrain, fonte }) {
    this.cfg = cfg || {};
    Object.assign(this, { locations, collision, terrain, fonte });
    this.group = new THREE.Group();
    this.group.name = 'cenario';
    this.list = [];
    this.mats = new Map();
    this.vale = () => true;       // set by the game: condition -> boolean
    this.nome = (id) => '';       // set by the game: written name of a place
    this.tick = [];               // pieces with something moving
    for (const p of this.cfg.pecas || []) if (p.estrutura && p.no) locations.loose.add(`COL_${p.no}`);
  }

  /** Areas the vegetation must leave alone. */
  livre(x, z) { for (const a of this.areas) if ((x - a.x) ** 2 + (z - a.z) ** 2 < a.r2) return true; return false; }

  async build() {
    this.areas = [];
    const solids = [];
    for (const p of this.cfg.pecas || []) {
      const L = this.locations.list.find((l) => l.id === p.local);
      if (!L) { console.error(`[design] cenario ${p.id}: local "${p.local}" não existe`); continue; }
      const it = { p, L, on: undefined, k: 0, root: null, anchor: null, lights: [], vfx: [], letters: null, solid: null };
      const frame = makeFrame(L.position, L.rotation), base = this.locations.base(L);
      if (p.ancora) it.pos = this.locations.anchors.find((a) => a.loc === L && a.a.id === p.ancora)?.pos.clone();
      if (!it.pos) {
        const [x, z] = frame.point(p.posicao?.[0] || 0, p.posicao?.[1] || 0);
        it.pos = new THREE.Vector3(x, p.y !== undefined ? base + p.y : this.locations.ground(x, z), z);
      }
      it.yaw = frame.yaw + deg(opt(p.rotacao, 0));
      if (p.limpar) { const [x, z] = p.centro ? frame.point(...p.centro) : [it.pos.x, it.pos.z]; this.areas.push({ x, z, r2: p.limpar ** 2 }); this.terrain.clearDisc(x, z, p.limpar); }
      try { await this.body(it, frame, solids); } catch (e) { console.error(`[design] cenario ${p.id}: ${e.message}`); continue; }
      this.extras(it);
      this.list.push(it);
    }
    this.mecanismos();
    if (solids.length) {
      const handles = this.collision.addSwitchable(solids.map((s) => s.tris));
      solids.forEach((s, i) => { s.it.solid = handles[i]; });
    }
  }

  async body(it, frame, solids) {
    const p = it.p;
    if (p.estrutura) {
      const st = this.locations.structures.find((s) => s.st.model === p.estrutura);
      it.root = st?.root.getObjectByName(p.no);
      if (!it.root) throw new Error(`nó "${p.no}" não existe em ${p.estrutura}`);
      it.structure = true;
      it.rest = it.root.position.clone();
      const col = st.root.getObjectByName(`COL_${p.no}`);
      if (col) solids.push({ it, tris: this.triangles(col, col.matrixWorld) });
      return;
    }
    if (!p.no) return; // only an anchor, a light or an effect
    const gltf = await loadModel(p.modelo || this.cfg.modelo), src = gltf?.scene.getObjectByName(p.no);
    if (!src) throw new Error(`nó "${p.no}" não existe`);
    const root = (it.root = new THREE.Group());
    root.position.copy(it.pos); root.rotation.set(deg(opt(p.inclinacao, 0)), it.yaw, 0, 'YXZ'); root.scale.setScalar(opt(p.escala, 1));
    const meshes = [];
    src.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const spots = p.copias ? this.spots(p.copias, frame, it) : null;
    for (const m of meshes) {
      let mesh;
      if (spots) {
        mesh = new THREE.InstancedMesh(m.geometry, this.material(m.material, p), spots.length);
        spots.forEach((M, i) => mesh.setMatrixAt(i, M));
        mesh.computeBoundingSphere();
      } else mesh = new THREE.Mesh(m.geometry, this.material(m.material, p));
      mesh.castShadow = mesh.receiveShadow = true;
      root.add(mesh);
    }
    if (spots) { root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.setScalar(1); }
    this.group.add(root);
    root.updateMatrixWorld(true);
    const col = gltf.scene.getObjectByName(`COL_${p.no}`);
    if (col && p.colisao !== false && !spots) solids.push({ it, tris: this.triangles(col, root.matrixWorld) });
  }

  /** One material per source material and light colour, shared by every piece. */
  material(m, p) {
    const lit = m.name === 'Luz', color = lit && p.luz?.cor, key = `${m.uuid}|${color || ''}`;
    if (!this.mats.has(key)) {
      const t = lit ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }) : toToon(m);
      if (!lit) t.vertexColors = true;
      if (color) t.color.set(color);
      this.mats.set(key, t);
    }
    return this.mats.get(key);
  }

  /** Matrices of the copies: explicit points [x, z, turn, scale] or lines followed every `passo` metres. */
  spots(c, frame, it) {
    const out = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3();
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, [a, b] = c.escala || [1, 1];
    const put = (x, z, r, k, y) => { const [wx, wz] = frame.point(x, z); out.push(new THREE.Matrix4().compose(new THREE.Vector3(wx, y ?? this.locations.ground(wx, wz), wz), q.setFromAxisAngle(up, r), s.setScalar(k))); };
    for (const [x, z, r = 0, k = 1] of c.pontos || []) put(x, z, deg(r), k, it.p.y !== undefined ? it.pos.y : undefined);
    for (const line of c.linhas || []) for (let i = 1; i < line.length; i++) {
      const [x0, z0] = line[i - 1], [x1, z1] = line[i], len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / opt(c.passo, 1)));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) put(x0 + (x1 - x0) * k / n + (rnd() - 0.5) * 0.12, z0 + (z1 - z0) * k / n + (rnd() - 0.5) * 0.12, rnd() * 6.28, a + (b - a) * rnd());
    }
    return out;
  }

  triangles(o, M) {
    const out = [], v = new THREE.Vector3();
    o.traverse((m) => {
      if (!m.isMesh) return;
      const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count;
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(M); out.push(v.x, v.y, v.z); }
    });
    return out;
  }

  /** Sign, painting, light, effect and interaction of a piece. */
  extras(it) {
    const { p, L } = it, up = (y) => new THREE.Vector3(it.pos.x, it.pos.y + y, it.pos.z);
    if (p.letreiro || p.desenho) {
      const D = p.letreiro || p.desenho, cv = document.createElement('canvas');
      cv.width = 512; cv.height = Math.round((512 * D.altura) / D.largura);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(D.largura, D.altura), new THREE.MeshToonMaterial({ map: tex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.position.set(opt(D.x, 0), D.y, D.z); m.rotation.set(deg(opt(D.inclina, 0)), deg(opt(D.vira, 0)), 0, 'YXZ');
      m.receiveShadow = true;
      if (!it.root) { it.root = new THREE.Group(); it.root.position.copy(it.pos); it.root.rotation.y = it.yaw; this.group.add(it.root); }
      it.root.add(m);
      if (D.verso !== undefined) { const b = m.clone(); b.position.z = D.verso; b.rotation.y += Math.PI; it.root.add(b); } // cloth: painted on both sides
      it.letters = { D, cv, tex, last: null };
    }
    if (p.luz) { const l = { pos: up(opt(p.luz.y, 1)), color: new THREE.Color(p.luz.cor || '#ffffff'), intensity: opt(p.luz.intensidade, 2), distance: opt(p.luz.distancia, 8), quando: p.luz.quando }; it.lights.push(l); if (l.intensity > 0) this.locations.lights.push(l); }
    for (const e of [p.vfx].flat().filter(Boolean)) { const v = { preset: e.preset, pos: up(opt(e.y, 0)), rate: opt(e.rate, 1), state: {}, quando: e.quando }; it.vfx.push(v); this.locations.vfx.push(v); }
    if (p.acao) {
      const a = p.acao, off = a.frente ? a.frente : 0;
      const pos = new THREE.Vector3(it.pos.x + Math.sin(it.yaw) * off, a.y !== undefined ? this.locations.base(L) + a.y : it.pos.y, it.pos.z + Math.cos(it.yaw) * off);
      it.anchor = { loc: L, a: { id: a.id, radius: a.raio }, pos, kind: a.tipo || 'pista', label: a.texto, radius: opt(a.raio, 1.8), yaw: it.yaw, acao: a };
      this.locations.anchors.push(it.anchor);
    }
    if (p.gira) this.tick.push(it);
    if (p.facho) this.beam(it, p.facho);
    if (p.corrente) this.draft(it, p.corrente);
  }

  /** Light of the tower: two opposite cones that sweep the night. */
  beam(it, F) {
    const len = opt(F.alcance, 90), geo = new THREE.CylinderGeometry(opt(F.fim, 5), 0.35, len, 20, 1, true).translate(0, len / 2, 0).rotateX(Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uColor: { value: new THREE.Color(F.cor || '#ffffff') }, uK: { value: opt(F.forca, 0.35) }, uLen: { value: len } },
      vertexShader: 'varying float vZ; varying vec3 vN, vV; uniform float uLen; void main(){ vZ = position.z / uLen; vec4 p = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying float vZ; varying vec3 vN, vV; uniform vec3 uColor; uniform float uK; void main(){ float rim = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(uColor * uK * rim * pow(1.0 - vZ, 1.5), 1.0); }',
    });
    const g = new THREE.Group();
    for (const r of [0, Math.PI]) { const m = new THREE.Mesh(geo, mat); m.rotation.set(deg(opt(F.baixa, 4)), r, 0, 'YXZ'); g.add(m); }
    if (F.clarao) { // the lamp dazzles whoever the light turns to
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        uniforms: { uColor: { value: new THREE.Color(F.cor || '#ffffff') }, uSize: { value: F.clarao } },
        vertexShader: 'varying vec2 vP; varying float vK; uniform float uSize; void main(){ vP = position.xy * 2.0; vec3 c = modelMatrix[3].xyz, d = normalize(cameraPosition - c); vec2 a = normalize(modelMatrix[2].xz), b = normalize(d.xz); vK = pow(abs(dot(a, b)), 90.0); vec4 p = viewMatrix * vec4(c + d * 1.5, 1.0); p.xy += position.xy * uSize * (0.3 + 0.7 * vK); gl_Position = projectionMatrix * p; }',
        fragmentShader: 'varying vec2 vP; varying float vK; uniform vec3 uColor; void main(){ float r = length(vP), g = pow(max(0.0, 1.0 - r), 3.0) + 0.5 * pow(max(0.0, 1.0 - abs(vP.x)), 3.0) * exp(-abs(vP.y) * 34.0); gl_FragColor = vec4(uColor * g * (0.35 + 2.4 * vK), 1.0); }',
      }));
      m.frustumCulled = false; g.add(m);
    }
    g.position.copy(it.pos);
    this.group.add(g);
    it.beam = { g, speed: deg(opt(F.velocidade, 14)), quando: F.quando };
    this.tick.push(it);
  }

  /** Rising air for the glider: a column of thin streaks. */
  draft(it, C) {
    const h = C.altura, r = C.raio, geo = new THREE.CylinderGeometry(r * 0.8, r * 0.55, h, 28, 1, true).translate(0, h / 2, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { uColor: { value: new THREE.Color(C.cor || '#ffffff') }, uK: { value: opt(C.forcaVisual, 0.22) }, uTime: globalUniforms.uTime },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec2 vUv; uniform vec3 uColor; uniform float uK, uTime; void main(){ float x = vUv.x * 14.0 + vUv.y * 2.4; float c = floor(x), s = fract(sin(c * 91.7) * 437.5); float line = smoothstep(0.42, 0.5, fract(x)) * smoothstep(0.62, 0.52, fract(x)); float run = fract(vUv.y * 1.6 - uTime * (0.35 + s * 0.4) + s); float a = line * smoothstep(0.0, 0.35, run) * smoothstep(1.0, 0.5, run); a *= smoothstep(0.0, 0.1, vUv.y) * smoothstep(1.0, 0.7, vUv.y); gl_FragColor = vec4(uColor, a * uK); }',
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(it.pos);
    this.group.add(m);
    it.draft = { m, r, h, force: opt(C.forca, 7) };
    this.tick.push(it);
  }

  /** A light over each mechanism of the puzzles: green while the order is right, red for a moment when wrong, gold when solved. */
  mecanismos() {
    this.mec = new Map();
    for (const a of this.locations.anchors) {
      if (a.kind !== 'puzzle') continue;
      const pos = a.pos.clone().setY(a.pos.y + 1.9), l = { pos, color: new THREE.Color('#7dffb0'), intensity: 6, distance: 7, off: true };
      const m = new THREE.Mesh(GEM, new THREE.MeshBasicMaterial({ color: '#7dffb0', toneMapped: false }));
      m.position.copy(pos); m.visible = false;
      this.group.add(m); this.locations.lights.push(l);
      this.mec.set(`${a.loc.id}/${a.a.id}`, { l, m, red: 0 });
    }
  }
  /** acesos: ids lit; cor: '#rrggbb'. */
  acender(loc, acesos, cor) {
    for (const [id, q] of this.mec) if (id.startsWith(`${loc}/`)) { const on = acesos.includes(id.slice(loc.length + 1)); q.l.off = !on; q.m.visible = on; if (on) { q.l.color.set(cor); q.m.material.color.set(cor); } }
  }

  /** Air rising at a point (m/s wanted), 0 outside every column. */
  corrente(pos) {
    for (const it of this.tick) {
      const D = it.draft;
      if (!D || !it.on) continue;
      const y = pos.y - it.pos.y;
      if (y > -2 && y < D.h && (pos.x - it.pos.x) ** 2 + (pos.z - it.pos.z) ** 2 < D.r * D.r) return D.force * Math.min(1, (D.h - y) / 6);
    }
    return 0;
  }

  /** Looks at every condition again. `now`: no animation (loading the save). */
  refresh(now = false) {
    const mudou = [];
    for (const it of this.list) {
      const { p } = it, on = this.vale(p.quando), aberto = p.abre ? this.vale(p.abre.quando) : false;
      if (on !== it.on) { if (it.on !== undefined && !now) mudou.push(it); it.on = on; if (now) it.k = on ? 1 : 0; }
      if (it.solid) this.collision.setSolid(it.solid, on && !aberto);
      it.aberto = aberto;
      if (now && p.abre) it.giro = aberto ? 1 : 0;
      if (it.anchor) it.anchor.off = !on || !this.vale(p.acao.quando);
      for (const l of it.lights) l.off = !on || !this.vale(l.quando);
      for (const v of it.vfx) v.off = !on || !this.vale(v.quando);
      if (it.beam) it.beam.g.visible = on && this.vale(it.beam.quando);
      if (it.draft) it.draft.m.visible = on;
      if (p.gira) it.spin = this.vale(p.gira.quando) ? 1 : 0;
      if (it.letters) this.letter(it);
      if (now) this.pose(it);
    }
    return mudou;
  }

  letter(it) {
    const { D, cv, tex } = it.letters;
    const pick = D.textos ? D.textos.find((t) => this.vale(t.quando)) : D;
    const shown = !D.quando || this.vale(D.quando), text = this.texto(pick?.texto ?? ''), key = `${shown}|${text}|${(pick?.icones || []).join()}`;
    if (key === it.letters.last) return;
    it.letters.last = key;
    pintar(cv, { ...D, ...pick, texto: text, oculto: !shown, fonte: this.fonte });
    tex.needsUpdate = true;
  }
  /** "{moinho}" becomes the name written at that place. */
  texto(s) { return s.replace(/\{(\w+)\}/g, (_, id) => this.nome(id)); }

  pose(it) {
    const r = it.root, k = ease(it.k);
    if (!r) return;
    r.visible = it.k > 0.001;
    if (it.structure) { if (it.p.quando) { r.position.y = it.rest.y - (1 - k) * 5; r.updateMatrixWorld(true); } } else if (!it.p.copias) r.scale.set(1, 1, 1).multiplyScalar(opt(it.p.escala, 1) * Math.max(0.001, k));
    if (it.p.abre) r.rotation.y = it.yaw + deg(it.p.abre.giro) * ease(it.giro);
  }

  update(dt) {
    for (const it of this.list) {
      const goal = it.on ? 1 : 0, open = it.aberto ? 1 : 0;
      if (it.k !== goal || (it.p.abre && it.giro !== open)) {
        it.k = goal > it.k ? Math.min(1, it.k + dt / APPEAR) : Math.max(0, it.k - dt / APPEAR);
        if (it.p.abre) it.giro = open > it.giro ? Math.min(1, it.giro + dt / 2.2) : Math.max(0, it.giro - dt / 2.2);
        this.pose(it);
      }
    }
    for (const it of this.tick) {
      if (it.p.gira) {
        const G = it.p.gira;
        it.speed = (it.speed || 0) + ((it.spin || 0) - (it.speed || 0)) * Math.min(1, dt * 0.5);
        if (it.speed > 0.002) it.root.rotateOnAxis((it.axis ||= new THREE.Vector3(...G.eixo)), deg(G.velocidade) * it.speed * dt);
      }
      if (it.beam?.g.visible) it.beam.g.rotation.y += it.beam.speed * dt;
    }
  }
}
