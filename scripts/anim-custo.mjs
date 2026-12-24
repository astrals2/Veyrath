// Mesmo processo de teste, URLs de duas árvores de trabalho. Exemplo:
// node scripts/anim-custo.mjs custos.json http://localhost:5180 http://localhost:5179
// Rodar sem outros renders. A câmera e o chão são os do laboratório. A simulação é a do jogo.
import { readFileSync, writeFileSync } from 'node:fs';
import { abrir } from './anim/navegador.mjs';

const [destino, ...urls] = process.argv.slice(2);
if (!destino || !urls.length) throw new Error('Indique o arquivo de saída e pelo menos uma URL de Vite.');
const cenas = ['andar', 'correr', 'parar', 'guarda', 'combo5', 'hurtArmada', 'danca'];
const paginas = [];
const teste = async (lista, desenho) => {
  const { g, A, rodar } = window.__lab;
  const amostras = [], animar = A.update, simular = g.step;
  let tempo = 0, total = 0, gravar = false;
  A.update = function (...args) {
    if (!gravar) return animar.apply(this, args);
    const t = performance.now();
    animar.apply(this, args);
    tempo += performance.now() - t;
  };
  g.step = (dt) => {
    if (!gravar) return simular(dt);
    const t = performance.now();
    simular(dt);
    total += performance.now() - t;
  };
  try {
    for (const nome of lista) {
      tempo = total = 0;
      let quadros = 0, desenhoMs = 0, renderizados = 0;
      await rodar(nome, (t, inicio) => {
        gravar = true;
        if (inicio) return;
        quadros++;
        if (desenho && quadros % 10 === 0) {
          const t0 = performance.now();
          window.__lab.foto([25], { w: 416, h: 480 });
          const gl = g.renderer.getContext();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
          desenhoMs += performance.now() - t0;
          renderizados++;
        }
      });
      // rodar avança mais um quadro ao sair da cena.
      gravar = false;
      amostras.push({ nome, quadros: quadros + 1, animacaoMs: tempo, simulacaoMs: total, desenhoMs, renderizados });
    }
  } finally { A.update = animar; g.step = simular; }
  return amostras;
};

const resultado = { cenas, resolucao: [416, 480], taxa: 60, versoes: [] };
const medir = (n, desenho) => n.eval(`(${teste.toString()})(${JSON.stringify(cenas)},${desenho})`);
const mediana = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
try {
  for (const url of urls) {
    const n = await abrir(`${url}/?autotest=0.1&mode=idle`);
    paginas.push(n);
    for (const f of ['laboratorio', 'folha']) await n.eval(readFileSync(new URL(`./anim/${f}.js`, import.meta.url), 'utf8'));
    const hardware = await n.eval(`(() => {
      const gl = __game.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
      __lab.isolar(true, true, true);
      return { navegador: navigator.userAgent, renderizador: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) };
    })()`);
    await medir(n, true);
    resultado.versoes.push({ url, ...hardware, rodadas: [] });
  }
  // Alternar a ordem reduz a influência de aquecimento e concorrência.
  for (let i = 0; i < 7; i++) {
    const ordem = [...paginas.keys()];
    for (const indice of i % 2 ? ordem.reverse() : ordem) {
      const amostras = await medir(paginas[indice], true);
      const soma = (k) => amostras.reduce((t, a) => t + a[k], 0);
      const animacao = soma('animacaoMs') / soma('quadros'), simulacao = soma('simulacaoMs') / soma('quadros');
      const desenho = soma('desenhoMs') / soma('renderizados');
      resultado.versoes[indice].rodadas.push({ animacao, simulacao, desenho, quadro: simulacao + desenho, amostras });
      console.log(i, urls[indice], { animacao, simulacao, desenho });
      writeFileSync(destino, JSON.stringify(resultado) + '\n');
    }
  }
  for (const v of resultado.versoes) {
    v.ms = Object.fromEntries(['animacao', 'simulacao', 'desenho', 'quadro'].map((k) => [k, mediana(v.rodadas.map((r) => r[k]))]));
    v.variacao = Object.fromEntries(Object.keys(v.ms).map((k) => [k, 100 * (v.ms[k] / resultado.versoes[0].ms[k] - 1)]));
    console.log(v.url, v.ms, v.variacao);
  }
  writeFileSync(destino, JSON.stringify(resultado, null, 2) + '\n');
} finally { for (const n of paginas) n.fechar(); }
