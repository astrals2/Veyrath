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
    npcs: get('game/npcs.json') || {},       // optional (SCHEMA §24)
    glider: get('character/glider.json') || null, // optional (SCHEMA §27)
    cliffs: get('world/cliffs.json') || null,     // optional (SCHEMA §28)
    boats: get('world/boats.json') || null,       // optional (SCHEMA §29)
  };
  return { design, missing };
}

// Small helpers to read optional values with neutral debug defaults.
export const opt = (v, d) => (v === undefined || v === null ? d : v);
export const deg = (v) => (v * Math.PI) / 180;
export const vec3 = (v, d = [0, 0, 0]) => (Array.isArray(v) && v.length === 3 ? v : d);
export function pick(range, rng = Math.random) {
  if (typeof range === 'number') return range;
  if (!Array.isArray(range)) return 0;
  return range[0] + (range[1] - range[0]) * rng();
}
