// Encena o gesto de moinho em Escrita e Traco, sem concluir missão nem persistir no save.
(() => {
  const L = window.__lab, { g, p, G, V, W, cenas } = L;
  const e = G.aventura.escrita, traco = g.design.nomes.nomes.find((n) => n.id === 'moinho').gesto;
  const mouse = g.input.lookDelta, pos = new V(), alvo = new V(), ponta = new V();
  cenas.escrita = {
    arma: true, dur: 4.0, ev: [],
    inicio() {
      e.comecar({ gesto: traco, alvo: alvo.copy(p.pos).add(new V(0, 0, 3)), fim: () => ({ certo: true }) });
      g.input.lookDelta = () => {
        if (e.fase !== 'traco' || e.t < 0.7) return { dx: 0, dy: 0 };
        const l = e.traco.lados[e.traco.i], k = 0.048 / e.C.mouse;
        return { dx: l.dx * k, dy: -l.dy * k };
      };
    },
    fim() {
      g.input.lookDelta = mouse;
      L.ultimoGesto = { concluiu: e.traco.pronto, borroes: e.traco.borroes, lados: e.traco.i };
      e.tinta.fechar(); e.acabar(); e.k = 0;
    },
  };
  L.desvio = () => {
    if (!W.pen || e.k < 0.999 || e.fase !== 'traco') return;
    const c = g.camera;
    c.updateMatrixWorld();
    W.bladePoint(1, ponta).project(c);
    e.tinta.ponto(e.traco.ponta(), pos).project(c);
    e.tinta.ponto([W.pen.x, W.pen.y], alvo).project(c);
    const distancia = (v) => Math.hypot((v.x - ponta.x) * c.aspect, v.y - ponta.y) * 50;
    return { ponteiro: distancia(pos), filtrado: distancia(alvo) }; // porcentagem da altura da tela
  };
})();
