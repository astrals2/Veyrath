// Validates design/**/*.json against design/SCHEMA.md. Exit code 1 on errors.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENEMIES, ENEMY_DAMAGE} from '../src/game/catalog.js';
import { SHAPES as HITS } from '../src/combat/moves.js';
import { EFFECT_TYPES } from '../src/vfx/effectTypes.js';
import { validateHistoria } from './validate-historia.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const warnings = [];
const err = (p, m) => errors.push(`${p}: ${m}`);
const warn = (p, m) => warnings.push(`${p}: ${m}`);

function load(rel, required = true) {
  const p = resolve(root, rel);
  if (!existsSync(p)) {
    if (required) err(rel, 'arquivo ausente');
    return null;
  }
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch (e) {
    err(rel, `JSON inválido: ${e.message}`);
    return null;
  }
}

const ASSET_EXT = /\.(vrm|glb|gltf|fbx|vrma|png|jpe?g|webp|svg|ogg|mp3|wav)$/i;
let usesAssets = false;
function file(p, rel, required = true) {
  if (rel === undefined) { if (required) err(p, 'arquivo obrigatório'); return; }
  if (typeof rel !== 'string') return err(p, 'caminho deve ser string');
  usesAssets = true;
  if (!ASSET_EXT.test(rel)) err(p, `extensão não suportada "${rel}"`);
  if (!existsSync(resolve(root, 'design', rel))) err(p, `arquivo não encontrado: design/${rel}`);
}
/** Triangle count of a .glb/.gltf (instanced nodes counted once per node). */
function triangles(rel) {
  try {
    const buf = readFileSync(resolve(root, 'design', rel));
    let json;
    if (/\.glb$/i.test(rel)) { const n = buf.readUInt32LE(12); json = JSON.parse(buf.subarray(20, 20 + n).toString('utf8')); }
    else json = JSON.parse(buf.toString('utf8'));
    let tris = 0;
    for (const node of json.nodes || []) {
      if (node.mesh === undefined || /^COL_/.test(node.name || '')) continue;
      for (const pr of json.meshes[node.mesh].primitives || []) {
        if ((pr.mode ?? 4) !== 4) continue;
        const acc = json.accessors[pr.indices ?? pr.attributes.POSITION];
        tris += Math.floor((acc?.count || 0) / 3);
      }
    }
    return tris;
  } catch { return 0; }
}
const isColor = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isVec = (v, n = 3) => Array.isArray(v) && v.length === n && v.every(isNum);
const isRange = (v) => isVec(v, 2);

function color(p, v, required = true) {
  if (v === undefined) { if (required) err(p, 'cor obrigatória'); return; }
  if (!isColor(v)) err(p, `cor inválida "${v}" (use "#rrggbb")`);
}
function num(p, v, { min = -Infinity, max = Infinity, required = true } = {}) {
  if (v === undefined) { if (required) err(p, 'número obrigatório'); return; }
  if (!isNum(v)) return err(p, `esperado número, veio ${JSON.stringify(v)}`);
  if (v < min || v > max) err(p, `${v} fora da faixa [${min}, ${max}]`);
}
function vec(p, v, n = 3, required = false) {
  if (v === undefined) { if (required) err(p, 'vetor obrigatório'); return; }
  if (!isVec(v, n)) err(p, `esperado array de ${n} números`);
}
function range(p, v, required = true) {
  if (v === undefined) { if (required) err(p, 'faixa [min,max] obrigatória'); return; }
  if (isNum(v)) return; // single number accepted as fixed value
  if (!isRange(v)) err(p, 'esperado [min, max]');
}

const BONES = new Set([
  'root', 'hips', 'spine', 'chest', 'neck', 'head',
  ...['L', 'R'].flatMap((s) => ['shoulder', 'upperArm', 'lowerArm', 'hand', 'upperLeg', 'lowerLeg', 'foot'].map((b) => `${b}.${s}`)),
]);
const SHAPES = {
  sphere: 1, capsule: 2, box: 3, roundedBox: 4, cylinder: 3, cone: 2, torus: 2, lathe: 0, plane: 2, icosahedron: 1,
};

function material(p, m) {
  if (typeof m !== 'object' || !m) return err(p, 'material deve ser objeto');
  color(`${p}.color`, m.color);
  if (m.type !== undefined && !['toon', 'standard', 'unlit'].includes(m.type)) err(`${p}.type`, `inválido "${m.type}"`);
  if (m.shadeSteps !== undefined) num(`${p}.shadeSteps`, m.shadeSteps, { min: 2, max: 5 });
  num(`${p}.shadeSoft`, m.shadeSoft, { min: 0, max: 1, required: false });
  color(`${p}.shadowColor`, m.shadowColor, false);
  color(`${p}.emissive`, m.emissive, false);
  color(`${p}.outlineColor`, m.outlineColor, false);
  num(`${p}.emissiveIntensity`, m.emissiveIntensity, { min: 0, max: 10, required: false });
  num(`${p}.opacity`, m.opacity, { min: 0, max: 1, required: false });
  num(`${p}.outlineWidth`, m.outlineWidth, { min: 0, max: 0.1, required: false });
  if (m.rim) { color(`${p}.rim.color`, m.rim.color); num(`${p}.rim.strength`, m.rim.strength, { min: 0, max: 2, required: false }); }
}

function part(p, pt, mats, { character }) {
  if (!SHAPES.hasOwnProperty(pt.shape)) return err(`${p}.shape`, `shape inválido "${pt.shape}"`);
  if (pt.shape === 'lathe') {
    if (!Array.isArray(pt.profile) || pt.profile.length < 2 || !pt.profile.every((q) => isVec(q, 2))) err(`${p}.profile`, 'lathe precisa de profile [[r,y],...] com ≥2 pontos');
  } else {
    const need = SHAPES[pt.shape];
    if (!Array.isArray(pt.size) || pt.size.length < need || !pt.size.every(isNum)) err(`${p}.size`, `${pt.shape} precisa de size com ${need} números`);
  }
  if (character) {
    if (!BONES.has(pt.bone)) err(`${p}.bone`, `osso inválido "${pt.bone}"`);
  }
  if (!mats[pt.material]) err(`${p}.material`, `material "${pt.material}" não existe`);
  vec(`${p}.position`, pt.position); vec(`${p}.rotation`, pt.rotation); vec(`${p}.scale`, pt.scale);
  if (pt.mirror && character && pt.bone?.endsWith('.R')) warn(`${p}.mirror`, 'espelhar a partir de osso .R — normalmente use .L');
}

const SHAPE_TYPES = ['hill', 'crater', 'flatten', 'plateau', 'ridge', 'channel', 'rect', 'ramp', 'area'];
const pts = (p, v) => { if (!Array.isArray(v) || v.length < 2 || !v.every((q) => isVec(q, 2))) err(p, 'precisa ≥2 pontos [x,z]'); };
function shapes(base, list) {
  (list || []).forEach((s, i) => {
    const p = `${base}[${i}]`;
    if (!SHAPE_TYPES.includes(s.type)) return err(`${p}.type`, `inválido "${s.type}"`);
    if (['hill', 'crater', 'flatten', 'plateau'].includes(s.type)) { num(`${p}.x`, s.x); num(`${p}.z`, s.z); num(`${p}.radius`, s.radius, { min: 0.5 }); num(`${p}.height`, s.height); }
    if (s.type === 'ridge' || s.type === 'channel') { pts(`${p}.points`, s.points); num(`${p}.width`, s.width, { min: 0.5 }); num(`${p}.height`, s.height); }
    if (s.type === 'rect') { num(`${p}.x`, s.x); num(`${p}.z`, s.z); num(`${p}.width`, s.width, { min: 0.5 }); num(`${p}.depth`, s.depth, { min: 0.5 }); num(`${p}.height`, s.height); }
    if (s.type === 'ramp') { vec(`${p}.from`, s.from, 3, true); vec(`${p}.to`, s.to, 3, true); num(`${p}.width`, s.width, { min: 0.5 }); }
    if (s.type === 'area') {
      pts(`${p}.points`, s.points); if ((s.points || []).length < 3) err(`${p}.points`, 'area precisa ≥3 pontos'); num(`${p}.height`, s.height);
      for (const [k, max] of [['edgeNoise', 40], ['relief', 10]]) num(`${p}.${k}`, s[k], { min: 0, max, required: false });
      for (const k of ['edgeScale', 'reliefScale']) num(`${p}.${k}`, s[k], { min: 2, max: 200, required: false });
    }
    num(`${p}.blend`, s.blend, { min: 0, max: 300, required: false });
  });
}
const SURF = ['grass', 'dirt', 'rock', 'sand', 'snow'];
function paths(base, list) {
  (list || []).forEach((pa, i) => {
    pts(`${base}[${i}].points`, pa.points);
    color(`${base}[${i}].color`, pa.color, false);
    if (pa.surface !== undefined && !SURF.includes(pa.surface)) err(`${base}[${i}].surface`, `inválido "${pa.surface}"`);
  });
}

let paintCount = 0;
function paint(base, list) {
  (list || []).forEach((a, i) => {
    const p = `${base}[${i}]`;
    if (++paintCount > 255) err(p, 'máximo 255 pinturas no total');
    if (a.rect) {
      for (const k of ['x', 'z']) num(`${p}.rect.${k}`, a.rect[k]);
      for (const k of ['width', 'depth']) num(`${p}.rect.${k}`, a.rect[k], { min: 0.5 });
      num(`${p}.rect.rotation`, a.rect.rotation, { required: false });
    } else { pts(`${p}.points`, a.points); if ((a.points || []).length < 3) err(`${p}.points`, 'precisa ≥3 pontos (ou rect)'); }
    if (!SURF.includes(a.surface)) err(`${p}.surface`, `inválido "${a.surface}"`);
    color(`${p}.color`, a.color, false);
    num(`${p}.blend`, a.blend, { min: 0, max: 10, required: false });
  });
}
/** Optional numeric fields: { name: [min, max] }. */
function nums(base, obj, fields) { for (const [k, [min, max]] of Object.entries(fields)) num(`${base}.${k}`, obj?.[k], { min, max, required: false }); }

