// Depois de laboratorio.js. Executa o VRM em sequência e mede os triângulos quando estão segurando o cabo.
(async () => {
  const L = window.__lab, { g, W } = L;
  const { testeBainha, testeLuvas, testeEstojo } = await import('/scripts/anim/contato.js');
  const tocar = testeLuvas(g.hero, W), folga = testeBainha(g.hero, W);
  const estojo = testeEstojo(g.hero, W);
  L.encaixe = async (nome) => {
    const resultado = { quadros: 0, direita: 0, esquerda: 0, menorFolgaCm: Infinity, falhas: [] };
    const corre = ['andar', 'correr', 'disparar'].includes(nome);
    await L.rodar(nome, (t) => {
      const i = resultado.quadros++;
      if (corre) {
        const d = folga();
        if (d < resultado.menorFolgaCm) { resultado.menorFolgaCm = d; resultado.quadro = i; }
        return;
      }
      if (['saque', 'iai', 'guardar'].includes(nome)) {
        const encaixe = estojo();
        resultado.estojo = (resultado.estojo || 0) + 1;
        if (encaixe.pares) resultado.falhas.push([i, 'estojo', encaixe.pares, encaixe.faixaMm]);
      }
      // Incluir a aproximação e a saída da mão aberta, até na troca de estado.
      if (W.state !== 'sheathed' || ['saque', 'iai', 'guardar'].includes(nome)) {
        const medir = i === 18 && (nome === 'guarda' || nome === 'escrita');
        const pontos = tocar(medir);
        if (medir) {
          resultado.dedos = { direita: pontos.direita.folgaMm };
          if (W.leftHold >= .999) resultado.dedos.esquerda = pontos.esquerda.folgaMm;
        }
        for (const lado of ['direita', 'esquerda']) {
          if (lado === 'esquerda' && W.leftHold < .999) continue;
          ++resultado[lado];
          if (pontos[lado].pares) resultado.falhas.push([i, lado, pontos[lado].pares, pontos[lado].faixaMm]);
        }
      }
    });
    if (!corre) delete resultado.menorFolgaCm;
    return resultado;
  };
  return 'encaixe';
})();
