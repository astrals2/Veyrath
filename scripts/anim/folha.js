// Desenho das folhas de contato e dos quadros de vídeo (usa window.__lab). Só a personagem, a lâmina e um piso quadriculado.
(() => {
  const L = window.__lab, { g, p, W, V, scene } = L, R = g.renderer, cam = g.camera.clone();
  const THREEMesh = W.trail.constructor, Geo = W.trail.geometry.constructor, Attr = W.trail.geometry.attributes.position.constructor, Basic = W.trail.material.constructor;
  let isolado = null;
  // Grade no mesmo sistema de coordenadas que chao(), a cada meio metro.
  // A parede e a água são translúcidas para permitir inspecionar os apoios de ambos os lados.
  const placa = (cor, opacidade) => {
    const m = new THREEMesh(new Geo(), new Basic({
      color: cor, side: 2, transparent: opacidade < 1, depthWrite: opacidade === 1, opacity: opacidade,
    }));
    m.frustumCulled = false;
    return m;
  };
  const piso = placa('#5c6474', 1), superficie = placa('#4d94a8', 0.32);
  let ultima = '';
  function palco() {
    const { topo, parede, mar, inclina, degrau } = L.palco();
    g.boats.group.visible = !!g.boats.active;
    const chave = [topo, mar, inclina, degrau].join();
    if (chave === ultima) return;
    ultima = chave;
    const linhas = [], planos = [];
    const quad = (v, a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
    const faixa = (v, x0, x1, z0, z1, y0, y1) => quad(v,
      [x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y0, z0]);
    const altura = (z) => mar ? L.Y0 : L.chao(0, z) + 0.004;
    const lim = 45;
    if (mar) faixa(planos, -lim, lim, -lim, lim, L.Y0, L.Y0);
    if (topo) {
      faixa(planos, -lim, lim, parede, parede, L.Y0, L.Y0 + topo);
      for (let i = 1; i <= topo * 2; ++i) faixa(linhas, -lim, lim, parede, parede, L.Y0+i/2, L.Y0+i/2+0.01);
    }
    for (let i = -lim*2; i < lim*2; ++i) {
      const a = i/2, w = i % 2 ? 0.006 : 0.014;
      if (degrau) {
        const y = altura(a), z = a-0.25;
        faixa(planos, -lim, lim, z, z, y - degrau, y);
        faixa(linhas, -lim, lim, z, z+w, y, y);
        for (let j = -12; j <= 12; ++j) faixa(linhas, j/2-w/2, j/2+w/2, z, z+0.5, y, y);
      } else {
        if (topo) {
          faixa(linhas, a-w, a+w, -lim, parede, altura(-lim), altura(-lim));
          faixa(linhas, a-w, a+w, parede, lim, altura(lim), altura(lim));
          faixa(linhas, a-w, a+w, parede, parede, L.Y0, L.Y0 + topo);
        } else faixa(linhas, a-w, a+w, -lim, lim, altura(-lim), altura(lim));
        faixa(linhas, -lim, lim, a-w, a+w, altura(a-w), altura(a+w));
      }
    }
    for (const [m, v] of [[piso, linhas], [superficie, planos]]) {
      m.geometry.dispose();
      m.geometry = new Geo();
      m.geometry.setAttribute('position', new Attr(Float32Array.from(v), 3));
    }
    superficie.material.color.set(mar ? '#3585a2' : '#71839b');
  }
  const contornos = new Set(); g.hero.root.traverse((o) => { for (const m of [o.material].flat()) if (m?.isOutline) contornos.add(m); });
  function isolar(on, fogo = true, contorno = false) {
    for (const m of contornos) m.visible = contorno; // metade dos triângulos: a folha dispensa, o vídeo mostra
    if (on && !isolado) {
      isolado = [];
      const fica = new Set([g.hero.root, W.fire?.group].filter(Boolean));
      for (const o of scene.children) if (!fica.has(o) && !o.isLight && o.visible) { isolado.push(o); o.visible = false; }
      scene.userData.fundo = scene.background; scene.userData.nevoa = scene.fog; scene.background = null; scene.fog = null;
      scene.add(piso, superficie);
    }
    if (W.fire) W.fire.group.visible = fogo;
    else W.trail.visible = fogo && W.trail.visible;
  }
  const tam = { w: 0, h: 0 };
  R.shadowMap.enabled = false; R.shadowMap.autoUpdate = false; // o chão da folha não recebe sombra: só custaria tempo
  /** Desenha a pose atual de cada ângulo da lista, um embaixo do outro, num só quadro do canvas. */
  function foto(vistas, { w = 220, h = 260, dist = 3.6, alvo = 0.92, alt = 1.35, seguir = true, fundo = '#aab4c4', fov = 34, preto = false } = {}) {
    const H = h * vistas.length;
    if (tam.w !== w || tam.h !== H) { R.setPixelRatio(1); R.setSize(w, H, false); tam.w = w; tam.h = H; }
    R.setRenderTarget(null); R.setClearColor(fundo, 1); R.setScissorTest(false); R.setViewport(0, 0, w, H); R.clear();
    const auto = R.autoClear, m = scene.overrideMaterial; R.autoClear = false; R.setScissorTest(true);
    if (preto) scene.overrideMaterial = (foto.preto ||= new Basic({ color: '#000' }));
    palco();
    piso.visible = superficie.visible = !preto;
    const efeito = W.fire?.group || W.trail, aceso = efeito.visible;
    if (preto) efeito.visible = false;
    const c = seguir ? p.pos : _origem.set(0, L.Y0, 0), y = c.y;
    cam.aspect = w / h;
    vistas.forEach((az, i) => {
      if (az === 'jogo') {
        cam.position.copy(g.camera.position); cam.quaternion.copy(g.camera.quaternion);
        cam.fov = g.camera.fov;
      } else {
        const a = az * L.D;
        cam.fov = fov;
        cam.position.set(c.x + Math.sin(a) * dist, y + alt, c.z + Math.cos(a) * dist);
        cam.lookAt(c.x, y + alvo, c.z);
      }
      cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      R.setViewport(0, H - (i + 1) * h, w, h); R.setScissor(0, H - (i + 1) * h, w, h); R.render(scene, cam);
    });
    efeito.visible = aceso;
    scene.overrideMaterial = m; R.autoClear = auto; R.setScissorTest(false);
    return R.domElement;
  }
  L.foto = foto; L.isolar = isolar; L.camera = cam;
  const _origem = new V();
  /** Folha: linhas = vistas (graus: 0 frente, 90 lado esquerdo, 180 costas), colunas = quadros. */
  L.folha = async (nome, { cols = 16, vistas = [0, 45, 90, 180], w = 180, h = 230, de = 0, ate = null, fogo = true, dist = 3.6, preto = false } = {}) => {
    isolar(true, fogo);
    const C = L.cenas[nome], fim = ate ?? C.dur, cv = document.createElement('canvas'), x = cv.getContext('2d'), s = 1.5;
    cv.width = cols * w; cv.height = vistas.length * h + 18;
    x.fillStyle = '#141622'; x.fillRect(0, 0, cv.width, cv.height); x.font = '12px sans-serif';
    let k = 0;
    const tempos = Array.from({ length: cols }, (_, i) => de + ((fim - de) * i) / (cols - 1));
    await L.rodar(nome, (t) => {
      while (k < cols && t >= tempos[k] - 1e-4) {
        const m = L.S.state, M = L.S.cfg.moves[m], corta = M?.trail && (typeof M.trail[0] === 'number' ? [M.trail] : M.trail).some((w) => L.S.t >= w[0] && L.S.t <= w[1]);
        x.drawImage(foto(vistas, { w: w * s, h: h * s, dist, preto, fundo: preto ? '#fff' : undefined }), k * w, 18, w, h * vistas.length);
        x.fillStyle = corta ? '#ffb52e' : '#fff'; x.fillText(`${t.toFixed(2)} ${m === 'sheathed' ? '' : `${m} ${L.S.t.toFixed(2)}`}`, k * w + 3, 13);
        k++;
      }
    });
    return cv.toDataURL('image/jpeg', 0.86);
  };
  /** Quadros de vídeo (jpeg base64), `fps` por segundo de jogo, com a cena em `lento` vezes. */
  L.video = async (nome, { az = 45, w = 480, h = 540, fps = 30, lento = 1, fogo = true, dist, seguir = true, ate } = {}) => {
    isolar(true, fogo, true);
    const out = [], d = lento / fps, n = Math.max(1, Math.ceil(d * 60 - 1e-6)); let i = 0;
    await L.rodar(nome, (t) => { if (i++ % n === 0 && (!ate || t <= ate)) out.push(foto([az], { w, h, dist, seguir }).toDataURL('image/jpeg', 0.85).slice(23)); }, d / n);
    return out;
  };
})();
