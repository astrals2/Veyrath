import * as THREE from 'three';
import { loadDesign, opt } from './design/loader.js';
import { MaterialLibrary, globalUniforms } from './render/materials.js';
import { createSky } from './render/sky.js';
import { createWater } from './render/water.js';
import { Grass } from './render/grass.js';
import { createPost } from './render/post.js';
import { createTerrainMaterial } from './render/terrainMaterial.js';
import { Terrain } from './world/terrain.js';
import { Props, Colliders } from './world/props.js';
import { StaticCollision } from './world/collision.js';
import { Locations } from './world/locations.js';
import { Wind } from './world/wind.js';
import { Waves } from './world/waves.js';
import { buildCharacter } from './character/builder.js';
import { buildModelHero } from './character/modelHero.js';
import { Chains } from './character/chains.js';
import { Animator } from './character/animator.js';
import { Input } from './core/input.js';
import { OrbitCamera } from './player/camera.js';
import { PlayerController } from './player/controller.js';
import { VFX } from './vfx/particles.js';
import { Afterimages } from './vfx/afterimage.js';
import { Audio } from './sfx/audio.js';
import { HUD } from './ui/hud.js';
import { WorldMap } from './ui/mapui.js';
import { Menu } from './ui/menu.js';

const params = new URLSearchParams(location.search);
const AUTOTEST = params.has('autotest');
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
hud.loading(true);
const frameYield = () => new Promise((r) => setTimeout(r, 0)); // lets the loading text repaint between stages

// ---------- renderer / scene ----------
const map = design.map;
const L = map.lighting || {};
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: AUTOTEST });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = opt(L.exposure, 1);

const scene = new THREE.Scene();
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

const T0 = performance.now();
const stage = (n) => console.log(`[load] ${n} ${(performance.now() - T0).toFixed(0)}ms`);
let hero, player, animator, chains = null, terrain, water = null, props, grass, wind, waves, collision, locations;
try {
  // ---------- world ----------
  const materials = new MaterialLibrary(design.materials);
  wind = new Wind(map);
  waves = new Waves(map.water || {});
  hud.loadingStage('gerando o terreno');
  await frameYield();
  terrain = new Terrain(map, design.locations.locations || []);
  waves.setShore((x, z) => terrain.heightAt(x, z), opt(map.water?.shore?.waveDepth, 1.6));
  stage(`terrain ${terrain.N}x${terrain.N}`);
  const tm = await createTerrainMaterial(map, terrain, design.materials);
  scene.add(terrain.buildRenderer(tm.material, tm.depthMaterial));
  stage('terrain textures');
  const sky = createSky(map.sky || {}, L);
  scene.add(sky);
  scene.userData.sky = sky;
  if (map.water) {
    water = await createWater(map.water, terrain, map.sky || {}, waves);
    water.material.uniforms.uSunDir.value.copy(sunDir);
    water.material.uniforms.uSunColor.value.set(L.sunColor || '#ffffff');
    scene.add(water);
  }
  stage('water');
  hud.loadingStage('construindo os locais');
  await frameYield();
  collision = new StaticCollision();
  locations = new Locations(design, terrain, collision, { debug: DEBUG.includes('anchors') });
  await locations.build((id) => stage(`location ${id}`));
  scene.add(locations.group);
  stage(`locations (${collision.triangles || 0} collision tris)`);
  hud.loadingStage('espalhando a vegetação');
  await frameYield();
  const colliders = new Colliders();
  props = new Props(design, terrain, materials, colliders, {
    ground: (x, z) => locations.ground(x, z),
    blocked: (x, z) => collision.blocked(x, z, 1.5),
  });
  await props.build((n) => stage(`prop ${n}`));
  scene.add(props.group);
  grass = new Grass(map.grass, terrain, L, terrain.regions);
  scene.add(grass.group);

  // ---------- hero: real model (VRM/GLB) when the designer provides one, primitives otherwise ----------
  hud.loadingStage('carregando a personagem');
  await frameYield();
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
    waves, swimDepth: hero.isModel ? hero.swimDepth : null, pitchSwim: !hero.isModel, world: collision,
  });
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
hud.loading(false);

const feel = design.feel || {};
const sky = scene.userData.sky;
const input = new Input(canvas);
const orbit = new OrbitCamera(camera, feel.camera, terrain);
orbit.world = collision;
orbit.snap(player.pos, player.yaw);
const vfx = new VFX(design.vfx, scene);
const afterimages = new Afterimages(hero.root, design.vfx.afterimages, scene);
const audio = new Audio(design.sfx);
const composer = createPost(renderer, scene, camera, map.post || {});
const worldMap = new WorldMap(hudRoot, design.hud, terrain, locations);
const menu = new Menu(hudRoot, input);
hud.setHints(input);
const applySettings = () => { orbit.sensitivityMul = menu.settings.sensitivity; orbit.invertY = menu.settings.invertY; };
applySettings();
grass.update(player.pos, player.pos, Infinity);

