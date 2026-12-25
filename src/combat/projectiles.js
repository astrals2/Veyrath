/**
 * Things that fly and hit: arrows, stones, slime, the energy wave of the sword. One list for both teams.
 * Looks in `projectiles` of design/game/enemies.json: { shape: 'arrow'|'stone'|'drop'|'none', color, size, tail, effect, hit, sound }.
 */
import * as THREE from 'three';
import { opt } from '../util/opt.js';

const GEO = {
  arrow: (() => { const g = new THREE.CylinderGeometry(0.018, 0.018, 0.85, 6).rotateX(Math.PI / 2); return g; })(),
  head: new THREE.ConeGeometry(0.05, 0.16, 6).rotateX(Math.PI / 2).translate(0, 0, 0.48),
  stone: new THREE.IcosahedronGeometry(1, 1), drop: new THREE.SphereGeometry(1, 14, 10),
};
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _d = [0, 0, 0];

export class Projectiles {
  constructor(M, looks = {}) { this.M = M; this.looks = looks || {}; this.list = []; this.spare = {}; }

  body(kind) {
    const L = this.looks[kind] || {}, free = this.spare[kind]?.pop();
    if (free) return free;
    const mat = new THREE.MeshToonMaterial({ color: L.color || '#ff00ff', emissive: L.glow || '#000000' }), g = new THREE.Group();
    if (L.shape === 'none') return g;
    const m = new THREE.Mesh(GEO[L.shape] || GEO.drop, mat); m.castShadow = true;
    if (L.shape === 'arrow') g.add(m, new THREE.Mesh(GEO.head, new THREE.MeshToonMaterial({ color: L.headColor || '#888888', emissive: L.glow || '#000000' })));
    else { m.scale.setScalar(opt(L.size, 0.3)); g.add(m); }
    return g;
  }

  /** e shoots move m at `target`. m.projectile: { kind, speed, gravity, radius, count, spread, blast, zone, life } */
  fire(e, m, target) {
    const S = m.projectile;
    e.bone(m.bone, _v);
    for (let i = 0; i < opt(S.count, 1); i++) {
      const off = (i - (opt(S.count, 1) - 1) / 2) * ((opt(S.spread, 0) * Math.PI) / 180);
      _w.copy(target); _w.y += S.gravity ? 0.2 : 1;
      if (off) _w.sub(_v).applyAxisAngle(_u.set(0, 1, 0), off).add(_v);
      if (m.markTarget && e.target) _w.copy(e.target);
      else if (m.lock !== undefined) { // flies where the aim line was, not where the hero is now
        const d = Math.hypot(_w.x - _v.x, _w.z - _v.z); _w.x = _v.x + Math.sin(e.yaw + off) * d; _w.z = _v.z + Math.cos(e.yaw + off) * d;
      }
      const flat = Math.hypot(_w.x - _v.x, _w.z - _v.z), T = Math.max(0.15, flat / S.speed), g = opt(S.gravity, 0);
      const vel = new THREE.Vector3((_w.x - _v.x) / T, (_w.y - _v.y) / T + 0.5 * g * T, (_w.z - _v.z) / T);
      this.add({ kind: S.kind, team: 'enemy', pos: _v, vel, gravity: g, radius: opt(S.radius, 0.35), life: opt(S.life, 3), damage: m.damage, blast: S.blast, zone: S.zone, burst: S.burst, sound: S.sound, source: e, move: m });
    }
  }

  /** o: { kind, team, pos, vel, gravity, radius, life, damage, pierce, blast, zone, onHit, onMove, source, move } */
  add(o) {
    const L = this.looks[o.kind] || {}, p = { ...o, pos: o.pos.clone(), vel: o.vel.clone(), body: this.body(o.kind), hits: new Set(), spin: L.shape === 'stone' ? 5 : 0 };
    p.body.position.copy(p.pos);
    this.M.group.add(p.body);
    if (L.tail) { p.tail = this.M.fx.play(L.tail, { pos: p.pos, hold: true }); p.tailId = p.tail?.id; }
    this.list.push(p);
    return p;
  }