// ---------- materials ----------
const materials = load('design/materials.json') || {};
for (const [k, m] of Object.entries(materials)) material(`materials.${k}`, m);

// ---------- hero ----------
const hero = load('design/character/hero.json');
if (hero) {
  const hasModel = !!hero.model;
  if (hasModel) {
    file('hero.model.file', hero.model.file);
    inkLine('hero.model.line', hero.model.line);
    const A = hero.animations || {};
    for (const [k, v] of Object.entries(A.inertia || {})) num(`hero.animations.inertia["${k}"]`, v, { min: 0.02, max: 1 }); // SCHEMA §46
    for (const [mood, M] of Object.entries(hero.model.moods || {})) { // SCHEMA §38
      const p = `hero.model.moods.${mood}`;
      if (!['calm', 'smile', 'awake', 'fight', 'brace', 'strike', 'hurt', 'down', 'out', 'tired', 'weary'].includes(mood)) warn(p, 'a engine não usa esse estado');
      for (const [k, v] of Object.entries(M)) {
        const lim = { rate: [0.5, 40], still: [0, 2], breath: [0, 1] }[k] || (['happy', 'angry', 'sad', 'surprised', 'relaxed', 'aa', 'ih', 'ou', 'ee', 'oh', 'closed'].includes(k) ? [0, 1] : null);
        if (!lim) err(`${p}.${k}`, 'expressão desconhecida'); else num(`${p}.${k}`, v, { min: lim[0], max: lim[1] });
      }
    }
    (A.sources || []).forEach((src, i) => {
      file(`hero.animations.sources[${i}].file`, src.file);
      if (src.rig && !['vrm', 'mixamo', 'custom'].includes(src.rig)) err(`hero.animations.sources[${i}].rig`, `inválido "${src.rig}"`);
    });
    const clips = A.clips || {};
    for (const role of ['idle', 'run']) if (!clips[role]) err(`hero.animations.clips.${role}`, 'obrigatório com model');
    for (const [role, c] of Object.entries(clips)) {
      const list = Array.isArray(c) ? c : [c];
      list.forEach((cl) => { if (!(A.sources || [])[cl.source ?? 0]) err(`hero.animations.clips.${role}`, `source ${cl.source} não existe`); if (!cl.clip) err(`hero.animations.clips.${role}.clip`, 'nome do clipe obrigatório');
        num(`hero.animations.clips.${role}.apex`, cl.apex, { min: 0.05, max: 0.95, required: false });
        if (cl.cadence !== undefined) vec(`hero.animations.clips.${role}.cadence`, cl.cadence, 2, true);
        (cl.strokes || []).forEach((st, i) => { num(`hero.animations.clips.${role}.strokes[${i}].phase`, st.phase, { min: 0, max: 1 }); if (!['L', 'R'].includes(st.hand)) err(`hero.animations.clips.${role}.strokes[${i}].hand`, 'L ou R'); });
        for (const [limb, list] of Object.entries(cl.contacts || {})) {
          const at = `hero.animations.clips.${role}.contacts.${limb}`;
          if (!['leftHand', 'rightHand', 'leftFoot', 'rightFoot'].includes(limb)) err(at, 'leftHand, rightHand, leftFoot ou rightFoot');
          if (!Array.isArray(list) || !list.every((x) => isVec(x, 2) && x[0] >= 0 && x[1] <= 1 && x[0] <= x[1])) err(at, 'esperado [[início, fim], ...] entre 0 e 1');
        }
        if (cl.pace !== undefined && !(Array.isArray(cl.pace) && cl.pace.length && cl.pace.every((x, i, a) => isVec(x, 2) && x[0] >= 0 && x[0] <= 1 && x[1] >= 0.05 && x[1] <= 4 && (!i || x[0] > a[i - 1][0])))) err(`hero.animations.clips.${role}.pace`, 'esperado [[fase crescente 0-1, multiplicador 0,05-4], ...]');
      });
    }
  }
  const P = hero.proportions || {};
  if (!hasModel) for (const f of ['upperLegLength', 'lowerLegLength', 'footHeight', 'hipWidth', 'spineLength', 'chestLength', 'neckLength', 'shoulderWidth', 'upperArmLength', 'lowerArmLength']) {
    num(`hero.proportions.${f}`, P[f], { min: 0.01, max: 2 });
  }
  const mats = hero.materials || {};
  for (const [k, m] of Object.entries(mats)) material(`hero.materials.${k}`, m);
  const parts = hero.parts || [];
  if (!parts.length && !hasModel) err('hero.parts', 'personagem sem partes nem model');
  const count = parts.reduce((n, p) => n + (p.mirror ? 2 : 1), 0);
  if (count > 80) err('hero.parts', `${count} partes (com espelhos) > orçamento 80`);
  parts.forEach((pt, i) => part(`hero.parts[${i}${pt.name ? ':' + pt.name : ''}]`, pt, mats, { character: true }));
  const chains = hero.chains || [];
  const ccount = chains.reduce((n, c) => n + (c.mirror ? 2 : 1), 0);
  if (ccount > 12) err('hero.chains', `${ccount} chains > orçamento 12`);
  chains.forEach((c, i) => {
    const p = `hero.chains[${i}${c.name ? ':' + c.name : ''}]`;
    if (!BONES.has(c.bone)) err(`${p}.bone`, `osso inválido "${c.bone}"`);
    num(`${p}.length`, c.length, { min: 0.02, max: 3 });
    num(`${p}.segments`, c.segments, { min: 2, max: 16, required: false });
    if (c.shape !== undefined && !['ribbon', 'tube'].includes(c.shape)) err(`${p}.shape`, `inválido "${c.shape}"`);
    if (!mats[c.material]) err(`${p}.material`, `material "${c.material}" não existe`);
    for (const f of ['stiffness', 'damping']) num(`${p}.${f}`, c[f], { min: 0, max: 1, required: false });
    vec(`${p}.position`, c.position); vec(`${p}.direction`, c.direction); vec(`${p}.normal`, c.normal);
  });
  if (hero.face?.eyeParts) {
    const names = new Set(parts.map((p) => p.name));
    hero.face.eyeParts.forEach((n) => { if (!names.has(n)) err('hero.face.eyeParts', `parte "${n}" não existe`); });
  }
}

// ---------- props ----------
const props = load('design/world/props.json') || {};
for (const [name, pf] of Object.entries(props)) {
  const p = `props.${name}`;
  farLook(`${p}.far`, pf.far);
  if (pf.model) { file(`${p}.model`, pf.model); if (pf.collider) num(`${p}.collider.radius`, pf.collider.radius, { min: 0 }); continue; }
  if (!Array.isArray(pf.parts) || !pf.parts.length) { err(`${p}.parts`, 'prefab sem partes nem model'); continue; }
  const count = pf.parts.reduce((n, q) => n + (q.mirror ? 2 : 1), 0);
  if (count > 25) err(`${p}.parts`, `${count} partes > orçamento 25`);
  pf.parts.forEach((pt, i) => part(`${p}.parts[${i}]`, pt, materials, { character: false }));
  if (pf.collider) { num(`${p}.collider.radius`, pf.collider.radius, { min: 0 }); }
}