// ---------- gameplay events → VFX / SFX / ripples ----------
const footPos = new THREE.Vector3();
const FOOT_SOUND = { grass: 'footstepGrass', rock: 'footstepRock', snow: 'footstepRock', sand: 'footstepSand', dirt: 'footstepSand' };
const ripple = (x, z, s) => water?.userData.addRipple(x, z, s);
const surfaceY = () => waves.height(player.pos.x, player.pos.z, simTime);
animator.onStep = (side) => {
  if (player.swimming) { audio.event('swimStroke', { volume: 0.8 }); ripple(player.pos.x, player.pos.z, 0.9); return; }
  hero.bones[`foot.${side}`].getWorldPosition(footPos);
  footPos.y = player.pos.y + 0.02;
  const vol = THREE.MathUtils.clamp(player.speed / opt(feel.movement?.runSpeed, 5.5), 0.35, 1.3);
  if (player.pos.y < surfaceY()) {
    audio.event('footstepWater', { volume: vol });
    footPos.y = surfaceY();
    vfx.emit('splash', footPos, null, 0.35);
    ripple(footPos.x, footPos.z, 0.7);
    return;
  }
  // on a structure floor (above the terrain) steps sound like stone
  const onStructure = player.pos.y > terrain.heightAt(player.pos.x, player.pos.z) + 0.25;
  audio.event(onStructure ? 'footstepRock' : FOOT_SOUND[terrain.surfaceAt(player.pos.x, player.pos.z)] || 'footstepGrass', { volume: vol });
  vfx.emit('footstep', footPos, null, vol);
};
player.on('jump', ({ pos }) => { audio.event('jump'); vfx.emit('jump', pos); });
player.on('land', ({ pos, impact, hard }) => {
  animator.land(impact + (hard ? 0.4 : 0));
  if (pos.y < surfaceY()) { vfx.emit('splash', pos, null, 0.6); audio.event('splash', { volume: 0.6 }); ripple(pos.x, pos.z, 1); return; }
  audio.event(hard ? 'landHard' : 'land', { volume: 0.5 + impact });
  vfx.emit(hard ? 'landHard' : 'land', pos, null, 0.6 + impact);
  if (hard) orbit.shake = 0.6;
});
const tmpDir = new THREE.Vector3();
player.on('dash', ({ dir }) => {
  audio.event('dash');
  vfx.emit('dash', chestPos(), tmpDir.copy(dir).negate().toArray());
  if (player.pos.y < surfaceY() + 0.1) ripple(player.pos.x, player.pos.z, 1);
});
player.on('splash', ({ pos, strength }) => {
  audio.event('splash', { volume: strength });
  vfx.emit('splash', tmpDir.set(pos.x, surfaceY(), pos.z), null, strength);
  ripple(pos.x, pos.z, 1.2);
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

// ---------- UI state: start overlay, pause menu, map, free cursor ----------
let started = false, mapOpen = false, cursorFree = false;
hud.overlay.addEventListener('click', () => { input.lock(); audio.start(); started = true; });
canvas.addEventListener('click', () => {
  if (started && !input.locked && !mapOpen && !menu.visible) { cursorFree = false; hud.cursorHint(false); input.lock(); }
});
document.addEventListener('pointerlockchange', () => {
  if (input.locked) { hud.showOverlay(false); menu.show(false); hud.cursorHint(false); return; }
  if (!started) { hud.showOverlay(true); return; }
  if (mapOpen) return;
  if (cursorFree) hud.cursorHint(true);
  else menu.show(true);
});
// the menu closes in pointerlockchange; if the browser refuses the lock (cooldown right after Esc) it stays open
menu.onResume = () => { cursorFree = false; input.lock(); };
menu.onChange = () => { applySettings(); hud.setHints(input); };
function openMap() {
  mapOpen = true;
  worldMap.open(player);
  audio.event('uiOpen');
  input.unlock();
}
function closeMap() {
  if (!mapOpen) return;
  mapOpen = false;
  worldMap.close();
  audio.event('uiClose');
  input.lock();
}
addEventListener('keydown', (e) => { if (mapOpen && e.code === 'Escape') closeMap(); });
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  if (mapOpen) { worldMap.cv.width = innerWidth; worldMap.cv.height = innerHeight; }
});

// ---------- loop ----------
const clock = new THREE.Clock();
const windVec = new THREE.Vector3();
let simTime = 0;
let swimRippleT = 0;
const NULL_INPUT = {
  axes: () => ({ x: 0, y: 0 }), jump: () => false, jumpHeld: () => false, sprintHeld: () => false, dash: () => false, walkToggle: () => false,
  held: () => false, tapped: () => false, down: () => false, lookDelta: () => ({ dx: 0, dy: 0 }), wheel: 0,
};

