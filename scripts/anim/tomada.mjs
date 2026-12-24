// Tapar a câmera quando a página recarrega perderia quadros. A entrega só sai após o fim da simulação.
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const injetar = (n, nome) => n.eval(readFileSync(new URL(nome + '.js', import.meta.url), 'utf8'));
export function filme(destino, nome, quadros, fps = 30) {
  if (!quadros?.length) throw new Error('Tomada vazia em ' + nome);
  mkdirSync(destino, { recursive: true });
  const temp = mkdtempSync(join(tmpdir(), 'iara-'));
  try {
    quadros.forEach((b, i) => writeFileSync(join(temp, String(i)+'.jpg'), Buffer.from(b.split(',').at(-1), 'base64')));
    const f = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-threads', '2', '-framerate', String(fps), '-i', join(temp, '%d.jpg'),
      '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '18', '-threads', '2', '-movflags', '+faststart', join(destino, nome+'.mp4')]);
    if (f.status !== 0) throw f.error || new Error(String(f.stderr));
  } finally { rmSync(temp, { recursive: true, force: true }); }
}