// ---------- map ----------
const map = load('design/world/map.json');
if (map?.performance) {
  const Q = map.performance;
  num('map.performance.targetFps', Q.targetFps, { min: 30, max: 240, required: false }); num('map.performance.maxPixelRatio', Q.maxPixelRatio, { min: 0.5, max: 3, required: false });
  num('map.performance.minPixelRatio', Q.minPixelRatio, { min: 0.3, max: 3, required: false }); num('map.performance.window', Q.window, { min: 10, max: 300, required: false }); num('map.performance.patience', Q.patience, { min: 1, max: 100, required: false });
  if (Q.antialias !== undefined && ![0, 2, 4, 8].includes(Q.antialias)) err('map.performance.antialias', 'use 0, 2, 4 ou 8');
}
if (map) {
  num('map.size', map.size, { min: 50, max: 2048 });
  if (map.cellSize !== undefined) num('map.cellSize', map.cellSize, { min: 0.5, max: 4 });
  else num('map.resolution', map.resolution, { min: 32, max: 256 });
  num('map.viewDistance', map.viewDistance, { min: 100, max: 2000, required: false });
  const t = map.terrain || err('map.terrain', 'obrigatório') || {};
  if (!Array.isArray(t.noise)) err('map.terrain.noise', 'obrigatório (array)');
  const c = t.colors || {};
  for (const k of ['grass', 'grassDry', 'dirt', 'rock', 'sand', 'snow']) color(`map.terrain.colors.${k}`, c[k]);
  shapes('map.terrain.shapes', t.shapes);
  paths('map.terrain.paths', t.paths);
  for (const [k, tx] of Object.entries(t.textures || {})) {
    if (!['grass', 'dirt', 'rock', 'sand', 'snow'].includes(k)) err(`map.terrain.textures.${k}`, 'camada inválida');
    file(`map.terrain.textures.${k}.albedo`, tx.albedo); file(`map.terrain.textures.${k}.normal`, tx.normal, false);
  }
  const w = map.water || {};
  file('map.water.normalMap', w.normalMap, false);
  if ((w.waves || []).length > 4) err('map.water.waves', 'máximo 4 ondas');
  for (const k of ['shallowColor', 'deepColor', 'foamColor']) color(`map.water.${k}`, w[k]);
  num('map.water.level', w.level);
  const sh = w.shore || {};
  num('map.water.shore.waveDepth', sh.waveDepth, { min: 0.1, max: 10, required: false });
  num('map.water.shore.period', sh.period, { min: 1, max: 20, required: false });
  num('map.water.shore.reach', sh.reach, { min: 0.05, max: 3, required: false });
  num('map.water.shore.clarity', sh.clarity, { min: 0, max: 1, required: false });
  num('map.water.shore.foam', sh.foam, { min: 0, max: 2, required: false });
  num('map.water.shore.wetness', sh.wetness, { min: 0, max: 1, required: false });
  nums('map.water.interaction', w.interaction, { range: [12, 40], speed: [0.5, 4], damping: [0.1, 4], strength: [0, 3], foam: [0, 2], foamLife: [0.3, 8] });
  nums('map.water.surface', w.surface, { detail: [0, 2], detailFade: [20, 400], scatter: [0, 2], sparkle: [0, 3], reflection: [0, 1], crestFoam: [0, 2], foamScale: [0.3, 6] });
  color('map.water.surface.scatterColor', w.surface?.scatterColor, false);
  nums('map.water.splash', w.splash, { height: [0.1, 4], radius: [0.1, 4], duration: [0.1, 3], opacity: [0, 1], minSpeed: [0, 20] });
  color('map.water.splash.color', w.splash?.color, false);
  nums('map.terrain.sand', t.sand, { depth: [0, 0.15], footLength: [0.1, 0.6], footWidth: [0.1, 0.6], rim: [0, 1], repose: [15, 45], recover: [5, 600], shade: [0, 2], drag: [0, 0.5], slide: [0, 12] });
  nums('map.terrain.colors', c, { sandBlend: [0.1, 4], sandNoise: [0, 4] });
  paint('map.terrain.paint', t.paint);
  const ef = map.terrain?.edgeFalloff;
  if (ef) {
    if (ef.shape !== undefined && !['circle', 'square'].includes(ef.shape)) err('map.terrain.edgeFalloff.shape', 'circle ou square');
    num('map.terrain.edgeFalloff.start', ef.start, { min: 0, max: 1, required: false });
    num('map.terrain.edgeFalloff.end', ef.end, { min: 0, max: 1, required: false });
    num('map.terrain.edgeFalloff.noise', ef.noise, { min: 0, max: 0.1, required: false });
  }
  const s = map.sky || {};
  for (const k of ['zenith', 'horizon', 'ground', 'sunColor']) color(`map.sky.${k}`, s[k]);
  const l = map.lighting || {};
  vec('map.lighting.sunDirection', l.sunDirection, 3, true);
  for (const k of ['sunColor', 'ambientSky', 'ambientGround']) color(`map.lighting.${k}`, l[k]);
  color('map.fog.color', map.fog?.color);
  if (map.post?.slow) { nums('map.post.slow', map.post.slow, { saturation: [0, 2], contrast: [0.5, 2], vignette: [0, 1] }); color('map.post.slow.tint', map.post.slow.tint, false); } // SCHEMA §47
  const g = map.grass;
  if (g) {
    nums('map.grass', g, { width: [0.005, 0.3], maxSlope: [0, 1], radius: [10, 120], blades: [3, 16], clump: [0, 1], backlight: [0, 3], farShare: [0.05, 1], farWidth: [1, 6] });
    if (g.lod) range('map.grass.lod', g.lod); if (g.blend) range('map.grass.blend', [Math.min(...g.blend), Math.max(...g.blend)]);
  }
  nums('map.terrain.edge', map.terrain?.edge, { width: [0.05, 1], relief: [0, 1] });
  const RF = map.terrain?.textures?.rock?.far; if (RF) { range('map.terrain.textures.rock.far.distance', RF.distance); nums('map.terrain.textures.rock.far', RF, { scale: [1, 20], tone: [0, 1] }); }
  if (g) { color('map.grass.baseColor', g.baseColor); color('map.grass.tipColor', g.tipColor); num('map.grass.density', g.density, { min: 0, max: 40 }); }
  const regionIds = new Set();
  if ((map.regions || []).length > 8) err('map.regions', 'máximo 8 regiões');
  (map.regions || []).forEach((r, i) => {
    const p = `map.regions[${i}${r.id ? ':' + r.id : ''}]`;
    if (!r.id) err(`${p}.id`, 'obrigatório'); else if (regionIds.has(r.id)) err(`${p}.id`, 'repetido'); else regionIds.add(r.id);
    if (!r.circle && !r.polygon) err(p, 'precisa de circle ou polygon');
    if (r.circle) { num(`${p}.circle.x`, r.circle.x); num(`${p}.circle.z`, r.circle.z); num(`${p}.circle.radius`, r.circle.radius, { min: 1 }); }
    if (r.polygon && (!Array.isArray(r.polygon) || r.polygon.length < 3 || !r.polygon.every((q) => isVec(q, 2)))) err(`${p}.polygon`, 'precisa ≥3 pontos [x,z]');
    num(`${p}.blend`, r.blend, { min: 0, max: 500, required: false });
    for (const [k, v] of Object.entries(r.colors || {})) { if (!['grass', 'grassDry', 'dirt', 'rock', 'sand', 'snow'].includes(k)) err(`${p}.colors.${k}`, 'camada inválida'); else color(`${p}.colors.${k}`, v); }
    if (r.grass) { color(`${p}.grass.baseColor`, r.grass.baseColor, false); color(`${p}.grass.tipColor`, r.grass.tipColor, false); num(`${p}.grass.density`, r.grass.density, { min: 0, max: 3, required: false }); if (r.grass.height !== undefined) range(`${p}.grass.height`, r.grass.height); }
  });
  let total = 0;
  (map.scatter || []).forEach((sc, i) => {
    if (!props[sc.prefab]) err(`map.scatter[${i}].prefab`, `prefab "${sc.prefab}" não existe`);
    if (sc.region !== undefined && !regionIds.has(sc.region)) err(`map.scatter[${i}].region`, `região "${sc.region}" não existe`);
    num(`map.scatter[${i}].count`, sc.count, { min: 0 });
    total += sc.count || 0;
  });
  if (total > 60000) err('map.scatter', `${total} instâncias > orçamento 60000`);
  if ((map.placed || []).length > 2000) err('map.placed', `${map.placed.length} > orçamento 2000`);
  (map.placed || []).forEach((pl, i) => {
    if (!props[pl.prefab]) err(`map.placed[${i}].prefab`, `prefab "${pl.prefab}" não existe`);
    vec(`map.placed[${i}].position`, pl.position, 2, true);
  });
  vec('map.spawn.position', map.spawn?.position, 2, true);
}

