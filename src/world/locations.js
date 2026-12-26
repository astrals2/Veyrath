import * as THREE from 'three';
import { opt, deg } from '../design/loader.js';
import { loadModel, assetUrl } from '../design/assets.js';
import { addWind, createOutlineMaterial } from '../render/materials.js';
import { clamp } from '../util/noise.js';
import { makeFrame } from './frame.js';
import { roofTriangles } from './telhado.js';
import { MeshBVH } from 'three-mesh-bvh';

const _down = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));

const STORE = 'gn.world.v1';
const MAX_LIGHTS = 4;
const VFX_RANGE = 80;
// default prompt text per anchor kind (a designer "label" replaces it); null = not interactive
const PROMPT = { chest: 'Abrir', door: 'Abrir', puzzle: 'Examinar', interact: 'Interagir', npc: 'Conversar', item: 'Pegar' };
// neutral debug colors for ?debug=anchors (not design)
const DEBUG_COLOR = {
  npc: '#3fa7ff', chest: '#ffd400', interact: '#00e0a0', enemy: '#ff4040', boss: '#ff00ff', puzzle: '#a070ff',
  item: '#ffffff', door: '#ff9a3c', viewpoint: '#80ff40', spawn: '#40ffff',
};

const TOON_STEPS = (() => {
  const t = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();

export function toToon(mat) {
  if (mat.userData.toon) return mat;
  const m = new THREE.MeshToonMaterial({
    color: mat.color?.clone() || new THREE.Color(1, 1, 1), map: mat.map || null, normalMap: mat.normalMap || null,
    aoMap: mat.aoMap || null, aoMapIntensity: mat.aoMapIntensity ?? 1,
    alphaMap: mat.alphaMap || null, alphaTest: mat.alphaTest || (mat.transparent && mat.map ? 0.5 : 0),
    side: mat.side, vertexColors: mat.vertexColors, gradientMap: TOON_STEPS,
    emissive: mat.emissive?.clone() || new THREE.Color(0), emissiveMap: mat.emissiveMap || null,
    emissiveIntensity: mat.emissiveIntensity ?? 1,
  });
  if (mat.normalScale) m.normalScale.copy(mat.normalScale);
  m.name = mat.name;
  m.userData.toon = true;
  return m;
}

/**
 * Quest locations from design/world/locations.json: unique structures (with real mesh collision), anchors for
 * future missions, waypoints (teleport), discovery, ambient VFX / lights / sound per location.
 */
export class Locations {
  constructor(design, terrain, collision, { debug = false, envMap = null } = {}) {
    this.envMap = envMap; // sky reflections for shading "original"
    this.design = design;
    this.terrain = terrain;
    this.collision = collision;
    this.debug = debug;
    this.list = (design.locations?.locations || []).filter((L) => L?.id && Array.isArray(L.position));
    this.icons = design.locations?.icons || {};
    this.group = new THREE.Group();
    this.group.name = 'locations';
    this.structures = [];
    this.lights = [];
    this.vfx = [];
    this.anchors = [];
    this.waypoints = [];
    this.focus = null;
    this.current = null;
    this.onDiscover = null;
    this.onInteract = null;
    this.onWaypoint = null;
    try { this.state = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { this.state = {}; }
    this.state.discovered ||= [];
    this.state.waypoints ||= [];
    this.pool = Array.from({ length: MAX_LIGHTS }, () => {
      const l = new THREE.PointLight('#ffffff', 0, 1, 2);
      this.group.add(l);
      return l;
    });
    this.matCache = new Map();
    this.loose = new Set(); // COL_ nodes that belong to pieces the story moves (src/world/cenario.js)
  }

  save() { if (this.fechado) return; try { localStorage.setItem(STORE, JSON.stringify(this.state)); } catch { /* private mode */ } }
  base(L) { return this.terrain.locationBase.get(L.id) ?? this.terrain.heightAt(L.position[0], L.position[1]); }
  isDiscovered(id) { return this.state.discovered.includes(id); }
  /** Topmost surface at (x, z), terrain or structure collision, where things are put down: the roofs of `raiseRoofs` do not count. */
  ground(x, z) {
    let h = this.collision.floorAt(x, z, 1e4);
    for (let i = 0; i < 6 && this.roofs && h > -1e3; i++) {
      _down.origin.set(x, h + 0.05, z);
      if (!this.roofs.raycastFirst(_down, THREE.DoubleSide, 0, 0.1)) break;
      h = this.collision.floorAt(x, z, h - 0.1);
    }
    return Math.max(this.terrain.heightAt(x, z), h);
  }

  async build(onProgress) {
    for (const L of this.list) {
      const frame = makeFrame(L.position, L.rotation);
      const base = this.base(L);
      for (const st of L.structures || []) await this.addStructure(st, frame, base);
      if (L.waypoint?.model) await this.addStructure({ collision: 'mesh', ...L.waypoint }, frame, base);
      onProgress?.(L.id);
    }
    this.collision.build();
    this.settleFloors();
    // everything that snaps to the ground needs the collision world
    for (const L of this.list) {
      const frame = makeFrame(L.position, L.rotation);
      const base = this.base(L);
      const at = (item) => {
        const [x, z] = frame.point(item.position?.[0] || 0, item.position?.[1] || 0);
        return new THREE.Vector3(x, item.y !== undefined ? base + item.y : this.ground(x, z), z);
      };
      for (const a of L.anchors || []) {
        const label = a.label || PROMPT[a.kind] || null;
        this.anchors.push({ loc: L, a, pos: at(a), kind: a.kind, label, radius: opt(a.radius, 1.6), yaw: frame.yaw + deg(opt(a.rotation, 0)) });
      }
      if (L.waypoint) {
        const pos = at(L.waypoint);
        const wp = { loc: L, pos, yaw: frame.yaw + deg(opt(L.waypoint.rotation, 0)), active: this.state.waypoints.includes(L.id) };
        this.waypoints.push(wp);
        if (!L.waypoint.model) this.addDebugWaypoint(pos);
      }
      for (const v of L.vfx || []) this.vfx.push({ preset: v.preset, pos: at({ ...v, y: v.y ?? undefined }), rate: opt(v.rate, 1), state: {} });
      for (const l of (L.lights || []).slice(0, 4)) {
        const p = at(l);
        if (l.y === undefined) p.y += 1;
        this.lights.push({ pos: p, color: new THREE.Color(l.color || '#ffffff'), intensity: opt(l.intensity, 2), distance: opt(l.distance, 8) });
      }
    }
    this.raiseRoofs(); // after the anchors: who stands under an eave was put on the floor
    if (this.debug) this.addDebugMarkers();
  }

  /** Structures with `roofs: true`: the roof that is drawn also holds who lands or climbs there. */
  raiseRoofs() {
    const T = this.terrain, C = this.collision, all = [], p = new THREE.Vector3();
    for (const s of this.structures) {
      if (!s.st.roofs || !s.collide) continue;
      const tris = [], turns = new Set(s.spins.map((q) => q.node));
      s.root.traverse((o) => {
        for (let q = o; q; q = q.parent) if (turns.has(q)) return;
        if (!o.isMesh || !o.visible || o.userData.hull) return;
        const P = o.geometry.attributes.position, I = o.geometry.index, N = I ? I.count : P.count;
        for (let i = 0; i < N; i++) { p.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(o.matrixWorld); tris.push(p.x, p.y, p.z); }
      });
      if (tris.length) for (const q of roofTriangles(new Float32Array(tris), (x, z, y) => C.floorAt(x, z, y), (x, z) => T.heightAt(x, z))) all.push(q);
    }
    if (all.length) this.roofs = new MeshBVH(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(all, 3)));
    C.extend(new Float32Array(all));
    console.log(`[load] telhados: ${all.length / 9} triângulos ganharam colisão`);
  }

  /**
   * Visible structure floors versus terrain: the terrain sinks under them (Terrain.settle), and floors the file
   * left without collision become walkable, so feet always match what is drawn.
   */
  settleFloors() {
    const T = this.terrain, C = this.collision;
    const floors = [], bare = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
    for (const s of this.structures) {
      if (s.st.settle === false) continue;
      s.root.traverse((o) => {
        if (!o.isMesh || !o.visible || o.userData.hull) return;
        const P = o.geometry.attributes.position, I = o.geometry.index, N = I ? I.count : P.count;
        const flip = o.matrixWorld.determinant() < 0 ? -1 : 1;
        for (let i = 0; i + 2 < N; i += 3) {
          const g = (k) => (I ? I.getX(i + k) : i + k);
          a.fromBufferAttribute(P, g(0)).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, g(1)).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, g(2)).applyMatrix4(o.matrixWorld);
          n.subVectors(b, a).cross(e.subVectors(c, a));
          const len = n.length();
          if (len < 0.02 || (n.y * flip) / len < 0.9) continue;
          const mx = (a.x + b.x + c.x) / 3, my = (a.y + b.y + c.y) / 3, mz = (a.z + b.z + c.z) / 3;
          floors.push( // no shortcut by distance: a long deck triangle reaches from the beach to the open sea
            a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
          if (s.collide && my - T.heightAt(mx, mz) < 0.5 && Math.abs(C.floorAt(mx, mz, my + 0.3, 1) - my) > 0.06) bare.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        }
      });
    }
    const moved = T.settle(new Float32Array(floors));
    C.extend(new Float32Array(bare));
    console.log(`[load] pisos: ${moved} vértices do terreno rebaixados, ${bare.length / 9} triângulos de piso ganharam colisão`);
  }

  /** Step sound of the structure under a point ("rock" unless the designer says otherwise). */
  floorType(pos) {
    for (const s of this.structures) if (s.st.floor && s.box.containsPoint(pos)) return s.st.floor;
    return 'rock';
  }

  async addStructure(st, frame, base) {
    let gltf;
    try { gltf = await loadModel(st.model); } catch (e) { console.error(`[design] estrutura ignorada: ${e.message}`); return; }
    if (!gltf) return;
    let scene = gltf.scene;
    if (scene.userData.used) scene = scene.clone(true);
    scene.userData.used = true;
    const root = new THREE.Group();
    root.name = `structure:${st.model}`;
    root.add(scene);
    const [x, z] = frame.point(st.position?.[0] || 0, st.position?.[1] || 0);
    const y = st.y !== undefined ? base + st.y : this.terrain.heightAt(x, z);
    root.position.set(x, y, z);
    root.rotation.y = frame.yaw + deg(opt(st.rotation, 0));
    root.scale.setScalar(opt(st.scale, 1));
    this.group.add(root);
    root.updateMatrixWorld(true);

    const underCol = (o) => { for (let n = o; n && n !== scene.parent; n = n.parent) if (/^COL_/.test(n.name)) return true; return false; };
    let hasCol = false;
    scene.traverse((o) => { if (/^COL_/.test(o.name)) hasCol = true; });
    const collide = opt(st.collision, 'mesh') !== 'none';
    const sway = opt(st.sway, 0);
    const toon = opt(st.shading, 'toon') === 'toon';
    let maxY = 0.01;
    if (sway > 0) { const b = new THREE.Box3().setFromObject(scene); maxY = Math.max(0.01, b.max.y - root.position.y); }
    const outlineMat = st.outline ? createOutlineMaterial({ outlineColor: st.outlineColor, outlineWidth: st.outlineWidth }) : null;
    const meshes = [];
    scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    for (const o of meshes) {
      if (hasCol && underCol(o)) {
        o.visible = false;
        if (collide && !this.loose.has(o.name) && !this.loose.has(o.parent?.name)) this.collision.addMesh(o);
        continue;
      }
      if (collide && !hasCol) this.collision.addMesh(o);
      o.castShadow = opt(st.castShadow, true);
      o.receiveShadow = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const conv = mats.map((m) => {
        const key = `${m.uuid}|${toon}|${sway > 0}`;
        if (!this.matCache.has(key)) {
          let mm = toon ? toToon(m) : m;
          if (!toon && this.envMap && m.isMeshStandardMaterial) { m.envMap = this.envMap; (this.reflect ||= new Set()).add(m); m.userData.env ??= m.envMapIntensity; m.needsUpdate = true; }
          if (sway > 0) { mm = mm === m ? m.clone() : mm; addWind(mm); }
          this.matCache.set(key, mm);
        }
        return this.matCache.get(key);
      });
      o.material = Array.isArray(o.material) ? conv : conv[0];
      if (sway > 0 && !o.geometry.attributes.aSway) {
        const pos = o.geometry.attributes.position;
        const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
        const v = new THREE.Vector3(), arr = new Float32Array(pos.count);
        for (let i = 0; i < pos.count; i++) arr[i] = sway * clamp(v.fromBufferAttribute(pos, i).applyMatrix4(m).y / maxY, 0, 1) ** 1.5;
        o.geometry.setAttribute('aSway', new THREE.BufferAttribute(arr, 1));
      }
      if (outlineMat && !o.isSkinnedMesh) {
        const hull = new THREE.Mesh(o.geometry, outlineMat);
        hull.castShadow = false;
        hull.userData.hull = true;
        o.add(hull);
      }
    }
    const spins = [];
    for (const sp of st.spin || []) {
      const node = scene.getObjectByName(sp.node);
      if (!node) { console.warn(`[design] spin: nó "${sp.node}" não existe em ${st.model}`); continue; }
      spins.push({ node, axis: new THREE.Vector3(...(sp.axis || [0, 1, 0])).normalize(), speed: deg(opt(sp.speed, 30)) });
    }
    let mixer = null;
    if (st.animate && gltf.animations?.length) {
      mixer = new THREE.AnimationMixer(scene);
      for (const clip of gltf.animations) mixer.clipAction(clip).play();
    }
    const box = new THREE.Box3().setFromObject(root);
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    this.structures.push({ root, sphere, spins, mixer, st, collide, box: box.clone().expandByScalar(0.3) });
  }

  addDebugWaypoint(pos) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.2, 12), new THREE.MeshToonMaterial({ color: '#888888' }));
    m.position.copy(pos).setY(pos.y + 1.1);
    m.castShadow = true;
    this.group.add(m);
  }

  addDebugMarkers() {
    const geo = new THREE.CylinderGeometry(0.12, 0.12, 2.4, 8);
    for (const an of this.anchors) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: DEBUG_COLOR[an.kind] || '#888888' }));
      m.position.copy(an.pos).setY(an.pos.y + 1.2);
      this.group.add(m);
      const s = textSprite(`${an.kind}:${an.a.id}`);
      s.position.copy(an.pos).setY(an.pos.y + 2.8);
      this.group.add(s);
    }
    for (const L of this.list) {
      const pts = [];
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2, x = L.position[0] + Math.cos(a) * L.radius, z = L.position[1] + Math.sin(a) * L.radius;
        pts.push(new THREE.Vector3(x, this.terrain.heightAt(x, z) + 0.3, z));
      }
      this.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#ff00ff' })));
      const s = textSprite(`${L.id} (${L.type})`, 2.2);
      s.position.set(L.position[0], this.base(L) + 6, L.position[1]);
      this.group.add(s);
    }
  }

  // ------------------------------------------------------------------ runtime
  discover(L) {
    if (this.isDiscovered(L.id)) return;
    this.state.discovered.push(L.id);
    this.save();
    this.onDiscover?.(L);
  }

  activateWaypoint(wp) {
    if (wp.active) return;
    wp.active = true;
    if (!this.state.waypoints.includes(wp.loc.id)) this.state.waypoints.push(wp.loc.id);
    this.discover(wp.loc);
    this.save();
    this.onWaypoint?.(wp);
  }

  /** Interacts with the focused anchor / waypoint (called on the interact key). */
  interact() {
    const f = this.focus;
    if (!f) return false;
    if (f.waypoint) this.activateWaypoint(f.waypoint);
    else this.onInteract?.({ location: f.anchor.loc.id, anchor: f.anchor.a.id, kind: f.anchor.kind, pos: f.anchor.pos });
    return true;
  }

  /**
   * foco: what the picture is about (the player, or what a scene looks at): lights and smoke are lit around it. corte: the view has just jumped.
   * descobre: false while the player cannot see the news of a place found (title screen, scenes); it is found as soon as they can.
   */
  update(dt, playerPos, camPos, { vfx, audio, foco = playerPos, corte = false, descobre = true } = {}) {
    const vd = this.terrain.viewDistance * 1.2;
    for (const s of this.structures) {
      const d = s.sphere.center.distanceTo(camPos) - s.sphere.radius;
      s.root.visible = d < vd;
      if (d > 150) continue;
      for (const sp of s.spins) sp.node.rotateOnAxis(sp.axis, sp.speed * dt);
      s.mixer?.update(dt);
    }
    // nearest lights into the fixed pool (a fixed light count keeps shaders from recompiling)
    if (this.lights.length && ((this.lightT = (this.lightT || 0) - dt) <= 0 || corte)) {
      this.lightT = 0.12;
      const near = this.lights.filter((l) => !l.off).map((l) => [l.pos.distanceToSquared(foco), l]).filter(([d2, l]) => d2 < (l.distance + 40) ** 2)
        .sort((a, b) => a[0] - b[0]).slice(0, MAX_LIGHTS);
      this.pool.forEach((pl, i) => {
        const l = near[i]?.[1];
        if (!l) { pl.intensity = 0; return; }
        pl.position.copy(l.pos); pl.color.copy(l.color); pl.intensity = l.intensity; pl.distance = l.distance;
      });
    }
    if (vfx) for (const v of this.vfx) if (!v.off && v.pos.distanceToSquared(foco) < VFX_RANGE * VFX_RANGE) vfx.streamPreset(v.preset, v.pos, dt, v.rate, v.state);

    // discovery + current location (smallest radius containing the player)
    let cur = null;
    for (const L of this.list) {
      const d = Math.hypot(playerPos.x - L.position[0], playerPos.z - L.position[1]);
      if (d < L.radius) {
        if (descobre) this.discover(L);
        if (!cur || L.radius < cur.radius) cur = L;
      }
    }
    if (cur !== this.current) {
      this.current = cur;
      if (audio) audio.zoneLoop(cur?.ambience?.file || null, opt(cur?.ambience?.volume, 0.5));
    }

    // interaction focus: nearest prompt within reach
    let best = null, bestD = Infinity;
    for (const an of this.anchors) {
      if (!an.label || an.off) continue;
      const dy = Math.abs(an.pos.y - playerPos.y);
      if (dy > 2.2) continue;
      const d = Math.hypot(an.pos.x - playerPos.x, an.pos.z - playerPos.z);
      if (d < an.radius && d < bestD) { bestD = d; best = { label: an.label, anchor: an }; }
    }
    for (const wp of this.waypoints) {
      if (wp.active) continue;
      const d = Math.hypot(wp.pos.x - playerPos.x, wp.pos.z - playerPos.z);
      if (d < 2.6 && Math.abs(wp.pos.y - playerPos.y) < 3 && d < bestD) { bestD = d; best = { label: 'Ativar ponto de teleporte', waypoint: wp }; }
    }
    this.focus = best;
    return best;
  }

  iconUrl(type) { return this.icons[type] ? assetUrl(this.icons[type]) : null; }
}

function textSprite(text, scale = 1.4) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 96;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 44px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 48, 500);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
  s.scale.set(scale * 5.33, scale, 1);
  s.renderOrder = 10;
  return s;
}
