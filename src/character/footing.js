/**
 * How enemies and people stand on uneven ground (SCHEMA §49). Whoever has two legs bends them: each foot goes to the ground under it
 * and lies along the slope, on top of the clip, and the body comes down until the lower foot reaches. Whoever has not (wolf, slime,
 * dragon), or is lying down, leans with the slope. Tested in Node.
 */
import * as THREE from 'three';
import { clamp, damp } from '../util/noise.js';

const NAMES = [['Coxa', 'Joelho', 'Pé'], ['Perna', 'Canela', 'Sola']], MAX = 0.6;
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const _h = V(), _k = V(), _a = V(), _u = V(), _v = V(), _n = V(), _goal = V(), _q = Q(), _p = Q(), _g = Q(), _e = new THREE.Euler();

/** Turns a bone by a rotation given in the world. */
function turn(bone, dq) { bone.parent.getWorldQuaternion(_p); bone.quaternion.premultiply(_g.copy(_p).invert().multiply(dq).multiply(_p)); }

/** Two bones: the end goes to `goal` (world), bending on the plane where the clip already bends. right: axis of a leg that is quite straight. */
export function reach(hip, knee, foot, goal, right) {
  hip.getWorldPosition(_h); knee.getWorldPosition(_k); foot.getWorldPosition(_a);
  const a = _h.distanceTo(_k), b = _k.distanceTo(_a), d = clamp(goal.distanceTo(_h), Math.abs(a - b) + 1e-3, (a + b) * 0.998);
  _u.subVectors(_h, _k).normalize(); _v.subVectors(_a, _k).normalize();
  if (_n.crossVectors(_u, _v).lengthSq() < 1e-5) _n.copy(right);
  turn(knee, _q.setFromAxisAngle(_n.normalize(), Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)) - Math.acos(clamp(_u.dot(_v), -1, 1))));
  foot.getWorldPosition(_a);
  turn(hip, _q.setFromUnitVectors(_u.subVectors(_a, _h).normalize(), _v.subVectors(goal, _h).normalize()));
}

export class Footing {
  /**
   * object: what the game places; bone(name): a bone of its model, standing in the rest pose.
   * cfg: { lean: share of the slope the body takes, or [along, across] (without legs 1), half: [m ahead, m aside] between the points where it touches the ground }.
   */
  constructor(object, bone, height, radius, cfg = {}) {
    object.rotation.order = 'YXZ';
    this.o = object;
    this.size = height / 1.7;
    this.half = cfg.half || [radius * 0.9, radius * 0.7];
    this.legs = null;
    for (const names of NAMES) {
      const legs = [-1, 1].map((s) => names.map((n) => bone(`${n}${s}`)));
      if (!legs.every((l) => l.every(Boolean))) continue;
      const y = object.getWorldPosition(V()).y;
      this.legs = legs.map(([hip, knee, foot]) => ({ hip, knee, foot, rest: foot.getWorldPosition(V()).y - y, g: undefined, off: 0, load: 0, at: V(), q: Q(), raw: [Q(), Q(), Q()] }));
      break;
    }
    [this.along, this.across] = [cfg.lean ?? (this.legs ? 0 : 1)].flat(); this.across ??= this.along;
    this.w = this.k = this.j = this.drop = this.pitch = this.roll = this.toPitch = this.toRoll = this.wait = 0;
    this.right = V();
  }

  /** The clip mixer only writes what changed: `before` it runs, the legs go back to what it wrote last (not needed under an Inercia). */
  before() { if (this.bent) for (const l of this.legs) { l.hip.quaternion.copy(l.raw[0]); l.knee.quaternion.copy(l.raw[1]); l.foot.quaternion.copy(l.raw[2]); } this.bent = false; }

  /** After the clips, with the object already placed. W.ground(x, z, y) => m; up: standing on its feet; flat: lying on the ground. */
  update(dt, pos, yaw, W, up, flat = false) {
    const o = this.o;
    this.w = damp(this.w, up && this.legs ? 1 : 0, 12, dt);
    this.k = damp(this.k, flat ? 1 : up ? this.along : 0, 9, dt); this.j = damp(this.j, flat ? 1 : up ? this.across : 0, 9, dt);
    if (this.w < 0.01 && this.k < 0.01 && this.j < 0.01) { o.rotation.x = o.rotation.z = this.drop = 0; return; }
    if ((this.wait -= dt) <= 0) { this.wait = 0.05; this.slope(pos, yaw, W); }
    this.pitch = damp(this.pitch, this.toPitch, 11, dt); this.roll = damp(this.roll, this.toRoll, 11, dt);
    o.rotation.x = this.pitch * this.k; o.rotation.z = this.roll * this.j;
    if (this.w >= 0.01) this.stand(dt, pos, yaw, W); else this.drop = 0;
  }

  /** Slope of the ground along and across the body. A wall or a ledge is not a slope. */
  slope(pos, yaw, W) {
    const [L, S] = this.half, s = Math.sin(yaw), c = Math.cos(yaw), h = (x, z, d) => { const g = W.ground(pos.x + x * d, pos.z + z * d, pos.y) - pos.y; return Math.abs(g) < d * 0.9 + 0.12 ? g : 0; };
    this.toPitch = clamp(-Math.atan2(h(s, c, L) - h(-s, -c, L), 2 * L), -MAX, MAX);
    this.toRoll = clamp(Math.atan2(h(c, -s, S) - h(-c, s, S), 2 * S), -MAX, MAX);
  }

  stand(dt, pos, yaw, W) {
    const o = this.o, y = pos.y, far = 0.36 * this.size; let drop = 0, work = 0;
    for (const l of this.legs) {
      l.foot.getWorldPosition(l.at); l.foot.getWorldQuaternion(l.q);
      let g = W.ground(l.at.x, l.at.z, y); if (Math.abs(g - y) > far) g = y;
      l.g = l.g === undefined || Math.abs(l.g - g) > 0.6 ? g : damp(l.g, g, 30, dt);
      l.off = (l.g - y) * this.w; l.load = 1 - clamp((l.at.y - o.position.y - l.rest) / (0.16 * this.size), 0, 1);
      drop = Math.min(drop, l.off * l.load); work += Math.abs(l.off);
    }
    this.drop = damp(this.drop, drop, 10, dt);
    if (work - this.drop < 0.01) return;
    o.position.y += this.drop;
    this.right.set(-Math.cos(yaw), 0, Math.sin(yaw)); this.bent = true;
    for (const l of this.legs) {
      l.raw[0].copy(l.hip.quaternion); l.raw[1].copy(l.knee.quaternion); l.raw[2].copy(l.foot.quaternion);
      _goal.copy(l.at); _goal.y += l.off;
      reach(l.hip, l.knee, l.foot, _goal, this.right);
      const k = l.load * this.w; // the sole along the slope, the rest as the clip left it
      _q.setFromEuler(_e.set(this.pitch * k, yaw, this.roll * k, 'YXZ')).multiply(_g.setFromAxisAngle(_u.set(0, 1, 0), -yaw)).multiply(l.q);
      l.foot.quaternion.copy(l.knee.getWorldQuaternion(_p).invert().multiply(_q));
    }
  }
}