// ---------- feel ----------
const feel = load('design/game/feel.json');
if (feel) {
  for (const k of ['distance', 'minDistance', 'maxDistance', 'height', 'fov', 'sensitivity']) num(`feel.camera.${k}`, feel.camera?.[k], { min: 0 });
  for (const k of ['walkSpeed', 'runSpeed', 'sprintSpeed', 'acceleration', 'jumpHeight', 'gravity']) num(`feel.movement.${k}`, feel.movement?.[k], { min: 0 });
  num('feel.movement.dashCurve', feel.movement?.dashCurve, { min: 1, max: 6, required: false });
  num('feel.movement.dashCarry', feel.movement?.dashCarry, { min: 0, max: 1, required: false });
  num('feel.camera.dashFov', feel.camera?.dashFov, { min: 0, max: 30, required: false });
  num('feel.camera.talkLift', feel.camera?.talkLift, { min: 0, max: 0.4, required: false });
  nums('feel.camera.fight', feel.camera?.fight, { range: [1, 60], distance: [0.5, 2], perMetre: [0, 1], maxDistance: [1, 3], lift: [0, 1], maxLift: [0, 4], side: [0, 2], wide: [1, 2], hit: [0.5, 1], hitTime: [0, 1], rate: [0.5, 20], hitRate: [0.5, 40] });
  const fc = feel.camera || {};
  num('feel.camera.release', fc.release, { min: 0.2, max: 60, required: false }); nums('feel.camera.fight', fc.fight, { aside: [0, 2] });
  nums('feel.camera.lock', fc.lock, { range: [2, 80], loseRange: [2, 120], blind: [0, 20], rate: [0.5, 30], pitch: [-20, 60], angle: [0, 45], flick: [10, 2000] });
  nums('feel.camera.shake', fc.shake, { move: [0, 0.5], turn: [0, 6], roll: [0, 6], rate: [1, 60], fade: [0.2, 20], kick: [0, 4], spring: [20, 1000], damping: [2, 80] });
  nums('feel.camera.talk', fc.talk, { back: [0.2, 5], side: [-3, 3], height: [0.2, 2], aim: [0.2, 1.2], lead: [-1, 1], fov: [15, 80], time: [0, 4], far: [1, 20], near: [0.5, 6], frame: [0.2, 2], maxFov: [15, 80] });
  if (fc.talk?.turns !== undefined && (!Array.isArray(fc.talk.turns) || !fc.talk.turns.length || fc.talk.turns.some((v) => typeof v !== 'number' || v < 0 || v > 120))) err('feel.camera.talk.turns', 'lista de graus, de 0 a 120');
  num('feel.camera.collisionRadius', feel.camera?.collisionRadius, { min: 0, max: 1, required: false });
  const fm = feel.movement || {}, fa = feel.animation || {};
  nums('feel.movement.climb', fm.climb, { speed: [0.1, 10], jumpDistance: [0.1, 5], offset: [0.1, 1], grabTime: [0.05, 1], maxTilt: [0, 45], handOffset: [0, 0.2], footOffset: [0, 0.2] });
  num('feel.movement.slideSlope', fm.slideSlope, { min: 0.1, max: 0.9, required: false });
  nums('feel.movement.slide', fm.slide, { speed: [1, 30], friction: [0, 0.95], steer: [0, 10], clipSlope: [0, 80] });
  nums('feel.movement.glide', fm.glide, { speed: [1, 40], idleSpeed: [0, 1], fallSpeed: [0.1, 10], lift: [0, 10], bank: [0, 60] });
  const mp = fm.climb?.mantlePath;
  if (mp !== undefined && !(Array.isArray(mp) && mp.length > 1 && mp.every((x, i) => isVec(x, 3) && (!i || x[0] > mp[i - 1][0])) && mp[0].every((v) => v === 0) && mp.at(-1).every((v) => v === 1))) err('feel.movement.climb.mantlePath', 'esperado [[t crescente, frente, cima], ...] de [0,0,0] a [1,1,1]');
  num('feel.movement.jumpCutGravity', fm.jumpCutGravity, { min: 1, max: 3, required: false });
  num('feel.movement.swimAccel', fm.swimAccel, { min: 0.05, max: 1, required: false });
  num('feel.movement.swimGlide', fm.swimGlide, { min: 0.02, max: 1, required: false });
  num('feel.movement.buoyancy', fm.buoyancy, { min: 10, max: 80, required: false });
  num('feel.movement.waterDrag', fm.waterDrag, { min: 1, max: 20, required: false });
  for (const k of ['jumpTuck', 'jumpLean', 'swimHeadLift', 'swimBodyTilt', 'runTwist', 'swimRoll']) num(`feel.animation.${k}`, fa[k], { min: 0, max: 60, required: false });
  nums('feel.movement', fm, { swimSprint: [1, 2.5], swimSurge: [0, 0.5] });
  num('feel.animation.weightShift', feel.animation?.weightShift, { min: 0, max: 0.08, required: false });
  num('feel.animation.footBrush', feel.animation?.footBrush, { min: 0.5, max: 20, required: false }); num('feel.animation.startPhase', feel.animation?.startPhase, { min: 0, max: 1, required: false }); // SCHEMA §46
  num('feel.animation.footLock', feel.animation?.footLock, { min: 0, max: 0.4, required: false }); // SCHEMA §46
  num('feel.animation.headLook', feel.animation?.headLook, { min: 0, max: 1, required: false });
  num('feel.animation.headLookMax', feel.animation?.headLookMax, { min: 0, max: 90, required: false });
  num('feel.animation.leanDash', feel.animation?.leanDash, { min: -45, max: 45, required: false });
  // SCHEMA §47
  nums('feel.animation.flinch', fa.flinch, { angle: [0, 40], spring: [20, 1000], damping: [2, 80] });
  const C = feel.combat || {};
  nums('feel.combat.dodge', C.dodge, { window: [0.05, 0.6], slow: [0.05, 1], time: [0, 4], out: [0, 3], safe: [0, 2], every: [0, 10], counter: [0, 6], power: [1, 5] });
  nums('feel.combat.fall', C.fall, { down: [0.2, 3], lie: [0, 4], rush: [1, 4], up: [0.1, 1], safe: [0, 3] });
  nums('feel.combat.finish', C.finish, { range: [1, 8], past: [0, 6], slow: [0.05, 1], time: [0, 3], out: [0, 3] });
  for (const k of ['rush', 'pose']) nums(`feel.combat.finish.${k}`, C.finish?.[k], { along: [-8, 8], side: [0.5, 10], height: [0.1, 5], aim: [0, 4], body: [0, 4], lead: [-6, 6], fov: [15, 90], room: [0, 4], far: [2, 16], hand: [-1, 1] });
  nums('feel.combat.end', C.end, { slow: [0.05, 1], time: [0, 3], bossTime: [0, 4], out: [0, 3] });
  nums('feel.combat.noise', C.noise, { still: [0, 10], walk: [0, 20], run: [0, 40], sprint: [0, 40], attack: [0, 60], swim: [0, 40], land: [0, 40], dash: [0, 40] });
  const TREME = ['hit', 'heavy', 'finish', 'deflect', 'dodge', 'block', 'hurt', 'death', 'land']; // SCHEMA §51
  for (const [k, v] of Object.entries(feel.rumble || {})) {
    if (!TREME.includes(k)) err(`feel.rumble.${k}`, `use ${TREME.join(', ')}`);
    if (!isVec(v, 3) || v[0] < 0 || v[0] > 1 || v[1] < 0 || v[1] > 1 || v[2] <= 0 || v[2] > 2) err(`feel.rumble.${k}`, '[forte 0 a 1, fraco 0 a 1, segundos até 2]');
  }
  if (C.noise && !((C.noise.walk ?? 1.6) < (C.noise.run ?? 7))) warn('feel.combat.noise', 'andar deveria fazer menos barulho que correr');
}

// ---------- vfx ----------
const vfx = load('design/vfx/presets.json');
if (vfx) {
  const pres = vfx.presets || {};
  const TEX = ['soft', 'spark', 'ring', 'star', 'leaf', 'square', 'drop', 'foam', 'grain', 'flame'];
  for (const [k, v] of Object.entries(pres)) {
    const p = `vfx.presets.${k}`;
    range(`${p}.lifetime`, v.lifetime);
    color(`${p}.colorStart`, v.colorStart); color(`${p}.colorEnd`, v.colorEnd, false);
    if (v.texture && !TEX.includes(v.texture)) err(`${p}.texture`, `inválido "${v.texture}"`);
    if (v.blending && !['additive', 'normal'].includes(v.blending)) err(`${p}.blending`, `inválido "${v.blending}"`);
    if (v.collide && !['none', 'die', 'bounce', 'settle'].includes(v.collide)) err(`${p}.collide`, `inválido "${v.collide}"`);
    num(`${p}.bounce`, v.bounce, { min: 0, max: 1, required: false });
    range(`${p}.rotation`, v.rotation, false);
    num(`${p}.maxParticles`, v.maxParticles, { min: 1, max: 200, required: false });
  }
  for (const [k, a] of Object.entries(vfx.afterimages || {})) {
    const p = `vfx.afterimages.${k}`;
    if (!['dash', 'sprint', 'perfect', 'finish'].includes(k)) warn(p, 'a engine só usa dash, sprint, perfect e finish');
    num(`${p}.count`, a.count, { min: 1, max: 8 }); num(`${p}.interval`, a.interval, { min: 0.01, max: 0.5 }); num(`${p}.life`, a.life, { min: 0.05, max: 2 });
    color(`${p}.color`, a.color); num(`${p}.opacity`, a.opacity, { min: 0, max: 1, required: false });
    num(`${p}.gap`, a.gap, { min: 0, max: 5, required: false }); num(`${p}.rise`, a.rise, { min: 0, max: 1, required: false });
    if (a.blending && !['additive', 'normal'].includes(a.blending)) err(`${p}.blending`, `inválido "${a.blending}"`);
  }
  // SCHEMA §36
  for (const [k, e] of Object.entries(vfx.effects || {})) {
    const p = `vfx.effects.${k}`, n = (f, min, max) => num(`${p}.${f}`, e[f], { min, max, required: false });
    if (pres[k]) err(p, 'já existe um preset de partículas com esse nome');
    if (!EFFECT_TYPES.includes(e.type)) { err(`${p}.type`, `inválido "${e.type}"; válidos: ${EFFECT_TYPES.join(', ')}`); continue; }
    if (e.type === 'light') color(`${p}.color`, e.color);
    else if (!Array.isArray(e.colors) || e.colors.length !== 4) err(`${p}.colors`, 'quatro cores, da mais quente à mais fria');
    else e.colors.forEach((c, i) => color(`${p}.colors[${i}]`, c));
    n('glow', 0, 4); n('opacity', 0, 1); n('cover', 0, 1); n('body', 0, 2); n('life', 0.05, 12); n('radius', 0.1, 20); n('width', 0.01, 6); n('height', 0.1, 8); n('speed', 0, 40); n('rate', 1, 200); n('intensity', 0, 200); n('distance', 1, 40); n('turns', 0, 4); n('angle', 5, 360);
    if (e.clock !== undefined && e.clock !== 'hero') err(`${p}.clock`, 'só "hero" (o relógio da heroína); sem o campo, o do mundo');
    if (e.heat) { num(`${p}.heat.radius`, e.heat.radius, { min: 0.2, max: 12 }); num(`${p}.heat.strength`, e.heat.strength, { min: 0, max: 2 }); }
  }
  for (const [ev, ref] of Object.entries(vfx.events || {})) {
    const refs = Array.isArray(ref) ? ref : [ref];
    refs.forEach((r) => { if (r !== null && !pres[r] && !vfx.effects?.[r]) err(`vfx.events.${ev}`, `preset "${r}" não existe`); });
  }
}

