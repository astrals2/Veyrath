import * as THREE from 'three';
import { opt, deg } from '../design/loader.js';
import { clamp, damp, dampAngle } from '../util/noise.js';

const RADIUS = 0.32;
const STEP = 0.42; // max step climbed without jumping (structures)
const CLIMB_SLOPE = 0.45; // terrain steeper than this is a wall to climb (same measure as terrain.slopeAt)

/**
 * Character controller: camera-relative movement, jump (coyote + buffer), sprint, dash, swim, stamina.
 * All tuning from design/game/feel.json -> movement. Emits gameplay events for VFX/SFX.
 */
export class PlayerController {
  constructor(model, terrain, colliders, movement, height, { waves = null, swimDepth = null, pitchSwim = true, world = null, sand = null } = {}) {
    this.sand = sand || {};   // map.terrain.sand (drag, slide, repose)
    this.onSand = false;
    this.strokePulse = 0;     // -1..1 from the swim animation: pull phase pushes the body forward
    this.world = world; // StaticCollision of structures (optional)
    this.accel = 0;
    this.dashT = 0;
    this.waves = waves;
    this.swimDepthCfg = swimDepth;
    this.pitchSwim = pitchSwim;
    this.time = 0;
    this.justJumped = false;
    this.justDashed = false;
    this.model = model;        // THREE.Object3D (character root)
    this.terrain = terrain;
    this.colliders = colliders;
    this.M = movement || {};
    this.height = height;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.grounded = true;
    this.swimming = false;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.dashTime = 0;
    this.dashCooldown = 0;
    this.dashDir = new THREE.Vector3();
    const st = this.M.stamina || {};
    this.staminaMax = opt(st.max, 100);
    this.stamina = this.staminaMax;
    this.staminaIdle = 0;
    this.exhausted = false;
    this.walkMode = false;
    this.turnRate = 0;
    this.airTime = 0;
    this.listeners = {};
    this.swimPitch = 0;
    this.gliding = false;
    this.climbing = null;     // { kind: 'mesh'|'ground', normal } while on a wall
    this.climbSpeed = 0;
    this.boating = false;     // the boat owns the position while true
    this.moveScale = 1;       // 0..1: rooted by attacks and guard
    this.pushT = 0; this.noClimbT = 0; this.climbBoost = 0; this.leapT = 0;
  }

  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
  emit(ev, data) { for (const fn of this.listeners[ev] || []) fn(data); }

  spawn(x, z, yawDeg) {
    this.spawnAt(x, null, z, deg(yawDeg || 0));
  }

