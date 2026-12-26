import * as THREE from 'three';
import { loadDesign, opt } from './design/loader.js';
import { MaterialLibrary, globalUniforms } from './render/materials.js';
import { createSky } from './render/sky.js';
import { createWater } from './render/water.js';
import { Grass } from './render/grass.js';
import { createPost } from './render/post.js';
import { Governor } from './render/governor.js';
import { TALK, talkFov, talkShot, talkSide } from './player/shots.js';
import { dampAngle } from './util/noise.js';
import { createTerrainMaterial } from './render/terrainMaterial.js';
import { Terrain } from './world/terrain.js';
import { Props } from './world/props.js';
import { Colliders } from './world/colliders.js';
import { StaticCollision } from './world/collision.js';
import { Locations } from './world/locations.js';
import { Wind } from './world/wind.js';
import { Waves } from './world/waves.js';
import { WaterField } from './world/waterField.js';
import { SandField } from './world/sandField.js';
import { buildCharacter } from './character/builder.js';
import { buildModelHero } from './character/modelHero.js';
import { Chains } from './character/chains.js';
import { Animator } from './character/animator.js';
import { Input } from './core/input.js';
import { Ajustes } from './core/ajustes.js';
import { OrbitCamera } from './player/camera.js';
import { PlayerController } from './player/controller.js';
import { VFX } from './vfx/particles.js';
import { SplashCrown } from './vfx/splashCrown.js';
import { Afterimages } from './vfx/afterimage.js';
import { Audio } from './sfx/audio.js';
import { HUD } from './ui/hud.js';
import { WorldMap } from './ui/mapui.js';
import { Menu } from './ui/menu.js';
import { Game } from './game/game.js';
import { Boats } from './game/boats.js';
import { createGlider } from './character/glider.js';
import { buildCliffs } from './world/cliffs.js';
import { Cenario } from './world/cenario.js';
import { Tempo } from './world/tempo.js';
import './ui/theme.js'; // keep last: the designer's theme must come after every base stylesheet


const params = new URLSearchParams(location.search);
const AUTOTEST = params.has('autotest');
const BENCH = params.has('bench') && !AUTOTEST; // measures this machine (src/util/bench.js)
if (BENCH) Storage.prototype.setItem = () => {}; // the tour must not change the player's save
const DEBUG = (params.get('debug') || '').split(',');
const { design, missing } = loadDesign();
const canvas = document.getElementById('game');
const hudRoot = document.getElementById('hud');
const hud = new HUD(hudRoot, design.hud);
function fatal(msg) {
  hud.error(msg);
  hud.showOverlay(false);
  throw new Error(msg);
}
if (missing.length) fatal(`Arquivos de design ausentes (tarefa do designer):\n${missing.map((m) => ' - design/' + m).join('\n')}`);
if (!document.createElement('canvas').getContext('webgl2')) {
  fatal('Seu navegador está com WebGL desativado ou indisponível.\nUse Chrome/Edge, ou no LibreWolf/Firefox abra about:config e defina webgl.disabled = false.');
}
/** Lets the loading screen repaint between stages: share of the work done so far, and what comes now. */
const frameYield = (k, text) => { hud.carga(k, text); return new Promise((r) => setTimeout(r, 0)); };

// ---------- renderer / scene ----------
const map = design.map;
const L = map.lighting || {};
const renderer = new THREE.WebGLRenderer({ canvas, antialias: AUTOTEST, powerPreference: 'high-performance', preserveDrawingBuffer: AUTOTEST });
const governor = new Governor(map.performance, devicePixelRatio);
renderer.setPixelRatio(governor.ratio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = opt(L.exposure, 1);

const scene = new THREE.Scene();
scene.matrixAutoUpdate = false; // it never moves; otherwise every frame would tell everything in it that it did
const viewDistance = opt(map.viewDistance, 600);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, Math.max(1500, viewDistance * 4));
if (map.fog) scene.fog = new THREE.FogExp2(new THREE.Color(map.fog.color || '#888888'), opt(map.fog.density, 0.008));

const hemi = new THREE.HemisphereLight(L.ambientSky || '#888888', L.ambientGround || '#444444', opt(L.ambientIntensity, 0.8));
scene.add(hemi);
const sunDir = new THREE.Vector3(...(L.sunDirection || [0.4, 1, 0.3])).normalize();
const sun = new THREE.DirectionalLight(L.sunColor || '#ffffff', opt(L.sunIntensity, 2.5));
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const SH = 32;
Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 260 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = opt(L.shadowSoftness, 2);
scene.add(sun, sun.target);

/** Sky baked into a reflection map for PBR materials (structures with shading "original"). */
function skyReflections(sky) {
  const s = new THREE.Scene();
  s.add(sky.clone());
  const gen = new THREE.PMREMGenerator(renderer);
  const tex = gen.fromScene(s, 0, 1, 2000).texture;
  gen.dispose();
  return tex;
}

