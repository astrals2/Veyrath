// Com Vite aberto, passar a pasta gerada por rig.py. O teste roda no VRM real antes de IK de chão e da respiração.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { abrir } from './anim/navegador.mjs';

const pasta = process.argv[2];
if (!pasta) throw new Error('Uso: node scripts/anim-rig.mjs <pasta-da-prova>');
const ler = (nome, enc) => readFileSync(join(pasta, nome), enc);
const n = await abrir(`${process.env.ANIM_URL || 'http://localhost:5179'}/scripts/anim/estudio.html`, { espera: /\[estudio\] pronto/ });
try {
  const { imagens, medidas } = await n.eval(`estudio.provar('${ler('v2_prova.glb', 'base64')}', ${ler('esperado.json', 'utf8')})`);
  console.log(medidas);
  writeFileSync(join(pasta, 'retorno.json'), JSON.stringify(medidas, null, 2) + '\n');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-r', '60', '-vcodec', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(pasta, 'rig.mp4')],
  { input: Buffer.concat(imagens.map((b) => Buffer.from(b, 'base64'))) });
  if (!(medidas.ossos === 22 && medidas.quadros === 67 && medidas.maiorErroGraus < 0.01 && medidas.erroRaizM < 0.00001)) {
    throw new Error('O clipe difere da pose avaliada no Blender.');
  }
} finally { n.fechar(); }
