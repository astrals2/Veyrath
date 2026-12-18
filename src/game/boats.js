/**
 * Moored boats that float on the waves and can be sailed once the player holds the licence (given by an NPC).
 * Everything visual and the handling numbers come from design/world/boats.json (SCHEMA §29).
 */
import * as THREE from 'three';
import { loadModel } from '../design/assets.js';
import { opt, deg } from '../design/loader.js';
import { damp, clamp } from '../util/noise.js';

export class Boats {
  constructor({ scene, terrain, waves, design, player }) {
    this.cfg = design.boats || null;
    this.terrain = terrain;
    this.waves = waves;
    this.player = player;
    this.list = [];
    this.active = null;
    this.time = 0;
    this.group = new THREE.Group();
    this.group.name = 'boats';
    scene.add(this.group);
  }

  async load() {
    if (!this.cfg?.model) return;
    const gltf = await loadModel(this.cfg.model);
    if (!gltf) return;
    for (const b of this.cfg.boats || []) {
      const object = gltf.scene.clone(true);
      object.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.group.add(object);
      this.list.push({ object, x: b.position[0], z: b.position[1], yaw: deg(b.rotation || 0), speed: 0 });
    }
  }

  get length() { return opt(this.cfg?.length, 4.6); }

  height(x, z) { return this.waves ? this.waves.height(x, z, this.time) : this.terrain.waterLevel; }

  /** Is there enough water for the hull centred at (x, z) facing yaw? */
  afloat(x, z, yaw) {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), half = this.length / 2;
    const lim = this.terrain.half * 0.97;
    return [-half, 0, half].every((d) => {
      const px = x + fx * d, pz = z + fz * d;
      return Math.abs(px) < lim && Math.abs(pz) < lim && this.terrain.heightAt(px, pz) < this.terrain.waterLevel - 0.35;
    });
  }

  /** The boat the player could board now. */
  near() {
    const p = this.player.pos;
    if (this.active || this.player.gliding || this.player.climbing) return null;
    return this.list.find((b) => Math.hypot(b.x - p.x, b.z - p.z) < this.length / 2 + 2 && Math.abs(p.y - this.height(b.x, b.z)) < 3) || null;
  }

  board(boat) {
    this.active = boat;
    this.player.boating = true;
    this.player.swimming = false;
    this.player.wasSwimming = false;
    this.player.vel.set(0, 0, 0);
  }

  /** Steps off onto the closest dry spot, or into the water beside the hull. */
  leave() {
    const b = this.active, p = this.player;
    if (!b) return;
    let spot = null;
    search: for (const r of [this.length / 2 + 0.8, this.length / 2 + 2.2, this.length / 2 + 3.6]) {
      for (let i = 0; i < 16; i++) {
        const a = b.yaw + Math.PI / 2 + (i / 16) * Math.PI * 2, x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r;
        const y = p.groundHeight(x, z, this.height(b.x, b.z) + 1.5);
        if (y > this.terrain.waterLevel + 0.1 && y < this.terrain.waterLevel + 3) { spot = { x, y, z }; break search; }
      }
    }
    this.active = null;
    b.speed = 0;
    p.spawnAt(spot?.x ?? b.x + Math.cos(b.yaw) * 2, spot?.y ?? this.terrain.waterLevel - 0.5, spot?.z ?? b.z - Math.sin(b.yaw) * 2, b.yaw);
    if (!spot) p.grounded = false;
  }

  update(dt, axes) {
    this.time += dt;
    for (const b of this.list) {
      if (b === this.active) this.sail(b, dt, axes);
      const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), h = this.length / 2;
      const bow = this.height(b.x + fx * h, b.z + fz * h), stern = this.height(b.x - fx * h, b.z - fz * h);
      const w = opt(this.cfg.width, 1.8) / 2;
      const left = this.height(b.x + fz * w, b.z - fx * w), right = this.height(b.x - fz * w, b.z + fx * w);
      b.object.position.set(b.x, (bow + stern + left + right) / 4, b.z);
      b.object.rotation.set(-Math.atan2(bow - stern, h * 2), b.yaw, Math.atan2(left - right, w * 2), 'YXZ');
      b.object.updateMatrixWorld(true);
    }
    const b = this.active;
    if (b) {
      const p = this.player;
      p.pos.set(...(this.cfg.seat || [0, 0.3, 0])).applyMatrix4(b.object.matrixWorld);
      p.yaw = b.yaw;
      p.grounded = true;
      p.vel.set(Math.sin(b.yaw) * b.speed, 0, Math.cos(b.yaw) * b.speed);
      p.sync(dt);
    }
  }

  sail(b, dt, axes) {
    const max = opt(this.cfg.speed, 9);
    const target = axes.y > 0 ? axes.y * max : axes.y * max * 0.3;
    b.speed = damp(b.speed, target, opt(this.cfg.acceleration, 3.5) / 4, dt);
    const yaw = b.yaw - axes.x * opt(this.cfg.turnSpeed, 1.3) * dt * clamp(0.35 + Math.abs(b.speed) / max, 0, 1);
    const x = b.x + Math.sin(yaw) * b.speed * dt, z = b.z + Math.cos(yaw) * b.speed * dt;
    if (this.afloat(x, z, yaw)) { b.x = x; b.z = z; b.yaw = yaw; }
    else b.speed *= -0.25; // bumped the shore
  }
}