const T0 = performance.now();
const stage = (n) => console.log(`[load] ${n} ${(performance.now() - T0).toFixed(0)}ms`);
let hero, player, animator, chains = null, terrain, water = null, props, grass, wind, waves, collision, locations, cliffs = null, waterField = null, sandField = null, cenario = null;
try {
  // ---------- world ----------
  const materials = new MaterialLibrary(design.materials);
  wind = new Wind(map);
  waves = new Waves(map.water || {});
  await frameYield(0.04, 'Erguendo o terreno');
  terrain = new Terrain(map, design.locations.locations || []);
  waves.setShore((x, z) => terrain.heightAt(x, z), opt(map.water?.shore?.waveDepth, 1.6));
  stage(`terrain ${terrain.N}x${terrain.N}`);
  const sky = createSky(map.sky || {}, L);
  scene.add(sky);
  scene.userData.sky = sky;
  // structures come before the terrain is sent to the GPU: the ground settles under their floors
  await frameYield(0.34, 'Construindo os lugares');
  collision = new StaticCollision();
  locations = new Locations(design, terrain, collision, { debug: DEBUG.includes('anchors'), envMap: skyReflections(sky) });
  cenario = new Cenario(design.cenario, { locations, collision, terrain, fonte: design.hud?.font });
  let made = 0;
  await locations.build((id) => { stage(`location ${id}`); hud.carga(0.34 + (0.12 * ++made) / locations.list.length); });
  scene.add(locations.group);
  stage(`locations (${collision.triangles || 0} collision tris)`);
  await frameYield(0.46, 'Assentando as rochas');
  cliffs = await buildCliffs(design.cliffs, terrain, collision);
  scene.add(cliffs);
  stage('cliffs');
  await cenario.build(); // last to touch the collision world: its pieces can be switched off
  scene.add(cenario.group);
  stage('cenario');
  sandField = new SandField(map, terrain);
  const tm = await createTerrainMaterial(map, terrain, design.materials, sandField);
  terrain.sandSun = tm.sandSun;
  scene.add(terrain.buildRenderer(tm.material, tm.depthMaterial));
  stage('terrain textures');
  if (map.water) {
    waterField = new WaterField(map.water, terrain);
    water = await createWater(map.water, terrain, map.sky || {}, waves, waterField);
    water.material.uniforms.uSunDir.value.copy(sunDir);
    water.material.uniforms.uSunColor.value.set(L.sunColor || '#ffffff');
    scene.add(water);
  }
  stage('water');
  await frameYield(0.58, 'Plantando o mato');
  const colliders = new Colliders();
  props = new Props(design, terrain, materials, colliders, {
    ground: (x, z) => locations.ground(x, z),
    blocked: (x, z) => collision.blocked(x, z, 1.5) || cenario.livre(x, z) || !!cliffs?.userData.covers?.(x, z),
  });
  await props.build((n) => stage(`prop ${n}`));
  scene.add(props.group);
  grass = new Grass(map.grass, terrain, design.materials.terrain, terrain.regions);
  scene.add(grass.group);

  // ---------- hero: real model (VRM/GLB) when the designer provides one, primitives otherwise ----------
  await frameYield(0.7, 'Vestindo a heroína');
  const feel = design.feel || {};
  if (design.hero.model) {
    hero = await buildModelHero(design.hero, feel);
    stage('hero model');
    animator = hero.animator;
  } else {
    hero = buildCharacter(design.hero);
    chains = new Chains(design.hero, hero, scene);
    animator = new Animator(hero, design.hero, feel.animation, feel.movement);
  }
  scene.add(hero.root);
  player = new PlayerController(hero.root, terrain, colliders, feel.movement, hero.height, {
    waves, swimDepth: hero.isModel ? hero.swimDepth : null, pitchSwim: !hero.isModel, world: collision, sand: map.terrain?.sand, rocks: cliffs?.userData.surfaceHit,
  });
  for (const r of ['climbGrab', 'climbJump', 'mantle']) player.climbTimes[r] = animator.seconds?.(r) || 0;
  const spawn = map.spawn || { position: [0, 0], rotation: 0 };
  player.spawn(spawn.position[0], spawn.position[1], spawn.rotation);
  // &at=<location id> or &at=x,z (testing)
  const at = params.get('at');
  if (at) {
    const Lc = locations.list.find((l) => l.id === at);
    const wp = locations.waypoints.find((w) => w.loc === Lc);
    if (wp) player.spawnAt(wp.pos.x + Math.sin(wp.yaw) * 2, null, wp.pos.z + Math.cos(wp.yaw) * 2, wp.yaw);
    else if (Lc) player.spawnAt(Lc.position[0], null, Lc.position[1], player.yaw);
    else if (/^-?[\d.]+,-?[\d.]+$/.test(at)) { const [x, z] = at.split(',').map(Number); player.spawnAt(x, null, z, player.yaw); }
    else console.warn(`[at] local "${at}" não existe`);
  }
} catch (e) {
  console.error(e);
  fatal(`Erro ao montar o jogo: ${e.message}`);
}
await frameYield(0.76, 'Chamando a gente e os bichos');

const feel = design.feel || {};
const sky = scene.userData.sky;
const input = new Input(canvas);
const orbit = new OrbitCamera(camera, feel.camera, terrain);
orbit.world = collision;
orbit.snap(player.pos, player.yaw);
const vfx = new VFX(design.vfx, scene, {
  ground: (x, z) => terrain.heightAt(x, z),
  water: (x, z) => waves.height(x, z, simTime),
  floor: (x, z, y) => Math.max(terrain.heightAt(x, z), collision.bvh ? collision.floorAt(x, z, y + 0.8, 40) : -Infinity),
  onDrop: (x, z, size) => { if (Math.random() < 0.35) waterField?.impact(x, z, 0.3, 0.12 + size); },
});
const crown = new SplashCrown(map.water?.splash, scene);
const afterimages = new Afterimages(hero.root, design.vfx.afterimages, scene);
const audio = new Audio(design.sfx);
const composer = createPost(renderer, scene, camera, map.post || {});
const worldMap = new WorldMap(hudRoot, design.hud, terrain, locations);
const ajustes = new Ajustes(AUTOTEST ? { getItem: () => null, setItem() {} } : undefined); // captures always look the same
const menu = new Menu(hudRoot, input, ajustes, design.hud);
hud.setHints(input);
/** Takes each option to who obeys it; `id` is the one that changed (none: all of them). */
function aplicar(V = ajustes.v, id = null) {
  input.sens.mouse = V.sensitivity; input.sens.pad = V.padSensitivity; input.vibrate = V.vibration;
  orbit.invertY = V.invertY; orbit.jolt.scale = V.shake;
  audio.volumes({ geral: V.master, musica: V.music, efeitos: V.effects, ambiente: V.ambience });
  hudRoot.style.setProperty('--txt', V.textScale); hudRoot.classList.toggle('calmo', V.calm); hudRoot.classList.toggle('com-fps', V.showFps);
  game.ajustar(V);
  if (game.tempo) { game.tempo.brilho = V.brightness; game.tempo.apply(); } else renderer.toneMappingExposure = opt(L.exposure, 1) * V.brightness;
  if (id === 'vibration') input.rumble(0.6, 0.6, 0.2); // what it feels like
  if (id && id !== 'autoResolution') return;
  if (V.autoResolution) setQuality(governor.ratio, governor.shadowEvery, governor.samples); else setQuality(governor.max, 1, governor.maxSamples);
}
function setQuality(ratio, shadowEvery, samples) {
  Object.assign(governor, { ratio, shadowEvery, samples });
  composer.setAntialias(samples); grass.quality = shadowEvery > 1 ? 0.6 : 1;
  if (Math.abs(renderer.getPixelRatio() - ratio) < 1e-3) return;
  renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio);
}

