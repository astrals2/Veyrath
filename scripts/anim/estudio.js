// Estúdio para comparar a saída do Blender com o mesmo VRM, mixer e retarget que o jogo usa.
// As medidas finais de cada movimento continuam no laboratório de jogo (laboratorio.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadDesign } from '../../src/design/loader.js';
import { buildModelHero } from '../../src/character/modelHero.js';
import { createWeapon } from '../../src/character/weapon.js';

const { design } = loadDesign();
const hero = await buildModelHero(design.hero, design.feel);
const a = hero.animator, w = await createWeapon(design.weapon, hero);
const cena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
const r = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, antialias: false });
r.setPixelRatio(1);
r.setClearColor(0xd8dfdf);
document.body.appendChild(r.domElement);
const sol = new THREE.DirectionalLight(0xffefd9, 1.65);
sol.position.set(-2.5, 4, 2);
const recorte = new THREE.DirectionalLight(0xb5dffc, 0.85);
recorte.position.set(2, 1, -2);
cena.add(new THREE.HemisphereLight(0xfff9f5, 0xb6c8d6, 1.25), sol, recorte, hero.root);
const grade = new THREE.Group();
for (const x of [-0.05, 0.05]) {
  const o = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0x879499, opacity: 0.48, transparent: true }));
  o.rotation.x = -Math.PI / 2;
  o.scale.set(0.081, 0.165, 1);
  o.position.set(x, 0, 0.036);
  grade.add(o);
}
cena.add(grade);
const preto = new THREE.MeshBasicMaterial({ color: 0x15222f });
const alvo = new THREE.Vector3();

function foto({ az = 35, dist = 3.7, centro = [0, 0.89, 0], elev = 0.13, largura = 480, altura = 540, silhueta = false, direcao, cima } = {}) {
  const rad = THREE.MathUtils.degToRad(az);
  alvo.fromArray(centro);
  camera.aspect = largura / altura;
  camera.position.set(Math.sin(rad) * dist, elev * dist, Math.cos(rad) * dist).add(alvo);
  if (direcao) camera.position.copy(alvo).addScaledVector(direcao, dist);
  camera.up.copy(cima || new THREE.Vector3(0, 1, 0));
  camera.lookAt(alvo);
  camera.updateProjectionMatrix();
  if (r.domElement.width !== largura || r.domElement.height !== altura) r.setSize(largura, altura, false);
  cena.overrideMaterial = silhueta ? preto : null;
  grade.visible = !silhueta;
  r.render(cena, camera);
  return r.domElement.toDataURL('image/jpeg', 0.94).split(',')[1];
}

async function carregar(b64) {
  const bytes = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0));
  return new GLTFLoader().parseAsync(bytes.buffer, '');
}

async function provar(b64, esperado) {
  const gltf = await carregar(b64);
  const Source = a.sources[0].constructor;
  const s = new Source({ rig: 'custom', boneMap: a.sources[0].def.boneMap, rootXZ: true, posed: true }, gltf, a.vrm, a.holder);
  a.sources.push(s);
  a.prepareRetarget();
  const acao = s.action('Saudacao');
  acao.setLoop(THREE.LoopOnce, 1);
  acao.clampWhenFinished = true;
  acao.play();
  for (const src of a.sources) src.mix = src === s ? 1 : 0;
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), imagens = [];
  let maiorErroGraus = 0, erroRaizM = 0, pior = '', piorQuadro = 0;
  const ossos = Object.keys(esperado[0].q);
  // Assentar as molas da roupa em duas repetições, também ao medir a emenda 66 → 0.
  for (let k = -132; k < esperado.length; k++) {
    const i = k < 0 ? (k + 132) % 66 : k;
    const ref = esperado[i];
    acao.time = Math.min(i / 60, acao.getClip().duration);
    s.mixer.update(0);
    s.root.updateMatrixWorld(true);
    a.retarget();
    for (const h of ossos) {
      const d = THREE.MathUtils.radToDeg(q.fromArray(ref.q[h]).normalize().angleTo(a.target[h].quaternion.clone().normalize()));
      if (d > maiorErroGraus) { maiorErroGraus = d; pior = h; piorQuadro = i; }
    }
    erroRaizM = Math.max(erroRaizM, a.target.hips.position.distanceTo(p.fromArray(ref.hips)));
    w.apply(1 / 60, { speed: 0 });
    a.vrm.update(1 / 60);
    if (k >= 0) imagens.push(foto({ az: -18, largura: 384, altura: 448 }));
  }
  return { imagens, medidas: { quadros: imagens.length, ossos: ossos.length, maiorErroGraus, erroRaizM, pior, piorQuadro } };
}

// O estúdio não muda as regras do jogo. Apenas posiciona os mesmos clipes para estudar o acessório.
let atual = w;
async function montarArma(bytes, op = {}) {
  const gltf = await carregar(bytes);
  for (const o of [atual.sword, atual.saya, atual.trail, atual.fire?.group]) o?.removeFromParent();
  atual = new w.constructor({ ...design.weapon, ...op }, hero, gltf);
  window.estudio.w = atual;
  return atual;
}

function posar(papel, quadro, aquecer = 1) {
  const { src, action, t0 } = a.roles[papel];
  for (const s of a.sources) if (s) { s.mix = s === src ? 1 : 0; s.mixer?.stopAllAction(); }
  action.reset().play().setEffectiveWeight(1);
  action.time = Math.min(action.getClip().duration - 1e-6, t0 + quadro / 60);
  src.mixer.update(0);
  src.root.updateMatrixWorld(true);
  const segura = papel === 'stance:guard';
  const estado = segura ? 'ready' : papel.startsWith('move:') ? papel.slice(5) : 'sheathed';
  atual.play(estado);
  atual.sync(estado, quadro / 60);
  a.guarding = segura ? 1 : 0;
  for (let i = 0; i < aquecer; i++) {
    a.retarget();
    atual.apply(1 / 60, { speed: 0 });
    atual.trail.visible = false;
    if (atual.fire) atual.fire.group.visible = false; // avaliar só a malha e suas cores
    hero.root.updateMatrixWorld(true);
    a.vrm.update(1 / 60);
  }
  return atual;
}

function perfil(arma, { angulo = 0, elevacao = 0, x = 0.055, y = 0, dist = 1.04, largura = 1080, altura = 434, bainha = false } = {}) {
  const obj = bainha ? arma.saya : arma.sword, q = obj.getWorldQuaternion(new THREE.Quaternion());
  const centro = obj.localToWorld(new THREE.Vector3(x, y, 0)).toArray();
  const direcao = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(-elevacao, angulo, 0, 'YXZ')).applyQuaternion(q);
  const cima = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  return foto({ dist, largura, altura, direcao, cima, centro });
}

window.estudio = { THREE, a, w, hero, cena, carregar, design, foto, provar, montarArma, posar, perfil };
console.log('[estudio] pronto');
