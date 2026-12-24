// Ex.: node scripts/anim-revisao.mjs /tmp/rev guarda stance:guard 0,26,64,98,122 --etapa=poses
// Executar por etapas. Os números referem-se à simulação a 60 Hz, incluindo o quadro zero.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { abrir, URL_LAB } from './anim/navegador.mjs';
import { injetar, filme } from './anim/tomada.mjs';

export async function rascunho(n, papel, caminho, base, dados, laco) {
  const b64 = readFileSync(caminho, 'base64');
  const args = [papel,b64,base,dados,laco].map((a) => JSON.stringify(a)).join(',');
  return n.eval(`import('/scripts/anim/rascunho.js').then(({trocar})=>trocar(${args}))`);
}

function ffmpeg(...args) {
  const r = spawnSync('ffmpeg', ['-hide_banner','-y','-loglevel','error','-threads','2', ...args]);
  if (r.status !== 0) throw r.error || new Error(String(r.stderr));
}

export function comparar(antigo, atual, saida) {
  // Sem acerto de duração ou de velocidade. Repetir o último quadro do filme mais curto até o fim do outro.
  const duracao = (x) => {
    const cmd = spawnSync('ffprobe', ['-v','error','-show_entries','stream=nb_frames,r_frame_rate','-select_streams','v:0','-of','json',x]);
    if (cmd.status) throw new Error(cmd.stderr.toString());
    const dados = JSON.parse(cmd.stdout).streams[0];
    if (dados.r_frame_rate !== '30/1') throw new Error('Esperados dois vídeos a 30 Hz');
    return Number(dados.nb_frames);
  };
  const a = duracao(antigo), b = duracao(atual), m = Math.max(a,b);
  const tela = (i, nome, cor, q) => `[${i}:v]tpad=stop_mode=clone:stop=${m-q},pad=iw:ih+36:0:36:color=0x122236,drawbox=x=16:y=13:w=8:h=8:color=${cor}:t=fill,drawtext=font='DejaVu Sans':text='${nome}':fontsize=15:fontcolor=0xf7f9fd:x=33:y=10[v${i}]`;
  ffmpeg('-i',antigo,'-i',atual,'-filter_complex',[tela(0,'ANTES   /   58d976d','0xf4ad58',a),tela(1,'IARA   /   V2','0x64e0d4',b),
    '[v0][v1]hstack,drawbox=x=iw/2-1:y=36:w=2:h=ih-36:color=0x122236:t=fill[out]'].join(';'),
    '-map','[out]','-c:v','libx264','-threads','2','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',saida);
}

export async function revisar(n, pasta, cena, papel, chaves, etapa, op = {}) {
  mkdirSync(pasta, { recursive: true });
  await injetar(n, 'estudo');
  const tomar = async (nome, config) => {
    const dados = await n.eval(`__lab.tomar(${JSON.stringify(nome)},${JSON.stringify({papel, ...config})})`);
    if (!dados.fotos.length) throw new Error('Falha ao fotografar ' + nome);
    return dados;
  };
  const angulo = op.lado ?? -90;
  const quadros = async (nome, config, fps, movimento = cena) => {
    const { fotos, ...registro } = await tomar(movimento, config);
    filme(pasta, nome, fotos, fps);
    writeFileSync(join(pasta, nome+'.json'), JSON.stringify(registro));
    console.log(cena, nome, fotos.length);
  };
  if (etapa === 'poses') {
    const { fotos, ...registro } = await tomar(cena, { vistas: ['jogo',angulo], w: 324, h: 366,
      quadros: chaves, silhueta: true, fogo: false, dist: op.dist });
    if (fotos.length !== chaves.length) throw new Error('Quadros fora da cena');
    filme(pasta, 'poses', fotos, 1);
    ffmpeg('-i',join(pasta,'poses.mp4'),'-vf','tile='+chaves.length+'x1:padding=2:color=0x193144','-q:v','2','-frames:v','1',join(pasta,'poses.jpg'));
    writeFileSync(join(pasta, 'poses.json'), JSON.stringify(registro));
    console.log(cena, registro.clips);
  } else if (etapa === 'tempo') {
    const { fotos } = await tomar(cena, { az: op.obliqua ?? -49, quadros: chaves, w: 480, h: 480, dist: op.dist, fogo: false });
    if (fotos.length !== chaves.length) throw new Error('Quadros fora da cena');
    const final = Math.round(60 * await n.eval(`__lab.cenas[${JSON.stringify(cena)}].dur`));
    const poses = [];
    for (let i=0;i<fotos.length;++i) for (let j=chaves[i];j<(chaves[i+1] ?? final+1);++j) poses.push(fotos[i]);
    filme(pasta, 'tempo', poses, 60);
  } else if (etapa === 'arcos') {
    await quadros('arcos', { w:448, h:448, az:op.obliqua ?? -49, dist:op.dist, fogo:false, arcos:true, passo:2 }, 30);
  } else if (etapa === 'jogo') {
    await quadros('jogo', { az:'jogo', w:512, h:396 },30);
    await quadros('perfil', { az:angulo, w:416, h:432, dist:op.dist ?? 4.18, fogo:false, passo:1 },15);
  } else if (etapa === 'comparar') {
    await quadros('nova', { az:25 }, 30);
    const base = op.antes ?? join('design/notes/capturas-animacao/v2/M0/base',cena.replace(/[^\w-]/g,'_')+'.mp4');
    comparar(base,join(pasta,'nova.mp4'),join(pasta,'comparacao.mp4'));
  } else if (etapa === 'emenda') {
    if (!op.blocos) throw new Error('Informe a sequência de cenas e instantes em segundos');
    await n.eval(`__lab.unir('sequencia', ${JSON.stringify(op.blocos)})`);
    await quadros('emenda', { w: 512, h: 396, az: op.obliqua ?? -49, dist: op.dist ?? 4.1 },30,'sequencia');
  } else if (etapa === 'medidas') {
    const tabela = {};
    for (const nome of [cena, ...op.vizinhas || [], cena]) {
      const r = await n.eval(`__lab.medir(${JSON.stringify(nome)})`);
      tabela[tabela[nome] ? nome+'-repetida' : nome] = r;
    }
    writeFileSync(join(pasta, 'medidas.json'), JSON.stringify(tabela));
    console.log(cena, Object.keys(tabela));
  } else throw new Error('Etapa desconhecida ' + etapa);
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [pasta,cena,papel,lista,...args] = process.argv.slice(2);
  const op = Object.fromEntries(args.map((v)=>v.replace(/^--/,'').split('=')));
  if (!lista || !op.etapa) throw new Error('Use <pasta> <cena> <papel> <quadros> --etapa=poses|tempo|arcos|jogo|comparar|emenda|medidas');
  const n = await abrir(URL_LAB);
  try {
    for (const f of ['laboratorio','folha','medidas']) await injetar(n,f);
    if (op.blocos) op.blocos = JSON.parse(op.blocos);
    if (op.vizinhas) op.vizinhas = op.vizinhas.split(',');
    for (const prop of ['lado','obliqua','dist']) if (op[prop]) op[prop] = +op[prop];
    for (const etapa of op.etapa.split(',')) await revisar(n,pasta,cena,papel,lista.split(',').map(Number),etapa,op);
    if (n.erros.length) throw new Error(n.erros.join('\n'));
  } finally { n.fechar(); }
}
