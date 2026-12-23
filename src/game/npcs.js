/**
 * NPCs at the `npc` anchors of the locations: designer model (design/game/npcs.json, SCHEMA §24 and §35) or debug
 * placeholder. A model may be a .glb or a .vrm (spring bones and blinking run on the first NPC that uses the file;
 * later copies are plain skinned clones). Clips come from the model itself or from the shared `library` file (same
 * bone names). Roles: idle (loop), talk (loop while the dialog with this NPC is open), greet (once when the player
 * walks up), idleVariants (played now and then). The head turns towards a player standing near.
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadModel } from '../design/assets.js';
import { opt, deg } from '../design/loader.js';

const BODY = new THREE.CapsuleGeometry(0.28, 1.05, 6, 14);
const HEAD = new THREE.SphereGeometry(0.2, 14, 10);
const SKIN = new THREE.MeshToonMaterial({ color: '#888888' });
const FADE = 0.3;                       // s of cross-fade between roles
const GREET_NEAR = 4, GREET_RESET = 10; // m
const LOOK_NEAR = 8;                    // m: the head follows the player inside this
const TURN_NEAR = 5;                    // m: the whole body turns to the player inside this
const UP = new THREE.Vector3(0, 1, 0);

const titleCase = (s) => s.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

export class Npcs {
  constructor({ scene, locations, design }) {
    this.design = design.npcs || {};
    this.group = new THREE.Group();
    this.group.name = 'npcs';
    scene.add(this.group);
    this.talking = null; // the NPC whose dialog is open (set by Game)
    this.list = locations.anchors.filter((a) => a.kind === 'npc').map((an) => {
      const id = `${an.loc.id}/${an.a.id}`;
      return { id, loc: an.loc.id, name: this.design.npcs?.[id]?.name || titleCase(an.a.id), pos: an.pos, yaw: an.yaw, mark: null };
    });
  }

  async load() {
    let library = [];
    if (this.design.library) try { library = (await loadModel(this.design.library))?.animations || []; } catch (e) { console.error(`[design] npcs.library: ${e.message}`); }
    const used = new Set();
    for (const n of this.list) {
      const d = this.design.npcs?.[n.id] || this.design.default || {};
      let gltf = null;
      if (d.model) try { gltf = await loadModel(d.model); } catch (e) { console.error(`[design] npc ${n.id}: ${e.message}`); }
      const object = new THREE.Group();
      if (gltf) {
        // the first user of a file keeps the original scene (and its VRM); the others get a skinned copy
        const first = !used.has(d.model);
        used.add(d.model);
        const m = first ? gltf.scene : cloneSkinned(gltf.scene);
        if (first && gltf.userData.vrm) n.vrm = gltf.userData.vrm;
        m.scale.setScalar(opt(d.scale, 1));
        m.rotation.y = deg(opt(d.rotation, 0));
        m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = !o.isSkinnedMesh; } });
        object.add(m);
        this.animate(n, d, m, [...(gltf.animations || []), ...library]);
        n.head = (n.vrm ? n.vrm.humanoid.getRawBoneNode('head') : null) || findBone(m, d.headBone);
        if (n.head) n.headRest = n.head.quaternion.clone();
      } else {
        const body = new THREE.Mesh(BODY, SKIN), head = new THREE.Mesh(HEAD, SKIN);
        body.position.y = 0.8; head.position.y = 1.72;
        body.castShadow = head.castShadow = true;
        object.add(body, head);
      }
      object.position.copy(n.pos);
      object.rotation.y = n.yaw;
      n.object = object;
      n.height = opt(d.height, 1.9);
      n.look = 0;
      n.blink = 2 + Math.random() * 3;
      n.vary = 6 + Math.random() * 8;
      this.group.add(object);
    }
  }

  animate(n, d, m, clips) {
    const A = d.animations || {};
    const find = (name) => {
      const c = name && THREE.AnimationClip.findByName(clips, name);
      if (name && !c) console.warn(`[design] npc ${n.id}: clipe "${name}" não existe`);
      return c || null;
    };
    const roles = { idle: find(A.idle), talk: find(A.talk), greet: find(A.greet) };
    const variants = (A.idleVariants || []).map(find).filter(Boolean);
    if (!roles.idle && !roles.talk && !variants.length) return;
    n.mixer = new THREE.AnimationMixer(m);
    n.actions = {};
    for (const [role, clip] of Object.entries(roles)) if (clip) n.actions[role] = n.mixer.clipAction(clip);
    n.variants = variants.map((c) => n.mixer.clipAction(c));
    for (const a of [n.actions.greet, ...n.variants]) if (a) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    n.mixer.addEventListener('finished', (ev) => { if (ev.action === n.current) this.play(n, n === this.talking ? 'talk' : 'idle'); }); // only one-shots finish
    this.play(n, 'idle');
    n.mixer.update(Math.random() * (roles.idle?.duration || 1)); // the crowd does not breathe in step
  }

  /** Cross-fades to a role ('idle', 'talk', 'greet') or to an action (an idle variant). */
  play(n, what) {
    const a = typeof what === 'string' ? n.actions?.[what] || n.actions?.idle : what;
    if (!a || a === n.current) return;
    a.reset().fadeIn(FADE).play();
    n.current?.fadeOut(FADE);
    n.current = a;
    n.currentRole = what;
  }

  update(dt, playerPos) {
    for (const n of this.list) {
      if (!n.object) continue;
      const dx = playerPos.x - n.pos.x, dz = playerPos.z - n.pos.z, d = Math.hypot(dx, dz);
      n.object.visible = d < 120;
      if (d > 60) continue;
      // roles: talk while the dialog is open, greet once on arrival, an idle variant now and then
      if (n.mixer) {
        const talking = n === this.talking;
        if (talking && n.currentRole !== 'talk' && n.actions.talk) this.play(n, 'talk');
        else if (!talking && n.currentRole === 'talk') this.play(n, 'idle');
        if (d > GREET_RESET) n.greeted = false;
        else if (!talking && d < GREET_NEAR && !n.greeted && n.actions.greet) { n.greeted = true; this.play(n, 'greet'); }
        if (!talking && n.currentRole === 'idle' && n.variants.length && (n.vary -= dt) <= 0) {
          n.vary = 8 + Math.random() * 10;
          this.play(n, n.variants[Math.floor(Math.random() * n.variants.length)]);
        }
        n.mixer.update(dt);
      }
      // turn towards the player when close
      const toPlayer = Math.atan2(dx, dz);
      const target = d < TURN_NEAR ? toPlayer : n.yaw;
      const diff = Math.atan2(Math.sin(target - n.object.rotation.y), Math.cos(target - n.object.rotation.y));
      n.object.rotation.y += diff * Math.min(1, dt * 5);
      // the head follows what the body has not turned yet, within ±60°
      if (n.head) {
        if (!n.mixer) n.head.quaternion.copy(n.headRest);
        const rel = Math.atan2(Math.sin(toPlayer - n.object.rotation.y), Math.cos(toPlayer - n.object.rotation.y));
        const want = d < LOOK_NEAR && Math.abs(rel) < 2.2 ? THREE.MathUtils.clamp(rel, -1.05, 1.05) : 0;
        n.look += (want - n.look) * Math.min(1, dt * 4);
        const pq = n.head.parent.getWorldQuaternion(_pq);
        n.head.quaternion.premultiply(_r.copy(pq).invert().multiply(_y.setFromAxisAngle(UP, n.look)).multiply(pq));
      }
      if (n.vrm) {
        n.blink -= dt;
        const e = n.vrm.expressionManager;
        if (e) {
          const k = n.blink < 0.12 ? Math.sin((n.blink / 0.12) * Math.PI) : 0;
          e.setValue('blink', Math.max(0, k));
          if (n.blink <= 0) n.blink = 2.5 + Math.random() * 4;
          e.update();
        }
        n.vrm.springBoneManager?.update(dt);
      }
    }
  }
}

/** A bone by its name, or the first one whose name ends in "head". */
function findBone(root, name) {
  let hit = null;
  root.traverse((o) => { if (!hit && o.isBone && (name ? o.name === name : /head$/i.test(o.name))) hit = o; });
  return hit;
}
const _pq = new THREE.Quaternion(), _r = new THREE.Quaternion(), _y = new THREE.Quaternion();