  end(p, i) {
    this.M.group.remove(p.body);
    (this.spare[p.kind] ||= []).push(p.body);
    if (p.tail?.id === p.tailId) this.M.fx.stop(p.tail, 0.25);
    p.onEnd?.(p);
    this.list.splice(i, 1);
  }

  impact(p) {
    const M = this.M;
    _d[0] = -p.vel.x; _d[1] = 6; _d[2] = -p.vel.z;
    M.vfx.emit(p.burst || 'arrowHit', p.pos, _d, 1, p.blast ? { radius: p.blast } : null);
    if (p.sound) M.say(p.sound, p);
    if (p.zone) M.areas.puddle({ ...p.zone, pos: _v.copy(p.pos).setY(M.ground(p.pos.x, p.pos.z, p.pos.y)), team: p.team });
    if (p.blast) { M.shake(0.45, p.pos); if (p.team === 'enemy' && !p.missed && p.pos.distanceTo(_v.copy(M.hero.pos).setY(M.hero.pos.y + 0.6)) < p.blast + 0.4) M.onHurtPlayer?.(p.damage, p.pos, null, p.move); }
  }

  update(dt) {
    const M = this.M;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.vel.y -= p.gravity * dt;
      const step = p.vel.length() * dt;
      _w.copy(p.vel).normalize();
      const wall = !p.ghost && (M.collision.raycast(p.pos, _w, step + 0.1) < step + 0.1 || !!M.rocks?.inside(p.pos.x, p.pos.y, p.pos.z));
      p.pos.addScaledVector(p.vel, dt);
      p.life -= dt;
      p.body.position.copy(p.pos);
      if (p.spin) { p.body.rotation.x += p.spin * dt; p.body.rotation.z += p.spin * 0.6 * dt; } else p.body.lookAt(_v.copy(p.pos).add(p.vel));
      if (p.tail?.id === p.tailId) p.tail?.pos.copy(p.pos);
      p.onMove?.(p, dt);
      let done = p.life <= 0;
      if (p.team === 'enemy') {
        const H = M.hero.pos;
        if (M.hero.alive && !done && !p.missed && Math.hypot(p.pos.x - H.x, p.pos.z - H.z) < p.radius + 0.35 && p.pos.y > H.y - 0.2 && p.pos.y < H.y + 1.9) {
          const r = p.blast ? null : M.onHurtPlayer?.(p.damage, _v.copy(p.pos).addScaledVector(p.vel, -0.05), null, p.move, p);
          if (r === 'dodge') { /* flies on */ } else if (r === 'deflect' && p.source) { // sent back to who shot it
            p.team = 'hero'; p.vel.multiplyScalar(-1.25); p.gravity = 0; p.life = 2; p.damage *= 2; p.hits.clear();
            const b = p.source; if (!b.dead) p.vel.copy(b.bone(null, _v)).sub(p.pos).setLength(26);
          } else { this.impact(p); this.end(p, i); continue; }
        }
      } else for (const e of M.list) {
        if (e.dead || e.away || p.hits.has(e)) continue;
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, y = e.pos.y + e.alt;
        if (Math.hypot(dx, dz) > p.radius + e.radius || p.pos.y < y - 1.2 || p.pos.y > y + e.height + 1) continue;
        p.hits.add(e);
        if (p.onHit) p.onHit(e, p);
        else { const d = p.vel.length(); this.impact(p); M.onDeflected?.(e, p.damage, p.vel.x / d, p.vel.z / d); }
        if (!p.pierce) { done = true; break; }
      }
      const floor = M.terrain.heightAt(p.pos.x, p.pos.z);
      if (wall || (!p.ghost && p.pos.y < floor + 0.05)) { p.pos.y = Math.max(p.pos.y, floor + 0.05); this.impact(p); done = true; }
      if (done) this.end(p, i);
    }
  }

  clear() { for (let i = this.list.length - 1; i >= 0; i--) this.end(this.list[i], i); }
}
