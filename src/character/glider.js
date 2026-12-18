/** The little kite glider (design/character/glider.json, SCHEMA §27): shown while gliding, held by the hands. */
import * as THREE from 'three';
import { loadModel } from '../design/assets.js';
import { opt, deg, vec3 } from '../design/loader.js';
import { clamp } from '../util/noise.js';

export async function createGlider(cfg, hero) {
  if (!cfg?.model) return null;
  const gltf = await loadModel(cfg.model);
  if (!gltf) return null;
  const object = new THREE.Group();
  const model = gltf.scene.clone(true);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  model.rotation.set(...vec3(cfg.rotation).map(deg));
  model.scale.setScalar(opt(cfg.scale, 1));
  object.add(model);
  object.visible = false;
  hero.root.add(object);
  const hands = ['leftHand', 'rightHand'].map((h) => hero.vrm?.humanoid.getRawBoneNode(h));
  const held = !!hero.animator.roles?.glide && !hero.animator.roles.glide.alias && hands.every(Boolean);
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  let open = 0;
  return {
    update(dt, gliding) {
      open = clamp(open + (gliding ? dt : -dt) / Math.max(0.05, opt(cfg.openTime, 0.25)), 0, 1);
      object.visible = open > 0;
      if (!open) return;
      object.scale.setScalar(open * open * (3 - 2 * open));
      if (held) {
        hands[0].getWorldPosition(a); hands[1].getWorldPosition(b);
        object.position.copy(hero.root.worldToLocal(a.add(b).multiplyScalar(0.5)));
      } else object.position.set(...vec3(cfg.position, [0, 2, 0.1]));
    },
  };
}