// ---------- gameplay events → VFX / SFX / ripples ----------
const footPos = new THREE.Vector3();
const FOOT_SOUND = { grass: 'footstepGrass', rock: 'footstepRock', snow: 'footstepRock', sand: 'footstepSand', dirt: 'footstepSand' };
const ripple = (x, z, s, r = 0.6, foam = 0.15) => waterField?.impact(x, z, r, s, foam);
let simTime = 0;
const surfaceY = (x = player.pos.x, z = player.pos.z) => waves.height(x, z, simTime);
const later = []; // { t, fn } effects delayed in simulation time
let dripT = 0;
const handPos = new THREE.Vector3();
animator.onStroke = (hand, p) => {
  if (!player.swimming) return;
  if (p) handPos.copy(p); else handPos.copy(player.pos);
  handPos.y = surfaceY(handPos.x, handPos.z);
  const k = player.swimSprinting ? 1 : 0.7;
  audio.event('swimStroke', { volume: 0.6 + 0.4 * k });
  vfx.emit('swimHand', handPos, null, k);
  ripple(handPos.x, handPos.z, 1.1 * k, 0.5, 0.55 * k);
};
/** Splash of a body hitting the water. fall = speed in m/s. */
function bigSplash(x, z, fall) {
  const y = surfaceY(x, z), k = THREE.MathUtils.clamp(fall / 11, 0, 1);
  const p = new THREE.Vector3(x, y, z);
  ripple(x, z, 1 + k * 4, 0.6 + k * 0.7, 0.4 + k * 0.6);
  if (fall >= opt(map.water?.splash?.minSpeed, 3)) {
    crown.fire(x, y, z, k);
    vfx.emit('splashBig', p, null, 0.4 + k * 0.9);
    // the cavity closes and throws a column up
    later.push({ t: 0.18 + k * 0.08, fn: () => { p.y = surfaceY(x, z); vfx.emit('splashJet', p, null, 0.4 + k * 0.9); ripple(x, z, -(1 + k * 3), 0.5, 0.3); } });
  }
}
animator.onStep = (side) => {
  if (player.swimming) return; // strokes have their own events
  hero.bones[`foot.${side}`].getWorldPosition(footPos);
  footPos.y = player.pos.y + 0.02;
  const vol = THREE.MathUtils.clamp(player.speed / opt(feel.movement?.runSpeed, 5.5), 0.35, 1.3);
  if (player.pos.y < surfaceY()) {
    audio.event('footstepWater', { volume: vol });
    footPos.y = surfaceY();
    vfx.emit('splash', footPos, null, 0.35);
    ripple(footPos.x, footPos.z, 0.5 + vol * 0.5, 0.45, 0.35);
    return;
  }
  // on a structure floor (above the terrain) steps sound like stone
  const onStructure = player.pos.y > terrain.heightAt(player.pos.x, player.pos.z) + 0.06;
  if (!onStructure && player.onSand) {
    sandField.foot(footPos.x, footPos.z, player.yaw, 0.75 + 0.35 * vol);
    audio.event('footstepSand', { volume: vol });
    vfx.emit(design.vfx.events?.sandStep ? 'sandStep' : 'footstep', footPos, tmpDir.set(-Math.sin(player.yaw), 1.6, -Math.cos(player.yaw)).toArray(), vol);
    return;
  }
  audio.event(onStructure ? deckSound() : FOOT_SOUND[terrain.surfaceAt(player.pos.x, player.pos.z)] || 'footstepGrass', { volume: vol });
  vfx.emit('footstep', footPos, null, vol);
};
function deckSound() {
  const f = locations.floorType(player.pos);
  if (f === 'wood' && design.sfx.events?.footstepWood) return 'footstepWood';
  return f === 'sand' || f === 'dirt' ? 'footstepSand' : 'footstepRock';
}
player.on('jump', ({ pos, sand }) => {
  audio.event('jump');
  if (sand) { sandField.crater(pos.x, pos.z, 0.22, 0.8); vfx.emit('sandFall', pos); } else vfx.emit('jump', pos);
});
player.on('leaveWater', () => { dripT = 2.5; });
player.on('land', ({ pos, impact, hard, fall }) => {
  animator.land(impact + (hard ? 0.4 : 0), hard);
  if (pos.y < surfaceY()) { vfx.emit('splash', tmpDir.set(pos.x, surfaceY(), pos.z), null, 0.4 + impact); audio.event('splash', { volume: 0.4 + impact * 0.5 }); bigSplash(pos.x, pos.z, fall * THREE.MathUtils.clamp((surfaceY() - pos.y) / 0.5, 0.2, 1)); return; }
  audio.event(hard ? 'landHard' : 'land', { volume: 0.5 + impact });
  if (player.terrain.surfaceAt(pos.x, pos.z) === 'sand' && pos.y < terrain.heightAt(pos.x, pos.z) + 0.06) {
    sandField.crater(pos.x, pos.z, 0.28 + impact * 0.3, 1 + impact * 1.4);
    vfx.emit(design.vfx.events?.sandLand ? 'sandLand' : 'land', pos, null, 0.6 + impact);
  } else vfx.emit(hard ? 'landHard' : 'land', pos, null, 0.6 + impact);
  if (hard) { orbit.shake = 0.6; game.vibrar('land'); }
});
const tmpDir = new THREE.Vector3();
player.on('dash', ({ dir }) => {
  audio.event('dash');
  vfx.emit('dash', chestPos(), tmpDir.copy(dir).negate().toArray());
  if (player.pos.y < surfaceY() + 0.1) ripple(player.pos.x, player.pos.z, 2, 0.8, 0.6);
});
player.on('splash', ({ pos, strength, fall }) => {
  audio.event(fall > 6 && design.sfx.events?.splashBig ? 'splashBig' : 'splash', { volume: strength });
  vfx.emit('splash', tmpDir.set(pos.x, surfaceY(), pos.z), null, strength);
  bigSplash(pos.x, pos.z, fall);
});
player.on('staminaEmpty', () => audio.event('staminaEmpty'));
const _chest = new THREE.Vector3();
function chestPos() { return hero.bones.chest.getWorldPosition(_chest); }

