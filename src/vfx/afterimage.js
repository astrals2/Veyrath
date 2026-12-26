import * as THREE from 'three';
import { opt } from '../design/loader.js';

const _p = new THREE.Vector3();

/**
 * Afterimages: frozen translucent copies of the hero's pose (dash / sprint trail).
 * Each ghost reuses the hero geometry (the light shell of render/contorno.js when she has one: a single mesh) with its own Skeleton,
 * whose bone matrices are copied at snapshot time.
 * Settings from vfx/presets.json -> afterimages.<dash|sprint>.
 */
export class Afterimages {
  constructor(heroRoot, cfg, scene) {
    this.cfg = cfg || {};
    this.scene = scene;
    this.live = [];
    this.place = new THREE.Vector3(Infinity, 0, 0); // where the last ghost was left
    heroRoot.traverse((o) => { if (o.isSkinnedMesh && o.visible) this.live.push(o); });
    const shell = this.live.find((o) => o.userData.casca);
    if (shell) this.live = [shell];
    this.pools = {};
    for (const [kind, def] of Object.entries(this.cfg)) {
      if (!this.live.length) break;
      const count = Math.min(8, Math.max(1, opt(def.count, 4)));
      const ghosts = [];
      for (let i = 0; i < count; i++) ghosts.push(this.makeGhost(def));
      this.pools[kind] = { def, ghosts, next: 0, timer: 0 };
    }
  }

  makeGhost(def) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(def.color || '#ffffff'), transparent: true, opacity: 0, depthWrite: false,
      blending: def.blending === 'normal' ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const uniforms = { uFresnel: { value: opt(def.fresnel, 1) }, uFade: { value: 0 } };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGN; varying vec3 vGV;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          #ifdef USE_SKINNING
            vGN = normalize(transformedNormal);
          #else
            vGN = normalize(normalMatrix * normal);
          #endif
          vGV = -mvPosition.xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGN; varying vec3 vGV; uniform float uFresnel, uFade;')
        .replace('#include <opaque_fragment>', `
          float fr = pow(1.0 - abs(dot(normalize(vGN), normalize(vGV))), 2.0);
          diffuseColor.a = opacity * uFade * (0.35 + fr * uFresnel);
          outgoingLight = diffuseColor.rgb * (0.6 + fr * uFresnel);
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'afterimage';
    const group = new THREE.Group();
    group.visible = false;
    group.matrixAutoUpdate = false;
    const parts = this.live.map((src) => {
      const sk = new THREE.Skeleton(src.skeleton.bones, src.skeleton.boneInverses);
      sk.update = () => {}; // frozen pose
      sk.computeBoneTexture();
      const g = new THREE.SkinnedMesh(src.geometry, mat);
      g.bind(sk, src.bindMatrix);
      // AttachedBindMode (default): bindMatrixInverse = inverse(matrixWorld), same as the source once matrixWorld is copied
      g.frustumCulled = false;
      g.matrixAutoUpdate = false;
      g.matrixWorldAutoUpdate = false; // matrixWorld is copied from the hero at snapshot time
      g.renderOrder = 2;
      if (src.morphTargetInfluences) g.morphTargetInfluences = src.morphTargetInfluences.slice();
      group.add(g);
      return { g, sk, src };
    });
    this.scene.add(group);
    return { group, parts, mat, uniforms, age: 0, life: 1 };
  }

  snapshot(ghost, life) {
    for (const { g, sk, src } of ghost.parts) {
      src.skeleton.update();
      sk.boneMatrices.set(src.skeleton.boneMatrices.subarray(0, Math.min(sk.boneMatrices.length, src.skeleton.boneMatrices.length)));
      if (sk.boneTexture) sk.boneTexture.needsUpdate = true;
      g.matrixWorld.copy(src.matrixWorld);
      g.bindMatrixInverse.copy(src.bindMatrixInverse);
      if (src.morphTargetInfluences && g.morphTargetInfluences) for (let i = 0; i < src.morphTargetInfluences.length; i++) g.morphTargetInfluences[i] = src.morphTargetInfluences[i];
    }
    ghost.age = 0;
    ghost.life = life;
    this.place.setFromMatrixPosition(ghost.parts[0].g.matrixWorld);
    ghost.group.visible = true;
  }

  visibleCount() { let n = 0; for (const p of Object.values(this.pools)) for (const g of p.ghosts) n += g.group.visible ? 1 : 0; return n; }

  /** active: { dash: bool, sprint: bool } */
  update(dt, active) {
    for (const [kind, pool] of Object.entries(this.pools)) {
      const def = pool.def;
      if (active[kind]) {
        pool.timer -= dt;
        const gap = opt(def.gap, 0); // a body that stopped would be buried under its own ghosts
        if (pool.timer <= 0 && (!gap || _p.setFromMatrixPosition(this.live[0].matrixWorld).distanceToSquared(this.place) > gap * gap)) {
          pool.timer = opt(def.interval, 0.04);
          this.snapshot(pool.ghosts[pool.next], opt(def.life, 0.3));
          pool.next = (pool.next + 1) % pool.ghosts.length;
        }
      } else pool.timer = 0;
      for (const gh of pool.ghosts) {
        if (!gh.group.visible) continue;
        gh.age += dt;
        const k = 1 - gh.age / gh.life;
        if (k <= 0) { gh.group.visible = false; continue; }
        gh.mat.opacity = opt(def.opacity, 0.5);
        gh.uniforms.uFade.value = k * k * Math.min(1, gh.age / Math.max(1e-3, opt(def.rise, 0))); // it shows up once the body has left the place
      }
    }
  }
}
