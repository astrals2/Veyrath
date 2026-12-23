// Palco de inimigos, chefes e NPCs: cada clipe no tempo em que o jogo o toca, em folha de contato e em medidas.
// Página leve (não carrega o jogo), aberta por scripts/anim-criaturas.mjs. Expõe window.__palco.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const CORTES = [0, 0.45, 0.65, 1], D = 180 / Math.PI;
const json = (f) => fetch(`/design/game/${f}`).then((r) => r.json());
const [inimigos, npcs] = [(await json('enemies.json')).enemies, (await json('npcs.json')).npcs];
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
R.setPixelRatio(1); document.body.append(R.domElement);
const cena = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.05, 100);
cena.background = new THREE.Color('#aab4c4');
cena.add(new THREE.HemisphereLight('#ffffff', '#8890a8', 2.2));
const sol = new THREE.DirectionalLight('#fff4e0', 2.4); sol.position.set(2, 4, 3); cena.add(sol);
const piso = new THREE.GridHelper(40, 80, '#4a5264', '#7d879a'); cena.add(piso);
const cache = new Map(), loader = new GLTFLoader();

async function corpo(id) {
  if (cache.has(id)) return cache.get(id);
  const d = inimigos[id] || npcs[id] || Object.entries(npcs).find(([k]) => k.endsWith(`/${id}`))?.[1];
  const g = await loader.loadAsync(`/design/${d.model}`), raiz = new THREE.Group(); raiz.add(g.scene);
  g.scene.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; const m = o.material; o.material = new THREE.MeshLambertMaterial({ map: m.map, color: m.color, vertexColors: m.vertexColors, side: 2, emissive: m.emissive }); } });
  const ossos = []; g.scene.traverse((o) => { if (o.isBone) ossos.push(o); });
  // cada cena: clipe e segundos de jogo; os golpes usam aviso, golpe e recuperação dos dados
  const cenas = {}, clipe = (n) => THREE.AnimationClip.findByName(g.animations, n), T = { hit: 0.24, stagger: 1.1, knockdown: 0.5, getup: 0.6 };
  for (const [papel, nome] of Object.entries(d.animations)) if (!/^attack/.test(papel) && clipe(nome)) cenas[papel] = { c: clipe(nome), dur: T[papel] && inimigos[id] ? T[papel] : clipe(nome).duration, laco: /idle|move|run|fly|glide|walk|flee|talk|hide/.test(papel), papel };
  for (const [n, m] of Object.entries(d.moves || {})) if (clipe(m.clip)) cenas[`m:${n}`] = { c: clipe(m.clip), fases: [m.telegraph, m.active, m.recover], dur: m.telegraph + m.active + m.recover };
  for (const n of d.work || []) if (clipe(n)) cenas[`w:${n}`] = { c: clipe(n), dur: clipe(n).duration, laco: true };
  const b = { d, raiz, ossos, cenas, mix: new THREE.AnimationMixer(g.scene) };
  cache.set(id, b); return b;
}
/** Segundos do clipe no instante t do jogo, e a fase (0 aviso, 1 golpe, 2 recuperação). */
function tempo(c, t) {
  const L = c.c.duration;
  if (!c.fases) return [Math.min(L, (t / c.dur) * L), -1];
  let i = 0; while (i < 2 && t > c.fases[i] + 1e-6) t -= c.fases[i++];
  return [(CORTES[i] + (CORTES[i + 1] - CORTES[i]) * Math.min(1, t / c.fases[i])) * L, i];
}
function pose(b, c, t) {
  if (b.atual !== c) { b.mix.stopAllAction(); b.a = b.mix.clipAction(c.c); b.a.setLoop(THREE.LoopOnce); b.a.clampWhenFinished = true; b.a.reset().play(); b.atual = c; }
  const [s, fase] = tempo(c, t); b.a.paused = false; b.a.enabled = true; b.a.time = s; b.mix.update(0); b.raiz.updateMatrixWorld(true);
  return fase;
}
function foto(b, az, w, h, zoom) {
  if (R.domElement.width !== w || R.domElement.height !== h) R.setSize(w, h, false);
  const H = b.d.height, k = H * (b.ossos.length > 40 ? 4.4 : 3) * zoom, a = az / D;
  cam.aspect = w / h; cam.position.set(Math.sin(a) * k, H * 0.8, Math.cos(a) * k); cam.lookAt(0, H * 0.45, 0); cam.updateProjectionMatrix();
  R.render(cena, cam); return R.domElement;
}
window.__palco = {
  lista: async (id) => Object.keys((await corpo(id)).cenas),
  /** Uma linha por cena; colunas em tempo de jogo. Cor do tempo: amarelo no aviso, vermelho no golpe, verde na recuperação. */
  async folha(id, nomes, { cols = 14, az = 40, w = 150, h = 150, zoom = 1 } = {}) {
    const b = await corpo(id), ks = nomes?.length ? nomes : Object.keys(b.cenas), cv = document.createElement('canvas'), x = cv.getContext('2d');
    cv.width = cols * w; cv.height = ks.length * h; x.font = '11px sans-serif'; cena.add(b.raiz);
    ks.forEach((k, l) => { for (let i = 0; i < cols; i++) {
      const c = b.cenas[k], t = (c.dur * i) / (cols - (c.laco ? 0 : 1)), f = pose(b, c, t);
      x.drawImage(foto(b, az, w, h, zoom), i * w, l * h);
      x.fillStyle = ['#c98a00', '#d01818', '#0a7a2c'][f] || '#111'; x.fillText(`${i ? '' : `${k} `}${t.toFixed(2)}`, i * w + 3, l * h + 11);
    } });
    cena.remove(b.raiz); return cv.toDataURL('image/jpeg', 0.86);
  },
  async quadros(id, k, { az = 40, w = 360, h = 360, fps = 30, zoom = 1, voltas = 1 } = {}) {
    const b = await corpo(id), c = b.cenas[k], out = []; cena.add(b.raiz);
    for (let i = 0; i < c.dur * voltas * fps; i++) { pose(b, c, c.laco ? (i / fps) % c.dur : i / fps); out.push(foto(b, az, w, h, zoom).toDataURL('image/jpeg', 0.85).slice(23)); }
    cena.remove(b.raiz); return out;
  },
  /** Por cena: maior giro local de osso num quadro de 60 fps, emenda do laço, ponto mais baixo e pé que escorrega (laços de andar). */
  async medidas(id) {
    const b = await corpo(id), out = {}, v = new THREE.Vector3(), q = b.ossos.map(() => new THREE.Quaternion()), p = b.ossos.map(() => new THREE.Vector3());
    const passo = b.d.gait || {}, ai = b.d.ai || {};
    for (const [k, c] of Object.entries(b.cenas)) {
      const n = Math.max(2, Math.round(c.dur * 60)); let giro = [0], piso_ = [9], cedo = null; const chao = [];
      for (let i = 0; i <= n; i++) {
        const t = (c.dur * i) / n; pose(b, c, t);
        if (!i && c.laco) cedo = b.ossos.map((o) => o.quaternion.clone());
        b.ossos.forEach((o, j) => {
          if (i) { const a = o.quaternion.angleTo(q[j]) * D; if (a > giro[0]) giro = [+a.toFixed(0), o.name, +t.toFixed(2)]; }
          q[j].copy(o.quaternion); o.getWorldPosition(v); p[j].copy(v);
          if (/^(Pé|Garra[FT]|Sola)/.test(o.name)) { if (v.y < piso_[0]) piso_ = [+v.y.toFixed(3), o.name]; (chao[j] ||= []).push([v.y, v.z]); }
        });
      }
      const m = { dur: +c.dur.toFixed(2), giro };
      if (cedo) m.emenda = +Math.max(...b.ossos.map((o, j) => o.quaternion.angleTo(cedo[j]) * D)).toFixed(1);
      if (/^(move|run|walk|flee)$/.test(k)) { // velocidade do pé apoiado = velocidade em que o clipe não patina
        const vs = []; for (const s of chao) if (s) { const y0 = Math.min(...s.map((a) => a[0])); for (let i = 1; i < s.length; i++) if (s[i][0] < y0 + 0.012 * b.d.height && s[i - 1][0] < y0 + 0.012 * b.d.height) vs.push((s[i - 1][1] - s[i][1]) * 60); }
        vs.sort((a, z) => a - z); m.passo = +(vs[vs.length >> 1] || 0).toFixed(2); m.dados = k === 'move' ? ai.stride : k === 'run' ? ai.runStride : passo[k];
      }
      out[k] = m;
    }
    return out;
  },
  ids: { inimigos: Object.keys(inimigos), npcs: Object.keys(npcs) },
};
console.log('[palco] pronto');
