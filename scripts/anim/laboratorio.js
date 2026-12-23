// Laboratório de animação, avaliado dentro da página do jogo (scripts/anim-sheet.mjs e anim-metrics.mjs).
// O jogo de verdade roda num chão plano e vazio; as cenas são sequências de comandos com tempo. Expõe window.__lab.
(() => {
  const g = __game, G = g.game, p = g.player, S = G.sword, W = G.weapon, A = g.animator, T = W.T, scene = g.scene, D = Math.PI / 180;
  const V = p.pos.constructor, Q = g.hero.root.quaternion.constructor, dt = 1 / 60;
  // ---------------------------------------------------------------- palco: terreno plano, sem colisores, sem inimigos
  const Y0 = 60; let inclina = 0, degrau = 0;
  const chao = (x, z) => Y0 + Math.tan(inclina) * z + (degrau ? Math.floor((z + 0.25) / 0.5) * degrau : 0);
  g.terrain.heightAt = chao; g.terrain.slopeAt = () => 0; g.terrain.surfaceAt = () => 'grass';
  g.terrain.normalAt = (x, z, o) => (o || new V()).set(0, 1, 0);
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

  const parado = new V(0, Y0, 0);
  let relogio = 0;
  const passo = (d = dt) => { relogio += d; g.step(d); };
  function limpar() {
    eixo.x = eixo.y = 0; correr = false; for (const k in tecla) tecla[k] = false;
    inclina = 0; degrau = 0;
    G.actor.set('idle'); G.dead = 0; G.hp = G.maxHp; G.hitStop = 0; G.focus.value = G.focus.max; G.modal = false;
    A.react(null); W.stow(); S.reset(); A.idleTimer = 99; A.curVariant = null; A.demo = null; p.staminaMax = 1e4; p.stamina = 1e4;
    for (const r of Object.keys(A.shotT)) A.shotT[r] = 99;
    A.landT = A.dashT = A.jumpT = 99;
    p.walking = false; p.vel.set(0, 0, 0); p.drive = null; p.dashing = false;
    p.spawnAt(0, Y0, 0, 0); p.yaw = 0;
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
  const cenas = {
    parada: { dur: 4, ev: [] },
    andar: { dur: 2.2, ev: [[0, () => { andar = true; frente(); }]], fim: () => { andar = true; }, regime: 0.8 },
    correr: { dur: 1.8, ev: [[0, frente]], regime: 0.6 },
    disparar: { dur: 1.8, ev: [[0, () => { frente(); correr = true; }]], regime: 0.8 },
    parar: { dur: 1.7, ev: [[0, frente], [0.8, para]] },
    virar180: { dur: 1.7, ev: [[0, frente], [0.8, () => { eixo.y = -1; }]] },
    curva: { dur: 1.9, ev: [[0, frente], [0.5, () => { eixo.x = 0.8; eixo.y = 0.6; }], [0.9, () => { eixo.x = 1; eixo.y = -0.2; }], [1.3, () => { eixo.x = 0.6; eixo.y = -0.9; }]] },
    pular: { dur: 1.2, ev: [[0.05, () => { pular = true; }]] },
    pularCorrendo: { dur: 1.7, ev: [[0, frente], [0.5, () => { pular = true; }]] },
    quedaAlta: { dur: 1.6, ev: [[0, () => { p.pos.y += 6; p.grounded = false; }]] },
    esquiva: { dur: 0.9, ev: [[0.05, () => { frente(); esquivar = true; }], [0.4, para]] },
    guarda: { dur: 2.2, arma: true, ev: [] },
    andarArmada: { dur: 2, arma: true, ev: [[0, frente]], regime: 0.6 },
    rampa: { dur: 2.4, ev: [[0, () => { inclina = 18 * D; andar = true; }], [0.9, frente]], fim: () => { andar = true; } },
    degraus: { dur: 2.4, ev: [[0, () => { degrau = 0.16; andar = true; }], [0.6, frente]], fim: () => { andar = true; } },
    combo5: combo(5), saqueCombo: combo(5, 'iai'),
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
    ...Object.fromEntries(A.variants.map((v) => [v, { dur: A.seconds(v) + 0.3, ev: [[0, () => { A.idleTimer = 0; A.lastVariant = A.variants.find((x) => x !== v); }]] }])),
  };
  /** Roda uma cena; `cada(t, estado)` é chamado depois de cada quadro. */
  async function rodar(nome, cada, d = dt) {
    const C = cenas[nome]; if (!C) throw new Error(`cena "${nome}" não existe`);
    limpar(); if (C.arma) armada();
    const ev = C.ev.map((e) => [...e]); let t = 0;
    await cada?.(0, true);
    while (t < C.dur - 1e-6) {
      while (ev.length && ev[0][0] <= t + 1e-6) ev.shift()[1]();
      passo(d); t += d;
      await cada?.(t, false);
    }
    C.fim?.(); passo();
  }
  window.__lab = { g, G, p, S, W, A, T, V, Q, D, dt, scene, cenas, rodar, limpar, armada, passo, Y0, chao };
})();
