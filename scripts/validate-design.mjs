// Validates design/**/*.json against design/SCHEMA.md. Exit code 1 on errors.
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENEMIES } from '../src/game/catalog.js';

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
    const A = hero.animations || {};
    (A.sources || []).forEach((src, i) => {
      file(`hero.animations.sources[${i}].file`, src.file);
      for (const k of ['posed', 'rootXZ']) if (src[k] !== undefined && typeof src[k] !== 'boolean') err(`hero.animations.sources[${i}].${k}`, 'true ou false');
      if (src.rig && !['vrm', 'mixamo', 'custom'].includes(src.rig)) err(`hero.animations.sources[${i}].rig`, `inválido "${src.rig}"`);
    });
    const clips = A.clips || {};
    for (const role of ['idle', 'run']) if (!clips[role]) err(`hero.animations.clips.${role}`, 'obrigatório com model');
    for (const [role, c] of Object.entries(clips)) {
      const list = Array.isArray(c) ? c : [c];
      list.forEach((cl) => { if (!(A.sources || [])[cl.source ?? 0]) err(`hero.animations.clips.${role}`, `source ${cl.source} não existe`); if (!cl.clip) err(`hero.animations.clips.${role}.clip`, 'nome do clipe obrigatório');
        if (cl.push) { num(`hero.animations.clips.${role}.push.distance`, cl.push.distance, { min: 0, max: 6 }); num(`hero.animations.clips.${role}.push.duration`, cl.push.duration, { min: 0.05, max: 2 }); } // SCHEMA §37
        if (cl.hold !== undefined && typeof cl.hold !== 'boolean') err(`hero.animations.clips.${role}.hold`, 'true ou false');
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
  if (pf.model) { file(`${p}.model`, pf.model); if (pf.collider) num(`${p}.collider.radius`, pf.collider.radius, { min: 0 }); continue; }
  if (!Array.isArray(pf.parts) || !pf.parts.length) { err(`${p}.parts`, 'prefab sem partes nem model'); continue; }
  const count = pf.parts.reduce((n, q) => n + (q.mirror ? 2 : 1), 0);
  if (count > 25) err(`${p}.parts`, `${count} partes > orçamento 25`);
  pf.parts.forEach((pt, i) => part(`${p}.parts[${i}]`, pt, materials, { character: false }));
  if (pf.collider) { num(`${p}.collider.radius`, pf.collider.radius, { min: 0 }); }
}

// ---------- map ----------
const map = load('design/world/map.json');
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
  const g = map.grass;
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
  num('feel.animation.headLook', feel.animation?.headLook, { min: 0, max: 1, required: false });
  num('feel.animation.headLookMax', feel.animation?.headLookMax, { min: 0, max: 90, required: false });
  num('feel.animation.leanDash', feel.animation?.leanDash, { min: -45, max: 45, required: false });
  num('feel.animation.breathe', feel.animation?.breathe, { min: 0, max: 6, required: false });
  num('feel.animation.sway', feel.animation?.sway, { min: 0, max: 6, required: false });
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
    num(`${p}.maxParticles`, v.maxParticles, { min: 1, max: 200, required: false });
  }
  for (const [k, a] of Object.entries(vfx.afterimages || {})) {
    const p = `vfx.afterimages.${k}`;
    if (!['dash', 'sprint'].includes(k)) warn(p, 'a engine só usa dash e sprint');
    num(`${p}.count`, a.count, { min: 1, max: 8 }); num(`${p}.interval`, a.interval, { min: 0.01, max: 0.5 }); num(`${p}.life`, a.life, { min: 0.05, max: 2 });
    color(`${p}.color`, a.color); num(`${p}.opacity`, a.opacity, { min: 0, max: 1, required: false });
    if (a.blending && !['additive', 'normal'].includes(a.blending)) err(`${p}.blending`, `inválido "${a.blending}"`);
  }
  for (const [ev, ref] of Object.entries(vfx.events || {})) {
    const refs = Array.isArray(ref) ? ref : [ref];
    refs.forEach((r) => { if (r !== null && !pres[r]) err(`vfx.events.${ev}`, `preset "${r}" não existe`); });
  }
}

