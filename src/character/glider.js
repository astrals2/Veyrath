/**
 * The little kite glider (design/character/glider.json, SCHEMA §27). Opening: the closed bundle comes from the back, over
 * the shoulder, into the hands, and the wings spring open from the spine to the tips. Closing plays it backwards.
 */
import * as THREE from 'three';
import { loadModel } from '../design/assets.js';
import { opt, deg, vec3 } from '../design/loader.js';
import { clamp } from '../util/noise.js';
import { bend, foldState, snap } from './gliderFold.js';

/** The same drawing without its colours, light, so that a dye reads as that dye. */
function gris(map) {
  const I = map.image, c = document.createElement('canvas'); c.width = I.width; c.height = I.height;
  const x = c.getContext('2d'); x.drawImage(I, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const l = 120 + 0.6 * (0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]); p[i] = p[i + 1] = p[i + 2] = l; }
  x.putImageData(d, 0, 0);
  const t = map.clone(); t.source = new THREE.Source(c); t.needsUpdate = true;
  return t;
}

/** closeHand(side 'L'|'R', 0..1): fecha os dedos na barra (a empunhadura vem da arma). */
export async function createGlider(cfg, hero, closeHand) {
  if (!cfg?.model) return null;
  const gltf = await loadModel(cfg.model);
  if (!gltf) return null;
  const object = new THREE.Group();
  const model = gltf.scene.clone(true);
  const F = cfg.unfold || null;
  const parts = []; // meshes that bend: rest shape and the live copy
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.frustumCulled = false;
    if (!F) return;
    const rest = o.geometry.clone().applyMatrix4(o.matrixWorld); // hinges are given in the space of the model
    o.geometry = rest.clone();
    parts.push({ mesh: o, p: rest.attributes.position.array, n: rest.attributes.normal.array });
  });
  if (F) for (const { mesh } of parts) { model.attach(mesh); mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.scale.setScalar(1); }
  model.rotation.set(...vec3(cfg.rotation).map(deg));
  model.scale.setScalar(opt(cfg.scale, 1));
  object.add(model);
  object.visible = false;
  hero.root.add(object);
  const hands = ['leftHand', 'rightHand'].map((h) => hero.vrm?.humanoid.getRawBoneNode(h));
  // a barra assenta na palma: a três quartos do caminho do pulso à base do dedo médio
  const knuckles = ['leftMiddleProximal', 'rightMiddleProximal'].map((h) => hero.vrm?.humanoid.getRawBoneNode(h));
  const m = new THREE.Vector3();
  const palm = (i, out) => {
    hands[i].getWorldPosition(out);
    if (knuckles[i]) out.lerp(knuckles[i].getWorldPosition(m), 0.75);
    return out;
  };
  const held = !!hero.animator.roles?.glide && !hero.animator.roles.glide.alias && hands.every(Boolean);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), grip = new THREE.Vector3();
  const stowAt = new THREE.Vector3(...vec3(F?.stow?.position)), stowQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(...vec3(F?.stow?.rotation).map(deg)));
  const draw = F?.stow?.time || [0, 0.4], ID = new THREE.Quaternion();
  const openTime = Math.max(0.05, opt(cfg.openTime, 0.25)), closeTime = Math.max(0.05, opt(cfg.closeTime, openTime));
  let open = 0, time = 0;
  const mats = parts.map(({ mesh }) => mesh.material).flat().filter((m) => m?.color), rest = mats.map((m) => m.color.clone()), tint = new THREE.Color();
  const maps = mats.map((m) => m.map || null), grey = [];
  return {
    object,
    get open() { return open; },
    /** Colour of the cloth in use; null = the original. */
    tingir(hex) {
      mats.forEach((m, i) => {
        if (hex && maps[i] && !grey[i]) grey[i] = gris(maps[i]);
        m.map = hex && grey[i] ? grey[i] : maps[i];
        m.color.copy(rest[i]); if (hex) m.color.lerp(tint.set(hex), 0.9);
      });
    },
    update(dt, gliding, speed = 0) {
      open = clamp(open + (gliding ? dt / openTime : -dt / closeTime), 0, 1);
      object.visible = open > 0;
      if (!open) { time = 0; return; }
      time += dt;
      if (held) {
        palm(0, a); palm(1, b);
        grip.copy(hero.root.worldToLocal(a.add(b).multiplyScalar(0.5)));
      } else grip.set(...vec3(cfg.position, [0, 2, 0.1]));
      if (!F) { object.position.copy(grip); object.scale.setScalar(open * open * (3 - 2 * open)); return; }
      const k = snap(open, draw, 0);
      if (held) { closeHand?.('L', k); closeHand?.('R', k); }
      object.position.lerpVectors(stowAt, grip, k);
      object.position.y += opt(F.stow?.arc, 0.3) * Math.sin(Math.PI * k);
      object.quaternion.slerpQuaternions(stowQ, ID, k);
      const state = foldState(F, open), flutter = { amount: opt(cfg.flutter, 0) * open * clamp(speed / 8, 0.3, 1.3), time };
      for (const { mesh, p, n } of parts) {
        const { position, normal } = mesh.geometry.attributes;
        bend(p, n, position.array, normal.array, F, state, flutter);
        position.needsUpdate = normal.needsUpdate = true;
      }
    },
  };
}
