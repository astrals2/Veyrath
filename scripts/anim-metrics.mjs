// Mede cada animação da protagonista no jogo real, a 60 quadros por segundo de jogo (chão plano).
// Uso (com `npm run dev` rodando): node scripts/anim-metrics.mjs [cena,cena... | tudo] [--json=arquivo] [--md=arquivo]
//  giro     °/s, pico da lâmina          virada  °, maior mudança do eixo de giro entre dois quadros (com a lâmina acima de 250 °/s)
//  voltas   rotação total acumulada      fio     °, desvio entre o fio e a direção do corte na fase de golpe (média / pior)
//  punho    °, torção e flexão da mão direita em relação ao antebraço; ante = torção total antebraço + mão
//  cabo     cm, da mão ao lugar dela no cabo     corpo / cabeça / pernas / chão  cm, folga da lâmina (negativo = atravessa)
//  salto    cm, maior mudança de velocidade de mãos, pés e cabeça em um quadro      osso  °, maior rotação de um osso em um quadro
//  pé       cm, deslize acumulado do pé apoiado numa passada
import { readFileSync, writeFileSync } from 'node:fs';
import { abrir, URL_LAB } from './anim/navegador.mjs';

const args = process.argv.slice(2), op = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')));
const lista = args.find((a) => !a.startsWith('--')) || 'tudo', ler = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const abre = async () => { const n = await abrir(URL_LAB); await n.eval(ler('./anim/laboratorio.js')); await n.eval(ler('./anim/medidas.js')); return n; };
const nav = await abre();
const nomes = lista === 'tudo' ? await nav.eval('Object.keys(__lab.cenas)') : lista.split(',');
const paginas = [nav, ...(await Promise.all(Array.from({ length: Math.min(3, nomes.length) - 1 }, abre)))], fila = [...nomes], res = {};
await Promise.all(paginas.map(async (n) => { for (let x; (x = fila.shift());) try { res[x] = await n.eval(`__lab.medir(${JSON.stringify(x)})`); } catch (e) { console.log(`${x}: ${e.message}`); } }));
paginas.forEach((n) => n.fechar());
const f = (v, d = 0) => (v === undefined ? '–' : Array.isArray(v) ? (Math.abs(v[0]) >= 99 && v[1] === 0 ? '–' : `${v[0].toFixed(d)}@${v[1].toFixed(2)}${v[2] ? ` ${v[2]}` : ''}`) : v.toFixed(d));
const cab = ['cena', 'giro', 'virada', 'voltas', 'fio méd/pior', 'punho D t/f', 'ante D', 'punho E t/f', 'cabo', 'corpo', 'cabeça', 'pernas', 'chão', 'salto', 'osso', 'pé'];
const linhas = nomes.filter((n) => res[n]).map((n) => { const r = res[n]; return [n + (r.nan ? ' NaN!' : ''), f(r.giro), f(r.virada), f(r.voltas, 1), `${f(r.fioMedio)}/${f(r.fio)}`, `${f(r.torcaoD)} / ${f(r.flexaoD)}`, f(r.anteD), `${f(r.torcaoE)} / ${f(r.flexaoE)}`, f(r.cabo, 1), f(r.corpo), f(r.cabeca), f(r.pernas), f(r.chao), f(r.salto, 1), f(r.osso), f(r.deslize, 1)]; });
const md = [cab, cab.map(() => '---'), ...linhas].map((l) => `| ${l.join(' | ')} |`).join('\n');
console.log(md);
if (op.md) writeFileSync(op.md, `${md}\n`);
if (op.json) writeFileSync(op.json, JSON.stringify(res));
process.exit(0);