locations.onDiscover = (Lc) => {
  hud.toast(Lc.name, 'Local descoberto');
  audio.event('discover');
  vfx.emit('discover', player.pos);
};
locations.onWaypoint = (wp) => {
  hud.toast(wp.loc.name, 'Ponto de teleporte ativado');
  audio.event('waypointActivate');
  vfx.emit('waypointActivate', wp.pos);
};
locations.onInteract = (ev) => {
  audio.event('interact');
  console.log(`[interact] ${ev.location}/${ev.anchor} (${ev.kind})`);
  window.dispatchEvent(new CustomEvent('game:interact', { detail: ev })); // hook for the future mission system
};
function teleport(wp) {
  vfx.emit('teleport', player.pos);
  audio.event('teleport');
  player.spawnAt(wp.pos.x + Math.sin(wp.yaw) * 1.8, null, wp.pos.z + Math.cos(wp.yaw) * 1.8, wp.yaw);
  orbit.snap(player.pos, player.yaw);
  grass.update(player.pos, player.pos, Infinity);
  vfx.emit('teleport', player.pos);
}
worldMap.onTeleport = (wp) => { teleport(wp); closeMap(); };
worldMap.onFoco = () => audio.event('uiHover');

// distance to nearest water (for ambience), sampled sparsely
let waterDist = Infinity, waterTimer = 0;
function sampleWaterDist() {
  const { x, z } = player.pos;
  let best = Infinity;
  for (const r of [2, 6, 12, 20, 30]) {
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      if (terrain.heightAt(x + Math.cos(ang) * r, z + Math.sin(ang) * r) < terrain.waterLevel) { best = r; break; }
    }
    if (best < Infinity) break;
  }
  if (terrain.heightAt(x, z) < terrain.waterLevel) best = 0;
  waterDist = best;
}

// ---------- UI state: title, pause, map, free cursor ----------
let started = false, mapOpen = false, cursorFree = false, again = 0; // started: past the title screen
/** The world waits: something is open over it, or the cursor is free. The title screen shows it alive. */
const espera = () => mapOpen || game.modal || (menu.visible ? menu.modo !== 'titulo' : cursorFree && !input.live);

let quer = false; // the game is waiting for the mouse: an answer that comes after something else opened is let go
const pede = () => { quer = true; input.lock(); };
/** Into the game. The browser keeps the mouse for about a second after Esc: asks again by itself. */
function entrar() { audio.start(); cursorFree = false; again = 5; menu.aviso(''); pede(); }
document.addEventListener('pointerlockerror', () => {
  if (input.live || !quer) return;
  if (menu.visible && again-- > 0) { setTimeout(() => { if (quer && menu.visible && !input.live) input.lock(); }, 350); return; }
  if (menu.visible) menu.aviso('O navegador ainda segura o mouse. Clique em Continuar ou aperte Enter.');
  else if (started && !mapOpen && !game.modal) { cursorFree = true; hud.cursorHint(true); } // or the game would run without mouse and without a word
});
canvas.addEventListener('click', () => { if (started && !input.locked && !mapOpen && !menu.visible && !game.modal) entrar(); });
input.onLive = (live) => {
  if (live) {
    if (!quer) { input.unlock(); return; }
    started = true; cursorFree = false;
    if (menu.modo === 'titulo') game.cena.acabar();
    menu.fechar(); hud.cursorHint(false); game.closePanel();
    if (!AUTOTEST) game.aventura.comecar();
    return;
  }
  game.aventura.escrita.cancelar();
  if (!started || mapOpen || game.modal || menu.visible) return;
  if (cursorFree) hud.cursorHint(true); else pausar();
};
input.onDevice = (device) => { // the names on the screen are those of what the player is holding
  hud.setHints(input); menu.dispositivo(); worldMap.dispositivo(input);
  document.body.classList.toggle('no-controle', device === 'pad');
  if (input.padLead && !input.locked) hud.cursorHint(device !== 'pad');
};
function pausar() {
  quer = false;
  input.swallow(); // the press that opened it is not an answer to it
  game.guardar();
  audio.event('uiOpen');
  const T = game.tempo, h = T && Math.floor(T.hora);
  menu.abrir('pausa', { cena: game.cena.ativa, agora: game.tracker, sub: T ? `Dia ${T.dia + 1}, ${h} ${h === 1 ? 'hora' : 'horas'}` : '' });
}
function abrirTitulo() {
  if (started) game.guardar();
  started = quer = false;
  game.cena.acabar();
  game.cena.tocar('titulo');
  menu.abrir('titulo', { resumo: game.resumo(), antes: game.haAntes });
}
Object.assign(menu.on, {
  continuar: entrar, titulo: abrirTitulo,
  pular: () => { game.cena.acabar(); entrar(); },
  novo: () => game.novaViagem(), trazer: () => game.novaViagem(true),
  caderno: () => { menu.fechar(); game.journal(); }, mapa: () => { menu.fechar(); openMap(); },
  creditos: (on, seconds) => game.cena.ui.creditos(on ? design.hud.creditos : null, seconds),
  som: (ev) => audio.event(ev), teclas: () => hud.setHints(input),
});
ajustes.aoMudar = aplicar;
// a browser only lets sound begin with a gesture: any of them will do, already on the title screen
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => audio.start(), { once: true });
document.addEventListener('visibilitychange', () => { audio.dormir(document.hidden); if (document.hidden && started) game.guardar(); });
addEventListener('pagehide', () => { if (started) game.guardar(); });

