// Monta uma tomada fora de design/assets pelo mesmo Source do jogo. Nunca publica o estudo.
// As provas de integração carregam novamente a página com a fonte publicada no JSON.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LoopOnce, Quaternion } from 'three';

export async function trocar(papel, base64, modelo, especificacao = {}, laco = false) {
  const A = window.__lab?.A || window.estudio.a;
  const bytes = Uint8Array.from(atob(base64), (x) => x.charCodeAt(0));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer, '');
  const base = A.sources[modelo], Source = base.constructor;
  const src = new Source(base.def, gltf, A.vrm, A.holder);
  // As direções-alvo foram tiradas da pose T durante a construção da personagem.
  src.corr = {};
  for (const [osso, d] of Object.entries(src.restDir)) {
    src.corr[osso] = new Quaternion();
    if (d && A.tgtRestDir[osso]) src.corr[osso].setFromUnitVectors(A.tgtRestDir[osso], d);
  }
  for (const osso of Object.keys(src.bones)) src.corr[osso] ||= new Quaternion();
  src.hipsRatio = A.tgtHipsH / src.hipsHeight;
  const rascunhos = (A.rascunhos ||= {});
  const i = (rascunhos[papel] ??= A.sources.length);
  A.sources[i]?.mixer?.stopAllAction();
  A.sources[i] = src;
  const velho = A.roles[papel];
  velho?.action.stop();
  const spec = { ...especificacao, source: i, clip: especificacao.clip ?? gltf.animations[0].name };
  const acao = A.mk(spec);
  if (!acao) throw new Error('Clipe ausente em ' + papel);
  if (!laco) {
    acao.action.setLoop(LoopOnce, 1);
    acao.action.clampWhenFinished = true;
  }
  A.roles[papel] = acao;
  A.weights[papel] = 0;
  A.tab = null;
  if (['walk','run','sprint'].includes(papel)) A.measureStrides();
  return { papel, clipe: spec.clip, duracao: acao.duration, passada: acao.stride };
}