  /** Places the player (y = null: on the highest floor there). yaw in radians. */
  spawnAt(x, y, z, yaw = this.yaw) {
    const top = this.world ? this.world.floorAt(x, z, 1e4) : -Infinity;
    this.pos.set(x, y ?? Math.max(this.terrain.heightAt(x, z), top), z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.grounded = true;
    this.dashTime = 0;
    this.floatY = undefined;
    this.gliding = false;
    this.climbing = null;
    this.boating = false;
    this.sync();
  }

  get speed() { return Math.hypot(this.vel.x, this.vel.z); }

  useStamina(cost) {
    if (this.stamina <= 0) return false;
    this.stamina = Math.max(0, this.stamina - cost);
    this.staminaIdle = 0;
    if (this.stamina <= 0) { this.exhausted = true; this.emit('staminaEmpty'); }
    return true;
  }

  surfaceAt(x, z) { return this.waves ? this.waves.height(x, z, this.time) : this.terrain.waterLevel; }

  update(dt, input, camBasis, time = this.time + dt) {
    const M = this.M;
    this.time = time;
    this.justJumped = false;
    this.justDashed = false;
    this.justLeapt = false;
    this.justMantled = false;
    this.noClimbT -= dt;
    this.leapT -= dt;
    const st = M.stamina || {};
    const ax = input.axes();
    if (input.walkToggle()) this.walkMode = !this.walkMode;
    const wish = _wish.set(0, 0, 0)
      .addScaledVector(camBasis.forward, ax.y)
      .addScaledVector(camBasis.right, ax.x);
    const wishLen = Math.min(1, wish.length()) * this.moveScale;
    if (wish.lengthSq() > 1e-4) wish.normalize();

    if (this.boating) return; // moved by the boat
    if (this.climbing) return this.updateClimb(dt, input, ax);

    const waterLevel = this.surfaceAt(this.pos.x, this.pos.z);
    const ground = this.groundHeight(this.pos.x, this.pos.z, this.pos.y);
    const depth = waterLevel - ground;
    // loose sand: standing on the terrain itself (not on a deck above it), out of the water
    this.onSand = this.grounded && this.pos.y < this.terrain.heightAt(this.pos.x, this.pos.z) + 0.12 && this.pos.y > waterLevel + 0.1
      && this.terrain.surfaceAt(this.pos.x, this.pos.z) === 'sand';
    const swimDepth = this.swimDepthCfg ?? this.height * 0.62;
    this.wadeDepth = Math.max(0, waterLevel - this.pos.y);
    // swim/stand with hysteresis: start once the body is under the float line in deep enough water,
    // stop only when the bottom comes clearly closer (no flicker at the threshold)
    const floatLine = waterLevel - swimDepth;
    this.noSwimT = (this.noSwimT || 0) - dt;
    if (!this.swimming) this.swimming = this.noSwimT <= 0 && depth > swimDepth + 0.05 && this.pos.y <= floatLine + 0.2;
    else if (depth < swimDepth - 0.2) this.swimming = false;

    // --- stamina
    this.staminaIdle += dt;
    if (this.staminaIdle > opt(st.regenDelay, 0.8) && !this.swimming && !this.gliding) this.stamina = Math.min(this.staminaMax, this.stamina + opt(st.regen, 25) * dt);
    if (this.exhausted && this.stamina > this.staminaMax * 0.3) this.exhausted = false;

    // --- dash
    this.dashCooldown -= dt;
    if (input.dash() && this.dashCooldown <= 0 && !this.swimming && !this.gliding && this.moveScale > 0.5 && !this.exhausted && this.useStamina(opt(st.dashCost, 20))) {
      this.dashTime = this.dashDur = opt(M.dashDuration, 0.22);
      this.dashCooldown = opt(M.dashCooldown, 0.6);
      this.dashDir.copy(wishLen > 0.01 ? wish : _fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)));
      this.yaw = Math.atan2(this.dashDir.x, this.dashDir.z);
      this.emit('dash', { pos: this.pos, dir: this.dashDir });
      this.justDashed = true;
    }
    const dashing = this.dashTime > 0;

    // --- target speed
    const sprintHeld = input.sprintHeld() && !this.exhausted;
    let maxSpeed;
    if (this.swimming) {
      maxSpeed = opt(M.swimSpeed, 2.5) * (sprintHeld && this.stamina > 0 ? opt(M.swimSprint, 1.6) : 1);
      maxSpeed *= 1 + opt(M.swimSurge, 0) * this.strokePulse;
      if (wishLen > 0.01) this.useStamina(opt(st.swimCost, 6) * (sprintHeld ? 2.5 : 1) * dt);
      if (this.stamina <= 0) maxSpeed *= 0.5;
    } else if (this.walkMode) maxSpeed = opt(M.walkSpeed, 2.2);
    else if (sprintHeld && wishLen > 0.01 && this.grounded) {
      maxSpeed = opt(M.sprintSpeed, 8);
      this.useStamina(opt(st.sprintCost, 18) * dt);
    } else maxSpeed = opt(M.runSpeed, 5.5);
    this.swimSprinting = this.swimming && sprintHeld && wishLen > 0.01 && this.stamina > 0;
    this.sprinting = sprintHeld && wishLen > 0.01 && !this.swimming && !this.walkMode && this.grounded;
    if (this.onSand) maxSpeed *= 1 - opt(this.sand.drag, 0.12) * clamp(maxSpeed / opt(M.runSpeed, 5.5), 0, 1);
    // wading: water slows you down progressively until you swim
    if (!this.swimming && this.grounded && this.wadeDepth > 0.15) maxSpeed *= 1 - 0.45 * clamp(this.wadeDepth / swimDepth, 0, 1);

