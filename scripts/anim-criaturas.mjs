// Folhas, vídeos e medidas de inimigos, chefes e NPCs, no tempo do jogo (com `npm run dev` rodando).
//   node scripts/anim-criaturas.mjs <pasta> <id,id...|inimigos|npcs> [cena,cena...] [--cols=14] [--az=40] [--zoom=1] [--video] [--medidas]
import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrir, paginasLab } from './anim/navegador.mjs';

const args = process.argv.slice(2), op = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v = true] = a.slice(2).split('='); return [k, v === true ? v : Number(v)]; }));
const [pasta, quem = 'inimigos', cenas] = args.filter((a) => !a.startsWith('--'));
mkdirSync(pasta, { recursive: true });
const abre = () => abrir(`${process.env.ANIM_URL || 'http://localhost:5179'}/scripts/anim/criaturas.html`, { espera: /\[palco\] pronto/, limite: 30000 });
const primeira = await abre(), ids = await primeira.eval('__palco.ids'), fila = ids[quem] ? [...ids[quem]] : quem.split(','), J = JSON.stringify;
const paginas = [primeira, ...(await Promise.all(Array.from({ length: paginasLab(fila.length) - 1 }, abre)))];
await Promise.all(paginas.map(async (n) => {
  for (let id; (id = fila.shift());) {
    const nome = join(pasta, id.split('/').pop());
    if (op.medidas) { const m = await n.eval(`__palco.medidas(${J(id)})`); console.log([id, ...Object.entries(m).map(([k, v]) => `  ${k.padEnd(14)} ${v.dur}s giro ${v.giro.join(' ')}${v.emenda !== undefined ? ` emenda ${v.emenda}` : ''}${v.passo !== undefined ? ` passo ${v.passo} (dados ${v.dados})` : ''}`)].join('\n')); continue; }
    if (op.video) for (const c of cenas ? cenas.split(',') : await n.eval(`__palco.lista(${J(id)})`)) {
      const tmp = mkdtempSync(join(tmpdir(), 'q-'));
      (await n.eval(`__palco.quadros(${J(id)}, ${J(c)}, ${J(op)})`)).forEach((b, i) => writeFileSync(join(tmp, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(b, 'base64')));
      spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', join(tmp, '%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', `${nome}-${c.replace(/\W/g, '_')}.mp4`]);
      rmSync(tmp, { recursive: true, force: true });
    } else writeFileSync(`${nome}.jpg`, Buffer.from((await n.eval(`__palco.folha(${J(id)}, ${J(cenas ? cenas.split(',') : null)}, ${J(op)})`)).slice(23), 'base64'));
    console.log(nome);
  }
}));
paginas.forEach((n) => n.fechar()); process.exit(0);
