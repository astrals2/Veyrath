// Folhas de contato e vídeos das animações da protagonista, quadro a quadro no jogo real (chão plano, sem cenário).
// Uso (com `npm run dev` rodando):
//   node scripts/anim-sheet.mjs <pasta> [cena,cena... | tudo] [--cols=16] [--vistas=0,45,90,180] [--de=0.2 --ate=0.8] [--sem-fogo] [--preto] [--dist=3.6]
//   node scripts/anim-sheet.mjs <pasta> combo5 --video [--gif] [--az=45] [--lento=0.5]     (precisa do ffmpeg)
// Cenas: scripts/anim/laboratorio.js (`lista` imprime os nomes).
import { mkdirSync, readFileSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrir, URL_LAB, paginasLab } from './anim/navegador.mjs';

const [pasta, lista = 'tudo', ...resto] = process.argv.slice(2);
if (!pasta) { console.log('uso: node scripts/anim-sheet.mjs <pasta> [cenas] [opções]'); process.exit(1); }
const op = Object.fromEntries(resto.map((a) => { const [k, v = true] = a.replace(/^--/, '').split('='); return [k, v]; }));
const azimute = (v) => v === 'jogo' ? v : Number(v);
const num = (v, d) => (v === undefined ? d : Number(v)), ler = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
mkdirSync(pasta, { recursive: true });
const abre = async () => { const n = await abrir(URL_LAB); await n.eval(ler('./anim/laboratorio.js')); await n.eval(ler('./anim/folha.js')); return n; };
const nav = await abre();
const todas = await nav.eval('Object.keys(__lab.cenas)');
if (lista === 'lista') { console.log(todas.join('\n')); nav.fechar(); process.exit(0); }
const nomes = lista === 'tudo' ? todas : lista.split(',');
// em paralelo: cada página do navegador cuida de uma parte da fila
const paginas = [nav, ...(await Promise.all(Array.from({ length: paginasLab(nomes.length) - 1 }, abre)))];
const fila = [...nomes];
await Promise.all(paginas.map(async (n) => {
  for (let nome; (nome = fila.shift());) {
    const arq = join(pasta, nome.replace(/[^\w-]/g, '_'));
    try {
      if (op.video) {
        const q = await n.eval(`__lab.video(${JSON.stringify(nome)}, ${JSON.stringify({ az: azimute(op.az ?? 45), lento: num(op.lento, 1), dist: num(op.dist, 3.6), fps: num(op.fps, 30), w: num(op.w, 480), h: num(op.h, 540), fogo: !op['sem-fogo'] })})`);
        const tmp = mkdtempSync(join(tmpdir(), 'quadros-'));
        q.forEach((b, i) => writeFileSync(join(tmp, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(b, 'base64')));
        const r = String(num(op.fps, 30)), ff = (...a) => { const s = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', r, '-i', join(tmp, '%04d.jpg'), ...a]); if (s.status !== 0) throw s.error || new Error(String(s.stderr)); };
        ff('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', `${arq}.mp4`);
        if (op.gif) ff('-vf', 'fps=20,scale=320:-1,split[a][b];[a]palettegen=64[p];[b][p]paletteuse', `${arq}.gif`);
        rmSync(tmp, { recursive: true, force: true });
      } else {
        const o = { cols: num(op.cols, 16), vistas: (op.vistas || '0,45,90,180').split(',').map(azimute), de: num(op.de, 0), ate: num(op.ate, null), fogo: !op['sem-fogo'], preto: !!op.preto, dist: num(op.dist, 3.6), w: num(op.w, 180), h: num(op.h, 230) };
        const url = await n.eval(`__lab.folha(${JSON.stringify(nome)}, ${JSON.stringify(o)})`);
        writeFileSync(`${arq}.jpg`, Buffer.from(url.slice(23), 'base64'));
      }
      console.log(arq);
    } catch (e) { console.error(`${nome}: ${e.message}`); process.exitCode = 1; }
  }
}));
paginas.forEach((n) => n.fechar());
process.exit(process.exitCode || 0);
