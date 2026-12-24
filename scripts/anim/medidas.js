// Medidas por cena (usa window.__lab). L.medir(nome) devolve um objeto com números em graus, cm e segundos.
(() => {
  const janela = (w, t) => (typeof w[0] === 'number' ? [w] : w).some((x) => t >= x[0] && t <= x[1]);
  const L = window.__lab, { g, p, W, A, S, T, V, Q, Y0, dt } = L, deg = 180 / Math.PI;
  const pos = (n, o = new V()) => n.getWorldPosition(o), quat = (n, o = new Q()) => n.getWorldQuaternion(o);
  const seg = (a, b, c, d) => { // distância entre dois segmentos
    const u = b.clone().sub(a), v = d.clone().sub(c), w = a.clone().sub(c), AA = u.dot(u), B = u.dot(v), C = v.dot(v), E = u.dot(w), F = v.dot(w), k = AA * C - B * B;
    let s = k > 1e-9 ? Math.min(1, Math.max(0, (B * F - C * E) / k)) : 0; const t = Math.min(1, Math.max(0, (B * s + F) / C)); s = Math.min(1, Math.max(0, (B * t - E) / AA));
    return u.multiplyScalar(s).add(a).distanceTo(v.multiplyScalar(t).add(c));
  };
  // punho: q local da mão (repouso = identidade, antebraço ao longo de X). torção em X, flexão = resto
  const torcao = (q) => { let a = 2 * Math.atan2(q.x, q.w) * deg; a = ((a + 540) % 360) - 180; return a; };
  const flexao = (q) => 2 * Math.acos(Math.min(1, Math.hypot(q.x, q.w))) * deg;
  const juntas = Object.keys(T).filter((h) => !/Toes|Shoulder/.test(h));
  const pontos = ['leftHand', 'rightHand', 'leftFoot', 'rightFoot', 'head', 'hips'];
  const bate = (r, k, v, t) => { if (v > r[k][0]) r[k] = [v, t]; };
  const baixo = (r, k, v, t) => { if (v < r[k][0]) r[k] = [v, t]; };
  // Cápsulas do VRM animado, com o raio de colisão de cada mecha publicado no avatar.
  const cabelo = [];
  g.hero.root.traverse((o) => {
    if (!o.isBone || !o.name || !o.parent?.isBone || /Normalized/.test(o.name)) return;
    const raio = /^Trança_/.test(o.name) ? 0.044 : /^Maré_/.test(o.name) ? 0.023
      : /^(Têmpora|Nuca)/.test(o.name) ? 0.006 : /^HairJoint-/.test(o.name) ? 0.004 : 0;
    if (raio && /^(Trança_|Maré_|Têmpora|Nuca|HairJoint-)/.test(o.parent.name)) cabelo.push([o.parent, o, raio]);
  });
  L.medir = async (nome) => {
    const C = L.cenas[nome];
    const r = { giro: [0, 0], virada: [0, 0], fio: [0, 0], fioMedio: 0, torcaoD: [0, 0], torcaoE: [0, 0], flexaoD: [0, 0], flexaoE: [0, 0], cabo: [0, 0], solta: 0,
      cabelo: [99, 0], mechas: cabelo.length, rocha: [0, 0], amostrasFio: 0, corpo: [99, 0], cabeca: [99, 0], pernas: [99, 0], chao: [99, 0], salto: [0, 0], osso: [0, 0], pe: [0, 0], deslize: [0, 0], nan: false, fases: {} };
    let qA = null, wA = null, tipA = null, nFio = 0, sFio = 0, voltas = 0; const jA = {}, pA = {}, vA = {}, pes = { left: null, right: null }, passada = { left: 0, right: 0 };
    const v1 = new V(), q1 = new Q(), qs = new Q(), inv = new Q();
    const HQ = new Q();
    let vPico = 0;
    await L.rodar(nome, (t, zero) => {
      const h = g.hero.root; h.updateMatrixWorld(true);
      const naMao = S.state !== 'sheathed' && !(S.state === 'sheathe' && S.t > (W.cfg.moves.sheathe.extend?.[1] ?? 9)) && !(/^(draw|iai)$/.test(S.state) && S.t < (W.cfg.moves[S.state].extend?.[1] ?? 0));
      // ossos: maior rotação por quadro (salto de pose, hemisfério) e aceleração das pontas
      for (const j of juntas) { const q = T[j].quaternion; if (!Number.isFinite(q.x)) r.nan = true; if (jA[j]) { const a = 2 * Math.acos(Math.min(1, Math.abs(q.dot(jA[j])))) * deg; if (a > r.osso[0]) r.osso = [a, t, j]; } (jA[j] ||= new Q()).copy(q); }
      quat(h, HQ); inv.copy(HQ).invert();
      for (const n of pontos) {
        const x = pos(T[n]).sub(p.pos).applyQuaternion(inv);
        if (pA[n]) { const v = x.clone().sub(pA[n]); if (vA[n]) { const s = v.distanceTo(vA[n]) * 100; if (s > r.salto[0]) r.salto = [s, t, n]; } vA[n] = v; }
        pA[n] = x;
      }
      // pés: quanto anda no mundo enquanto apoiado
      for (const lado of ['left', 'right']) {
        const f = pos(T[`${lado}Foot`]), o = pos(T[`${lado}Toes`]), base = L.chao(f.x, f.z);
        const alto = Math.min(f.y - base - 0.144, o.y - L.chao(o.x, o.z) - 0.06), a = pes[lado];
        const apoiado = p.grounded && !p.dashing && alto < 0.014;
        if (apoiado && a && a.apoiado && t > (C.regime || 0)) {
          const d = Math.min(Math.hypot(f.x - a.f.x, f.z - a.f.z), Math.hypot(o.x - a.o.x, o.z - a.o.z)) * 100; passada[lado] += d;
          if (d > r.pe[0]) r.pe = [d, t, lado]; if (passada[lado] > r.deslize[0]) r.deslize = [passada[lado], t, lado];
        } else if (!apoiado) passada[lado] = 0;
        pes[lado] = { f, o, apoiado };
        r.enterra = Math.min(r.enterra ?? 0, alto * 100);
      }
      for (const l of A.climbLimbs?.limbs || []) {
        if (l.locked && l.w >= 0.99) {
          const erro = pos(l.end).distanceTo(l.hold) * 100;
          if (erro > r.rocha[0]) r.rocha = [erro, t, l.name];
        }
      }
      for (const [papel, peso] of Object.entries(A.weights)) if (peso > 0.1) r.fases[papel] = (r.fases[papel] || 0) + 1;
      if (!naMao) { qA = null; wA = null; tipA = null; return; }
      W.sword.updateWorldMatrix(true, false); quat(W.sword, qs);
      const m = W.cfg.moves[S.state], corta = !!m?.trail && m.hit !== undefined && janela(m.trail, S.t);
      const cabo = pos(W.sword), eixo = v1.set(1, 0, 0).applyQuaternion(qs).clone(), base = cabo.clone().addScaledVector(eixo, W.P.bladeBase), ponta = cabo.clone().addScaledVector(eixo, W.tip), meio = cabo.clone().addScaledVector(eixo, W.tip * 0.6);
      if (qA && !zero) {
        const dq = qs.clone().multiply(qA.clone().invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
        const ang = 2 * Math.acos(Math.min(1, dq.w)) * deg / dt, w = new V(dq.x, dq.y, dq.z).normalize().multiplyScalar(ang);
        bate(r, 'giro', ang, t); voltas += ang * dt;
        if (wA && ang > 250 && wA.length() > 250) bate(r, 'virada', Math.acos(Math.max(-1, Math.min(1, w.dot(wA) / ang / wA.length()))) * deg, t); // eixo de giro que muda de repente
        wA = w;
        // fio x direção do movimento da lâmina, só na fase de golpe e só quando ela anda de verdade
        const mov = meio.clone().sub(tipA); mov.addScaledVector(eixo, -mov.dot(eixo)); const vel = mov.length() / dt; vPico = Math.max(vPico, vel);
        if (corta && vel > 7) { const fio = new V(0, -1, 0).applyQuaternion(qs), e = Math.acos(Math.max(-1, Math.min(1, fio.dot(mov.normalize())))) * deg; bate(r, 'fio', e, t); sFio += e; nFio++; }
      }
      qA = qs.clone(); tipA = meio.clone();
      // punhos: a torção total é antebraço + mão
      for (const [lado, k] of [['right', 'D'], ['left', 'E']]) {
        if (k === 'E' && W.leftHold < 0.9) continue;
        const mao = T[`${lado}Hand`].quaternion, ante = T[`${lado}LowerArm`].quaternion, s = lado === 'right' ? 1 : -1;
        const tt = torcao(mao); // só o punho: o que sobra depois do antebraço
        if (Math.abs(tt) > Math.abs(r[`torcao${k}`][0])) r[`torcao${k}`] = [tt * s, t];
        const total = torcao(q1.copy(ante)) + tt; if (Math.abs(total) > Math.abs(r[`ante${k}`]?.[0] || 0)) r[`ante${k}`] = [total * s, t];
        bate(r, `flexao${k}`, flexao(mao), t);
      }
      // mãos no cabo: distância do centro do punho à linha do cabo
      const naLinha = (x) => { const d = x.clone().sub(cabo); d.addScaledVector(eixo, -d.dot(eixo)); return d.length() * 100; };
      const punho = (lado) => { const q = quat(T[`${lado}Hand`]), o = W.cfg.hold.offset; return pos(T[`${lado}Hand`]).add(new V(lado === 'right' ? o[0] : -o[0], o[1], o[2]).applyQuaternion(q)); };
      bate(r, 'cabo', naLinha(punho('right')), t);
      if (W.leftHold > 0.99) { const x = punho('left'), d = naLinha(x), al = Math.abs(x.clone().sub(cabo).dot(eixo) - W.P.leftGrip) * 100; bate(r, 'cabo', Math.hypot(d, al), t); }
      else if (m?.twoHanded && janela(m.twoHanded, S.t)) r.solta += dt;
      // lâmina contra o corpo e o chão
      const H = pos(T.head), U = new V(0, 1, 0).applyQuaternion(quat(T.head));
      baixo(r, 'cabeca', (seg(base, ponta, H.clone().addScaledVector(U, 0.05), H.clone().addScaledVector(U, 0.17)) - 0.11) * 100, t);
      for (const [a, b, raio] of cabelo) baixo(r, 'cabelo', (seg(base, ponta, pos(a), pos(b)) - raio) * 100, t);
      baixo(r, 'corpo', (seg(base, ponta, pos(T.hips), pos(T.neck)) - 0.12) * 100, t);
      for (const s of ['left', 'right']) { baixo(r, 'pernas', (seg(base, ponta, pos(T[`${s}UpperLeg`]), pos(T[`${s}LowerLeg`])) - 0.075) * 100, t); baixo(r, 'pernas', (seg(base, ponta, pos(T[`${s}LowerLeg`]), pos(T[`${s}Foot`])) - 0.055) * 100, t); }
      baixo(r, 'chao', Math.min(base.y - L.chao(base.x, base.z), ponta.y - L.chao(ponta.x, ponta.z)) * 100, t);
    });
    r.fioMedio = nFio ? sFio / nFio : 0; r.voltas = voltas / 360; r.vPonta = vPico;
    r.amostrasFio = nFio;
    r.impactos = L.impactos.slice();
    return r;
  };
})();