// ---------- sfx ----------
const sfx = load('design/sfx/sounds.json');
if (sfx) {
  const snd = sfx.sounds || {};
  const SRC = ['sine', 'square', 'triangle', 'sawtooth', 'noise', 'pinkNoise'];
  for (const [k, s] of Object.entries(snd)) {
    const p = `sfx.sounds.${k}`;
    if (s.files) { if (!Array.isArray(s.files) || !s.files.length) err(`${p}.files`, 'lista vazia'); else s.files.forEach((f, i) => file(`${p}.files[${i}]`, f)); continue; }
    if (!Array.isArray(s.layers) || !s.layers.length) { err(`${p}.layers`, 'sem camadas nem files'); continue; }
    const heard = []; // [start, end, gain]: filtered noise peaks at about a third of its gain (scripts/audit-sounds.js measures the real peak)
    s.layers.forEach((l, i) => {
      if (!SRC.includes(l.source)) err(`${p}.layers[${i}].source`, `inválido "${l.source}"`);
      const dur = (l.delay || 0) + (l.attack || 0) + (l.hold || 0) + (l.decay || 0) + (l.release || 0);
      if (dur > 2) err(`${p}.layers[${i}]`, `duração ${dur.toFixed(2)}s > 2s`);
      heard.push([l.delay || 0, (l.delay || 0) + (l.attack || 0) + (l.hold || 0) + (l.decay || 0) * 0.5, (l.gain ?? 1) * (/oise/.test(l.source) && l.filter ? 0.3 : 1)]);
    });
    const gain = Math.max(...heard.map(([t]) => heard.reduce((g, [a, b, v]) => g + (a <= t && b > t ? v : 0), 0)));
    if (gain * (s.volume ?? 1) > 1.001) warn(p, `ganho somado ${(gain * (s.volume ?? 1)).toFixed(2)} > 1 (risco de clipping)`);
  }
  for (const [ev, ref] of Object.entries(sfx.events || {})) if (ref !== null && !snd[ref]) err(`sfx.events.${ev}`, `som "${ref}" não existe`);
  nums('sfx.slow', sfx.slow, { music: [80, 20000], ambience: [80, 20000] }); // Hz, SCHEMA §47
  for (const k of ['wind', 'water']) file(`sfx.ambience.${k}.file`, sfx.ambience?.[k]?.file, false);
  for (const k of ['birds', 'night']) for (const q of [sfx.ambience?.[k]?.sound || []].flat()) if (!snd[q]) err(`sfx.ambience.${k}.sound`, `som "${q}" não existe`);
}

// ---------- hud ----------
const hud = load('design/ui/hud.json');
if (hud) {
  color('hud.textColor', hud.textColor); color('hud.stamina.color', hud.stamina?.color);
  for (const sec of ['keycap', 'prompt', 'toast', 'minimap', 'map', 'menu', 'cine']) {
    for (const [k, v] of Object.entries(hud[sec] || {})) if (typeof v === 'string' && v.startsWith('#')) color(`hud.${sec}.${k}`, v);
  }
  nums('hud.fala', hud.fala, { letras: [10, 300], virgula: [0, 1], ponto: [0, 2], silaba: [0.05, 1] }); // SCHEMA §24
  num('hud.cine.altura', hud.cine?.altura, { min: 0, max: 0.25, required: false }); // SCHEMA §50
  (hud.creditos || []).forEach((c, i) => { if (!Array.isArray(c.linhas) || c.linhas.some((l) => typeof l !== 'string')) err(`hud.creditos[${i}].linhas`, 'lista de textos'); });
  if (hud.map) {
    num('hud.map.fogOpacity', hud.map.fogOpacity, { min: 0, max: 1, required: false });
    num('hud.map.contour', hud.map.contour, { min: 0, max: 50, required: false });
  }
  if (hud.map?.fitWorld !== undefined && typeof hud.map.fitWorld !== 'boolean') err('design/ui/hud.json', 'map.fitWorld deve ser true/false');
  if (hud.overlay !== undefined) warn('hud.overlay', 'não é mais lido: a tela inicial está em titulo e carga (SCHEMA §51)');
  const HT = hud.titulo;
  if (HT) { // SCHEMA §51
    if (typeof HT.nome !== 'string' || !HT.nome.trim()) err('hud.titulo.nome', 'o nome do jogo');
    if (HT.sub !== undefined && typeof HT.sub !== 'string') err('hud.titulo.sub', 'texto');
    nums('hud.titulo', HT, { gotas: [0, 120], altura: [0.2, 2] });
    if (HT.tempo !== undefined && !(isRange(HT.tempo) && HT.tempo[0] >= 0.5 && HT.tempo[0] <= HT.tempo[1] && HT.tempo[1] <= 12)) err('hud.titulo.tempo', '[menor, maior] em segundos, entre 0,5 e 12');
  }
  if (hud.carga) {
    if (!Array.isArray(hud.carga.frases) || !hud.carga.frases.length) err('hud.carga.frases', 'lista de textos');
    else hud.carga.frases.forEach((f, i) => { if (typeof f !== 'string' || !f.trim() || f.length > 110) err(`hud.carga.frases[${i}]`, 'texto de até 110 letras'); });
  }
  if (hud.minimap) { num('hud.minimap.size', hud.minimap.size, { min: 80, max: 400, required: false }); num('hud.minimap.range', hud.minimap.range, { min: 20, max: 600, required: false }); }
}

// ---------- locations (v3) ----------
const LOC = load('design/world/locations.json', false);
const LOC_TYPES = ['castle', 'temple', 'statue', 'shrine', 'village', 'camp', 'tower', 'cave', 'bridge', 'harbor', 'tree', 'arena', 'farm', 'ruin', 'viewpoint', 'other'];
const ANCHOR_KINDS = ['npc', 'chest', 'interact', 'enemy', 'boss', 'puzzle', 'item', 'door', 'viewpoint', 'spawn'];
if (LOC) {
  const presets = vfx?.presets || {};
  for (const [k, f] of Object.entries(LOC.icons || {})) file(`locations.icons.${k}`, f);
  const ids = new Set();
  let structTris = 0;
  const xz = (p, v) => vec(p, v, 2, true);
  (LOC.locations || []).forEach((L, i) => {
    const p = `locations[${i}${L.id ? ':' + L.id : ''}]`;
    if (!L.id || !/^[a-z0-9-]+$/.test(L.id)) err(`${p}.id`, 'obrigatório, só [a-z0-9-]'); else if (ids.has(L.id)) err(`${p}.id`, 'repetido'); else ids.add(L.id);
    if (!L.name) err(`${p}.name`, 'obrigatório');
    if (!LOC_TYPES.includes(L.type)) err(`${p}.type`, `inválido "${L.type}"`);
    xz(`${p}.position`, L.position);
    num(`${p}.radius`, L.radius, { min: 5, max: 300 });
    if (map && isVec(L.position, 2) && L.position.some((c) => Math.abs(c) > (map.size || 0) / 2)) err(`${p}.position`, 'fora do mapa');
    shapes(`${p}.terrain`, L.terrain);
    paths(`${p}.paths`, L.paths);
    paint(`${p}.paint`, L.paint);
    (L.structures || []).forEach((st, j) => {
      const q = `${p}.structures[${j}]`;
      file(`${q}.model`, st.model);
      if (st.model && !/\.(glb|gltf)$/i.test(st.model)) err(`${q}.model`, 'use .glb ou .gltf');
      xz(`${q}.position`, st.position);
      if (st.roofs !== undefined && typeof st.roofs !== 'boolean') err(`${q}.roofs`, 'use true ou false');
      if (st.collision !== undefined && !['mesh', 'none'].includes(st.collision)) err(`${q}.collision`, `inválido "${st.collision}"`);
      if (st.shading !== undefined && !['toon', 'original'].includes(st.shading)) err(`${q}.shading`, `inválido "${st.shading}"`);
      if (st.floor !== undefined && !['rock', 'wood', 'sand', 'dirt'].includes(st.floor)) err(`${q}.floor`, `inválido "${st.floor}"`);
      (st.spin || []).forEach((sp, k) => { if (!sp.node) err(`${q}.spin[${k}].node`, 'obrigatório'); vec(`${q}.spin[${k}].axis`, sp.axis, 3, true); });
      if (st.model && existsSync(resolve(root, 'design', st.model))) {
        const tr = triangles(st.model);
        structTris += tr;
        if (tr > 90000) err(`${q}.model`, `${tr} triângulos > 90k`);
        else if (tr > 60000) warn(`${q}.model`, `${tr} triângulos (> 60k: só permitido para uma estrutura-âncora)`);
      }
    });
    (L.props || []).forEach((pr, j) => { if (!props[pr.prefab]) err(`${p}.props[${j}].prefab`, `prefab "${pr.prefab}" não existe`); xz(`${p}.props[${j}].position`, pr.position); });
    const aids = new Set();
    (L.anchors || []).forEach((a, j) => {
      const q = `${p}.anchors[${j}${a.id ? ':' + a.id : ''}]`;
      if (!a.id) err(`${q}.id`, 'obrigatório'); else if (aids.has(a.id)) err(`${q}.id`, 'repetido no local'); else aids.add(a.id);
      if (!ANCHOR_KINDS.includes(a.kind)) err(`${q}.kind`, `inválido "${a.kind}"`);
      xz(`${q}.position`, a.position);
    });
    if (L.waypoint) { xz(`${p}.waypoint.position`, L.waypoint.position); file(`${p}.waypoint.model`, L.waypoint.model, false); }
    (L.vfx || []).forEach((v, j) => { if (!presets[v.preset]) err(`${p}.vfx[${j}].preset`, `preset "${v.preset}" não existe`); xz(`${p}.vfx[${j}].position`, v.position); });
    if (L.ambience) file(`${p}.ambience.file`, L.ambience.file);
    if ((L.lights || []).length > 4) err(`${p}.lights`, 'máximo 4');
    (L.lights || []).forEach((l, j) => { color(`${p}.lights[${j}].color`, l.color); xz(`${p}.lights[${j}].position`, l.position); });
  });
  if (structTris > 700000) err('locations', `${structTris} triângulos em estruturas > 700k`);
  else if (structTris) console.log(`(estruturas: ${structTris} triângulos)`);
}

