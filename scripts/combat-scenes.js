// Scenes for scripts/combat-shots.mjs, run inside the page. Each one returns nothing (page screenshot) or a canvas (contact sheet).
(() => {
  const g = window.__game, G = g.game, p = g.player, S = (window.__scenes = {});
  const DT = 1 / 60;
  window.requestAnimationFrame = () => 0; // the scenes drive the clock; no frame is rendered in between
  let cam = null;
  const orbitUpdate = g.orbit.update;
  g.orbit.update = (...a) => { orbitUpdate(...a); if (cam) applyCam(); };
  function applyCam() {
    const c = g.camera, t = cam.target ? cam.target() : [p.pos.x, p.pos.y, p.pos.z], y = cam.yaw;
    c.fov = cam.fov || 40; c.updateProjectionMatrix();
    c.position.set(t[0] + Math.sin(y) * cam.dist, t[1] + cam.h, t[2] + Math.cos(y) * cam.dist);
    const floor = g.terrain.heightAt(c.position.x, c.position.z) + 0.3;
    if (c.position.y < floor) c.position.y = floor;
    c.lookAt(t[0], t[1] + (cam.look ?? 1), t[2]); c.updateMatrixWorld();
  }
  const step = (s, each) => { for (let i = 0, n = Math.max(1, Math.round(s / DT)); i < n; i++) { each?.(i * DT); g.step(DT); } };
  const until = (f, max = 6) => { let t = 0; while (!f() && t < max) { g.step(DT); t += DT; } return t; };
  /** Clean stage: no enemies, hero healthy at a spot facing `yaw`. */
  function stage(x = -60, z = 200, yaw = 0) {
    cam = null; G.enemies.clearAll?.(); G.enemies.random = false; G.dead = 0; G.hp = G.maxHp; G.invuln = 0;
    g.input.held = () => false; g.input.tapped = () => false;
    window.__auto.axes = () => ({ x: 0, y: 0 });
    p.spawnAt(x, null, z, yaw); g.orbit.snap(p.pos, yaw); step(0.2);
    for (const el of document.querySelectorAll('.hud-hint,.hud-hints')) el.style.display = 'none';
  }
  const spawn = (type, ahead = 5, side = 0) => {
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), x = p.pos.x + s * ahead + c * side, z = p.pos.z + c * ahead - s * side;
    const e = G.enemies.spawn(type, x, g.terrain.heightAt(x, z), z); e.yaw = p.yaw + Math.PI; e.noloot = true; return e;
  };
  const view = (dist, h, yaw, look, target, fov) => { cam = { dist, h, yaw, look, target, fov }; };
  const mid = (e, k = 0.5) => () => [p.pos.x + (e.pos.x - p.pos.x) * k, p.pos.y, p.pos.z + (e.pos.z - p.pos.z) * k];
  const at = (e) => () => [e.pos.x, e.pos.y, e.pos.z];
  /** Contact sheet: frames = [[label, advance()], ...] */
  function sheet(frames, cols = 4, w = 480, h = 360, info) {
    const c = document.createElement('canvas'); c.width = cols * w; c.height = Math.ceil(frames.length / cols) * h;
    const x = c.getContext('2d'), cv = g.renderer.domElement;
    frames.forEach(([label, go], i) => {
      go(); applyCam(); g.composer.render();
      const s = Math.min(cv.width / w, cv.height / h), sw = w * s, sh = h * s, X = (i % cols) * w, Y = Math.floor(i / cols) * h;
      x.drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, X, Y, w, h);
      x.font = '600 15px sans-serif'; x.fillStyle = '#000a'; x.fillRect(X, Y, x.measureText(label).width + 12, 22); x.fillStyle = '#fff'; x.fillText(label, X + 6, Y + 16);
    });
    c.info = info;
    return c;
  }
  Object.assign(window, { __k: { g, G, p, S, step, until, stage, spawn, view, mid, at, sheet, applyCam } });
  window.__runScene = async (name) => {
    const t0 = performance.now(), r = await S[name](), t1 = performance.now();
    if (r instanceof HTMLCanvasElement) return { png: r.toDataURL('image/png'), info: r.info };
    applyCamIf(); g.composer.render();
    return { info: { sim: Math.round(t1 - t0), render: Math.round(performance.now() - t1), ...r } };
  };
  const applyCamIf = () => { if (cam) { g.step(0.0001); } };

  const ALL = Object.keys(g.design.enemies.enemies), BIG = { golem: 2, goblin_chief: 1.5, dragon_young: 2.2, dragon: 3.4 };
  S.linha = () => { // every enemy side by side
    stage(); let x = -13; ALL.map((t) => { const e = spawn(t, 9, x); x += t === 'golem' || t === 'dragon_young' ? 3.6 : t === 'goblin_chief' ? 3 : 2; return e; });
    step(0.1); view(17, 5, 0.0, 1, null, 60);
  };
  /** An enemy that only does what the scene asks. */
  const puppet = (type, ahead) => { const e = spawn(type, ahead); e.actor.set('aggro'); e.brain.rest = 1e9; e.camp = null; return e; };
  const heal = () => { G.hp = G.maxHp; G.actor.set('idle'); G.dead = 0; };
  for (const t of ALL) {
    const k = BIG[t] || 1;
    S[`golpes_${t}`] = () => { // each move: telegraph, blow, recovery
      const frames = [], moves = Object.values(G.enemies.moves[t]).filter((m) => !(m.range[1] === 0 && !m.shout));
      stage(); let e;
      for (const m of moves) {
        const far = Math.min(m.air ? 7 : m.range[1] > 5 ? 6.5 * Math.min(k, 1.6) : 2.2 * k, Math.max(1, m.range[1])) + ({ golem: 1, dragon: 2.4, dragon_young: 1.3 }[t] || 0.4);
        const set = () => { stage(); heal(); if (m.air) p.grounded = true; e = puppet(t, far); if (m.phase > 1) { e.actor.phase = m.phase - 1; } if (m.air && e.flight) { e.flight.up = true; e.alt = e.ai.flight.height; } step(0.05); e.yaw = Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z); view(4.6 * k + far * 0.7, 2.2 * k + 0.6, 1.25, 0.6 * k, mid(e, 0.55), 46); e.begin(m); };
        const A = () => e.actor;
        frames.push([`${m.name} preparo`, () => { set(); until(() => A().state === 'windup' && A().t > A().end * 0.8, 4); }]);
        frames.push([`${m.name} golpe`, () => { until(() => A().state !== 'windup', 3); until(() => A().state !== 'active' || A().t > A().end * 0.55, 3); }]);
        frames.push([`${m.name} depois`, () => { until(() => A().state !== 'active', 3); step(m.projectile || m.rain ? 0.5 : 0.1); }]);
      }
      return sheet(frames, 6, 400, 300);
    };
    S[`reacao_${t}`] = () => { // light hit, stagger, thrown or broken, death
      stage(); const e = puppet(t, 2.4 * k); e.def = { ...e.def }; step(0.1); view(4.4 * k + 1, 2 * k, 1.2, 0.6 * k, at(e), 46);
      const hit = (o) => G.enemies.hit(e, { damage: 5, poise: 5, dx: 0, dz: 1, knock: 5, kind: 'sword', reach: 9, ...o });
      return sheet([
        ['parado', () => step(0.1)], ['golpe leve', () => { hit({}); step(0.05); }], ['recuo', () => step(0.1)],
        ['desequilíbrio', () => { step(0.4); hit({ poise: 999, heavy: true }); step(0.3); }], ['arremesso', () => { step(1.5); hit({ knock: 14, heavy: true }); step(0.25); }],
        ['no chão', () => step(0.5)], ['morte', () => { step(1.6); hit({ damage: 1e5, final: true, knock: 9, heavy: true }); step(0.3); }], ['morte 2', () => step(0.5)], ['morte 3', () => step(e.deathT * 0.4)], ['sumindo', () => step(e.deathT * 0.25)],
      ], 5, 420, 320);
    };
  }
  /** Hero with the sword out in front of a puppet; the camera stays on the fight. */
  const duel = (type = 'goblin', ahead = 2.6, v = [4.6, 1.9, 1.15, 0.9]) => {
    stage(); G.sword.reset(); G.sword.state = 'ready'; G.focus.value = 100;
    const e = type && puppet(type, ahead); if (e) { e.actor.hp = e.actor.maxHp = 1e4; e.actor.cfg = { ...e.actor.cfg, poise: 1e9 }; e.actor.poise = e.actor.maxPoise = 1e9; }
    step(0.15); view(v[0], v[1], v[2], v[3], e ? mid(e, 0.4) : null, v[4] || 46);
    return e;
  };
  const T = (t, name) => () => until(() => G.sword.state === name && G.sword.t >= t, 4);
  S.combo = () => { // the five cuts: just before, on and after the blow
    duel(); const F = [], M = g.design.weapon.moves;
    for (let i = 1; i <= 5; i++) { const n = `slash${i}`, h = M[n].hit;
      F.push([`${i} antes`, () => { if (i === 1) G.sword.press(); T(h * 0.6, n)(); }], [`${i} golpe`, T(h + 0.03, n)], [`${i} depois`, () => { G.sword.queued = i < 5; T(h + 0.1, n)(); }]); }
    return sheet(F, 6, 400, 300);
  };
  const special = (name, times, v, ahead = 4) => () => {
    duel('goblin', ahead, v); return sheet(times.map((t, i) => [`${name} ${t.toFixed(2)}s`, () => { if (!i) G.special(name); T(t, name)(); }]), 4, 480, 360);
  };
  S.lamina_azul = special('azul', [0.2, 0.7, 1.15, 1.26, 1.32, 1.42, 1.55, 1.8], [7.5, 2.4, 1.2, 0.9], 7);
  S.danca_fogo = special('danca', [0.14, 0.2, 0.42, 0.56, 0.84, 1.18, 1.5, 1.68, 1.76, 1.9], [6.2, 2.6, 1.15, 0.9], 2.6);
  S.investida_solar = special('solar', [0.14, 0.26, 0.36, 0.48, 0.55, 0.64, 0.74, 0.95], [7, 2.4, 1.2, 0.9], 6);
  S.queda = () => {
    duel('goblin', 1.6, [6, 2, 1.15, 1.4]); p.vel.y = 9; p.grounded = false; let t0;
    return sheet([['salto', () => step(0.35)], ['preso no ar', () => { G.sword.press({ air: true }); step(0.14); }], ['giro', () => step(0.12)], ['queda', () => step(0.1)], ['impacto', () => { until(() => p.grounded, 3); step(0.04); }], ['+0.1', () => step(0.1)], ['+0.25', () => step(0.15)], ['+0.5', () => step(0.25)]], 4, 480, 360);
  };
  S.defesa = () => {
    const e = duel('goblin', 2, [4, 1.7, 1.2, 0.9]);
    const log = [], hit = () => { G.actor.invuln = 0; log.push(G.hurt(10, e.pos, e, { poise: 10, knock: 3 }), +G.sword.guardAge.toFixed(2), G.sword.state); };
    return sheet([['guarda', () => { g.input.held = (a) => a === 'block'; step(0.5); }], ['bloqueio', () => { hit(); step(0.05); }], ['desvio', () => { g.input.held = () => false; step(0.4); g.input.held = (a) => a === 'block'; step(0.1); hit(); step(0.05); }], ['desvio +0.1', () => step(0.1)]], 4, 480, 360, log);
  };
  S.grupo = () => { // a pack against a hero that stands still, from above
    stage(); for (const [t, a, b] of [['wolf', 8, -2], ['wolf', 8, 2], ['wolf', 10, 0], ['wolf', 9, 4]]) spawn(t, a, b);
    view(9, 9, Math.PI, 0.5, null, 55);
    return sheet(Array.from({ length: 12 }, (_, i) => [`${(i * 0.8).toFixed(1)}s`, () => { step(0.8); heal(); }]), 4, 480, 360);
  };
  /** Free fights with a hero that only stands: how often each enemy attacks and hits, any NaN or body stuck. */
  S.medidas = () => { // only the fight is simulated, not the world: 25 s per enemy in a blink
    const out = {};
    for (const t of ALL) {
      stage(); const e = spawn(t, 6), n = {}; let taken = 0, hits = 0, bad = 0;
      const h0 = G.hurt; G.hurt = function (d, ...a) { const r = h0.call(this, d, ...a); if (r === 'hit') { taken += d; hits++; } return r; };
      const b0 = e.begin; e.begin = function (m) { n[m.name] = (n[m.name] || 0) + 1; b0.call(this, m); };
      for (let i = 0; i < 1500; i++) { heal(); G.actor.update(DT); G.enemies.update(DT, p); g.vfx.fx.update(DT); if (!Number.isFinite(e.pos.x + e.pos.y + e.alt + e.yaw)) bad++; }
      G.hurt = h0; out[t] = { golpes: n, acertos: hits, dano: Math.round(taken), estado: e.state, fase: e.actor.phase, alt: +e.alt.toFixed(1), nan: bad };
    }
    stage(); console.info(JSON.stringify(out)); return { out };
  };
})();