    // --- horizontal velocity
    if (dashing) {
      // speed profile: strong burst that decays to dashCarry × average speed; integrates to dashDistance
      const T = this.dashDur || opt(M.dashDuration, 0.22);
      const avg = opt(M.dashDistance, 4.5) / T;
      const c = Math.max(1, opt(M.dashCurve, 2));
      const vEnd = avg * clamp(opt(M.dashCarry, 0.45), 0, 1);
      const peak = vEnd + c * (avg - vEnd);
      const u = clamp(1 - (this.dashTime - dt * 0.5) / T, 0, 1);
      const v = vEnd + (peak - vEnd) * Math.pow(1 - u, c - 1);
      this.dashTime -= dt;
      this.vel.x = this.dashDir.x * v;
      this.vel.z = this.dashDir.z * v;
    } else if (this.gliding) {
      const G = M.glide || {};
      const speed = opt(G.speed, 7) * (wishLen > 0.01 ? 1 : 0.6);
      const fx = wishLen > 0.01 ? wish.x : Math.sin(this.yaw), fz = wishLen > 0.01 ? wish.z : Math.cos(this.yaw);
      this.vel.x = damp(this.vel.x, fx * speed, opt(G.acceleration, 9) / 4, dt);
      this.vel.z = damp(this.vel.z, fz * speed, opt(G.acceleration, 9) / 4, dt);
    } else if (this.leapT > 0 && !this.grounded && !this.swimming) {
      // a dolphin leap keeps its momentum
    } else {
      const control = this.grounded ? 1 : this.swimming ? 1 : opt(M.airControl, 0.4);
      const targetX = wish.x * maxSpeed * wishLen, targetZ = wish.z * maxSpeed * wishLen;
      let accel = (wishLen > 0.01 ? opt(M.acceleration, 30) : opt(M.deceleration, 25)) * control;
      // water: strokes build speed slowly and the body glides when you stop
      if (this.swimming) accel *= wishLen > 0.01 ? opt(M.swimAccel, 0.25) : opt(M.swimGlide, 0.12);
      const dx = targetX - this.vel.x, dz = targetZ - this.vel.z;
      const dl = Math.hypot(dx, dz);
      const step = accel * dt;
      if (dl <= step) { this.vel.x = targetX; this.vel.z = targetZ; }
      else { this.vel.x += (dx / dl) * step; this.vel.z += (dz / dl) * step; }
    }

    // --- facing
    const prevYaw = this.yaw;
    if (!dashing && wish.lengthSq() > 1e-4) this.yaw = dampAngle(this.yaw, Math.atan2(wish.x, wish.z), this.gliding ? opt(M.glide?.turnSpeed, 4) : opt(M.turnSpeed, 12), dt);
    let dyaw = this.yaw - prevYaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this.turnRate = damp(this.turnRate, dyaw / Math.max(dt, 1e-4), 10, dt);