function openMap() {
  mapOpen = true; quer = false;
  game.dicas.fez('mapa');
  worldMap.open(player, input);
  audio.event('uiOpen');
  input.unlock();
}
function closeMap() {
  if (!mapOpen) return;
  mapOpen = false;
  worldMap.close();
  audio.event('uiClose');
  pede();
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  if (mapOpen) worldMap.medir();
});

// ---------- enemies, combat, quests, economy ----------
const game = new Game({
  design, scene, camera, orbit, hud, hudRoot, hero, animator, player, terrain, collision, locations, vfx, audio, input, cenario,
  spawnPoint: map.spawn?.position || [0, 0], random: !AUTOTEST || params.has('spawn'),
  onModal: (open) => { if (open) { quer = false; input.unlock(); } else pede(); },
  onRespawn: (wp) => { if (wp) teleport(wp); else { player.spawn(...(map.spawn?.position || [0, 0]), map.spawn?.rotation); orbit.snap(player.pos, player.yaw); } },
});
if (design.tempo) {
  // the light of the world follows the clock; captures (?autotest) stand still in the morning unless &hora= / &clima= say otherwise
  const fixed = AUTOTEST ? { hora: Number(params.get('hora') ?? 10), clima: params.get('clima') || 'limpo' } : null;
  game.tempo = new Tempo(design.tempo, {
    scene, renderer, sky, sun, hemi, sunDir, water, sand: terrain.sandSun, wind, audio, collision, locations, waterField, terrain,
    save: fixed || (game.save.tempo ||= {}),
  });
  if (fixed) { game.tempo.parado = true; game.tempo.w.chuva = 0; game.tempo.mudar(fixed.clima, true); }
}
await game.load();
game.applyRewards();
game.onTravel = (id) => { const wp = locations.waypoints.find((w) => w.loc.id === id); if (wp) teleport(wp); };
worldMap.markers = () => game.markers();

const boats = new Boats({ scene, terrain, waves, design, player });
let glider = null;
try { await boats.load(); glider = await createGlider(design.glider, hero, (side, w) => game.weapon?.curl(side, w)); game.glider = glider; game.applyRewards(); } catch (e) { console.error(`[design] barco/planador: ${e.message}`); }

player.on('glideOpen', () => audio.event('glideOpen'));
player.on('glideClose', () => audio.event('glideClose'));
const climbHold = (p, hand, role) => player.holdNear(p, hand, role);
player.on('climbStart', () => audio.event('climb'));
player.on('mantle', () => audio.event('climb'));
player.on('leap', ({ pos, dolphin }) => {
  audio.event('leap');
  vfx.emit('leap', tmpDir.set(pos.x, surfaceY(), pos.z), null, dolphin ? 1 : 0.6);
  bigSplash(pos.x, pos.z, dolphin ? 8 : 5);
});
// interface sounds (the menu has its own, the same for mouse, keyboard and gamepad)
for (const [on, ev] of [['pointerover', 'uiHover'], ['click', 'uiClick']]) hudRoot.addEventListener(on, (e) => { if (e.target.closest?.('button') && !e.target.closest('.hud-menu')) audio.event(ev); });
aplicar();
// goes on from where she was
const lugar = !AUTOTEST && !BENCH && !params.has('at') && game.save.lugar;
if (lugar && Number.isFinite(lugar.x + lugar.y + lugar.z)) {
  const ground = player.groundHeight(lugar.x, lugar.z, lugar.y + 0.3);
  player.spawnAt(lugar.x, Math.abs(ground - lugar.y) < 0.8 ? lugar.y : null, lugar.z, lugar.yaw || 0); // the floor may have changed since
  orbit.snap(player.pos, player.yaw);
}
grass.update(player.pos, player.pos, Infinity);

function interact() {
  if (boats.active) { boats.leave(); return; }
  const boat = boats.near();
  if (!boat) { locations.interact(); return; }
  if (!game.save.license) { hud.toast('Sem licença', 'Fale com o barqueiro no cais'); return; }
  boats.board(boat);
  audio.event('boatBoard');
}

// ---------- loop ----------
const clock = new THREE.Clock();
const windVec = new THREE.Vector3();
let talkLift = 0, talkAside = 0;
let idleRippleT = 0, slideT = 0;
const NULL_INPUT = {
  axes: () => ({ x: 0, y: 0 }), jump: () => false, jumpHeld: () => false, sprintHeld: () => false, dash: () => false, walkToggle: () => false,
  held: () => false, tapped: () => false, down: () => false, lookDelta: () => ({ dx: 0, dy: 0 }), wheel: 0,
};

function handleUIKeys(dt) {
  if (menu.visible) { menu.update(dt); return; }
  if (!started) return;
  if (mapOpen) { if (worldMap.comandos(dt, input, player) || input.tapped('map')) closeMap(); return; }
  if (input.live && (input.padTapped('menu') || input.hit('Escape'))) { cursorFree = false; input.unlock(); return; } // opens the pause; Esc only gets here in full screen or with a gamepad in the lead
  if (cursorFree && !input.live && (input.hit('Escape') || input.padTapped('menu'))) { cursorFree = false; hud.cursorHint(false); pausar(); return; }
  if (game.handleKeys()) return;
  if (input.tapped('map')) { openMap(); return; }
  if (input.tapped('hints')) hud.toggleHint();
  if (input.tapped('cursor') && input.locked) { cursorFree = true; input.unlock(); }
  if (input.tapped('interact') && !(game.dead > 0)) interact();
}