if (vfx?.spirit) { // SCHEMA §36
  const S = vfx.spirit;
  if (!Array.isArray(S.colors) || S.colors.length !== 5) err('vfx.spirit.colors', 'precisa de 5 cores');
  else S.colors.forEach((c, i) => color(`vfx.spirit.colors[${i}]`, c));
  num('vfx.spirit.opacity', S.opacity, { min: 0, max: 1, required: false });
  num('vfx.spirit.coreOpacity', S.coreOpacity, { min: 0, max: 1, required: false });
  num('vfx.spirit.maxFlames', S.maxFlames, { min: 8, max: 60, required: false });
  color('vfx.spirit.light.color', S.light?.color, false);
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
    let gain = 0;
    s.layers.forEach((l, i) => {
      if (!SRC.includes(l.source)) err(`${p}.layers[${i}].source`, `inválido "${l.source}"`);
      const dur = (l.delay || 0) + (l.attack || 0) + (l.hold || 0) + (l.decay || 0) + (l.release || 0);
      if (dur > 2) err(`${p}.layers[${i}]`, `duração ${dur.toFixed(2)}s > 2s`);
      gain += l.gain ?? 1;
    });
    if (gain * (s.volume ?? 1) > 1.001) warn(p, `ganho somado ${(gain * (s.volume ?? 1)).toFixed(2)} > 1 (risco de clipping)`);
  }
  for (const [ev, ref] of Object.entries(sfx.events || {})) if (ref !== null && !snd[ref]) err(`sfx.events.${ev}`, `som "${ref}" não existe`);
  for (const k of ['wind', 'water']) file(`sfx.ambience.${k}.file`, sfx.ambience?.[k]?.file, false);
  const b = sfx.ambience?.birds;
  if (b?.sound && !snd[b.sound]) err('sfx.ambience.birds.sound', `som "${b.sound}" não existe`);
}

