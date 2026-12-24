// Laboratório de animação, avaliado dentro da página do jogo (scripts/anim-sheet.mjs e anim-metrics.mjs).
// O jogo de verdade roda num chão plano e vazio; as cenas são sequências de comandos com tempo. Expõe window.__lab.
(() => {
  const g = __game, G = g.game, p = g.player, S = G.sword, W = G.weapon, A = g.animator, T = W.T, scene = g.scene, D = Math.PI / 180;
  const V = p.pos.constructor, Q = g.hero.root.quaternion.constructor, dt = 1 / 60;
  // ---------------------------------------------------------------- palco: terreno plano, sem colisores, sem inimigos
  const Y0 = 60, parede = 0.4;
  let inclina = 0, degrau = 0, topo = 0, mar = false;
  const nivel = g.terrain.waterLevel;
  const onda = g.waves?.height.bind(g.waves);
  if (onda) g.waves.height = (x, z, t) => mar ? Y0 + 0.06 * Math.sin(z + t * 1.5) : onda(x, z, t);
  const leme = g.boats.update.bind(g.boats);
  g.boats.update = (d, e) => leme(d, g.boats.active ? eixo : e);
  const chao = (x, z) => Y0 + (mar ? -8 : topo && z >= parede ? topo : 0) + Math.tan(inclina) * z + (degrau ? Math.floor((z + 0.25) / 0.5) * degrau : 0);
  g.terrain.heightAt = chao; g.terrain.slopeAt = () => 1 - Math.cos(inclina); g.terrain.surfaceAt = () => 'grass';
  g.terrain.normalAt = (x, z, o) => (o || new V()).set(0, Math.cos(inclina), -Math.sin(inclina));
  // Um único paredão com quina e patamar. O controlador conserva a captura, o salto,
  // a procura de apoios e a trajetória reais da escalada.
  p.rocks = null;
  g.collision.floorUnder = () => -Infinity;
  g.collision.raycastHit = (origem, dir, far) => {
    if (!topo || dir.z <= 0) return null;
    const d = (parede - origem.z) / dir.z;
    if (d < 0 || d > far || origem.y + d * dir.y > Y0 + topo) return null;
    return { distance: d, point: origem.clone().addScaledVector(dir, d), normal: new V(0, 0, -1) };
  };
  g.collision.floorAt = () => null;
  if (p.colliders) { p.colliders.resolve = (x, z, r, y, o) => { if (o) { o.x = x; o.z = z; } return o || { x, z }; }; p.colliders.topAt = () => -Infinity; }
  G.enemies.clearAll?.();
  const input = g.input, tecla = {}, toque = {};
  input.held = (a) => !!tecla[a];
  input.tapped = (a) => { const v = toque[a]; toque[a] = false; return !!v; };
  const I = window.__auto, eixo = { x: 0, y: 0 }; let correr = false;
  let andar = false, pular = false, esquivar = false;
  I.axes = () => eixo; I.sprintHeld = () => correr; I.walkToggle = () => { const v = andar; andar = false; return v; };
  I.jump = () => { const v = pular; pular = false; return v; }; I.jumpHeld = () => true; I.dash = () => { const v = esquivar; esquivar = false; return v; };
  input.axes = () => eixo;
  g.orbit.basis = () => ({ forward: new V(0, 0, 1), right: new V(-1, 0, 0) });
  const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; void raf;
  document.querySelectorAll('#hud, body > div').forEach((e) => { e.style.display = 'none'; });

  let relogio = 0;
  const impactos = [], strike = G.strike.bind(G);
  G.strike = (nome, indice, ultimo) => {
    impactos.push({ nome, indice, t: relogio });
    return strike(nome, indice, ultimo);
  };
  const passo = (d = dt) => { relogio += d; g.step(d); };
  function limpar() {
    eixo.x = eixo.y = 0; correr = false; for (const k in tecla) tecla[k] = false;
    for (const k in toque) toque[k] = false;
    andar = pular = esquivar = false;
    inclina = degrau = topo = 0;
    mar = false; g.terrain.waterLevel = nivel;
    g.boats.active = null;
    p.walkMode = p.swimming = p.wasSwimming = false;
    p.noClimbT = p.noSwimT = p.leapT = p.jumpBuffer = p.dashCooldown = 0;
    G.actor.set('idle'); G.dead = 0; G.hp = G.maxHp; G.hitStop = 0; G.focus.value = G.focus.max; G.modal = false;
    A.react(null); W.stow(); S.reset(); A.idleTimer = 99; A.curVariant = null; A.demo = null; p.staminaMax = 1e4; p.stamina = 1e4;
    for (const r of Object.keys(A.shotT)) A.shotT[r] = 99;
    A.landT = A.dashT = A.jumpT = 99;
    p.walking = false; p.vel.set(0, 0, 0); p.drive = null; p.dashing = false;
    p.spawnAt(0, Y0, 0, 0); p.yaw = 0;
    g.orbit.snap(p.pos, 0); g.orbit.pitch = 15 * D;
    for (let i = 0; i < 45; i++) passo();
    p.pos.set(0, Y0, 0); p.yaw = 0; p.vel.set(0, 0, 0);
  }
  const armada = () => { S.start('draw'); for (let i = 0; i < 90; i++) passo(); p.pos.set(0, Y0, 0); };
  const golpe = (n) => () => { S.start(n); };
  const frente = () => { eixo.y = 1; }, para = () => { eixo.y = 0; eixo.x = 0; };
  const ataque = () => { toque.attack = true; };
  const M = S.cfg.moves;
  const dur = (n) => M[n].duration;
  const c = (n, nome = n, extra = 0.3) => ({ nome, arma: true, dur: dur(n) + extra, golpe: n, ev: [[0, golpe(n)]] });
  /** Encadeia ataques apertando o botão como o jogador: cada aperto entra na janela de buffer do golpe atual. */
  const combo = (n, primeiro) => {
    const seq = S.combos.slice(0, n); let t = 0; const ev = [];
    if (primeiro) { ev.push([0, golpe(primeiro)]); t = M[primeiro].cancel; seq.forEach((m) => { ev.push([t - 0.05, ataque]); t += M[m].cancel; }); }
    else seq.forEach((m, i) => { ev.push([i ? t - 0.05 : 0, ataque]); t += M[m].cancel; });
    return { arma: !primeiro, dur: t - M[seq.at(-1)].cancel + dur(seq.at(-1)) + 0.45, ev };
  };
  const nadar = () => {
    mar = true; g.terrain.waterLevel = Y0;
    p.spawnAt(0, Y0 - p.swimDepthCfg, 0, 0);
    p.grounded = false;
  };
  const barco = () => {
    nadar();
    const b = g.boats.list[0];
    if (!b) throw new Error('Modelo de barco ausente');
    Object.assign(b, { x: 0, z: 0, yaw: 0, speed: 0 });
    g.boats.board(b);
    for (let i = 0; i < 20; ++i) passo();
  };
  const pedra = (altura) => () => {
    topo = altura;
    p.spawnAt(0, Y0 + 0.36, 0, 0);
    p.grounded = false;
    frente();
  };
  const salto = () => { pular = true; };
  const virar = (s) => () => { eixo.x = s * 0.09; eixo.y = -0.996; };
  const cenas = {
    parada: { dur: 4, ev: [] },
    andar: { dur: 2.2, ev: [[0, () => { andar = true; frente(); }]], fim: () => { andar = true; }, regime: 0.8 },
    correr: { dur: 1.8, ev: [[0, frente]], regime: 0.6 },
    disparar: { dur: 1.8, ev: [[0, () => { frente(); correr = true; }]], regime: 0.8 },
    parar: { dur: 1.7, ev: [[0, frente], [0.8, para]] },
    virar180: { dur: 1.7, ev: [[0, frente], [0.8, () => { eixo.y = -1; }]] },
    virarE: { dur: 1.8, ev: [[0, frente], [0.8, virar(-1)]] },
    virarD: { dur: 1.8, ev: [[0, frente], [0.8, virar(1)]] },
    curva: { dur: 1.9, ev: [[0, frente], [0.5, () => { eixo.x = 0.8; eixo.y = 0.6; }], [0.9, () => { eixo.x = 1; eixo.y = -0.2; }], [1.3, () => { eixo.x = 0.6; eixo.y = -0.9; }]] },
    pular: { dur: 1.2, ev: [[0.05, () => { pular = true; }]] },
    pularCorrendo: { dur: 1.7, ev: [[0, frente], [0.5, () => { pular = true; }]] },
    quedaAlta: { dur: 1.6, ev: [[0, () => { p.pos.y += 6; p.grounded = false; }]] },
    esquiva: { dur: 0.9, ev: [[0.05, () => { frente(); esquivar = true; }], [0.4, para]] },
    guarda: { dur: 2.2, arma: true, ev: [] },
    andarArmada: { dur: 2, arma: true, ev: [[0, frente]], regime: 0.6 },
    rampa: { dur: 2.4, ev: [[0, () => { inclina = 18 * D; andar = true; }], [0.9, frente]], fim: () => { andar = true; } },
    degraus: { dur: 2.4, ev: [[0, () => { degrau = 0.16; andar = true; }], [0.6, frente]], fim: () => { andar = true; } },
    comando: combo(1), combo5: combo(5), saqueCombo: combo(5, 'iai'),
    saque: { dur: dur('draw') + 0.4, ev: [[0, golpe('draw')]], golpe: 'draw' },
    iai: { dur: dur('iai') + 0.4, ev: [[0, golpe('iai')]], golpe: 'iai' },
    guardar: { arma: true, dur: dur('sheathe') + 0.3, ev: [[0, golpe('sheathe')]], golpe: 'sheathe' },
    ...Object.fromEntries(S.combos.map((n) => [n, c(n)])),
    carregado: { arma: true, dur: 0.75 + dur('charged') + 0.35, golpe: 'charged', ev: [[0, () => { tecla.attack = true; S.start('charge'); }], [0.75, () => { tecla.attack = false; }]] },
    aereo: { arma: true, dur: 2.2, golpe: 'air', ev: [[0.05, () => { pular = true; }], [0.4, ataque]] },
    corteDash: { arma: true, dur: 0.35 + dur('dashcut') + 0.3, golpe: 'dashcut', ev: [[0.02, () => { esquivar = true; }], [0.3, ataque]] },
    azul: c('azul'), danca: c('danca'), solar: c('solar'),
    bloqueio: { arma: true, dur: 1.2, golpe: 'block', ev: [[0, () => { tecla.block = true; }], [0.8, () => { tecla.block = false; }]] },
    aparada: { arma: true, dur: 1.3, golpe: 'deflect', ev: [[0, () => { tecla.block = true; }], [0.15, () => { S.guard(); }], [0.85, () => { tecla.block = false; }]] },
    ...Object.fromEntries(['hurt', 'hurtBack'].map((r) => [r, { dur: A.seconds(r) + 0.35, ev: [[0.05, () => A.react(r)]] }])),
    ...Object.fromEntries(['hurt', 'hurtBack'].map((r) => [`${r}Armada`, { arma: true, dur: A.seconds(r) + 0.35, ev: [[0.05, () => A.react(r)]] }])),
    derrubada: { dur: A.seconds('knockdown') + A.seconds('getup') + 0.4, ev: [[0, () => A.react('knockdown')], [A.seconds('knockdown'), () => A.react('getup')]] },
    morte: { dur: A.seconds('death') + 0.3, ev: [[0.05, () => A.react('death')]] },
    ...Object.fromEntries(A.variants.map((v) => [v, { dur: A.seconds(v) + 0.3, ev: [[0, () => {
      A.curVariant = A.lastVariant = v; A.varT = 0; A.start(v);
    }]] }])),
    guardarAndando: { arma: true, dur: dur('sheathe') + 1, ev: [[0, frente], [0.45, golpe('sheathe')]] },
    saqueAndando: { dur: dur('draw') + 1, ev: [[0, frente], [0.45, golpe('draw')]] },
    nadarParada: { inicio: nadar, dur: 2.6, ev: [] },
    nadar: { inicio: nadar, dur: 2.5, ev: [[0.2, frente]] },
    nadarRapido: { inicio: nadar, dur: 2.6, ev: [[0, frente], [0.42, () => { correr = true; }]] },
    saltoAgua: { inicio: nadar, dur: 2.8, ev: [[0, () => { frente(); correr = true; }], [0.9, salto]] },
    parede: { inicio: pedra(8), dur: 2.4, ev: [[0.25, para]] },
    escalada: { inicio: pedra(8), dur: 2.9, ev: [] },
    lateral: { inicio: pedra(8), dur: 2.6, ev: [[0.44, () => { para(); eixo.x = 1; }]] },
    saltoParede: { inicio: pedra(8), dur: 2.5, ev: [[1.08, salto]] },
    borda: { inicio: pedra(1.78), dur: 3.2, ev: [[2.3, para]] },
    planar: { dur: 3.2, inicio: () => { p.spawnAt(0, Y0 + 9, 0, 0); p.grounded = false; },
      ev: [[0, frente], [0.32, salto], [1.15, () => { eixo.x = 0.92; eixo.y = 0.36; }], [2.1, () => { eixo.x = 0; frente(); }]] },
    leme: { inicio: barco, dur: 3, ev: [[0.1, frente], [1, () => { eixo.x = -0.55; }]] },
    deslizar: { dur: 2, ev: [[0, () => { inclina = -55 * D; }]] },
  };
  /** Roda uma cena; `cada(t, estado)` é chamado depois de cada quadro. */
  async function rodar(nome, cada, d = dt) {
    const C = cenas[nome]; if (!C) throw new Error(`cena "${nome}" não existe`);
    limpar(); if (C.arma) armada(); C.inicio?.();
    relogio = 0; impactos.length = 0;
    const ev = C.ev.map((e) => [...e]); let t = 0;
    await cada?.(0, true);
    while (t < C.dur - 1e-6) {
      while (ev.length && ev[0][0] <= t + 1e-6) ev.shift()[1]();
      passo(d); t += d;
      await cada?.(t, false);
    }
    C.fim?.(); passo();
  }
  window.__lab = { g, G, p, S, W, A, T, V, Q, D, dt, scene, cenas, rodar, limpar, armada, passo, Y0, chao, impactos, palco: () => ({ topo, parede, mar, inclina, degrau }) };
})();