function update(dt) {
  // a perfect dodge or a finishing blow slows the world down, and sometimes the hero (SCHEMA §47): wdt = seconds of the world, hdt = hers
  const flow = game.flow;
  flow.update(dt);
  const wdt = dt * flow.world, hdt = dt * flow.hero;
  simTime += wdt;
  input.dt = dt;
  const t = simTime;
  globalUniforms.uTime.value = t;
  sky.material.uniforms.uTime.value = t;
  if (water) water.material.uniforms.uTime.value = t;

  handleUIKeys(dt);
  // a scene may show another place: light, shadows, grass, people, smoke and sounds follow what the picture is about (SCHEMA §50)
  const cena = game.cena;
  const parado = espera();
  cena.update(parado ? 0 : dt);
  const cine = cena.ativa, foco = cine ? _foco.copy(cena.centro) : player.pos, corte = cena.corte, shade = cine ? cena.sombra : SH;
  const active = started && input.live && !mapOpen && !(game.dead > 0) && !game.aventura.ocupada && !cine;
  const basis = orbit.basis();
  player.strokePulse = animator.strokePulse || 0;
  player.climbPace = animator.climbPace || 1;
  player.update(hdt, active ? input : NULL_INPUT, basis, t);
  if (game.dead > 0 && boats.active) boats.leave();
  boats.update(hdt, active ? input.axes() : NULL_INPUT.axes());
  for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= wdt) <= 0) later.splice(i, 1)[0].fn();
  sandField.follow(player.pos.x, player.pos.z);
  waterField?.follow(player.pos.x, player.pos.z);

  wind.at(player.pos.x, player.pos.z, t, windVec);
  const gust = wind.gust(player.pos.x, player.pos.z, t);
  // the wind cloth feels = world wind minus own motion (running into the wind)
  const clothWind = _cw.copy(windVec).multiplyScalar(6).addScaledVector(player.vel, -1.2);

  const fwd = orbit.basis().forward;
  animator.update(hdt, {
    ground: heroGround,
    feetY: player.pos.y,
    speed: player.speed,
    runSpeed: opt(feel.movement?.runSpeed, 5.5),
    grounded: player.grounded,
    vy: player.vel.y,
    swimming: player.swimming,
    swimSprinting: player.swimSprinting,
    dashing: player.dashing,
    dashProgress: player.dashProgress,
    accel: player.accel,
    turnRate: player.turnRate,
    wishing: player.wishing,
    wishTurn: player.wishTurn,
    busy: !!game.sword?.drawn || game.dead > 0,
    jumped: player.justJumped,
    dashStarted: player.justDashed,
    gliding: player.gliding,
    sliding: player.sliding,
    climbing: !!player.climbing,
    climbSpeed: player.climbSpeed,
    climbUp: player.climbUp,
    climbSide: player.climbSide,
    climbHold,
    grabbed: player.justGrabbed,
    climbJumped: player.justClimbJumped,
    mantling: !!player.mantling,
    boating: player.boating,
    mantled: player.justMantled,
    leapt: player.justLeapt,
    wind: clothWind,
    yaw: player.yaw,
    camYaw: Math.atan2(fwd.x, fwd.z),
  });
  hero.root.updateMatrixWorld(true);
  glider?.update(hdt, player.gliding, player.speed);
  vfx.stream('glideTrail', chestPos(), hdt, player.gliding);
  if (boats.active) vfx.stream('boatWake', tmpDir.copy(boats.active.object.position), hdt * Math.min(1.5, Math.abs(boats.active.speed) / 4), Math.abs(boats.active.speed) > 1);
  if (chains) chains.update(hdt, clothWind);

  globalUniforms.uFocus.value.copy(foco); if (!cine) globalUniforms.uFocus.value.y += hero.height * 0.6;
  orbit.update(dt, active ? input : NULL_INPUT, player.pos, {
    sprinting: player.sprinting, moving: player.speed > 0.5, playerYaw: player.yaw, dashing: player.dashing, dashProgress: player.dashProgress,
  });

  game.aventura.escrita.camera(camera);

  // continuous effects
  vfx.stream('dashTrail', chestPos(), hdt, player.dashing);
  vfx.stream('sprintTrail', player.pos, hdt, player.sprinting && player.grounded && player.speed > 4);
  const sy = surfaceY();
  vfx.stream('swimTrail', tmpDir.copy(player.pos).setY(sy + 0.02), hdt, player.swimming && player.speed > 0.3);
  // the body pushes the surface while it crosses it: bow wave in front, trough and foam behind
  const wading = !player.swimming && player.pos.y < sy - 0.05 && player.pos.y > sy - hero.height;
  if (waterField && (player.swimming || wading) && player.speed > 0.2) {
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw), lead = player.swimming ? 0.45 : 0;
    waterField.wake(player.pos.x + fx * lead, player.pos.z + fz * lead, player.vel.x, player.vel.z, player.swimming ? 0.75 : 0.55, wdt, player.swimming ? 0.5 : 0.8);
    if (player.swimming) {
      // at the foot that is closer to the surface (the one kicking up)
      const fl = hero.bones['foot.L'].getWorldPosition(footPos), ly = fl.y, lx = fl.x, lz = fl.z, fr = hero.bones['foot.R'].getWorldPosition(footPos);
      const bx = ly > fr.y ? lx : fr.x, bz = ly > fr.y ? lz : fr.z;
      vfx.stream('swimKick', tmpDir.set(bx, surfaceY(bx, bz), bz), hdt * (player.swimSprinting ? 1.6 : 1), true);
      waterField.impact(bx, bz, 0.4, (Math.random() - 0.4) * 9 * wdt * Math.min(2, player.speed), 1.6 * wdt);
    } else vfx.stream('wade', tmpDir.set(player.pos.x, sy, player.pos.z), hdt * Math.min(1.5, player.speed / 3), true);
  }
  idleRippleT -= wdt;
  if ((player.swimming || wading) && player.speed <= 0.2 && idleRippleT <= 0) { ripple(player.pos.x, player.pos.z, 0.35, 0.55, 0.04); idleRippleT = 0.9; }
  dripT -= hdt;
  if (dripT > 0 && !player.swimming) vfx.stream('waterDrip', chestPos(), hdt * Math.min(1, dripT), true);
  waterField?.update(wdt);

  // loose sand running down a dune under the feet
  slideT -= hdt;
  if (player.sandSlide > 0.15) {
    vfx.stream('sandSlide', tmpDir.copy(player.pos).setY(player.pos.y + 0.03), hdt * player.sandSlide, true);
    if (slideT <= 0) { sandField.crater(player.pos.x, player.pos.z, 0.2, 0.6); audio.event('sandSlide', { volume: 0.5 * player.sandSlide }); slideT = 0.22; }
  }
  sandField.update(wdt);
  crown.update(wdt);
  vfx.update(wdt, foco, windVec, hdt);
  afterimages.update(hdt, {
    dash: player.dashing,
    perfect: flow.world < 0.9 && !flow.all && game.duelo.dashAge < 0.42, // the dodge itself; afterwards she must be easy to see
    finish: game.duelo.streak > 0,
    sprint: player.sprinting && player.grounded && player.speed > opt(feel.movement?.sprintSpeed, 8) * 0.85,
  });

  waterTimer -= dt;
  if (waterTimer <= 0) { sampleWaterDist(); waterTimer = 0.4; }
  audio.listen(foco, orbit.basis().right);
  audio.muffle(flow.mood);
  audio.recuar(game.falando ? opt(design.sfx.music?.talk, 0.5) : 1);
  audio.update(dt, { waterDist, speed: player.speed, gust, noite: !!game.tempo?.noite, chuva: game.tempo?.w.chuva || 0 });

  const focus = locations.update(wdt, player.pos, camera.position, { vfx, audio, foco, corte, descobre: started && !cine });
  const boatPrompt = boats.active ? 'Sair do barco' : boats.near() ? 'Navegar' : null;
  const note = game.aventura.aviso;
  hud.prompt(note ? note.text : active ? boatPrompt || focus?.label || null : null, note ? note.key : input.label('interact'));
  game.tempo?.update(parado && !game.modal ? 0 : wdt, foco, camera, corte);
  if (game.tempo) hud.tempo(game.tempo.noite, game.tempo.clima, game.tempo.rotulo);
  game.update(parado ? 0 : dt, active);
  if (game.modal) game.conversa(dt);
  directView(dt);
  // the dialog panel takes the lower half: the picture slides up so that who speaks stays in view; aside, when the panel is a tall list on the left
  const face = game.modal && game.npcs.speaker, aside = (face && game.ui.aoLado) || 0, lift = face && !aside ? opt(feel.camera?.talkLift, 0.24) : 0;
  talkLift += (lift - talkLift) * Math.min(1, dt * 6); talkAside += (aside - talkAside) * Math.min(1, dt * 6);
  if (talkLift > 0.002 || talkAside > 0.002) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * talkAside, innerHeight * talkLift, innerWidth, innerHeight);
  else if (camera.view?.enabled) camera.clearViewOffset();

  // the shadows cover the ground around the player, or what a scene shows
  sun.position.copy(foco).addScaledVector(sunDir, 120);
  sun.target.position.copy(foco);
  if (sun.shadow.camera.right !== shade) { Object.assign(sun.shadow.camera, { left: -shade, right: shade, top: shade, bottom: -shade }); sun.shadow.camera.updateProjectionMatrix(); }
  sky.position.copy(camera.position);
  terrain.updateLOD(camera.position);
  if (water) { water.userData.follow(camera.position); water.userData.followPlayer(player.pos); }
  grass.update(player.pos, camera.position, corte ? 60 : cine ? 8 : 2);
  props.update(camera.position);
  cliffs?.userData.update?.(camera.position);
  worldMap.updateMinimap(dt, player, orbit.yaw);
  worldMap.draw(player, orbit.yaw);

  hud.update(dt, player, camera);
  composer.setHeat(vfx.fx.heat, simTime);
  composer.setMood(flow.mood);
  input.endFrame();
}
const _cw = new THREE.Vector3(), _foco = new THREE.Vector3();
const talkCfg = { ...TALK, ...feel.camera?.talk }, talkView = { pos: [0, 0, 0], look: [0, 0, 0], fov: 34, time: talkCfg.time, back: talkCfg.time, who: null };
/** Talking: over the hero's shoulder, looking at who speaks, on the side with more room; the hero turns to them. */
function directView(dt) {
  const n = game.modal ? game.npcs.speaker : null;
  if (!n?.object || boats.active) { if (orbit.shot === talkView) orbit.shot = null; talkView.who = null; return; }
  const a = { x: player.pos.x, y: player.pos.y, z: player.pos.z, height: hero.height }, b = { x: n.pos.x, y: n.pos.y, z: n.pos.z, height: n.height };
  player.yaw = dampAngle(player.yaw, Math.atan2(b.x - a.x, b.z - a.z), 6, dt);
  const room = (side, turn) => {
    talkShot(a, b, talkCfg, side, talkView, turn);
    const free = orbit.clear(talkView);
    talkView.fov = talkFov(talkCfg, free - 0.3);
    return free;
  };
  if (talkView.who !== n) { // the camera stays on the side it comes from, unless a wall is there
    talkView.who = n;
    const near = Math.sin(orbit.yaw) * -(b.z - a.z) + Math.cos(orbit.yaw) * (b.x - a.x) >= 0 ? 1 : -1;
    talkView.at = talkSide(talkCfg, near, room);
  }
  room(talkView.at.side, talkView.at.turn);
  orbit.shot = talkView;
}
/** Ground under one foot, never a roof above the hero. */
function heroGround(x, z) { return Math.max(terrain.heightAt(x, z), player.colliders.topAt(x, z, 0.1, player.pos.y), collision.floorAt(x, z, player.pos.y + 0.5, 1.2) ?? -Infinity); }