function handleUIKeys() {
  if (!started) return;
  if (input.tapped('map')) { if (mapOpen) closeMap(); else if (!menu.visible) openMap(); }
  if (input.padTapped('menu')) { if (menu.visible) menu.onResume(); else if (!mapOpen) { input.unlock(); menu.show(true); } }
  if (mapOpen || menu.visible) return;
  if (input.tapped('hints')) hud.toggleHint();
  if (input.tapped('cursor') && input.locked) { cursorFree = true; input.unlock(); }
  if (input.tapped('interact') && locations.interact()) { /* handled */ }
}

function update(dt) {
  simTime += dt;
  const t = simTime;
  globalUniforms.uTime.value = t;
  sky.material.uniforms.uTime.value = t;
  if (water) water.material.uniforms.uTime.value = t;

  handleUIKeys();
  const active = started && input.locked && !mapOpen;
  const basis = orbit.basis();
  player.update(dt, active ? input : NULL_INPUT, basis, t);

  wind.at(player.pos.x, player.pos.z, t, windVec);
  const gust = wind.gust(player.pos.x, player.pos.z, t);
  // the wind cloth feels = world wind minus own motion (running into the wind)
  const clothWind = _cw.copy(windVec).multiplyScalar(6).addScaledVector(player.vel, -1.2);

  const fwd = orbit.basis().forward;
  animator.update(dt, {
    speed: player.speed,
    runSpeed: opt(feel.movement?.runSpeed, 5.5),
    grounded: player.grounded,
    vy: player.vel.y,
    swimming: player.swimming,
    dashing: player.dashing,
    dashProgress: player.dashProgress,
    accel: player.accel,
    turnRate: player.turnRate,
    jumped: player.justJumped,
    dashStarted: player.justDashed,
    wind: clothWind,
    yaw: player.yaw,
    camYaw: Math.atan2(fwd.x, fwd.z),
  });
  hero.root.updateMatrixWorld(true);
  if (chains) chains.update(dt, clothWind);

  globalUniforms.uFocus.value.copy(player.pos).setY(player.pos.y + hero.height * 0.6);
  orbit.update(dt, active ? input : NULL_INPUT, player.pos, {
    sprinting: player.sprinting, moving: player.speed > 0.5, playerYaw: player.yaw, dashing: player.dashing, dashProgress: player.dashProgress,
  });

  // continuous effects
  vfx.stream('dashTrail', chestPos(), dt, player.dashing);
  vfx.stream('sprintTrail', player.pos, dt, player.sprinting && player.grounded && player.speed > 4);
  const sy = surfaceY();
  vfx.stream('swimTrail', tmpDir.copy(player.pos).setY(sy + 0.02), dt, player.swimming && player.speed > 0.3);
  swimRippleT -= dt;
  if (player.swimming && swimRippleT <= 0) { ripple(player.pos.x, player.pos.z, player.speed > 0.3 ? 0.8 : 0.35); swimRippleT = player.speed > 0.3 ? 0.35 : 1.1; }
  vfx.update(dt, player.pos, windVec);
  afterimages.update(dt, {
    dash: player.dashing,
    sprint: player.sprinting && player.grounded && player.speed > opt(feel.movement?.sprintSpeed, 8) * 0.85,
  });

  waterTimer -= dt;
  if (waterTimer <= 0) { sampleWaterDist(); waterTimer = 0.4; }
  audio.update(dt, { waterDist, speed: player.speed, gust });

  const focus = locations.update(dt, player.pos, camera.position, { vfx, audio });
  hud.prompt(active && focus ? focus.label : null, input.label('interact'));

  // keep the shadow frustum centred on the player
  sun.position.copy(player.pos).addScaledVector(sunDir, 120);
  sun.target.position.copy(player.pos);
  sky.position.copy(camera.position);
  terrain.updateLOD(camera.position);
  water?.userData.follow(camera.position);
  grass.update(player.pos, camera.position);
  props.update(camera.position);
  worldMap.updateMinimap(dt, player, orbit.yaw);
  worldMap.draw(player, orbit.yaw);

  hud.update(dt, player, camera);
  input.endFrame();
}
const _cw = new THREE.Vector3();

function frame() {
  requestAnimationFrame(frame);
  update(AUTOTEST ? 0.0001 : Math.min(clock.getDelta(), 1 / 20));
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
  Object.defineProperty(input, 'locked', { get: () => true });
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
  if (params.get('map')) { mapOpen = true; worldMap.open(player); }
  setTimeout(() => console.log('[autotest] ready'), 500);
}
frame();

window.__game = { step: (dt) => update(dt), render: () => composer.render(), orbit, animator, scene, player, hero, afterimages, terrain, design, camera, renderer, wind, waves, locations, collision, input, teleport };
