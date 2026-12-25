// Loads every design/**/*.json (authored by the designer agent). Vite reloads the page when one changes.
const files = import.meta.glob('/design/**/*.json', { eager: true, import: 'default' });

const get = (path) => files[`/design/${path}`];

export function loadDesign() {
  const missing = [];
  const need = (path) => {
    const v = get(path);
    if (!v) missing.push(path);
    return v || {};
  };
  const design = {
    materials: need('materials.json'),
    hero: need('character/hero.json'),
    map: need('world/map.json'),
    props: need('world/props.json'),
    feel: need('game/feel.json'),
    vfx: need('vfx/presets.json'),
    sfx: need('sfx/sounds.json'),
    hud: need('ui/hud.json'),
    locations: get('world/locations.json') || { locations: [] }, // optional (v3)
    enemies: get('game/enemies.json') || {}, // optional (SCHEMA §24)
    weapon: get('character/weapon.json') || null, // optional (SCHEMA §25)
    nomes: get('game/nomes.json') || null,        // optional (SCHEMA §39)
    interacoes: get('game/interacoes.json') || null, // optional (SCHEMA §40)
    missoes: get('game/missoes.json') || null,    // optional (SCHEMA §40)
    enigmas: get('game/enigmas.json') || null,    // optional (SCHEMA §40)
    recompensas: get('game/recompensas.json') || null, // optional (SCHEMA §42)
    borrados: get('game/borrados.json') || null,  // optional (SCHEMA §48)
    cenas: get('game/cenas.json') || null,        // optional (SCHEMA §50)
    cenario: get('world/cenario.json') || null,   // optional (SCHEMA §41)
    tempo: get('world/tempo.json') || null,       // optional (SCHEMA §43)
    dicas: get('ui/dicas.json') || null,          // optional (SCHEMA §44)
    npcs: get('game/npcs.json') || {},       // optional (SCHEMA §24)
    glider: get('character/glider.json') || null, // optional (SCHEMA §27)
    cliffs: get('world/cliffs.json') || null,     // optional (SCHEMA §28)
    boats: get('world/boats.json') || null,       // optional (SCHEMA §29)
  };
  return { design, missing };
}

export { opt, deg, vec3, pick } from '../util/opt.js'; // kept apart so that pure modules run in the tests