    // --- jump / gravity
    const gravity = opt(M.gravity, 24);
    const jumpTap = input.jump();
    this.jumpBuffer = jumpTap ? opt(M.jumpBuffer, 0.12) : this.jumpBuffer - dt;
    this.coyote = this.grounded ? opt(M.coyoteTime, 0.12) : this.coyote - dt;
    if (jumpTap && this.gliding) { this.gliding = false; this.jumpBuffer = 0; this.emit('glideClose', { pos: this.pos }); }
    else if (jumpTap && !this.grounded && !this.swimming && this.coyote <= 0 && !this.exhausted && this.stamina > 0
      && this.pos.y - Math.max(ground, waterLevel) > opt(M.glide?.minHeight, 1.6)) {
      this.gliding = true; this.jumpBuffer = 0; this.leapT = 0; this.emit('glideOpen', { pos: this.pos });
    }
    if (this.swimming) {
      // buoyancy: spring towards the float line (rides the waves) + linear and quadratic water drag,
      // so a fall into the water sinks a little and bobs back up
      const k = opt(M.buoyancy, 38), c = opt(M.waterDrag, 7);
      this.vel.y += ((floatLine - this.pos.y) * k - this.vel.y * c - this.vel.y * Math.abs(this.vel.y) * 0.35) * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y < ground) { this.pos.y = ground; if (this.vel.y < 0) this.vel.y = 0; }
      if (this.jumpBuffer > 0 && this.pos.y > floatLine - 0.5) {
        // leap out of the water; swimming fast turns it into a dolphin jump
        const L = M.waterLeap || {}, dolphin = this.swimSprinting;
        this.jumpBuffer = 0;
        this.vel.y = Math.sqrt(2 * gravity * opt(L.height, 1.6) * (dolphin ? 1.5 : 1));
        if (dolphin) {
          this.vel.x = Math.sin(this.yaw) * opt(L.speed, 7.5); this.vel.z = Math.cos(this.yaw) * opt(L.speed, 7.5);
          this.leapT = 1.2; this.justLeapt = true;
        }
        this.pos.y = Math.max(this.pos.y, floatLine + 0.25);
        this.swimming = false; this.noSwimT = 0.5; this.justJumped = true;
        this.emit('leap', { pos: this.pos, dolphin });
      }
    } else {
      if (this.jumpBuffer > 0 && this.coyote > 0) {
        this.jumpBuffer = 0; this.coyote = 0;
        this.vel.y = Math.sqrt(2 * gravity * opt(M.jumpHeight, 1.3));
        this.grounded = false;
        this.justJumped = true;
        this.emit('jump', { pos: this.pos, sand: this.onSand });
      }
      const mult = this.vel.y < 0 ? opt(M.fallGravityMultiplier, 1.6) : (input.jumpHeld() ? 1 : opt(M.jumpCutGravity, 1.8));
      if (!dashing || !this.grounded) this.vel.y -= gravity * mult * dt * (dashing ? 0.25 : 1);
      if (this.gliding) {
        this.vel.y = damp(this.vel.y, -opt(M.glide?.fallSpeed, 1.7), 6, dt);
        this.useStamina(opt(st.glideCost, 6) * dt);
        if (this.stamina <= 0) { this.gliding = false; this.emit('glideClose', { pos: this.pos }); }
      }
    }

    // --- steep slopes: slide down, no climbing
    const slideSlope = opt(M.slideSlope, 0.72);
    if (this.grounded && !this.swimming) {
      const sl = this.terrain.slopeAt(this.pos.x, this.pos.z);
      if (sl > slideSlope) {
        const n = this.terrain.normalAt(this.pos.x, this.pos.z, _n);
        const k = clamp((sl - slideSlope) / 0.15, 0, 1) * gravity * 0.8 * dt;
        this.vel.x += n.x * k; this.vel.z += n.z * k;
        const up = -(this.vel.x * n.x + this.vel.z * n.z);
        if (up > 0) { this.vel.x += n.x * up; this.vel.z += n.z * up; }
        this.sliding = true;
      } else this.sliding = false;
      // dunes: steep loose sand gives way and carries the feet down
      this.sandSlide = 0;
      if (this.onSand && !this.sliding) {
        const lim = 1 - Math.cos(deg(opt(this.sand.repose, 32) * 0.6)), k = clamp((sl - lim) / 0.06, 0, 1);
        if (k > 0) {
          const n = this.terrain.normalAt(this.pos.x, this.pos.z, _n), l = Math.hypot(n.x, n.z) || 1;
          this.vel.x += (n.x / l) * opt(this.sand.slide, 4) * k * dt;
          this.vel.z += (n.z / l) * opt(this.sand.slide, 4) * k * dt;
          this.sandSlide = k;
        }
      }
    } else this.sandSlide = 0;
    const fallSpeed = -this.vel.y;

    if (this.tryClimb(dt, wish, wishLen)) return;

    // --- integrate + collide
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    const res = this.colliders.resolve(nx, nz, RADIUS, this.pos.y, _res);
    if (this.world?.bvh) {
      // structure walls: push the capsule out horizontally (steps/ramps are handled by the floor probe)
      _p.set(res.x, this.pos.y, res.z);
      if (this.world.pushOut(_p, RADIUS, this.height * 0.95, STEP)) { res.x = _p.x; res.z = _p.z; }
      // head bump
      if (this.vel.y > 0) {
        const up = this.world.raycast(_p.set(res.x, this.pos.y + 0.5, res.z), _upv, this.height - 0.5 + this.vel.y * dt + 0.05);
        if (up < Infinity) this.vel.y = 0;
      }
    }
    // world border: resistance grows past 90% of the half size (open sea), hard stop at 97%
    const soft = this.terrain.half * 0.9, lim = this.terrain.half * 0.97;
    for (const ax of ['x', 'z']) {
      const v = res[ax], e = (Math.abs(v) - soft) / (lim - soft);
      if (e > 0 && this.vel[ax] * Math.sign(v) > 0) this.vel[ax] *= 1 - clamp(e, 0, 1);
    }
    let px = clamp(res.x, -lim, lim), pz = clamp(res.z, -lim, lim);
    // steep slope: block walking uphill on cliffs
    const slope = this.terrain.slopeAt(px, pz);
    if (slope > 0.6 && this.grounded && this.terrain.heightAt(px, pz) > this.pos.y + 0.05) {
      const n = this.terrain.normalAt(px, pz, _n);
      const into = this.vel.x * n.x + this.vel.z * n.z;
      if (into < 0) { this.vel.x -= n.x * into; this.vel.z -= n.z * into; }
      px = this.pos.x + this.vel.x * dt; pz = this.pos.z + this.vel.z * dt;
    }
    if (res.x !== nx || res.z !== nz) {
      // remove velocity into the obstacle
      const ddx = res.x - nx, ddz = res.z - nz, dl = Math.hypot(ddx, ddz) || 1;
      const into = (this.vel.x * ddx + this.vel.z * ddz) / dl;
      if (into < 0) { this.vel.x -= (ddx / dl) * into; this.vel.z -= (ddz / dl) * into; }
    }
    this.pos.x = px; this.pos.z = pz;
    if (!this.swimming) this.pos.y += this.vel.y * dt;

    const floor = this.groundHeight(this.pos.x, this.pos.z, this.pos.y);
    const wasGrounded = this.grounded;
    if (!this.swimming) {
      const snap = wasGrounded && this.vel.y <= 0 ? 0.35 : 0;
      if (this.pos.y <= floor + snap) {
        // stepping up (stairs, climbing out of the water): the model catches up smoothly
        if (floor - this.pos.y > 0.04) this.visY = Math.max(-0.6, (this.visY || 0) - (floor - this.pos.y));
        if (!wasGrounded) {
          const impact = clamp(-this.vel.y / 18, 0, 1);
          this.emit('land', { pos: this.pos, impact, fall: -this.vel.y, hard: this.airTime > 0.9 || impact > 0.75 });
        }
        this.pos.y = floor;
        this.vel.y = 0;
        this.grounded = true;
        this.airTime = 0;
        this.leapT = 0;
        if (this.gliding) { this.gliding = false; this.emit('glideClose', { pos: this.pos }); }
      } else {
        this.grounded = false;
        this.airTime += dt;
      }
    } else {
      this.grounded = false;
      this.airTime = 0;
      this.gliding = false;
      if (!this.wasSwimming) { const fall = Math.max(fallSpeed, this.lastFall || 0); this.emit('splash', { pos: this.pos, fall, strength: clamp(fall / 11 + 0.25, 0.25, 1) }); }
    }
    if (!this.swimming && this.wasSwimming) this.emit('leaveWater', { pos: this.pos });
    this.lastFall = this.swimming ? 0 : Math.max(0, -this.vel.y);
    this.wasSwimming = this.swimming;
    this.dashing = this.dashTime > 0;
    // forward acceleration (for the animation lean): change of speed along the facing
    const fwdSpeed = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw);
    this.accel = damp(this.accel, (fwdSpeed - (this.prevFwd ?? fwdSpeed)) / Math.max(dt, 1e-4), 8, dt);
    this.prevFwd = fwdSpeed;
    this.dashProgress = this.dashing ? clamp(1 - this.dashTime / (this.dashDur || 1), 0, 1) : 1;
    this.sync(dt);
  }

  // ------------------------------------------------------------------ climbing
  /** Wall right ahead of (dx, dz): a structure / rock face, or steep terrain. */
  wallAhead(dx, dz) {
    const hit = this.world?.raycastHit?.(_p.set(this.pos.x, this.pos.y + 1, this.pos.z), _fwd.set(dx, 0, dz), RADIUS + 0.45);
    if (hit && Math.abs(hit.normal.y) < 0.5) return { kind: 'mesh', normal: hit.normal.setY(0).normalize(), point: hit.point };
    const x = this.pos.x + dx * 0.55, z = this.pos.z + dz * 0.55;
    if (this.terrain.slopeAt(x, z) > CLIMB_SLOPE && this.terrain.heightAt(x, z) > this.pos.y + 0.35) {
      return { kind: 'ground', normal: this.terrain.normalAt(x, z, new THREE.Vector3()) };
    }
    return null;
  }

  /** Starts climbing after pushing into a wall (at once when airborne). */
  tryClimb(dt, wish, wishLen) {
    if (this.noClimbT > 0 || this.exhausted || this.stamina <= 0 || this.dashTime > 0 || wishLen < 0.5) { this.pushT = 0; return false; }
    const wall = this.wallAhead(wish.x, wish.z);
    if (!wall) { this.pushT = 0; return false; }
    this.pushT += dt;
    if (this.grounded && this.pushT < 0.16) return false;
    this.climbing = wall;
    this.gliding = false; this.grounded = false; this.swimming = false; this.wasSwimming = false;
    this.pushT = 0; this.climbBoost = 0; this.leapT = 0; this.airTime = 0;
    this.vel.set(0, 0, 0);
    if (wall.kind === 'ground') { this.pos.x += wish.x * 0.45; this.pos.z += wish.z * 0.45; this.pos.y = this.terrain.heightAt(this.pos.x, this.pos.z); }
    this.emit('climbStart', { pos: this.pos });
    this.sync(dt);
    return true;
  }

  endClimb(mantled) {
    this.climbing = null;
    this.climbSpeed = 0;
    this.noClimbT = 0.45;
    if (mantled) { this.grounded = true; this.vel.set(0, 0, 0); this.justMantled = true; this.emit('mantle', { pos: this.pos }); }
  }

  updateClimb(dt, input, ax) {
    const M = this.M, C = M.climb || {}, st = M.stamina || {}, wall = this.climbing;
    let n = wall.normal;
    const hl = Math.hypot(n.x, n.z) || 1, fx = -n.x / hl, fz = -n.z / hl; // towards the wall
    this.yaw = dampAngle(this.yaw, Math.atan2(fx, fz), 14, dt);

    if (input.jump()) {
      if (ax.y < -0.3) { this.vel.set(-fx * 4, 3, -fz * 4); this.endClimb(false); this.sync(dt); return; } // let go
      if (this.useStamina(opt(st.climbJumpCost, 20))) { this.climbBoost = 0.28; this.emit('climbStart', { pos: this.pos }); }
    }
    let up = ax.y, side = ax.x;
    const speed = opt(C.speed, 1.8);
    let vUp = up * speed, vSide = side * speed;
    if (this.climbBoost > 0) { this.climbBoost -= dt; vUp = opt(C.jumpDistance, 1.6) / 0.28; vSide *= 1.5; }
    const moving = Math.hypot(vUp, vSide);
    this.climbSpeed = damp(this.climbSpeed, moving, 12, dt);
    if (moving > 0.05) this.useStamina(opt(st.climbCost, 9) * dt);
    if (this.stamina <= 0) { this.vel.set(-fx, 0, -fz); this.endClimb(false); this.sync(dt); return; }
    const rx = -fz, rz = fx; // the hero's right on the wall

    if (wall.kind === 'mesh') {
      this.pos.x += rx * vSide * dt; this.pos.z += rz * vSide * dt; this.pos.y += vUp * dt;
      const hit = this.world.raycastHit(_p.set(this.pos.x, this.pos.y + 1, this.pos.z), _fwd.set(fx, 0, fz), RADIUS + 0.9);
      if (hit && Math.abs(hit.normal.y) < 0.65) {
        wall.normal = hit.normal.setY(0).normalize();
        const off = opt(C.offset, 0.34);
        this.pos.x = hit.point.x + wall.normal.x * off; this.pos.z = hit.point.z + wall.normal.z * off;
      } else {
        // nothing at chest height any more: climb over the edge if there is a floor there
        const x = this.pos.x + fx * 0.65, z = this.pos.z + fz * 0.65;
        const floor = this.groundHeight(x, z, this.pos.y + 1.3);
        if (up > 0 && floor > this.pos.y + 0.2 && floor < this.pos.y + 2) { this.pos.set(x, floor, z); this.endClimb(true); }
        else { this.endClimb(false); }
      }
      const floor = this.groundHeight(this.pos.x, this.pos.z, this.pos.y);
      if (this.climbing && this.pos.y <= floor + 0.02 && up < 0) { this.pos.y = floor; this.endClimb(false); this.grounded = true; }
    } else {
      const flat = Math.max(0.15, n.y); // metres along the slope -> metres on the map
      this.pos.x += (fx * vUp * flat + rx * vSide) * dt;
      this.pos.z += (fz * vUp * flat + rz * vSide) * dt;
      this.pos.y = this.terrain.heightAt(this.pos.x, this.pos.z);
      n = this.terrain.normalAt(this.pos.x, this.pos.z, wall.normal);
      if (this.terrain.slopeAt(this.pos.x, this.pos.z) < CLIMB_SLOPE * 0.6) {
        if (vUp >= 0) { this.pos.x += fx * 0.3; this.pos.z += fz * 0.3; this.pos.y = this.terrain.heightAt(this.pos.x, this.pos.z); this.endClimb(true); }
        else { this.endClimb(false); this.grounded = true; }
      }
      if (this.pos.y < this.surfaceAt(this.pos.x, this.pos.z) - this.height * 0.7) this.endClimb(false);
    }
    this.dashing = false; this.sprinting = false; this.sand = this.sand || {}; this.onSand = false; this.sandSlide = 0; this.turnRate = 0; this.accel = 0;
    this.sync(dt);
  }

  groundHeight(x, z, feetY) {
    let g = Math.max(this.terrain.heightAt(x, z), this.colliders.topAt(x, z, RADIUS, feetY));
    if (this.world?.bvh) g = Math.max(g, this.world.floorUnder(x, z, feetY + STEP, RADIUS, 200));
    return g;
  }

  sync(dt = 0) {
    this.model.position.copy(this.pos);
    this.visY = damp(this.visY || 0, 0, 12, dt || 1);
    this.model.position.y += this.visY;
    if (this.climbing?.kind === 'ground') {
      // the body hangs just off the slope instead of sinking into it
      const n = this.climbing.normal, off = opt(this.M.climb?.offset, 0.34);
      this.model.position.x += n.x * off; this.model.position.z += n.z * off;
    }
    const pitchTarget = !this.pitchSwim ? 0 : this.swimming && this.speed > 0.3 ? deg(65) : this.swimming ? deg(20) : 0;
    this.swimPitch = damp(this.swimPitch, pitchTarget, 6, dt || 1);
    // in the water the body tilts with the wave slope (model heroes; the primitive one pitches instead)
    let tiltX = 0, tiltZ = 0;
    if (this.swimming && this.waves) {
      const e = 0.6, x = this.pos.x, z = this.pos.z, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const hf = this.surfaceAt(x + fx * e, z + fz * e) - this.surfaceAt(x - fx * e, z - fz * e);
      const hr = this.surfaceAt(x + fz * e, z - fx * e) - this.surfaceAt(x - fz * e, z + fx * e);
      tiltX = -Math.atan2(hf, 2 * e) * 1.5; tiltZ = Math.atan2(hr, 2 * e) * 1.5;
    }
    this.tiltX = damp(this.tiltX || 0, tiltX, 5, dt || 1);
    this.tiltZ = damp(this.tiltZ || 0, tiltZ, 5, dt || 1);
    this.model.rotation.set(this.swimPitch + this.tiltX, this.yaw, this.tiltZ, 'YXZ');
    if (this.swimming && !this.pitchSwim) {
      // model-based hero: the swim clip is already horizontal; height comes from the buoyancy physics
      this.floatY = this.pos.y;
    } else if (this.swimming) {
      // float: keep the pitched torso at the surface (pivot is at the feet)
      const hip = this.height * 0.52;
      this.model.position.y = this.surfaceAt(this.pos.x, this.pos.z) - hip * Math.sin(this.swimPitch) * 0.15 - hip * Math.cos(this.swimPitch) - 0.12
        + Math.sin(performance.now() * 0.003) * 0.03;
    }
  }
}
const _wish = new THREE.Vector3(), _fwd = new THREE.Vector3(), _n = new THREE.Vector3();
const _res = { x: 0, z: 0 };
const _p = new THREE.Vector3(), _upv = new THREE.Vector3(0, 1, 0);
