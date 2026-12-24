// Produção. npm run build e npx vite preview --port 4173 antes de executar.
import { writeFileSync } from 'node:fs';
import { abrir } from './anim/navegador.mjs';

const [destino, host = 'http://localhost:4173'] = process.argv.slice(2);
const n = await abrir(`${host}/?autotest=0.65&mode=run&cam=155`, { largura: 640, altura: 432 });
try {
  const teste = await n.eval(`(() => {
    const g = window.__game;
    if (!g?.hero?.isModel || !g.game.weapon || !Number.isFinite(g.hero.root.position.y)) throw new Error('Avatar ou arma ausente');
    const gl = g.renderer.getContext();
    if (gl.isContextLost()) throw new Error('Falha no contexto WebGL');
    const a = g.animator;
    return { fontes: a.sources.filter(Boolean).length, movimentos: Object.keys(a.roles).filter(n => n.startsWith('move:')),
      arma: g.game.weapon.cfg.model, posicao: g.player.pos.toArray(), imagem: g.renderer.domElement.toDataURL('image/png').split(',')[1] };
  })()`);
  if (destino) writeFileSync(destino, Buffer.from(teste.imagem, 'base64'));
  delete teste.imagem;
  console.log(JSON.stringify({ ...teste, erros: n.erros }, null, 2));
  if (!teste.movimentos.includes('move:slash5') || n.erros.length) process.exitCode = 1;
} finally { n.fechar(); }
