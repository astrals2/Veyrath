// Quem aloca memória por quadro durante as animações (perfil de alocação do Chrome, já com o jogo aquecido).
// Uso (com `npm run dev` rodando): node scripts/anim-alocacoes.mjs [cena,cena...] [filtro de arquivo]
import { readFileSync } from 'node:fs';
import { abrir, URL_LAB } from './anim/navegador.mjs';

const cenas = (process.argv[2] || 'combo5,correr,danca').split(','), filtro = new RegExp(process.argv[3] || '/src/(character|combat)/');
const n = await abrir(URL_LAB);
await n.eval(readFileSync(new URL('./anim/laboratorio.js', import.meta.url), 'utf8'));
const toca = async () => { let q = 0; for (const c of cenas) q += await n.eval(`(async()=>{let q=0;await __lab.rodar(${JSON.stringify(c)},()=>{q++});return q})()`); return q; };
await toca(); await toca();
await n.send('HeapProfiler.enable');
await n.send('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
const quadros = await toca();
const { profile } = await n.send('HeapProfiler.stopSampling');
const soma = new Map();
const anda = (no, dono) => {
  const f = no.callFrame, meu = /\/src\//.test(f.url) ? `${f.functionName || '(anônima)'} ${f.url.replace(/^.*\/src\//, '/src/').replace(/\?.*/, '')}:${f.lineNumber + 1}` : dono;
  if (meu && no.selfSize) soma.set(meu, (soma.get(meu) || 0) + no.selfSize);
  for (const c of no.children) anda(c, meu);
};
anda(profile.head, null);
const lista = [...soma].sort((a, b) => b[1] - a[1]);
console.log(`${quadros} quadros; bytes por quadro (o que é de three.js conta para quem chamou):`);
for (const [k, v] of lista.filter(([k]) => filtro.test(k)).slice(0, 25)) console.log(`${(v / quadros).toFixed(1).padStart(9)}  ${k}`);
console.log(`${(lista.reduce((a, x) => a + x[1], 0) / quadros).toFixed(0).padStart(9)}  total do jogo`);
n.fechar(); process.exit(0);
