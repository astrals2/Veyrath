// Prova no jogo, com o controle e o VRM reais. Requer o Vite de desenvolvimento para o teste de interseções.
// node scripts/anim-prova-arma.mjs /tmp/arma [--video]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrir, URL_LAB } from './anim/navegador.mjs';
import { injetar, filme } from './anim/tomada.mjs';

function registrar(nome, op) {
  const L = window.__lab, { W, g } = L, qt = [], desvio = [], chaves = [];
  L.isolar(true, op.fogo ?? true, true);
  return L.rodar(nome, (t) => {
    const quadro = Math.round(60 * t);
    if (nome === 'escrita') {
      const pos = L.desvio();
      if (pos) desvio.push(pos.ponteiro);
    }
    const curva = W.morphs[0][0];
    if (!Number.isFinite(curva) || W.morphs.some((m) => m[0] !== curva)) throw new Error('Morph incoerente');
    if (!chaves.length || Math.abs(chaves.at(-1)[1] - curva) > .0001) chaves.push([quadro, curva]);
    if (op.video && quadro >= (op.de ?? 0) && quadro <= (op.ate ?? Infinity) && !(quadro % (op.passo ?? 2))) {
      const canvas = L.foto([op.az], { w: op.w, h: op.h, dist: op.dist, alvo: op.alvo, alt: op.alt });
      qt.push(canvas.toDataURL('image/jpeg', 0.94).split(',')[1]);
    }
  }).then(() => ({
    qt, chaves, tinta: W.hot.length, alvo: W.morphs.length, arma: g.game.weapon.cfg.model,
    escrita: nome === 'escrita' ? { ...L.ultimoGesto, amostras: desvio.length, media: desvio.reduce((x,y) => x+y, 0)/desvio.length, pico: Math.max(...desvio) } : null,
  }));
}

export const tomadas = {
  saque: { az: 92, w: 640, h: 440, dist: 3.55, alvo: 1.04, alt: 1.32, fogo: false },
  desembainhar: { cena: 'saque', az: 28, w: 716, h: 428, dist: 2.70, alvo: 1.21, alt: 1.48, fogo: false, passo: 1 },
  guarda: { az: -62, w: 640, h: 440, dist: 3.89 },
  guardar: { az: 62, w: 640, h: 440, dist: 3.85, fogo: false },
  recolher: { cena: 'guardar', az: 92, w: 672, h: 400, dist: 2.44, alvo: 1.11, alt: 1.25, fogo: false, passo: 1, de: 54, ate: 142 },
  iai: { az: 30, w: 640, h: 440, dist: 3.92, alvo: 1, alt: 1.48 },
  correr: { az: 125, w: 640, h: 440, dist: 2.57, alvo: .95, alt: 1.18 },
  escrita: { az: 'jogo', w: 640, h: 440 },
};

export async function conferir(n, destino, video, lista = Object.keys(tomadas), contatos = true) {
  mkdirSync(destino, { recursive: true });
  const boletim = { encaixe: {}, filmes: {} };
  if (contatos) {
    for (const nome of ['guarda', 'comando', 'saque', 'iai', 'guardar', 'correr', 'disparar', 'escrita']) {
      const r = await n.eval(`__lab.encaixe('${nome}')`);
      boletim.encaixe[nome] = r;
      console.log(nome, r.quadros, r.falhas.length, r.menorFolgaCm);
    }
  }
  for (const nome of lista) {
    const { qt, ...res } = await n.eval(`(${registrar.toString()})('${tomadas[nome].cena ?? nome}',${JSON.stringify({ ...tomadas[nome], video })})`);
    boletim.filmes[nome] = res;
    if (video) filme(destino, nome, qt, tomadas[nome].passo === 1 ? 15 : 30);
    console.log(nome, qt.length, res.escrita || res.chaves.length);
  }
  writeFileSync(join(destino, 'boletim.json'), JSON.stringify(boletim, null, 2));
  for (const [nome, r] of Object.entries(boletim.encaixe)) {
    if (['saque', 'iai', 'guardar'].includes(nome) && r.estojo !== r.quadros) throw new Error('Teste incompleto em ' + nome);
    if (r.falhas.length || (r.menorFolgaCm !== undefined && !(r.menorFolgaCm > 0))) throw new Error('Contato inválido em ' + nome);
  }
  for (const [nome, r] of Object.entries(boletim.filmes)) {
    if (!r.tinta || !r.alvo || r.arma !== 'assets/weapons/v2_pena.glb') throw new Error('Modelo incompleto em ' + nome);
    if (r.escrita && (!r.escrita.concluiu || r.escrita.borroes || !r.escrita.amostras || r.escrita.media > 1)) throw new Error('Conferir escrita');
    if (['saque', 'guardar'].includes(nome)) {
      const sobe = nome === 'guardar', valores = r.chaves.map((c) => c[1]);
      if (valores.length < 3 || valores[0] !== +!sobe || valores.at(-1) !== +sobe
        || valores.some((v, i) => i && (sobe ? v < valores[i-1] : v > valores[i-1]))) throw new Error('Conferir morph em ' + nome);
    }
  }
  return boletim;
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const n = await abrir(URL_LAB);
  try {
    for (const arquivo of ['laboratorio', 'folha', 'encaixe', 'escrita']) await injetar(n, arquivo);
    await conferir(n, process.argv[2], process.argv.includes('--video'));
    if (n.erros.length) throw new Error(n.erros.join('\n'));
  } finally { n.fechar(); }
}
