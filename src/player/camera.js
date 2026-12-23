import * as THREE from 'three';
import { opt, deg } from '../design/loader.js';
import { clamp, damp, dampAngle } from '../util/noise.js';

/** Third-person orbit camera with zoom, terrain avoidance and smoothing. Tuning from feel.camera. */
const _up = new THREE.Vector3(), _o = new THREE.Vector3();
const RING = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export class OrbitCamera {
  constructor(camera, cfg, terrain) {
    this.camera = camera;
    this.C = cfg || {};
    this.terrain = terrain;
    this.yaw = 0;
    this.pitch = deg(15);
    this.distance = opt(this.C.distance, 5.5);
    this.targetDistance = this.distance;
    this.focus = new THREE.Vector3();
    this.fov = opt(this.C.fov, 55);
    camera.fov = this.fov;
    camera.updateProjectionMatrix();
    this.shake = 0;
    this.lock = null;
    this.fight = { distance: 1, lift: 0, side: 0 }; // wanted by the fight (Game.frame), eased here
    this.fightK = 1; this.fightLift = 0; this.fightSide = 0; this.fightRate = 3;
    this.world = null;       // StaticCollision (structures) for camera pull-in
    this.sensitivityMul = 1; // player settings
    this.invertY = false;
  }

  snap(target, yaw) {
    this.yaw = yaw + Math.PI;
    this.focus.copy(target);
  }

  update(dt, input, target, { sprinting, moving, playerYaw, dashing = false, dashProgress = 1 }) {
    const C = this.C;
    const { dx, dy } = input.lookDelta();
    const sens = opt(C.sensitivity, 0.0025) * this.sensitivityMul;
    const L = this.lock; // held on an enemy (src/game/mira.js): { yaw, pitch, rate }
    if (!L) this.yaw -= dx * sens;
    const lim = C.pitchLimits || [-35, 70];
    this.pitch = clamp(this.pitch + dy * sens * (this.invertY ? -1 : 1), deg(lim[0]), deg(lim[1]));
    if (L) {
      this.yaw = dampAngle(this.yaw, L.yaw, L.rate, dt);
      this.pitch = damp(this.pitch, clamp(L.pitch, deg(lim[0]), deg(lim[1])), 2.5, dt);
    } else if (input.wheel) this.targetDistance = clamp(this.targetDistance + input.wheel * 0.6, opt(C.minDistance, 2.5), opt(C.maxDistance, 9));
    this.distance = damp(this.distance, this.targetDistance, 10, dt);

    const recenter = opt(C.autoRecenter, 0);
    if (!L && recenter > 0 && moving && Math.abs(dx) < 0.5) {
      let d = playerYaw + Math.PI - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-recenter * dt));
    }

    const smooth = opt(C.followSmoothing, 12);
    const goal = _t.copy(target);
    this.fightK = damp(this.fightK, this.fight.distance, this.fightRate, dt);
    this.fightLift = damp(this.fightLift, this.fight.lift, 3, dt);
    this.fightSide = damp(this.fightSide, this.fight.side, 3, dt);
    goal.y += opt(C.height, 1.5) + this.fightLift;
    this.focus.x = damp(this.focus.x, goal.x, smooth, dt);
    this.focus.z = damp(this.focus.z, goal.z, smooth, dt);
    this.focus.y = damp(this.focus.y, goal.y, smooth * 0.6, dt);

    const cp = Math.cos(this.pitch);
    const dir = _d.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    const right = _r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const focus = _f.copy(this.focus).addScaledVector(right, -opt(C.shoulderOffset, 0) - this.fightSide);
    // dash: the camera lags back for a moment
    let dist = this.distance * this.fightK + (dashing ? opt(C.dashKick, 0) * Math.sin(Math.PI * dashProgress) : 0);
    // pull in if terrain blocks the view
    for (let i = 1; i <= 8; i++) {
      const t = (i / 8) * dist;
      const px = focus.x + dir.x * t, py = focus.y + dir.y * t, pz = focus.z + dir.z * t;
      if (py < this.terrain.heightAt(px, pz) + 0.3) { dist = Math.max(0.8, t - dist / 8); break; }
    }
    if (this.world?.bvh) {
      let hit = this.world.raycast(focus, dir, dist + 0.3);
      // collisionRadius: four more rays offset sideways/up so corners do not clip into the view
      const r = opt(C.collisionRadius, 0);
      if (r > 0) {
        _up.crossVectors(right, dir).normalize();
        for (const [a, b] of RING) {
          _o.copy(focus).addScaledVector(right, a * r).addScaledVector(_up, b * r);
          hit = Math.min(hit, this.world.raycast(_o, dir, dist + 0.3));
        }
      }
      if (hit < dist + 0.3) dist = Math.max(0.5, hit - 0.3);
    }
    const pos = this.camera.position.copy(focus).addScaledVector(dir, dist);
    const ground = this.terrain.heightAt(pos.x, pos.z) + 0.35;
    if (pos.y < ground) pos.y = ground;
    // never go below the water surface (no underwater rendering yet)
    if (this.terrain.waterLevel > -999 && pos.y < this.terrain.waterLevel + 0.6) pos.y = this.terrain.waterLevel + 0.6;

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 3);
      const s = this.shake * this.shake * 0.12;
      pos.x += (Math.random() - 0.5) * s; pos.y += (Math.random() - 0.5) * s; pos.z += (Math.random() - 0.5) * s;
    }
    this.camera.lookAt(focus);

    const targetFov = (sprinting ? opt(C.sprintFov, this.fov + 6) : this.fov) + (dashing ? opt(C.dashFov, 0) : 0);
    this.camera.fov = damp(this.camera.fov, targetFov, dashing ? 10 : 4, dt);
    this.camera.updateProjectionMatrix();
  }

  /** Camera-relative basis on the ground plane. */
  basis() {
    return {
      forward: _bf.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)),
      right: _br.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)),
    };
  }
}
const _t = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _f = new THREE.Vector3();
const _bf = new THREE.Vector3(), _br = new THREE.Vector3();
