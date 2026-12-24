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
const sol = new THREE.DirectionalLight(0xffefd9, 2.3);
sol.position.set(-2.5, 4, 2);
const recorte = new THREE.DirectionalLight(0xb5dffc, 1.2);
recorte.position.set(2, 1, -2);
cena.add(new THREE.HemisphereLight(0xfff9f5, 0xb6c8d6, 1.7), sol, recorte, hero.root);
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

function foto({ az = 35, dist = 3.7, centro = [0, 0.89, 0], elev = 0.13, largura = 480, altura = 540, silhueta = false } = {}) {
  const rad = THREE.MathUtils.degToRad(az);
  alvo.fromArray(centro);
  camera.aspect = largura / altura;
  camera.position.set(Math.sin(rad) * dist, elev * dist, Math.cos(rad) * dist).add(alvo);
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

window.estudio = { THREE, a, w, hero, cena, carregar, design, foto, provar };
console.log('[estudio] pronto');
