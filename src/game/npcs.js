/** NPCs at the `npc` anchors of the locations: designer model (design/game/npcs.json) or debug placeholder. */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadModel } from '../design/assets.js';
import { opt } from '../design/loader.js';

const BODY = new THREE.CapsuleGeometry(0.28, 1.05, 6, 14);
const HEAD = new THREE.SphereGeometry(0.2, 14, 10);
const SKIN = new THREE.MeshToonMaterial({ color: '#888888' });

const titleCase = (s) => s.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

export class Npcs {
  constructor({ scene, locations, design }) {
    this.design = design.npcs || {};
    this.group = new THREE.Group();
    this.group.name = 'npcs';
    scene.add(this.group);
    this.list = locations.anchors.filter((a) => a.kind === 'npc').map((an) => {
      const id = `${an.loc.id}/${an.a.id}`;
      return { id, loc: an.loc.id, name: this.design.npcs?.[id]?.name || titleCase(an.a.id), pos: an.pos, yaw: an.yaw, mark: null };
    });
  }

  async load() {
    for (const n of this.list) {
      const d = this.design.npcs?.[n.id] || this.design.default || {};
      let gltf = null;
      if (d.model) try { gltf = await loadModel(d.model); } catch (e) { console.error(`[design] npc ${n.id}: ${e.message}`); }
      const object = new THREE.Group();
      if (gltf) {
        const m = cloneSkinned(gltf.scene);
        m.scale.setScalar(opt(d.scale, 1));
        m.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        object.add(m);
        const clip = THREE.AnimationClip.findByName(gltf.animations || [], d.animations?.idle);
        if (clip) { n.mixer = new THREE.AnimationMixer(m); n.mixer.clipAction(clip).play(); n.mixer.update(Math.random() * clip.duration); }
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
      this.group.add(object);
    }
  }

  update(dt, playerPos) {
    for (const n of this.list) {
      if (!n.object) continue;
      const dx = playerPos.x - n.pos.x, dz = playerPos.z - n.pos.z, d = Math.hypot(dx, dz);
      n.object.visible = d < 120;
      if (d > 60) continue;
      n.mixer?.update(dt);
      // turn towards the player when close
      const target = d < 5 ? Math.atan2(dx, dz) : n.yaw;
      const diff = Math.atan2(Math.sin(target - n.object.rotation.y), Math.cos(target - n.object.rotation.y));
      n.object.rotation.y += diff * Math.min(1, dt * 5);
    }
  }
}
