// Scenes for scripts/combat-shots.mjs, run inside the page. Each one returns nothing (page screenshot) or a canvas (contact sheet).
(() => {
  const g = window.__game, G = g.game, p = g.player, S = (window.__scenes = {});
  const DT = 1 / 60;
  window.requestAnimationFrame = () => 0; // the scenes drive the clock; no frame is rendered in between
  let cam = null;
  G.onModal = () => {}; // no pointer lock in here
  const orbitUpdate = g.orbit.update;
  g.orbit.update = (...a) => { orbitUpdate(...a); if (cam) applyCam(); };
  function applyCam() {
    if (!cam) return; // the game's own camera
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
    G.duelo.fall.stop(); G.duelo.flow.stop(); G.duelo.since = 9; G.duelo.counter = 0; G.hitStop = 0; // no slow clock or fall left over from the scene before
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
  const heal = () => { G.hp = G.maxHp; G.actor.set('idle'); G.dead = 0; G.duelo.fall.stop(); };
  S.fase3_dragon = async () => { // with the HUD: boss bar, focus bar, ring of fire being charged
    stage(); const e = puppet('dragon', 11); G.focus.value = 70; G.enemies.hit(e, { damage: e.maxHp * 0.72, poise: 0, dx: 0, dz: 1, knock: 0, kind: 'sword', reach: 20 });
    e.roar = false; step(1.2); e.yaw = Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z); view(9, 2.4, p.yaw + Math.PI + 0.5, 2.2, mid(e, 0.35), 50); e.begin(e.moves.nova); step(1.15);
    await new Promise((r) => setTimeout(r, 700)); // the bars fade in by CSS
  };
  S.raios_dragon = () => {
    stage(); const e = puppet('dragon', 11); e.actor.phase = 2; view(11, 2, 2.6, 3, at(e), 46);
    return sheet([['0,4 s', () => { e.begin(e.moves.nova); step(0.4); }], ['1,0 s', () => step(0.6)], ['1,4 s', () => step(0.35)], ['nova', () => step(0.35)]], 2, 800, 600);
  };
  S.elenco = () => { // every common enemy close up, three quarter view
    const frames = []; let e;
    for (const t of ALL.filter((t) => !t.startsWith('dragon'))) frames.push([t, () => { stage(); e = puppet(t, 4 + (BIG[t] || 1)); step(0.5); view(e.height * 2.1, e.height * 0.45, e.yaw + 0.55, e.height * 0.48, at(e), 36); }]);
    return sheet(frames, 5, 480, 480);
  };
  for (const t of ['dragon', 'dragon_young']) S[`morte_${t}`] = () => {
    stage(); const e = puppet(t, 8); step(0.2); view(e.height * 2.4, e.height * 0.7, 1.4, e.height * 0.4, at(e), 44);
    return sheet([['golpe final', () => { G.enemies.hit(e, { damage: 9e9, poise: 0, dx: 0, dz: 1, knock: 5, kind: 'sword', reach: 20, heavy: true }); step(0.1); }], ...[0.3, 0.4, 0.5, 0.5, 0.4, 0.3, 0.3].map((d, i, a) => [`${(0.1 + a.slice(0, i + 1).reduce((x, y) => x + y)).toFixed(1)} s`, () => step(d)])], 4, 480, 360);
  };
  for (const t of ALL) {
    const k = BIG[t] || 1;
    S[`golpes_${t}`] = () => { // each move: telegraph, blow, recovery
      const frames = [], moves = Object.values(G.enemies.moves[t]).filter((m) => !(m.range[1] === 0 && !m.shout));
      stage(); let e;
      for (const m of moves) {
        const back = Math.max(0, -(m.lunge?.distance || 0)); // jumps away: the camera steps back
        const far = Math.min(m.air ? 7 : m.range[1] > 5 ? 6.5 * Math.min(k, 1.6) : 2.2 * k, Math.max(1, m.range[1])) + ({ golem: 1, dragon: 2.4, dragon_young: 1.3 }[t] || 0.4);
        const set = () => { stage(); heal(); if (m.air) p.grounded = true; e = puppet(t, far); if (m.phase > 1) { e.actor.phase = m.phase - 1; } if (m.air && e.flight) { e.flight.up = true; e.alt = e.ai.flight.height; } step(0.05); e.yaw = Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z); view(3 * k + far * 0.6 + 0.4 + back * 0.9, 1.3 * k + 0.5, 1.25, 0.6 * k, back ? at(e) : mid(e, 0.55), 46); e.begin(m); };
        const A = () => e.actor;
        frames.push([`${m.name} preparo`, () => { set(); until(() => A().state === 'windup' && A().t > A().end * 0.8, 4); }]);
        frames.push([`${m.name} golpe`, () => { until(() => A().state !== 'windup', 3); until(() => A().state !== 'active' || A().t > A().end * 0.55, 3); }]);
        frames.push([`${m.name} depois`, () => { until(() => A().state !== 'active', 3); step(m.projectile || m.rain ? 0.5 : 0.1); }]);
      }
      return sheet(frames, 6, 400, 300);
    };
    S[`modelo_${t}`] = () => { // the model from four sides, and its face
      stage(); const e = puppet(t, 3 * k + 5); step(0.6); const h = e.height, turn = (a, d = 1.9, y = 0.35, look = 0.45, f) => () => view(h * d, h * y, e.yaw + a, h * look, f || at(e), 40);
      const face = () => { const b = e.bones?.['Crânio'] || e.bones?.Cabeça; if (!b) return at(e)(); const v = e.bone(b.name); return [v.x, v.y, v.z]; };
      return sheet([['frente', turn(0.5)], ['lado', turn(1.57)], ['costas', turn(3.7)], ['rosto', turn(0.75, 0.55, 0.06, 0, face)]], 2, 800, 600);
    };
    S[`clipes_${t}`] = () => { // locomotion and other clips that are not moves, sampled
      stage(); const e = puppet(t, 3 * k + 5), frames = []; const skip = /^attack/;
      for (const role of Object.keys(e.actions).filter((r) => !r.startsWith('move:') && !skip.test(r))) for (const u of role === 'death' ? [0.15, 0.35, 0.6, 1] : /hit|roar/.test(role) ? [0.5] : [0.2, 0.7]) {
        frames.push([`${role} ${u}`, () => { view(e.height * 2.3, e.height * 0.5, e.yaw + 1.2, e.height * 0.4, at(e), 40); const a = e.play(role, { fade: 0, restart: true }); e.mixer.stopAllAction(); a.play(); a.setEffectiveWeight(1); a.time = a.getClip().duration * u * 0.999; a.timeScale = 0; e.mixer.update(0); g.scene.updateMatrixWorld(true); }]);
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
  // ------------------------------------------------------------------ NPCs
  const N = Object.fromEntries(G.npcs.list.map((n) => [n.id.split('/')[1], n]));
  /** Hero at `ahead` metres in front of the NPC, both alone. */
  const visit = (n, ahead = 3, side = 0) => {
    const s = Math.sin(n.homeYaw), c = Math.cos(n.homeYaw), x = n.home.x + s * ahead + c * side, z = n.home.z + c * ahead - s * side;
    G.closePanel(); stage(x, z, n.homeYaw + Math.PI); G.npcs.endTalk();
    for (const o of G.npcs.list) Object.assign(o, { state: 'post', t: 99, beatT: 99, greetT: 99, say: null, stop: 0, foe: null, stuck: 0 });
    n.pos.copy(n.home); n.yaw = n.homeYaw; G.npcs.hush = 0; G.npcs.play(n, 'idle', 0); step(0.4);
  };
  const pose = (n, role, u) => () => { // the clip alone, frozen
    if (!n.actions[role]) throw new Error(`${n.id}: sem ${role}`);
    n.mixer.stopAllAction(); const a = n.actions[role]; a.reset().play(); a.setEffectiveWeight(1); a.time = a.getClip().duration * u * 0.999; a.timeScale = 0;
    n.lookX = n.lookY = 0; n.mixer.update(0); for (let i = 0; i < 40; i++) n.skirt?.update(DT, n.pos.y, null); g.scene.updateMatrixWorld(true); view(n.height * 2, n.height * 0.45, clear(n.pos, n.yaw + (/walk|flee/.test(role) ? 1.3 : 0.55), n.height * 2, n.height * 0.45), n.height * 0.5, at(n), 40);
  };
  S.npcs_elenco = () => sheet(Object.values(N).map((n) => [n.name, () => { visit(n, 14); pose(n, 'gesture', 0.35)(); }]), 7, 340, 400);
  for (const [k, n] of Object.entries(N)) S[`npc_${k}`] = () => {
    visit(n, 14); const F = [];
    for (const [r, us] of Object.entries({ idle: [0.1], look: [0.3], hands: [0.35], gesture: [0.26, 0.46, 0.66], talk: [0.3], greet: [0.42], walk: [0.05, 0.3], flee: [0.05, 0.3], hide: [0.4], strike: [0.4, 0.55], work0: [0.25], work1: [0.25], work2: [0.42] }))
      if (n.actions[r]) for (const u of us) F.push([`${r} ${u}`, pose(n, r, u)]);
    return sheet(F, 7, 340, 380);
  };
  /** First camera angle, from `yaw`, with nothing between it and the subject. */
  const clear = (at, yaw, dist, h) => {
    for (const a of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, 3.14]) {
      const o = at.clone(); o.y += 1.2; const d = o.clone().set(Math.sin(yaw + a) * dist, h - 1.2, Math.cos(yaw + a) * dist), L = d.length();
      d.normalize(); const side = d.clone().set(d.z, 0, -d.x).multiplyScalar(0.5), eye = o.clone().addScaledVector(d, L);
      if ([-1, 0, 1].every((k) => g.collision.raycast(o.clone().addScaledVector(side, k), d, L + 1) >= L) && !g.collision.touches(eye.x, eye.y - 0.9, eye.z, 0.5, 1.4)) return yaw + a;
    }
    return yaw;
  };
  const facing = (n, a = 0.75) => view(4.6, 1.5, n.homeYaw + a, 1.05, () => [(p.pos.x + n.pos.x) / 2, n.pos.y, (p.pos.z + n.pos.z) / 2], 46);
  for (const [k, n] of Object.entries(N)) { // with the HUD
    S[`saudacao_${k}`] = async () => { visit(n, 3.2); n.greetT = 0; step(0.9); facing(n); step(DT); await new Promise((r) => setTimeout(r, 350)); };
    S[`conversa_${k}`] = async () => { visit(n, 1.5); n.d.effect && step(0.1); G.talk(n); facing(n, 1); step(1.3); await new Promise((r) => setTimeout(r, 350)); };
    S[`perigo_${k}`] = () => { // a fight starts close by
      visit(n, 3); const e = puppet('goblin', -5); e.pos.set(n.home.x + Math.sin(n.homeYaw + 0.5) * 7, n.pos.y, n.home.z + Math.cos(n.homeYaw + 0.5) * 7); e.pos.y = G.enemies.ground(e.pos.x, e.pos.z, n.pos.y); e.brain.rest = 1e9; e.def = { ...e.def, speed: 0.001 };
      view(11, 4.5, clear(n.pos, n.homeYaw + 1.7, 11, 4.5), 0.8, () => [(n.pos.x + e.pos.x) / 2, n.pos.y, (n.pos.z + e.pos.z) / 2], 46); const hp = e.hp, info = {};
      info.golpes = []; let last = hp;
      return sheet([0.3, 0.7, 1, 1, 1.5, 2].map((d, i, a) => [`${a.slice(0, i + 1).reduce((x, y) => x + y).toFixed(1)}s`, () => { step(d, (t) => { if (e.hp < last) info.golpes.push(+(a.slice(0, i).reduce((x, y) => x + y, 0) + t).toFixed(1)); last = e.hp; }); const m = n.pos.clone().lerp(e.pos, 0.5); view(5.5, 3.2, clear(m, n.homeYaw + 1.7, 5.5, 3.2), 0.8, () => [m.x, m.y, m.z], 52); Object.assign(info, { estado: n.state, casa: +n.pos.distanceTo(n.home).toFixed(1), dano: hp - e.hp }); }]), 3, 480, 360, info);
    };
  }
  /** Skirts and aprons: idle, walk, flight and hiding of one villager of each cut, with the cloth simulated. */
  for (const [name, who] of Object.entries({ panos_a: ['mestra-ines', 'lia', 'ferreira', 'guardia'], panos_b: ['arquivista', 'romeira', 'nilo', 'prisioneiro'], panos_c: ['espectro', 'barqueira', 'mercador', 'moleiro'] })) S[name] = () => sheet(who.flatMap((k) => ['walk', 'walk', 'flee', 'flee', 'hide'].map((role, i) => [`${k} ${role}`, () => {
    const n = N[k]; if (!i) visit(n, 14); const run = role === 'flee', v = (n.d.gait?.[role] || 0);
    if (!i || role !== ['walk', 'walk', 'flee', 'flee', 'hide'][i - 1]) { n.pos.copy(n.home); G.npcs.play(n, role, 0); }
    const T = role === 'hide' ? 1.2 : (n.actions[role].getClip().duration) * (i % 2 ? 1.5 : 2);
    for (let t = 0; t < T; t += DT) { n.pos.x += Math.sin(n.yaw) * v * DT; n.pos.z += Math.cos(n.yaw) * v * DT; G.npcs.settle(n, DT, p.pos, 9); }
    view(2.7, 0.9, clear(n.pos, n.homeYaw + 0.9, 2.7, 0.9), 0.75, at(n), 40);
  }])), 5, 300, 380);
  /** One simulated minute with the hero 20 m away: who walked, how far, any NaN or sinking. */
  S.rotina_npcs = () => {
    stage(); const out = {};
    for (const loc of new Set(G.npcs.list.map((n) => n.loc))) {
      const L = G.npcs.list.filter((n) => n.loc === loc); visit(L[0], 20); for (const n of L) { n.t = Math.random() * 6; n.beatT = 1; }
      const seen = L.map(() => ({ far: 0, beats: new Set(), states: new Set(), steps: 0, slip: 0 }));
      for (let i = 0; i < 60 / 0.05; i++) {
        G.npcs.update(0.05, p.pos);
        L.forEach((n, j) => { const o = seen[j]; o.far = Math.max(o.far, n.pos.distanceTo(n.home)); o.beats.add(n.role); o.states.add(n.state); if (n.state === 'walk') o.steps++; if (!Number.isFinite(n.pos.x + n.pos.y)) o.nan = true; o.sink = Math.max(o.sink || 0, Math.abs(n.pos.y - G.enemies.ground(n.pos.x, n.pos.z, n.pos.y))); });
      }
      L.forEach((n, j) => { const o = seen[j]; out[n.id.split('/')[1]] = `${o.far.toFixed(1)}m ${[...o.beats].join('+')}${o.nan ? ' NaN' : ''}${o.sink > 0.25 ? ` afunda ${o.sink.toFixed(2)}` : ''}`; });
    }
    stage(); return { out };
  };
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
  S.circulo = special('danca', [0.14, 0.2, 0.42, 0.56, 0.84, 1.18, 1.5, 1.68, 1.76, 1.9], [6.2, 2.6, 1.15, 0.9], 2.6);
  S.investida_solar = special('solar', [0.14, 0.26, 0.36, 0.48, 0.55, 0.64, 0.74, 0.95], [7, 2.4, 1.2, 0.9], 6);
  S.carga = () => { // energy on the blade, from three sides
    const F = [], info = {}; for (const [n, t] of [['azul', 0.8], ['solar', 0.3]]) for (const y of [0, 1.6, 3.6]) F.push([`${n} ${y}`, () => { duel(null, 0, [3.4, 1.7, y, 1]); G.special(n); T(t, n)(); info[n + y] = [G.weapon.bladePoint(0, p.pos.clone()).sub(p.pos).toArray().map((v) => +v.toFixed(2)), G.weapon.bladePoint(1, p.pos.clone()).sub(p.pos).toArray().map((v) => +v.toFixed(2)), g.vfx.fx.live.map((h) => h.def.type)]; }]);
    return sheet(F, 3, 480, 400, info);
  };
  for (const t of ['dragon', 'dragon_young']) S[`sopro_${t}`] = () => { // the breath as it leaves, sweeps and dies
    stage(); const e = puppet(t, t === 'dragon' ? 9 : 6.5); step(0.2); view(13, 3.6, 1.35, 1.2, mid(e, 0.45), 46); e.begin(e.moves.sopro); until(() => e.state === 'active', 3);
    return sheet([0.25, 0.4, 0.5, 0.5, 0.35, 0.4].map((d, i) => [`${i + 1}`, () => { step(d); heal(); }]), 3, 640, 400);
  };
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
  /** HUD of a common fight: small bars over the wounded, focus bar, numbers. */
  S.hud_luta = async () => {
    stage(); G.sword.reset(); G.sword.state = 'ready'; G.focus.value = 62;
    const l = [['goblin', 4, 1.6], ['skeleton', 5.5, -1.6], ['wolf', 7, 3.5]].map(([t, a, b]) => { const s = spawn(t, a, b); s.brain.rest = 1e9; s.actor.set('aggro'); return s; });
    l.forEach((e, i) => { e.actor.hp = e.actor.maxHp * [0.35, 0.7, 0.9][i]; });
    step(0.8); G.damage(l[0], { damage: 14, poise: 0, dx: 0, dz: 1, knock: 0, kind: 'sword', reach: 9 }); step(0.12);
    await new Promise((r) => setTimeout(r, 400));
  };
  /** The game's own camera: free, against a small one, a big one, during a breath and on a hit. */
  S.camera_luta = () => {
    const info = {}, k = (n) => { info[n] = [+g.camera.position.distanceTo(p.pos).toFixed(2), +g.orbit.fightK.toFixed(2)]; }; let e;
    const back = () => { stage(); G.sword.reset(); G.sword.state = 'ready'; };
    return sheet([
      ['livre', () => { back(); step(1); k('livre'); }],
      ['goblin', () => { back(); e = spawn('goblin', 4); for (let i = 0; i < 90; i++) { heal(); g.step(DT); } k('goblin'); }],
      ['acerto', () => { p.yaw = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); e.actor.hp = 1e4; until(() => G.punch > 0.1, 0.1); G.landed(0.04); step(0.12); k('acerto'); }],
      ['dragão', () => { back(); e = puppet('dragon', 9); step(0.1); e.actor.set('aggro'); G.bossNow = e; step(1.6); k('dragao'); }],
      ['sopro', () => { G.enemies.list[0].begin(e.moves.sopro); step(1.6); k('sopro'); }],
      ['investida', () => { back(); e = puppet('dragon', 14); e.actor.set('aggro'); G.bossNow = e; step(1); e.begin(e.moves.investida); step(0.9); k('investida'); }],
    ], 3, 640, 400, info);
  };
  /** Free fights with a hero that only stands: how often each enemy attacks and hits, any NaN or body stuck. */
  /** Cost of a crowded fight: simulated and drawn frame, draw calls, live effects, growth of the scene. */
  S.custo = () => {
    stage(); for (const [t, a, b] of [['dragon', 10, 0], ['wolf', 6, -3], ['wolf', 6, 3], ['goblin', 5, -1], ['goblin_archer', 11, 5], ['skeleton', 7, 1]]) spawn(t, a, b);
    let sim = 0, worst = 0, fx = 0, calls = 0, tris = 0, n = 0; const count = () => { let c = 0; g.scene.traverse(() => c++); return c; };
    step(4, heal); const c0 = count(), m0 = g.renderer.info.memory.geometries;
    for (let i = 0; i < 900; i++) { heal(); const t = performance.now(); G.actor.update(DT); G.enemies.update(DT, p); g.vfx.fx.update(DT); const d = performance.now() - t; sim += d; worst = Math.max(worst, d); fx = Math.max(fx, g.vfx.fx.live.length);
      if (i % 180 === 0) { g.renderer.info.autoReset = false; g.renderer.info.reset(); g.composer.render(); calls = Math.max(calls, g.renderer.info.render.calls); tris = Math.max(tris, g.renderer.info.render.triangles); n++; } }
    const out = { simMedioMs: +(sim / 900).toFixed(3), simPiorMs: +worst.toFixed(2), efeitosVivos: fx, drawCalls: calls, triangulos: tris, objetos: [c0, count()], geometrias: [m0, g.renderer.info.memory.geometries] };
    stage(); return { out };
  };
  /** Lowest point of each body lying down or dead, metres from the ground (0 = touches). */
  S.caidos = () => {
    const out = {}, box = new p.pos.constructor(), low = (e) => { let y = 1e9; e.object.updateMatrixWorld(true); e.object.traverse((o) => { if (!o.isSkinnedMesh || !o.visible) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) { o.getVertexPosition(i, box).applyMatrix4(o.matrixWorld); y = Math.min(y, box.y - g.terrain.heightAt(box.x, box.z)); } }); return +y.toFixed(2); };
    for (const t of ALL.filter((t) => !/dragon|golem|chief/.test(t))) {
      stage(); const e = puppet(t, 5); step(0.2); const r = [low(e)]; G.enemies.hit(e, { damage: 1, poise: 0, dx: 0, dz: 1, knock: 14, kind: 'sword', reach: 20, heavy: true });
      for (const d of [0.3, 0.35, 0.15, 0.15]) { step(d); r.push([low(e), +e.alt.toFixed(2), e.actor.state]); }
      out[t] = r;
    }
    stage(); return { out };
  };
  /** Whole fights through the real inputs: the hero walks up, cuts, casts and dashes until somebody falls. */
  /** The boss gives up, goes home, lands and is whole again. */
  S.volta = () => {
    stage(); const e = spawn('dragon', 20); step(0.5); G.enemies.hit(e, { damage: e.maxHp * 0.5, poise: 0, dx: 0, dz: 1, knock: 0, kind: 'sword', reach: 30 }); step(1);
    e.flight.up = true; e.alt = 5; e.home.set(e.pos.x + 25, e.pos.y, e.pos.z); const fase = e.actor.phase; p.spawnAt(-60, null, 60, 0); step(16);
    const out = { faseAntes: fase, fase: e.actor.phase, estado: e.state, alt: +e.alt.toFixed(2), vida: e.actor.hp / e.actor.maxHp, casa: +e.pos.distanceTo(e.home).toFixed(1) }; stage(); return { out };
  };
  /** Frames in which a body stands inside a rock: groups that leap and bosses that dive at a hero with rocks behind. */
  S.dentro_da_pedra = () => {
    const out = {};
    for (const t of ['wolf', 'slime_red', 'goblin', 'golem', 'dragon_young']) {
      stage(); const home = p.pos.clone(), n = BIG[t] ? 1 : 4; for (let i = 0; i < n; i++) spawn(t, 8 + i, i * 2 - 3);
      let dentro = 0, total = 0; const onde = [];
      for (let i = 0; i < 60 * 60; i++) {
        if (i % 180 === 0) { const a = i / 180 * 1.3; p.spawnAt(home.x + Math.sin(a) * 5, null, home.z + Math.cos(a) * 5, 0); }
        heal(); G.actor.update(DT); G.enemies.update(DT, p);
        for (const e of G.enemies.list) { total++; if (p.colliders.inside(e.pos.x, e.pos.y + 0.3, e.pos.z)) { dentro++; if (onde.length < 3) onde.push([+e.pos.x.toFixed(1), +e.pos.z.toFixed(1), e.state]); } }
      }
      out[t] = { dentro, total, onde };
    }
    stage(); return { out };
  };
  /** Goblins that start behind a fence or house: how many reach the hero in 15 s, with and without the plan of Nav. */
  S.contornar = () => {
    const E = G.enemies, N = E.nav, real = N.heading.bind(N), out = {}; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const pairs = [];
    for (const L of g.locations.list) { let got = 0;
      for (let k = 0; k < 60 && got < 4; k++) {
        const a = rnd() * 6.28, r = rnd() * L.radius * 0.8, x = L.position[0] + Math.sin(a) * r, z = L.position[1] + Math.cos(a) * r, b = rnd() * 6.28, d = 6 + rnd() * 5, X = x + Math.sin(b) * d, Z = z + Math.cos(b) * d;
        const y = g.terrain.heightAt(x, z), Y = g.terrain.heightAt(X, Z), h = E.stand(x, z, y, false), H = E.stand(X, Z, Y, false);
        if (h === null || H === null || N.clear(x, z, h, X, Z, 0)) continue;
        const t = performance.now(), w = N.find(x, z, h, X, Z, 0), ms = performance.now() - t;
        if (w?.whole) { pairs.push([L.id, x, h, z, X, H, Z, ms]); got++; }
      } }
    const T = pairs.map((q) => q[7]).sort((a, b) => a - b); out.pares = pairs.length; out.buscaMs = { mediana: +T[T.length >> 1].toFixed(2), pior: +T.at(-1).toFixed(2) };
    for (const on of [false, true]) {
      N.heading = on ? real : () => null; let ok = 0, sum = 0, worst = 0; const fail = [];
      for (const [id, x, h, z, X, H, Z] of pairs) {
        E.clearAll(); p.pos.set(X, H, Z); const e = E.spawn('goblin', x, h, z); e.noloot = true; e.home.set(x, h, z); e.actor.set('aggro'); let t = 0;
        for (; t < 15; t += DT) { heal(); e.brain.rest = 0.2; e.actor.set('aggro'); const c = performance.now(); E.update(DT, p); worst = Math.max(worst, performance.now() - c); if (Math.hypot(e.pos.x - X, e.pos.z - Z) < 2.2) break; }
        if (t < 15) { ok++; sum += t; } else fail.push([id, +x.toFixed(1), +z.toFixed(1), +X.toFixed(1), +Z.toFixed(1), +e.pos.x.toFixed(1), +e.pos.z.toFixed(1)]);
      }
      out[on ? 'com' : 'sem'] = { chegou: ok, segundos: +(sum / ok).toFixed(1), piorQuadroMs: +worst.toFixed(1), falhas: fail.slice(0, 8) };
    }
    N.heading = real; stage(); return { out };
  };
  S.luta_completa = () => {
    const out = {};
    for (const [t, lim] of [...ALL.filter((t) => !/dragon|golem|chief/.test(t)).map((t) => [t, 60]), ['golem', 90], ['goblin_chief', 100], ['dragon_young', 200], ['dragon', 200]]) {
      stage(); G.focus.value = 0; const e = spawn(t, 8), seen = new Set(), used = {}, bar = { on: 0 }; let time = 0, mortes = 0, nan = 0, far = 0, press = null; const hp0 = G.dead;
      g.input.tapped = (a) => a === press; const V = p.pos.constructor, basis = g.orbit.basis; g.orbit.basis = () => { const y = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); return { forward: new V(Math.sin(y), 0, Math.cos(y)), right: new V(-Math.cos(y), 0, Math.sin(y)) }; };
      window.__auto.axes = () => ({ x: 0, y: Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > e.radius + 1.6 ? 1 : 0 });
      for (let i = 0; i < lim * 60 && !e.dead; i++) {
        press = null; const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
        if (G.dead > 0) { mortes++; G.dead = 0; G.hp = G.maxHp; G.actor.set('idle'); }
        if (i % 9 === 0 && d < e.radius + 3) { press = G.focus.value >= 60 ? ['danca', 'azul', 'solar'][(i / 9) % 3] : 'attack'; }
        if (i % 9 === 4 && ['active'].includes(e.state)) press = 'dash';
        const f0 = G.focus.value; g.step(DT); time += DT; if (G.focus.value < f0 - 20) used[G.sword.state] = (used[G.sword.state] || 0) + 1;
        seen.add(e.actor.phase); if (G.bossNow === e) bar.on++; far = Math.max(far, e.pos.distanceTo(p.pos)); if (!Number.isFinite(p.pos.x + e.pos.x + g.camera.position.x)) nan++;
      }
      const dead = e.dead; g.input.tapped = () => false; window.__auto.axes = () => ({ x: 0, y: 0 }); g.orbit.basis = basis; step(4);
      out[t] = { venceu: dead, vida: Math.round(e.actor.hp), tempo: +time.toFixed(1), quedas: mortes, fases: [...seen], especiais: used, barra: bar.on > 0, barraDepois: !!G.boss(), sumiu: !G.enemies.list.includes(e), distMax: +far.toFixed(1), nan };
    }
    stage(); return { out };
  };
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
