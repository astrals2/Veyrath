/** Places that hurt: blows announced on the ground (delayed strikes) and puddles that slow or burn. */
import * as THREE from 'three';
import { opt } from '../design/loader.js';

const _v = new THREE.Vector3();

export class Areas {
  constructor(M) { this.M = M; this.strikes = []; this.puddles = []; }

  /** o: { pos, follow, wait, delay, radius, damage, burst, sound, warn, source, move } */
  strike(o) { this.strikes.push({ wait: 0, t: 0, ...o, pos: (o.follow?.pos || o.pos).clone() }); }

  /** o: { pos, effect, radius, life, slow (0..1 of speed kept), dps } */
  puddle(o) {
    const pos = o.pos.clone();
    this.puddles.push({ ...o, pos, t: 0, tick: 0.3, h: this.M.fx.play(o.effect, { pos: _v.copy(pos).setY(pos.y + 0.3), radius: o.radius * 1.15, life: o.life }) });
  }

  slowAt(pos, team) {
    let k = 1;
    for (const p of this.puddles) if (p.team !== team && p.slow && Math.hypot(pos.x - p.pos.x, pos.z - p.pos.z) < p.radius && Math.abs(pos.y - p.pos.y) < 1) k = Math.min(k, p.slow);
    return k;
  }

  update(dt) {
    const M = this.M, H = M.hero;
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      if ((s.wait -= dt) > 0) continue;
      if (s.follow) s.pos.copy(s.follow.pos);
      if (!s.h) { s.h = M.fx.play(s.warn || M.look.warn || 'avisoInimigo', { pos: _v.copy(s.pos).setY(s.pos.y + 0.4), radius: s.radius, hold: true, fill: 0 }); s.id = s.h?.id; }
      s.t += dt;
      if (s.h?.id === s.id) s.h.mat.uniforms.uFill.value = Math.min(1, s.t / s.delay);
      if (s.t < s.delay) continue;
      if (s.h?.id === s.id) M.fx.stop(s.h, 0.08);
      M.vfx.emit(s.burst || 'fireBlast', _v.copy(s.pos).setY(s.pos.y + 0.1), null, 1, { radius: s.radius });
      if (s.sound) M.say(s.sound, s);
      if (s.zone) this.puddle({ ...s.zone, pos: s.pos, team: 'enemy' });
      M.shake(s.shake ?? 0.5, s.pos);
      if (H.alive && !s.missed && Math.hypot(H.pos.x - s.pos.x, H.pos.z - s.pos.z) < s.radius + 0.3 && Math.abs(H.pos.y - s.pos.y) < 2.4) M.onHurtPlayer?.(s.damage, s.pos, null, s.move);
      this.strikes.splice(i, 1);
    }
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const p = this.puddles[i];
      if ((p.t += dt) >= p.life) { this.puddles.splice(i, 1); continue; }
      if (!p.dps || (p.tick -= dt) > 0) continue;
      p.tick = 0.5;
      if (p.team === 'enemy' && H.alive && Math.hypot(H.pos.x - p.pos.x, H.pos.z - p.pos.z) < p.radius && Math.abs(H.pos.y - p.pos.y) < 0.6) M.onHurtPlayer?.(p.dps * 0.5, p.pos, null, { tick: 0.5 });
    }
  }

  clear() {
    for (const s of this.strikes) if (s.h?.id === s.id) this.M.fx.stop(s.h);
    for (const p of this.puddles) this.M.fx.stop(p.h);
    this.strikes.length = this.puddles.length = 0;
  }
}