// ---------- gameplay visuals (SCHEMA §24) ----------
function body(p, d, limit = 25000) {
  file(`${p}.model`, d.model, false);
  if (d.model && existsSync(resolve(root, 'design', d.model))) {
    if (!/\.(glb|gltf)$/i.test(d.model)) err(`${p}.model`, 'use .glb ou .gltf');
    const tr = triangles(d.model);
    if (tr > limit) err(`${p}.model`, `${tr} triângulos > ${limit / 1000}k`);
  }
  num(`${p}.scale`, d.scale, { min: 0.01, max: 100, required: false });
  num(`${p}.height`, d.height, { min: 0.3, max: 8, required: false });
  num(`${p}.radius`, d.radius, { min: 0.2, max: 4, required: false });
  for (const [k, v] of Object.entries(d.animations || {})) if (typeof v !== 'string') err(`${p}.animations.${k}`, 'nome do clipe (string)');
}
// ---------- combat (SCHEMA §35) ----------
function effect(p, name) { if (name !== undefined && name !== false && !vfx?.effects?.[name]) err(p, `efeito "${name}" não existe em presets.json (effects)`); }
function event(p, name) { if (name !== undefined && !vfx?.events?.[name]) err(p, `evento "${name}" não existe em presets.json`); }
function sound(p, name) { if (name !== undefined && !sfx?.events?.[name]) err(p, `evento de som "${name}" não existe em sounds.json`); }
function shape(p, s) {
  if (!HITS.includes(s.shape)) return err(`${p}.shape`, `inválido "${s.shape}"; válidos: ${HITS.join(', ')}`);
  const f = { cone: ['range', 'angle'], sphere: ['radius'], line: ['length', 'width'], wave: ['radius', 'width'] }[s.shape];
  for (const k of f) num(`${p}.${k}`, s[k], k === 'angle' ? { min: 5, max: 360 } : { min: 0.1, max: 30 });
}
function boneNames(rel) {
  try { const b = readFileSync(resolve(root, 'design', rel)); return new Set(JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')).nodes.map((n) => n.name)); } catch { return { has: () => true }; } // no model: nothing to check
}
function figureLight(p, l) { nums(p, l, { fill: [0, 1], edgeStrength: [0, 1] }); if (l?.edge !== undefined) color(`${p}.edge`, l.edge); inkLine(`${p}.line`, l?.line); } // SCHEMA §24
/** Ink line and light shadow of a body (SCHEMA §52). */
function inkLine(p, l) {
  if (l === undefined || l === false) return;
  if (!l || typeof l !== 'object' || Array.isArray(l)) return err(p, 'objeto com os números do traço, ou false');
  if (l.color !== undefined) color(`${p}.color`, l.color);
  nums(p, l, { tint: [0, 1], shade: [0, 1], width: [0, 6], min: [0, 0.05], max: [0, 0.2], back: [0, 0.2], ratio: [0.05, 1], error: [0, 0.05] });
  if (l.min > l.max) err(`${p}.min`, 'não pode passar de max');
  for (const k of Object.keys(l)) if (!['color', 'tint', 'shade', 'width', 'min', 'max', 'back', 'ratio', 'error'].includes(k)) warn(`${p}.${k}`, 'campo desconhecido');
}
function senses(p, s) { nums(p, s, { cone: [10, 360], near: [0, 20], quick: [0.01, 5], slow: [0.05, 20], hear: [0, 5], doubt: [0.05, 0.95], decay: [0, 5], wary: [0, 60] }); }
function fights(p, id, d) {
  const names = Object.keys(d.moves || {}), dmg = ENEMY_DAMAGE[id] || {}, bones = boneNames(d.model);
  if (names.length < 3) warn(`${p}.moves`, `${names.length} golpes; o mínimo é 3`);
  for (const k of Object.keys(dmg)) if (!d.moves?.[k]) err(`catalog.ENEMY_DAMAGE.${id}.${k}`, 'golpe não existe em enemies.json');
  for (const [k, m] of Object.entries(d.moves || {})) {
    const q = `${p}.moves.${k}`, n = (f, min, max) => num(`${q}.${f}`, m[f], { min, max, required: false });
    num(`${q}.telegraph`, m.telegraph, { min: 0.05, max: 3 }); num(`${q}.active`, m.active, { min: 0.03, max: 4 }); num(`${q}.recover`, m.recover, { min: 0, max: 4 });
    vec(`${q}.range`, m.range, 2, true);
    n('cooldown', 0, 120); n('weight', 0, 10); n('phase', 1, 3); n('until', 1, 3); n('knock', 0, 20); n('poise', 0, 100); n('shake', 0, 1); n('tick', 0.05, 1); n('track', 0, 12); n('lock', 0, 1);
    if (m.hit) shape(`${q}.hit`, m.hit);
    const hurts = m.hit || m.projectile || m.rain;
    if (hurts && !dmg[k]) err(q, `golpe sem dano em ENEMY_DAMAGE.${id} (src/game/catalog.js)`);
    const next = Object.values(d.moves).some((o) => o.next === k), slime = id.startsWith('slime');
    if (hurts && m.weight !== 0 && !next && m.telegraph < 0.6 && !slime) warn(`${q}.telegraph`, `${m.telegraph}s: o aviso mínimo é 0.6s`);
    if (m.next && !d.moves[m.next]) err(`${q}.next`, `golpe "${m.next}" não existe`);
    if (m.launch !== undefined && typeof m.launch !== 'boolean') err(`${q}.launch`, 'use true ou false');
    if (m.launch && m.tick) err(`${q}.launch`, 'golpe contínuo (tick) não derruba');
    if (m.bone && !bones.has(m.bone)) err(`${q}.bone`, `o modelo não tem o osso "${m.bone}"`);
    effect(`${q}.warn`, m.warn); effect(`${q}.charge`, m.charge); effect(`${q}.stream`, m.stream); effect(`${q}.swing`, m.swing); effect(`${q}.zone.effect`, m.zone?.effect); effect(`${q}.rain.warn`, m.rain?.warn);
    event(`${q}.burst`, m.burst); event(`${q}.rain.burst`, m.rain?.burst); event(`${q}.projectile.burst`, m.projectile?.burst); event(`${q}.shout.burst`, m.shout?.burst); event(`${q}.lunge.trail`, m.lunge?.trail);
    for (const f of ['sound', 'voice', 'landSound']) sound(`${q}.${f}`, m[f]);
    if (m.projectile && !EN.projectiles?.[m.projectile.kind]) err(`${q}.projectile.kind`, `"${m.projectile.kind}" não existe em projectiles`);
  }
  const A = d.ai || {};
  for (const f of ['hitSound', 'hurtSound', 'staggerSound', 'deathSound']) sound(`${p}.ai.${f}`, A[f]);
  event(`${p}.ai.deathBurst`, A.deathBurst); event(`${p}.ai.fallBurst`, A.fallBurst); event(`${p}.ai.explode.burst`, A.explode?.burst);
  if (A.callOnHit && !d.moves?.[A.callOnHit]) err(`${p}.ai.callOnHit`, 'golpe não existe');
  for (const f of ['stride', 'runStride', 'runFrom']) num(`${p}.ai.${f}`, A[f], { min: 0.05, max: 20, required: false });
  num(`${p}.ai.rise`, A.rise, { min: 0.1, max: 4, required: false }); num(`${p}.ai.still`, A.still, { min: 0.2, max: 30, required: false }); // SCHEMA §46
  if (d.stand) { // SCHEMA §49
    const [ao, lado] = [d.stand.lean ?? 0].flat(); num(`${p}.stand.lean`, ao, { min: 0, max: 1 }); num(`${p}.stand.lean`, lado, { min: 0, max: 1, required: false });
    if (d.stand.half) { vec(`${p}.stand.half`, d.stand.half, 2, true); for (const v of d.stand.half) num(`${p}.stand.half`, v, { min: 0.1, max: 8 }); }
  }
  num(`${p}.ai.breakTime`, A.breakTime, { min: 0.5, max: 8, required: false }); senses(`${p}.ai.senses`, A.senses); // SCHEMA §47
  for (const f of ['glint', 'chest']) if (A[f] && !bones.has(A[f])) err(`${p}.ai.${f}`, `o modelo não tem o osso "${A[f]}"`);
  if (A.keep) vec(`${p}.ai.keep`, A.keep, 2, true);
  let below = 2;
  (d.phases || []).forEach((f, i) => { num(`${p}.phases[${i}].below`, f.below, { min: 0.01, max: 1 }); if (f.below >= below) err(`${p}.phases[${i}].below`, 'deve diminuir'); below = f.below; effect(`${p}.phases[${i}].aura`, f.aura); sound(`${p}.phases[${i}].sound`, f.sound); event(`${p}.phases[${i}].burst`, f.burst); });
  (d.parts || []).forEach((t, i) => { if (!['shield', 'weak'].includes(t.type)) err(`${p}.parts[${i}].type`, 'use "shield" ou "weak"'); vec(`${p}.parts[${i}].arc`, t.arc, 2, true); });
}
const EN = load('design/game/enemies.json', false);
for (const [id, d] of Object.entries(EN?.enemies || {})) {
  inkLine(`enemies.${id}.look.line`, d.look?.line);
  if (!ENEMIES[id]) err(`enemies.${id}`, `inimigo desconhecido; válidos: ${Object.keys(ENEMIES).join(', ')}`);
  body(`enemies.${id}`, d, { dragon: 60000, dragon_young: 40000 }[id]);
  fights(`enemies.${id}`, id, d);
}
for (const id of Object.keys(ENEMIES)) if (EN && !EN.enemies?.[id]) warn(`enemies.${id}`, 'sem corpo nem golpes');
if (EN?.look?.flash) { color('enemies.look.flash.color', EN.look.flash.color); for (const k of ['core', 'edge']) num(`enemies.look.flash.${k}`, EN.look.flash[k], { min: 0, max: 1, required: false }); num('enemies.look.flash.gain', EN.look.flash.gain, { min: 1, max: 4, required: false }); }
if (EN?.look) { num('enemies.look.inertia', EN.look.inertia, { min: 0, max: 6, required: false }); for (const k of ['light', 'heavy', 'fade', 'shake']) num(`enemies.look.jolt.${k}`, EN.look.jolt?.[k], { min: 0, max: 60, required: false }); }
if (EN?.look) { nums('enemies.look', EN.look, { exposed: [1, 4] }); nums('enemies.look.surprise', EN.look.surprise, { damage: [1, 6], poise: [1, 6] }); senses('enemies.look.senses', EN.look.senses); }
if (EN?.look) figureLight('enemies.look', EN.look);
if (EN?.projectiles) for (const [k, q] of Object.entries(EN.projectiles)) { if (q.color) color(`enemies.projectiles.${k}.color`, q.color); if (q.tail) effect(`enemies.projectiles.${k}.tail`, q.tail); }
const NPC = load('design/game/npcs.json', false);
if (NPC) {
  const anchors = new Set((LOC?.locations || []).flatMap((L) => (L.anchors || []).filter((a) => a.kind === 'npc').map((a) => `${L.id}/${a.id}`)));
  if (NPC.default) body('npcs.default', NPC.default);
  figureLight('npcs.look', NPC.look);
  for (const [k, v] of Object.entries(NPC.cloth || {})) {
    const lim = { stiffness: [0, 200], damping: [0, 30], gravity: [0, 30], thigh: [0, 0.4], shin: [0, 0.4], spread: [0.01, 0.5], stretch: [1, 3], wind: [0, 10] }[k];
    if (!lim) err(`npcs.cloth.${k}`, 'campo desconhecido'); else num(`npcs.cloth.${k}`, v, { min: lim[0], max: lim[1] });
  }
  for (const [k, r] of Object.entries(NPC.roles || {})) {
    if (r.react && !['flee', 'hide', 'help', 'watch'].includes(r.react)) err(`npcs.roles.${k}.react`, 'use flee, hide, help ou watch');
    for (const f of ['notice', 'fight', 'tooClose', 'leash', 'calm', 'greetEvery', 'walk', 'run', 'slow']) num(`npcs.roles.${k}.${f}`, r[f], { min: 0, max: 200, required: false });
    if (r.pause) vec(`npcs.roles.${k}.pause`, r.pause, 2, true);
    for (const f of r.strike ? ['every', 'time', 'hit', 'range', 'damage', 'poise'] : []) num(`npcs.roles.${k}.strike.${f}`, r.strike[f], { min: 0, max: 100 });
  }
  for (const [id, d] of Object.entries(NPC.npcs || {})) {
    if (!anchors.has(id)) err(`npcs.${id}`, 'não há âncora npc com esse "<local>/<id>"');
    body(`npcs.${id}`, d);
    const p = `npcs.${id}`;
    for (const r of ['idle', 'walk', 'talk', 'gesture', 'flee', 'greet']) if (!d.animations?.[r]) warn(`${p}.animations.${r}`, 'papel ausente');
    if (d.role && !NPC.roles?.[d.role]) err(`${p}.role`, `"${d.role}" não existe em roles`);
    (d.route || []).forEach((q, i) => vec(`${p}.route[${i}]`, q, 2));
    num(`${p}.voz`, d.voz, { min: 0.4, max: 1.8, required: false });
    for (const r of ['walk', 'flee']) num(`${p}.gait.${r}`, d.gait?.[r], { min: 0.1, max: 8, required: false });
    if (d.effect) event(`${p}.effect`, d.effect);
  }
}
for (const [k, v] of Object.entries(hud?.game || {})) {
  if (k === 'mikiIcon') file('hud.game.mikiIcon', v);
  else color(`hud.game.${k}`, v);
}

// ---------- weapon (SCHEMA §25) ----------
const WP = load('design/character/weapon.json', false);
if (WP) {
  file('weapon.model', WP.model);
  for (const k of ['grip', 'leftGrip', 'mouth', 'bladeBase', 'tip', 'sayaHold']) num(`weapon.points.${k}`, WP.points?.[k], { min: -3, max: 3 });
  num('weapon.points.tipSheathed', WP.points?.tipSheathed, { min: -3, max: 3, required: false }); // SCHEMA §33
  for (const k of ['position', 'direction', 'up']) vec(`weapon.sheath.${k}`, WP.sheath?.[k], 3, true);
  num('weapon.sheatheAfter', WP.sheatheAfter, { min: 1, max: 120 });
  num('weapon.comboReset', WP.comboReset, { min: 0, max: 5 });
  for (const k of ['color', 'coreColor']) color(`weapon.trail.${k}`, WP.trail?.[k]);
  for (const k of ['guard', 'carry', 'recover']) if (WP[k] !== undefined) err(`weapon.${k}`, 'removido: use `stance` (SCHEMA §46)');
  /** One [from, to] window or a list of them, inside the move. */
  const windows = (p, w, open) => { if (w === undefined) return; for (const x of typeof w?.[0] === 'number' ? [w] : w || []) { if (!isVec(x, 2) || x[0] >= x[1]) err(p, 'esperado [início, fim] ou lista de janelas'); else if (!open && x[1] > 4) err(p, 'fora do golpe'); } };
  const MOVES = /^(iai|draw|slash\d+|charge|charged|air|dashcut|block|deflect|sheathe|azul|danca|solar|arremate|golpeada|golpeadaTras|guardaQuebrada)$/;
  for (const name of ['draw', 'slash1', 'sheathe']) if (!WP.moves?.[name]) err(`weapon.moves.${name}`, 'movimento obrigatório');
  let clips = false;
  const sources = load('design/character/hero.json', false)?.animations?.sources || [];
  for (const [name, m] of Object.entries(WP.moves || {})) {
    const p = `weapon.moves.${name}`;
    if (!MOVES.test(name)) err(p, 'movimento desconhecido (SCHEMA §26)');
    num(`${p}.duration`, m.duration, { min: 0.1, max: 4 });
    for (const h of [m.hit].flat()) if (h !== undefined) num(`${p}.hit`, h, { min: 0, max: m.duration });
    if (/^(slash|iai|charged|air|dashcut|azul|danca|solar|arremate)/.test(name) && m.hit === undefined) err(`${p}.hit`, 'golpe sem momento de impacto');
    num(`${p}.attach`, m.attach, { min: 0, max: m.duration, required: false });
    windows(`${p}.twoHanded`, m.twoHanded, true); windows(`${p}.trail`, m.trail);
    vec(`${p}.extend`, m.extend, 2);
    for (const k of ['keys', 'twirl']) if (m[k]) err(`${p}.${k}`, 'removido (SCHEMA §46): use `clip`');
    if (m.extend && m.extend[0] === m.extend[1]) err(`${p}.extend`, 'os dois tempos devem ser diferentes');
    if (!m.clip) { err(`${p}.clip`, 'obrigatório'); continue; }
    clips = true;
    num(`${p}.clip.source`, m.clip.source, { min: 0, max: sources.length - 1 });
    if (typeof m.clip.clip !== 'string') err(`${p}.clip.clip`, 'nome do clipe (string)');
  }
  if (WP.stance) {
    num('weapon.stance.source', WP.stance.source, { min: 0, max: sources.length - 1 }); num('weapon.stance.phase', WP.stance.phase, { min: 0, max: 1, required: false });
    if (typeof WP.stance.guard !== 'string') err('weapon.stance.guard', 'nome do clipe (string)');
    if (WP.stance.carry !== undefined && typeof WP.stance.carry !== 'string') err('weapon.stance.carry', 'nome do clipe (string)');
  }
  if (clips) for (const k of ['offset', 'blade', 'edge']) vec(`weapon.hold.${k}`, WP.hold?.[k], 3, true);
  num('weapon.chargeTime', WP.chargeTime, { min: 0.2, max: 2, required: false });
  num('weapon.deflectWindow', WP.deflectWindow, { min: 0.08, max: 0.5, required: false });
  // SCHEMA §32
  const n = (p, v, min, max) => num(p, v, { min, max, required: false });
  n('weapon.hitStop', WP.hitStop, 0, 0.2);
  for (const [name, m] of Object.entries(WP.moves || {})) {
    const p = `weapon.moves.${name}`;
    for (const f of [m.hitStop].flat()) n(`${p}.hitStop`, f, 0, 0.2); for (const f of [m.shake].flat()) n(`${p}.shake`, f, 0, 1); n(`${p}.fire`, m.fire, 0, 3); for (const f of [m.knock].flat()) n(`${p}.knock`, f, 0, 30); for (const f of [m.burstAt].flat()) n(`${p}.burstAt`, f, 0, 4);
    // SCHEMA §35: one value, or one per hit
    for (const b of [m.burst].flat()) if (b) event(`${p}.burst`, b);
    for (const b of [m.swing].flat()) if (b) event(`${p}.swing`, b);
    for (const b of [m.box].flat()) if (b) shape(`${p}.box`, b);
    for (const e of m.cast?.effects || []) effect(`${p}.cast.effects`, e);
    if (m.wave) { effect(`${p}.wave.effect`, m.wave.effect); num(`${p}.wave.distance`, m.wave.distance, { min: 1, max: 20 }); num(`${p}.wave.speed`, m.wave.speed, { min: 4, max: 40 }); }
    if (m.plunge) { effect(`${p}.plunge.effect`, m.plunge.effect); event(`${p}.plunge.burst`, m.plunge.burst); shape(`${p}.plunge.box`, m.plunge.box || {}); num(`${p}.plunge.speed`, m.plunge.speed, { min: 5, max: 40 }); num(`${p}.plunge.lead`, m.plunge.lead, { min: 0, max: 0.4, required: false }); }
    if (m.palette && !WP.fire?.palettes?.[m.palette]) err(`${p}.palette`, `"${m.palette}" não existe em weapon.fire.palettes`);
    if (m.lunge) {
      n(`${p}.lunge.distance`, m.lunge.distance, /^(golpeada|guardaQuebrada)/.test(name) ? -2 : 0, 7); n(`${p}.lunge.duration`, m.lunge.duration, 0.03, 1);
      if (m.lunge.distance === undefined && m.lunge.speed === undefined) err(`${p}.lunge`, 'use distance (com duration) ou speed');
    }
  }
  for (const hand of ['right', 'left', 'relaxed']) for (const [f, segs] of Object.entries(WP.grip?.[hand] || {})) {
    const ok = { Thumb: ['Metacarpal', 'Proximal', 'Distal'] }[f] || (['Index', 'Middle', 'Ring', 'Little'].includes(f) ? ['Proximal', 'Intermediate', 'Distal'] : []);
    for (const [seg, a] of Object.entries(segs)) {
      if (!ok.includes(seg)) err(`weapon.grip.${hand}.${f}.${seg}`, 'osso de dedo desconhecido');
      vec(`weapon.grip.${hand}.${f}.${seg}`, a, 3, true);
    }
  }
  vec('weapon.grip.palm', WP.grip?.palm, 2); n('weapon.grip.tilt', WP.grip?.tilt, -45, 45); n('weapon.grip.free', WP.grip?.free, 0, 1);
  const F = WP.fire;
  if (F) {
    n('weapon.fire.drift', F.drift, 0, 1); vec('weapon.fire.stretch', F.stretch, 2);
    if (F.colors?.length !== 4) err('weapon.fire.colors', '4 cores: núcleo, meio, fora, borda');
    (F.colors || []).forEach((c, i) => color(`weapon.fire.colors[${i}]`, c));
    for (const [k, a, b] of [['glow', 0, 6], ['height', 0, 1.5], ['under', 0, 1], ['scale', 1, 40], ['speed', 0, 10], ['lag', 0, 0.5], ['rise', 0, 5], ['opacity', 0, 1], ['ignite', 0.01, 3], ['extinguish', 0.01, 3], ['idle', 0, 1], ['attack', 0, 1], ['charge', 0, 1]]) n(`weapon.fire.${k}`, F[k], a, b);
    for (const [k, a, b] of [['life', 0.05, 1], ['reach', 0, 2], ['inner', 0, 0.9], ['core', 0.01, 0.5], ['scale', 0.5, 40], ['opacity', 0, 1], ['expand', 0, 4], ['heat', -0.5, 0.5], ['taper', 0.01, 3], ['rise', 0, 5]]) n(`weapon.fire.arc.${k}`, F.arc?.[k], a, b);
    if (F.light) { color('weapon.fire.light.color', F.light.color); n('weapon.fire.light.intensity', F.light.intensity, 0, 50); n('weapon.fire.light.distance', F.light.distance, 0.5, 20); }
    if (F.emissive) { color('weapon.fire.emissive.color', F.emissive.color); n('weapon.fire.emissive.strength', F.emissive.strength, 0, 6); if (!F.emissive.materials?.length) err('weapon.fire.emissive.materials', 'lista de nomes de materiais do .glb'); }
  }
}

// ---------- glider, cliffs, boats, music (SCHEMA §27-31) ----------
const GL = load('design/character/glider.json', false);
if (GL) {
  file('glider.model', GL.model);
  vec('glider.position', GL.position); vec('glider.rotation', GL.rotation);
  num('glider.scale', GL.scale, { min: 0.01, max: 100, required: false });
  num('glider.openTime', GL.openTime, { min: 0.05, max: 2, required: false });
  num('glider.closeTime', GL.closeTime, { min: 0.05, max: 2, required: false });
  num('glider.flutter', GL.flutter, { min: 0, max: 0.3, required: false });
  const U = GL.unfold;
  if (U) {
    const time = (p, v) => { if (!isVec(v, 2) || v[0] < 0 || v[1] > 1 || v[0] >= v[1]) err(p, 'esperado [início, fim] entre 0 e 1'); };
    if (!Array.isArray(U.wings) || !U.wings.length) err('glider.unfold.wings', 'lista de dobras obrigatória');
    for (const k of ['wings', 'spine']) (U[k] || []).forEach((h, i, a) => {
      const p = `glider.unfold.${k}[${i}]`;
      num(`${p}.at`, h.at, k === 'wings' ? { min: 0, max: 20 } : { min: -20, max: 20 });
      num(`${p}.angle`, h.angle, { min: -180, max: 180 });
      time(`${p}.time`, h.time);
      if (k === 'wings' && i && h.at <= a[i - 1].at) err(`${p}.at`, 'as dobras vão da espinha para a ponta');
    });
    if (U.bar) { num('glider.unfold.bar.closed', U.bar.closed, { min: 0.05, max: 1 }); time('glider.unfold.bar.time', U.bar.time); }
    if (U.stow) { vec('glider.unfold.stow.position', U.stow.position, 3, true); vec('glider.unfold.stow.rotation', U.stow.rotation, 3, true); time('glider.unfold.stow.time', U.stow.time); num('glider.unfold.stow.arc', U.stow.arc, { min: 0, max: 2, required: false }); }
    if (U.grip !== undefined && !(isVec(U.grip, 2) && U.grip[0] < U.grip[1])) err('glider.unfold.grip', 'esperado [y que não dobra, y que dobra]');
    num('glider.unfold.gripWidth', U.gripWidth, { min: 0.1, max: 5, required: false });
    num('glider.unfold.height', U.height, { min: -5, max: 5, required: false });
    num('glider.unfold.overshoot', U.overshoot, { min: 0, max: 0.5, required: false });
  }
}
function farLook(at, F) {
  if (F === undefined) return;
  const steps = [F].flat();
  if (steps.length > 3) err(at, 'no máximo 3 cópias leves');
  steps.forEach((s, i) => {
    const p = Array.isArray(F) ? `${at}[${i}]` : at;
    num(`${p}.distance`, s?.distance, { min: 5, max: 500, required: steps.length > 1 }); num(`${p}.ratio`, s?.ratio, { min: 0.03, max: 1, required: steps.length > 1 });
    if (i && !(s?.distance > steps[i - 1]?.distance)) err(`${p}.distance`, 'cada cópia começa mais longe que a anterior');
    if (i && !(s?.ratio < steps[i - 1]?.ratio)) err(`${p}.ratio`, 'cada cópia é mais leve que a anterior');
  });
}
const CL = load('design/world/cliffs.json', false);
if (CL) {
  file('cliffs.model', CL.model);
  num('cliffs.minSlope', CL.minSlope, { min: 0.1, max: 1, required: false });
  num('cliffs.spacing', CL.spacing, { min: 2, max: 40, required: false });
  range('cliffs.scale', CL.scale, false);
  num('cliffs.crest', CL.crest, { min: -10, max: 10, required: false });
  num('cliffs.yawJitter', CL.yawJitter, { min: 0, max: 90, required: false });
  num('cliffs.embed', CL.embed, { min: 0, max: 10, required: false });
  num('cliffs.maxInstances', CL.maxInstances, { min: 1, max: 2500, required: false });
  farLook('cliffs.far', CL.far);
  if (CL.wall) {
    if ((CL.wall.tones || []).length !== 2) err('cliffs.wall.tones', 'precisa de 2 cores'); (CL.wall.tones || []).forEach((c, i) => color(`cliffs.wall.tones[${i}]`, c));
    nums('cliffs.wall', CL.wall, { beds: [0, 1], bedHeight: [0.3, 40], stain: [0, 1], moss: [0, 1], calm: [0, 1] }); if (CL.wall.fade) range('cliffs.wall.fade', CL.wall.fade);
  }
}
const BO = load('design/world/boats.json', false);
if (BO) {
  file('boats.model', BO.model);
  for (const [k, lim] of Object.entries({ length: [1, 20], width: [0.5, 8], speed: [1, 30], acceleration: [0.5, 20], turnSpeed: [0.2, 6] })) num(`boats.${k}`, BO[k], { min: lim[0], max: lim[1], required: false });
  vec('boats.seat', BO.seat);
  const anchors = new Set((load('design/world/locations.json', false)?.locations || []).flatMap((L) => (L.anchors || []).filter((x) => x.kind === 'npc').map((x) => `${L.id}/${x.id}`)));
  if (!anchors.has(BO.licenseNpc)) err('boats.licenseNpc', 'precisa ser uma âncora npc "<local>/<id>"');
  if (!BO.boats?.length) err('boats.boats', 'pelo menos um barco');
  (BO.boats || []).forEach((x, i) => { vec(`boats.boats[${i}].position`, x.position, 2, true); num(`boats.boats[${i}].rotation`, x.rotation, { required: false }); });
}
const MU = load('design/sfx/sounds.json', false)?.music;
num('sounds.music.talk', MU?.talk, { min: 0, max: 1, required: false }); num('sounds.music.crossfade', MU?.crossfade, { min: 0, max: 20, required: false });
if (MU) for (const k of ['explore', 'combat', 'boss', 'titulo']) {
  if (!MU[k]) { if (k === 'explore') err('sounds.music.explore', 'obrigatório quando há música'); continue; }
  file(`sounds.music.${k}.file`, MU[k].file);
  num(`sounds.music.${k}.volume`, MU[k].volume, { min: 0, max: 1, required: false });
}

validateHistoria({ load, err, num, color, file, vec, boneNames });

// ---------- assets folder size ----------
function dirSize(d) { let n = 0; if (!existsSync(d)) return 0; for (const e of readdirSync(d, { withFileTypes: true })) n += e.isDirectory() ? dirSize(resolve(d, e.name)) : statSync(resolve(d, e.name)).size; return n; }
const assetMB = dirSize(resolve(root, 'design/assets')) / 1048576;
if (assetMB > 300) err('design/assets', `${assetMB.toFixed(0)} MB > orçamento 300 MB`);

if (usesAssets && !existsSync(resolve(root, 'design/assets/CREDITS.md'))) err('design/assets/CREDITS.md', 'obrigatório quando há assets externos');

for (const w of warnings) console.log(`AVISO  ${w}`);
for (const e of errors) console.log(`ERRO   ${e}`);
if (errors.length) { console.log(`\n${errors.length} erro(s), ${warnings.length} aviso(s).`); process.exit(1); }
console.log(`Design OK (${warnings.length} aviso(s)).`);
