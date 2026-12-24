// Painel de trabalho sobre laboratorio.js e folha.js. Poses, traços das juntas e filmes contínuos.
(() => {
  const L = window.__lab, { V, T, W, A, p, g } = L;
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  const jpg = (c) => c.toDataURL('image/jpeg', 0.92).split(',')[1];
  const amostra = () => [T.head.getWorldPosition(new V()), T.rightHand.getWorldPosition(new V()), W.bladePoint(1, new V())];
  const cores = ['#235c83','#c54d20','#933a94'];
  function marcar(c, pos, armado) {
    if (canvas.width !== c.width || canvas.height !== c.height) { canvas.width = c.width; canvas.height = c.height; }
    ctx.drawImage(c, 0, 0);
    const ponto = new V();
    for (let j = 0; j < (armado ? 3 : 2); ++j) {
      ctx.beginPath();
      const marcos = [];
      let x = 0, y = 0;
      for (let i = 0; i < pos.length; ++i) {
        ponto.copy(pos[i][j]).project(L.camera);
        x = (.5 + .5*ponto.x) * c.width; y = (.5 - .5*ponto.y) * c.height;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        if (i % 4 === 0) marcos.push([x, y]);
      }
      ctx.strokeStyle = '#fffffa'; ctx.lineWidth = 3.3; ctx.stroke();
      ctx.strokeStyle = cores[j]; ctx.lineWidth = 1.7; ctx.stroke();
      ctx.fillStyle = cores[j];
      for (const [a,b] of marcos) { ctx.beginPath(); ctx.arc(a, b, 2.1, 0, Math.PI * 2); ctx.fill(); }
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    return canvas;
  }
  L.tomar = async (nome, op = {}) => {
    const { w = 416, h = 480, az = 25, passo = 2, de = 0, ate = Infinity, fogo = true, arcos = false,
      silhueta = false, quadros = null, papel, vistas = [az] } = op;
    if (arcos && vistas.length !== 1) throw new Error('Os arcos usam uma câmera por tomada');
    L.isolar(true, fogo, true);
    const fotos = [], numeracao = [], pos = [], clips = {};
    const alvo = quadros && new Set(quadros);
    await L.rodar(nome, (t) => {
      const q = Math.round(t * 60);
      if (q < de || q > ate) return;
      const atual = papel && A.roles[papel];
      const local = atual ? Math.round((atual.action.time - atual.t0)*60) : null;
      if (arcos) pos.push(amostra());
      if (alvo ? !alvo.has(q) : (q-de)%passo !== 0) return;
      const c = L.foto(vistas, { ...op, w, h, preto: silhueta, fundo: silhueta ? '#f7f8f5' : op.fundo });
      fotos.push(jpg(arcos ? marcar(c, pos, W.state !== 'sheathed') : c));
      numeracao.push(q);
      if (atual) clips[q] = [local, +(A.weights[papel] || 0).toFixed(3)];
    });
    return { fotos, numeracao, clips, impactos: L.impactos.slice() };
  };
  L.unir = (nome, blocos, resto = 0.4) => {
    const ev = [];
    let fim = 0;
    for (const [n, t] of blocos) {
      const C = L.cenas[n];
      if (!C) throw new Error(n);
      if (C.inicio) ev.push([t, C.inicio]);
      for (const [k, f] of C.ev) ev.push([t+k, f]);
      fim = Math.max(fim, t+C.dur);
    }
    L.cenas[nome] = { ev: ev.sort((a,b)=>a[0]-b[0]), dur: fim+resto, arma: L.cenas[blocos[0][0]].arma };
  };
})();