let frameNo = 0;
// ?demo : showcase of the hero's animations (src/dev/demo.js)
const demoStep = params.has('demo') ? (await import('./dev/demo.js')).startDemo({ scene, animator, game, orbit, camera, player, hud, design }) : null;
if (demoStep) { started = true; window.__demo = demoStep; }

function frame() {
  requestAnimationFrame(frame);
  const dt = clock.getDelta();
  if (!AUTOTEST && ajustes.v.autoResolution && governor.push(dt * 1000)) setQuality(governor.ratio, governor.shadowEvery, governor.samples);
  renderer.shadowMap.autoUpdate = governor.shadowEvery === 1 || ++frameNo % governor.shadowEvery === 0;
  const step = AUTOTEST ? 0.0001 : Math.min(dt, 1 / 20);
  update(demoStep ? demoStep(step) : step);
  composer.render();
}

// ?autotest=SECONDS : scripted input simulated synchronously, then that moment is rendered (headless smoke tests)
if (AUTOTEST) {
  let tt = 0;
  // &mode=idle|walk|run|sprint gives a steady pose (no turning/jumping); &cam=deg orbits the camera around the hero
  const mode = params.get('mode');
  const camDeg = params.has('cam') ? Number(params.get('cam')) : null;
  const view = params.get('view')?.split(',').map(Number);
  const steady = mode ? {
    ...NULL_INPUT,
    axes: () => ({ x: 0, y: mode === 'idle' ? 0 : 1 }),
    sprintHeld: () => mode === 'sprint',
    walkToggle: () => mode === 'walk' && tt < 0.05,
  } : null;
  const auto = steady || {
    ...NULL_INPUT,
    axes: () => ({ x: Math.sin(tt * 0.6) * 0.5, y: 1 }),
    jump: () => Math.floor(tt * 10) % 25 === 0,
    dash: () => Math.floor(tt * 10) % 37 === 0,
    sprintHeld: () => tt % 6 > 3,
    lookDelta: () => ({ dx: 0.6, dy: 0 }),
  };
  window.__auto = auto; // tests may replace its functions (e.g. __auto.jump = () => true)
  started = true;
  Object.defineProperty(input, 'locked', { get: () => true, set() {} });
  const real = player.update.bind(player);
  player.update = (dt, _i, b, time) => { tt += dt; real(dt, auto, b, time); };
  const realCam = orbit.update.bind(orbit);
  orbit.update = (dt, _i, ...rest) => {
    if (camDeg !== null) orbit.yaw = player.yaw + Math.PI + (camDeg * Math.PI) / 180;
    realCam(dt, camDeg !== null ? NULL_INPUT : auto, ...rest);
    if (view) {
      // free camera looking at the player from far away (designer overview shots)
      const yaw = orbit.yaw, [dist = 120, h = 60] = view;
      camera.position.set(player.pos.x + Math.sin(yaw) * dist, player.pos.y + h, player.pos.z + Math.cos(yaw) * dist);
      camera.lookAt(player.pos.x, player.pos.y + 2, player.pos.z);
    }
  };
  if (steady) orbit.basis = () => ({ forward: new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)), right: new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw)) });
  hud.showOverlay(false);
  const secs = Number(params.get('autotest')) || 10;
  const log = () => {
    const p = player.pos;
    console.log(`[autotest] t=${tt.toFixed(1)} pos=${p.x.toFixed(1)},${p.y.toFixed(2)},${p.z.toFixed(1)} v=${player.speed.toFixed(1)} grounded=${player.grounded} swim=${player.swimming} stamina=${player.stamina.toFixed(0)} model=${!!hero.isModel} dash=${player.dashing} ghosts=${afterimages.visibleCount()} nan=${isNaN(camera.position.x) || isNaN(hero.root.position.y)}`);
  };
  for (let i = 0; i < secs * 30; i++) { update(1 / 30); if (i % 30 === 29 || i === secs * 30 - 1) log(); }
  grass.update(player.pos, camera.position, Infinity);
  if (params.get('map')) { mapOpen = true; worldMap.open(player, input); }
  if (params.has('titulo')) { abrirTitulo(); update(1 / 30); } // the title screen instead of the game
  setTimeout(() => console.log('[autotest] ready'), 500);
}
if (BENCH) {
  started = true; hud.showOverlay(false);
  const { runBench } = await import('./util/bench.js');
  runBench({ update, composer, renderer, player, orbit, locations, game, grass, camera, root: hudRoot, seconds: Number(params.get('bench')) || 6, governor: params.has('auto') ? { push: (ms) => { if (governor.push(ms)) setQuality(governor.ratio, governor.shadowEvery, governor.samples); } } : null });
} else if (demoStep || AUTOTEST) frame();
else { // the first pictures are drawn behind the loading screen: shaders compile there, not in front of the player
  abrirTitulo();
  await frameYield(0.95, 'Acendendo a luz');
  update(1 / 60); composer.render();
  await frameYield(1);
  hud.showOverlay(false);
  clock.getDelta();
  frame();
}

window.__game = { props, boats, step: (dt) => update(dt), render: () => composer.render(), orbit, animator, scene, player, hero, afterimages, terrain, design, camera, renderer, composer, waterField, sandField, crown, vfx, bigSplash, wind, waves, locations, collision, input, teleport, game, menu, ajustes, hud, worldMap, audio, abrirTitulo, pausar, openMap, closeMap };
