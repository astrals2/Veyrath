// Com Vite aberto, fotografa os volumes de estudo ou a arma publicada nas mesmas poses.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { abrir } from './anim/navegador.mjs';

const [pasta, ...modelos] = process.argv.slice(2);
if (!pasta || !modelos.length) throw new Error('Uso: node scripts/anim-espada.mjs <pasta> <arquivo.glb> [...]');
const n = await abrir(`${process.env.ANIM_URL || 'http://localhost:5179'}/scripts/anim/estudio.html`, { espera: /\[estudio\] pronto/ });
async function estudar(bytes) {
  const { montarArma, foto, perfil, posar, hero } = window.estudio;
  const arma = await montarArma(bytes);
  if (!arma.morphs.length) throw new Error('Lâmina sem morph');
  const imagens = {};
  posar('stance:guard', 18, 75);
  imagens.lado = perfil(arma);
  imagens.obliqua = perfil(arma, { angulo: 0.78, elevacao: 0.37, dist: 1.14 });
  imagens.guarda = foto({ az: -66, centro: [0, 0.89, 0.38], elev: 0.1, largura: 750, altura: 662, dist: 3.87 });
  imagens.silhueta = foto({ az: -79, silhueta: true, dist: 10, largura: 512, altura: 512 });
  for (const [vista, angulo] of [['palma', 0.2], ['dorso', 3.04]]) {
    imagens[vista] = perfil(arma, { x: -0.369, angulo, elevacao: 0.15, dist: 0.492, largura: 802, altura: 562 });
  }
  imagens.inferior = perfil(arma, { x: -.372, angulo: -.30, elevacao: -1.24, dist: .465, largura: 930, altura: 566 });
  imagens.superior = perfil(arma, { x: -.372, angulo: -.18, elevacao: 1.18, dist: .465, largura: 930, altura: 566 });
  imagens.bico = perfil(arma, { x: .53, dist: .34, largura: 870, altura: 468 });
  posar('move:slash2', 9, 36);
  for (const [vista, angulo] of [['uma-palma', .2], ['uma-dorso', 3.05]]) {
    imagens[vista] = perfil(arma, { x: -.31, angulo, elevacao: .11, dist: .384, largura: 890, altura: 572 });
  }
  hero.vrm.scene.visible = false;
  try {
    const quadro = { largura: 1420, altura: 490 };
    imagens.lamina = perfil(arma, { ...quadro, x: .058, dist: .773 });
    imagens.rosa = perfil(arma, { ...quadro, x: -.211, dist: .346, angulo: .43, elevacao: .18 });
    imagens.bainhaSolta = perfil(arma, { ...quadro, bainha: true, x: .074, dist: .431, angulo: Math.PI });
  } finally { hero.vrm.scene.visible = true; }
  posar('idle', 24, 70);
  imagens.bainha = foto({ az: 126, elev: 0.14, largura: 570, altura: 650 });
  imagens.estojo = foto({ az: 94, centro: [0.2, 0.92, -0.08], dist: 1.46, largura: 930, altura: 566 });
  imagens.costas = foto({ az: 168, centro: [0.2, 0.95, -0.08], elev: 0.06, dist: 2.14, largura: 650, altura: 570 });
  for (const [i, quadro] of [10, 9, 12, 17, 20].entries()) {
    posar('move:slash' + (i + 1), quadro, 18);
    imagens['corte' + (i + 1)] = foto({ az: -78, dist: 4.9, largura: 584, altura: 500 });
  }
  return imagens;
}
try {
  for (const modelo of modelos) {
    const destino = join(pasta, basename(modelo, '.glb'));
    mkdirSync(destino, { recursive: true });
    const imagens = await n.eval(`(${estudar.toString()})('${readFileSync(modelo, 'base64')}')`);
    for (const [nome, b] of Object.entries(imagens)) writeFileSync(join(destino, nome + '.jpg'), Buffer.from(b, 'base64'));
    console.log(destino, Object.keys(imagens).length);
  }
} finally { n.fechar(); }