// ---------- hud ----------
const hud = load('design/ui/hud.json');
if (hud) {
  color('hud.textColor', hud.textColor); color('hud.stamina.color', hud.stamina?.color);
  for (const sec of ['keycap', 'prompt', 'toast', 'minimap', 'map', 'menu']) {
    for (const [k, v] of Object.entries(hud[sec] || {})) if (typeof v === 'string' && v.startsWith('#')) color(`hud.${sec}.${k}`, v);
  }
  if (hud.map) {
    num('hud.map.fogOpacity', hud.map.fogOpacity, { min: 0, max: 1, required: false });
    num('hud.map.contour', hud.map.contour, { min: 0, max: 50, required: false });
  }
  if (hud.map?.fitWorld !== undefined && typeof hud.map.fitWorld !== 'boolean') err('design/ui/hud.json', 'map.fitWorld deve ser true/false');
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
// budget: triangles of the model; vrm: .vrm allowed (NPCs, SCHEMA §35)
function body(p, d, { budget = 25000, vrm = false } = {}) {
  file(`${p}.model`, d.model, false);
  if (d.model && existsSync(resolve(root, 'design', d.model))) {
    if (!(vrm ? /\.(glb|gltf|vrm)$/i : /\.(glb|gltf)$/i).test(d.model)) err(`${p}.model`, vrm ? 'use .glb, .gltf ou .vrm' : 'use .glb ou .gltf');
    const tr = triangles(d.model);
    if (tr > budget) err(`${p}.model`, `${tr} triângulos > ${budget / 1000}k`);
    const mb = statSync(resolve(root, 'design', d.model)).size / 1048576;
    if (vrm && mb > 8) warn(`${p}.model`, `${mb.toFixed(1)} MB (> 8 MB por NPC)`);
  }
  num(`${p}.scale`, d.scale, { min: 0.01, max: 100, required: false });
  num(`${p}.rotation`, d.rotation, { min: -360, max: 360, required: false });
  num(`${p}.height`, d.height, { min: 0.3, max: 8, required: false });
  num(`${p}.radius`, d.radius, { min: 0.2, max: 4, required: false });
  for (const [k, v] of Object.entries(d.animations || {})) {
    if (k === 'idleVariants') { if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) err(`${p}.animations.${k}`, 'lista de nomes de clipes'); }
    else if (typeof v !== 'string') err(`${p}.animations.${k}`, 'nome do clipe (string)');
  }
}
const EN = load('design/game/enemies.json', false);
for (const [id, d] of Object.entries(EN?.enemies || {})) {
  if (!ENEMIES[id]) err(`enemies.${id}`, `inimigo desconhecido; válidos: ${Object.keys(ENEMIES).join(', ')}`);
  body(`enemies.${id}`, d, { budget: ENEMIES[id]?.boss ? 40000 : 25000 });
  const S = d.shot; // SCHEMA §35
  if (S) {
    if (S.color !== undefined) color(`enemies.${id}.shot.color`, S.color);
    num(`enemies.${id}.shot.size`, S.size, { min: 0.02, max: 3, required: false });
    num(`enemies.${id}.shot.glow`, S.glow, { min: 0, max: 8, required: false });
    num(`enemies.${id}.shot.spin`, S.spin, { min: -60, max: 60, required: false });
    file(`enemies.${id}.shot.model`, S.model, false);
    if (S.trail !== undefined && !vfx?.events?.[S.trail]) err(`enemies.${id}.shot.trail`, `evento "${S.trail}" não existe em presets.json`);
  }
}
const NPC = load('design/game/npcs.json', false);
if (NPC) {
  const anchors = new Set((LOC?.locations || []).flatMap((L) => (L.anchors || []).filter((a) => a.kind === 'npc').map((a) => `${L.id}/${a.id}`)));
  file('npcs.library', NPC.library, false);
  if (NPC.default) body('npcs.default', NPC.default, { budget: 40000, vrm: true });
  for (const [id, d] of Object.entries(NPC.npcs || {})) {
    if (!anchors.has(id)) err(`npcs.${id}`, 'não há âncora npc com esse "<local>/<id>"');
    body(`npcs.${id}`, d, { budget: 40000, vrm: true });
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
  const key = (p, k) => {
    if (k.slide !== undefined) return num(`${p}.slide`, k.slide, { min: 0, max: 1 });
    for (const f of ['grip', 'blade', 'edge']) vec(`${p}.${f}`, k[f], 3, true);
    if (k.left !== undefined && !['saya', 'hilt'].includes(k.left)) err(`${p}.left`, 'use "saya" ou "hilt"');
  };
  key('weapon.guard', WP.guard || {});
  key('weapon.carry', WP.carry || {});
  const MOVES = /^(iai|draw|slash\d+|charge|charged|air|dashcut|block|deflect|sheathe|tackle|guard|flourish|spin|counter|special)$/;
  for (const name of ['draw', 'slash1', 'sheathe']) if (!WP.moves?.[name]) err(`weapon.moves.${name}`, 'movimento obrigatório');
  let clips = false;
  const sources = load('design/character/hero.json', false)?.animations?.sources || [];
  for (const [name, m] of Object.entries(WP.moves || {})) {
    const p = `weapon.moves.${name}`;
    if (!MOVES.test(name)) err(p, 'movimento desconhecido (SCHEMA §26)');
    num(`${p}.duration`, m.duration, { min: 0.1, max: 4 });
    for (const h of [m.hit].flat()) if (h !== undefined) num(`${p}.hit`, h, { min: 0, max: m.duration });
    if (/^(slash|iai|charged|air|dashcut|tackle|spin|counter|special)/.test(name) && m.hit === undefined) err(`${p}.hit`, 'golpe sem momento de impacto');
    num(`${p}.attach`, m.attach, { min: 0, max: m.duration, required: false });
    for (const w of Array.isArray(m.twoHanded?.[0]) ? m.twoHanded : [m.twoHanded]) vec(`${p}.twoHanded`, w, 2);
    vec(`${p}.extend`, m.extend, 2);
    if (m.twirl) { // SCHEMA §34
      vec(`${p}.twirl.t`, m.twirl.t, 2, true);
      num(`${p}.twirl.turns`, m.twirl.turns, { min: -6, max: 6, required: false }); num(`${p}.twirl.lift`, m.twirl.lift, { min: -0.2, max: 0.2, required: false });
    }
    if (m.extend && m.extend[0] === m.extend[1]) err(`${p}.extend`, 'os dois tempos devem ser diferentes');
    if (m.clip) {
      clips = true;
      num(`${p}.clip.source`, m.clip.source, { min: 0, max: sources.length - 1 });
      if (typeof m.clip.clip !== 'string') err(`${p}.clip.clip`, 'nome do clipe (string)');
      if (!m.keys) continue;
    }
    if (!(m.keys?.length >= 2)) { err(`${p}.keys`, 'pelo menos 2 quadros-chave ou um clip'); continue; }
    let prev = -1;
    m.keys.forEach((k, i) => { if (!(k.t > prev)) err(`${p}.keys[${i}].t`, 'deve crescer'); prev = k.t; key(`${p}.keys[${i}]`, k); });
    if (m.keys[0].t !== 0 || prev !== m.duration) err(`${p}.keys`, 'primeiro t = 0 e último t = duration');
  }
  if (clips) for (const k of ['offset', 'blade', 'edge']) vec(`weapon.hold.${k}`, WP.hold?.[k], 3, true);
  num('weapon.chargeTime', WP.chargeTime, { min: 0.2, max: 2, required: false });
  num('weapon.deflectWindow', WP.deflectWindow, { min: 0.08, max: 0.5, required: false });
  // SCHEMA §32
  const n = (p, v, min, max) => num(p, v, { min, max, required: false });
  n('weapon.recover', WP.recover, 0.05, 1); n('weapon.flourishAfter', WP.flourishAfter, 0.5, 60); n('weapon.hitStop', WP.hitStop, 0, 0.2);
  for (const [name, m] of Object.entries(WP.moves || {})) {
    const p = `weapon.moves.${name}`;
    n(`${p}.hitStop`, m.hitStop, 0, 0.2); n(`${p}.shake`, m.shake, 0, 1); n(`${p}.fire`, m.fire, 0, 3); n(`${p}.knock`, m.knock, 0, 30); n(`${p}.burstAt`, m.burstAt, 0, 4);
    if (m.burst !== undefined && !vfx?.events?.[m.burst]) err(`${p}.burst`, `evento "${m.burst}" não existe em presets.json`);
    for (const L of [m.lunge].flat()) if (L) {
      n(`${p}.lunge.t`, L.t, 0, m.duration); n(`${p}.lunge.distance`, L.distance, 0, 6); n(`${p}.lunge.duration`, L.duration, 0.03, 1);
      if (L.distance === undefined && L.speed === undefined) err(`${p}.lunge`, 'use distance (com duration) ou speed');
    }
    // SCHEMA §37
    if (m.loop !== undefined && typeof m.loop !== 'boolean') err(`${p}.loop`, 'true ou false');
    if (m.brace) {
      for (const w of Array.isArray(m.brace.t?.[0]) ? m.brace.t : [m.brace.t]) vec(`${p}.brace.t`, w, 2, true);
      for (const k of ['lean', 'bend', 'thumb']) n(`${p}.brace.${k}`, m.brace[k], -45, 60);
      n(`${p}.brace.x`, m.brace.x, 0, 2); n(`${p}.brace.reach`, m.brace.reach, 0, 0.2); n(`${p}.brace.gap`, m.brace.gap, 0, 0.1); n(`${p}.brace.fingers`, m.brace.fingers, -90, 90);
      if (m.brace.side !== undefined && ![1, -1].includes(m.brace.side)) err(`${p}.brace.side`, '1 ou -1');
    }
    (m.camera || []).forEach((c, i, a) => {
      const q = `${p}.camera[${i}]`;
      if (!isNum(c.t) || (i && c.t <= a[i - 1].t)) err(`${q}.t`, 'tempos crescentes (s)');
      n(`${q}.dist`, c.dist, -2.5, 4); n(`${q}.yaw`, c.yaw, -60, 60); n(`${q}.pitch`, c.pitch, -45, 45); n(`${q}.height`, c.height, -1, 2); n(`${q}.fov`, c.fov, -25, 25); n(`${q}.roll`, c.roll, -15, 15);
    });
  }
  for (const hand of ['right', 'left', 'relaxed']) for (const [f, segs] of Object.entries(WP.grip?.[hand] || {})) {
    const ok = { Thumb: ['Metacarpal', 'Proximal', 'Distal'] }[f] || (['Index', 'Middle', 'Ring', 'Little'].includes(f) ? ['Proximal', 'Intermediate', 'Distal'] : []);
    for (const [seg, a] of Object.entries(segs)) {
      if (!ok.includes(seg)) err(`weapon.grip.${hand}.${f}.${seg}`, 'osso de dedo desconhecido');
      vec(`weapon.grip.${hand}.${f}.${seg}`, a, 3, true);
    }
  }
  vec('weapon.grip.palm', WP.grip?.palm, 2); n('weapon.grip.tilt', WP.grip?.tilt, -45, 45); n('weapon.grip.free', WP.grip?.free, 0, 1);
  // SCHEMA §35: greatsword
  for (const k of ['blade', 'sheath']) if (WP.nodes?.[k] !== undefined && typeof WP.nodes[k] !== 'string') err(`weapon.nodes.${k}`, 'nome do nó (string)');
  if (WP.sheath?.bone !== undefined && !['hips', 'spine', 'chest', 'upperChest'].includes(WP.sheath.bone)) err('weapon.sheath.bone', 'hips, spine, chest ou upperChest');
  n('weapon.carrySpeed', WP.carrySpeed, 0.4, 1);
  for (const [name, m] of Object.entries(WP.moves || {})) {
    const p = `weapon.moves.${name}`;
    n(`${p}.range`, m.range, 0.5, 12); n(`${p}.arc`, m.arc, 10, 360);
    if (m.armor !== undefined && !(isVec(m.armor, 2) && m.armor[0] <= m.armor[1])) err(`${p}.armor`, 'esperado [início, fim] em s');
    if (m.slam !== undefined) { if (name !== 'air') err(`${p}.slam`, 'só em "air"'); n(`${p}.slam.fall`, m.slam.fall, 2, 60); }
  }
  const LV = WP.moves?.charge?.levels;
  if (LV !== undefined && !(Array.isArray(LV) && LV.length >= 1 && LV.length <= 3 && LV.every((x, i) => isNum(x) && x > 0 && x <= 6 && (!i || x > LV[i - 1])))) err('weapon.moves.charge.levels', '1 a 3 tempos crescentes (s), até 6');
  const F = WP.fire;
  if (F) {
    n('weapon.fire.drift', F.drift, 0, 1); vec('weapon.fire.stretch', F.stretch, 2);
    if (F.colors?.length !== 4) err('weapon.fire.colors', '4 cores: núcleo, meio, fora, borda');
    (F.colors || []).forEach((c, i) => color(`weapon.fire.colors[${i}]`, c));
    for (const [k, a, b] of [['glow', 0, 6], ['height', 0, 1.5], ['under', 0, 1], ['scale', 1, 40], ['speed', 0, 10], ['lag', 0, 0.5], ['rise', 0, 5], ['opacity', 0, 1], ['ignite', 0.01, 3], ['extinguish', 0.01, 3], ['idle', 0, 1], ['attack', 0, 1], ['charge', 0, 1]]) n(`weapon.fire.${k}`, F[k], a, b);
    for (const [k, a, b] of [['life', 0.05, 1], ['reach', 0, 2], ['inner', 0, 0.9], ['core', 0.01, 0.5], ['scale', 0.5, 40], ['opacity', 0, 1], ['expand', 0, 4], ['heat', -0.5, 0.5], ['taper', 0.01, 3], ['rise', 0, 5]]) n(`weapon.fire.arc.${k}`, F.arc?.[k], a, b);
    if (F.light) { color('weapon.fire.light.color', F.light.color); n('weapon.fire.light.intensity', F.light.intensity, 0, 50); n('weapon.fire.light.distance', F.light.distance, 0.5, 20); }
    for (const [k, a, b] of [['width', 0, 0.1], ['power', 0.2, 8], ['opacity', 0, 1], ['speed', 0, 10]]) if (F.aura?.[k] !== undefined) n(`weapon.fire.aura.${k}`, F.aura[k], a, b);
    for (const [k, a, b] of [['radius', 0.5, 20], ['duration', 0.05, 2], ['strength', 0, 0.2]]) if (WP.shockwave?.[k] !== undefined) n(`weapon.shockwave.${k}`, WP.shockwave[k], a, b);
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
if (MU) for (const k of ['explore', 'combat', 'boss']) {
  if (!MU[k]) { if (k === 'explore') err('sounds.music.explore', 'obrigatório quando há música'); continue; }
  file(`sounds.music.${k}.file`, MU[k].file);
  num(`sounds.music.${k}.volume`, MU[k].volume, { min: 0, max: 1, required: false });
}

// ---------- assets folder size ----------
function dirSize(d) { let n = 0; if (!existsSync(d)) return 0; for (const e of readdirSync(d, { withFileTypes: true })) n += e.isDirectory() ? dirSize(resolve(d, e.name)) : statSync(resolve(d, e.name)).size; return n; }
const assetMB = dirSize(resolve(root, 'design/assets')) / 1048576;
if (assetMB > 400) err('design/assets', `${assetMB.toFixed(0)} MB > orçamento 400 MB`);

if (usesAssets && !existsSync(resolve(root, 'design/assets/CREDITS.md'))) err('design/assets/CREDITS.md', 'obrigatório quando há assets externos');

for (const w of warnings) console.log(`AVISO  ${w}`);
for (const e of errors) console.log(`ERRO   ${e}`);
if (errors.length) { console.log(`\n${errors.length} erro(s), ${warnings.length} aviso(s).`); process.exit(1); }
console.log(`Design OK (${warnings.length} aviso(s)).`);
