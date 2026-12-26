/**
 * Gameplay rules: stats, coins, spawn groups, shop. Visuals are NOT here: models, clips and colours come from
 * design/game/enemies.json and npcs.json (SCHEMA §24). `debug` is the placeholder body drawn while the designer
 * has not delivered a model; its colour is neutral, except the slimes, whose colour is part of their identity.
 *
 * damage in HP, speed in m/s, ranges in m, times in s, armor = fraction of damage absorbed.
 */
const E = (id, name, o) => ({
  id, name, hp: 40, damage: 8, speed: 2.4, aggro: 12, range: 1.4, windup: 0.6, cooldown: 1.6, armor: 0,
  behavior: 'melee', radius: 0.45, height: 1.2, ...o,
  debug: { shape: 'capsule', color: '#888888', ...o.debug },
});
const slime = (color) => ({ behavior: 'hop', radius: 0.45, height: 0.7, debug: { shape: 'blob', color } });

export const ENEMIES = Object.fromEntries([
  E('slime_green', 'Slime Verde', { ...slime('#3fae4a'), hp: 36, poise: 14, damage: 6, speed: 2.0, coins: [3, 6], loot: 'núcleo de slime' }),
  E('slime_blue', 'Slime Azul', { ...slime('#3b7ddd'), hp: 70, poise: 20, damage: 10, speed: 2.4, coins: [7, 12], loot: 'núcleo de slime' }),
  E('slime_red', 'Slime Vermelho', { ...slime('#d64545'), hp: 120, poise: 30, damage: 16, speed: 2.9, coins: [13, 20], loot: 'núcleo de slime' }),
  E('wolf', 'Lobo', { hp: 80, poise: 26, damage: 12, speed: 5.0, aggro: 16, height: 1.0, radius: 0.5, coins: [15, 22], loot: 'presa de lobo' }),
  E('goblin', 'Goblin', { hp: 90, poise: 26, damage: 12, speed: 3.6, height: 1.3, coins: [18, 26], loot: 'orelha de goblin' }),
  E('goblin_archer', 'Goblin Arqueiro', { behavior: 'ranged', hp: 70, poise: 20, damage: 11, speed: 3.0, range: 12, aggro: 18, windup: 0.9, cooldown: 2.4, height: 1.3, coins: [20, 30], loot: 'orelha de goblin' }),
  E('skeleton', 'Esqueleto', { hp: 130, poise: 34, damage: 15, speed: 2.8, height: 1.7, coins: [24, 34], loot: 'osso antigo' }),
  E('goblin_armored', 'Goblin de Armadura', { hp: 200, poise: 60, damage: 18, speed: 2.8, armor: 0.4, height: 1.5, radius: 0.55, coins: [38, 55], loot: 'placa de ferro' }),
  E('golem', 'Golem de Pedra', { hp: 420, poise: 170, damage: 30, speed: 1.8, armor: 0.35, range: 2.6, windup: 1.2, cooldown: 2.8, height: 2.8, radius: 1.1, coins: [70, 100], loot: 'coração de pedra' }),
  E('goblin_chief', 'Chefe Goblin', { hp: 600, poise: 150, damage: 28, speed: 3.2, armor: 0.3, range: 2.4, height: 2.1, radius: 0.8, coins: [130, 170], loot: 'estandarte goblin', boss: true }),
  E('dragon_young', 'Dragonete', { behavior: 'flyer', hp: 700, poise: 170, damage: 26, speed: 4.5, aggro: 26, range: 14, windup: 1.0, cooldown: 2.6, height: 2.2, radius: 1.3, coins: [220, 300], loot: 'escama de dragão', boss: true }),
  E('dragon', 'Dragão Ancião', { behavior: 'flyer', hp: 2400, poise: 260, damage: 40, speed: 5.0, armor: 0.2, aggro: 34, range: 20, windup: 1.3, cooldown: 2.4, height: 4, radius: 2.4, coins: [650, 850], loot: 'escama de dragão', boss: true }),
].map((e) => [e.id, e]));

/**
 * Damage of each move (the names are the `moves` of design/game/enemies.json, which holds timing, reach and looks).
 * The hero starts with 100 life. Moves with `tick` deal this much PER SECOND of exposure.
 */
export const ENEMY_DAMAGE = {
  slime_green: { respingo: 8, salto: 9, bote: 6 },
  slime_blue: { arco: 13, poca: 8, rodopio: 10 },
  slime_red: { investida: 18, labareda: 15, salto: 17, explosao: 24 },
  wolf: { bote: 15, mordida: 11, rasgo: 12 },
  goblin: { corte1: 8, corte2: 9, corte3: 13, empurrao: 6 },
  goblin_archer: { flecha: 13, leque: 9, coronhada: 7 },
  goblin_armored: { investida: 18, pesado: 26, varrida: 16 },
  skeleton: { estocada: 14, arco: 15, descendente: 20 },
  golem: { soco: 24, pisao: 28, arremesso: 22 },
  goblin_chief: { duplo1: 18, duplo2: 24, investida: 26, giro: 28 },
  // two thirds of the elder dragon
  dragon_young: { garra: 14, sopro: 20, mergulho: 24, investida: 20, nova: 18 },
  // reference of the mission: claw 20, breath 30 per second, dive 35, nova 25
  dragon: { garra: 20, sopro: 30, investida: 28, cauda: 18, mergulho: 35, explosoes: 22, nova: 25 },
};

const G = (weight, ...members) => ({ weight, members });
/** Random spawn groups per threat tier (1 near the start, 3 far away). */
export const GROUPS = {
  1: [G(5, 'slime_green', 'slime_green', 'slime_green'), G(2, 'slime_green', 'slime_green', 'slime_blue'), G(2, 'goblin', 'goblin'), G(1, 'wolf', 'wolf')],
  2: [G(3, 'slime_blue', 'slime_blue', 'slime_red'), G(3, 'goblin', 'goblin', 'goblin_archer'), G(2, 'wolf', 'wolf', 'wolf'),
    G(2, 'skeleton', 'skeleton'), G(2, 'goblin_armored', 'goblin_archer'), G(0.6, 'golem')],
  3: [G(3, 'slime_red', 'slime_red', 'slime_red'), G(3, 'goblin_armored', 'goblin_armored', 'goblin_archer'), G(2, 'skeleton', 'skeleton', 'skeleton'),
    G(1.5, 'golem', 'slime_red'), G(0.8, 'goblin_chief', 'goblin', 'goblin'), G(0.7, 'dragon_young'), G(0.25, 'dragon')],
};

/** Fixed camps at the `enemy` anchors of a location (by location type) and bosses at the `boss` anchors. */
export const CAMP_BY_TYPE = {
  castle: ['skeleton', 'skeleton', 'goblin_armored'], camp: ['goblin', 'goblin_archer', 'goblin', 'goblin_armored'],
  cave: ['slime_blue', 'slime_red', 'skeleton'], temple: ['slime_blue', 'slime_green'], shrine: ['wolf'],
  statue: ['skeleton'], bridge: ['goblin', 'goblin_archer'], arena: ['goblin_armored', 'goblin'], ruin: ['skeleton', 'slime_red'],
  default: ['goblin', 'slime_green'],
};
export const BOSS_BY_ANCHOR = { 'rei-de-sal': 'golem', capita: 'goblin_chief', campeao: 'goblin_chief', astronomo: 'dragon', default: 'dragon_young' };

export const PLAYER = {
  hp: 100, attack: 22, range: 2.5, arc: 130, comboDamage: [1, 1.05, 1.15, 1.25, 1.6], moveDamage: {
    iai: 1.3, dashcut: 1.25, air: 1.3, charged: 2.4, impacto: 1.4, // impacto = landing of the air attack
    // specials: one number per hit of the move
    azul: 2.4, danca: [0.7, 0.7, 0.8, 0.9, 2.0], solar: [1.5, 1.2],
    arremate: 5.5, // finishing blow on an enemy that stands open; ignores armour
  },
  finishShare: [0.45, 0.08], // the finishing blow never takes less than this share of the enemy's life: [common, boss]
  deflectPoise: 45,          // balance an enemy loses when its blow is deflected (only those with ai.breakTime fall open)
  brokenGuard: 0.5,          // share of blockReduction left when a blow with `launch` breaks the guard
  poise: 60, // blows worth this much stagger the hero
  /** Focus: points per landed blow (bosses give more), per second of guard under attack, and the price of each special. */
  focus: { max: 100, hit: 8, bossHit: 15, guard: 0.5, dodge: 20, finish: 20, cost: { azul: 40, danca: 60, solar: 35 } },
  blockReduction: 0.75, comboTime: [0.36, 0.36, 0.62], hitAt: 0.14, comboReset: 0.9, regen: 0.04, regenDelay: 6,
};

/**
 * Difficulty chosen in the options (src/core/ajustes.js). hurt: damage the hero takes; window: how much longer the perfect dodge and the
 * deflect stay open; turns: enemies that may attack at once, over `enemies.json → turns`; regen: life that comes back by itself.
 * The enemies keep their life and their moves: what changes is how much an error costs.
 */
export const DIFFICULTY = {
  historia: { hurt: 0.5, window: 1.5, turns: -1, regen: 2 },
  equilibrado: { hurt: 1, window: 1, turns: 0, regen: 1 },
  desafio: { hurt: 1.6, window: 0.85, turns: 1, regen: 0 },
};

/** `{potion}` in a name becomes the key or button that drinks it. */
export const SHOP = [
  { id: 'potion', name: 'Poção de cura (+60% de vida, {potion})', price: 60, grow: 1, max: 99 },
  { id: 'attack', name: 'Lâmina afiada (+5 de ataque)', price: 200, grow: 1.6, max: 10 },
  { id: 'hp', name: 'Coração de ferro (+20 de vida)', price: 180, grow: 1.6, max: 10 },
  { id: 'stamina', name: 'Fôlego extra (+15 de energia)', price: 150, grow: 1.6, max: 8 },
];
/** NPC anchors that sell things ("<location>/<anchor>"). */
export const MERCHANTS = ['avelume/feirante', 'avelume/ferreira', 'agulhas/mercador'];

export const NPC_GREETINGS = [
  'Que bom ver um rosto novo por aqui.', 'Os caminhos andam perigosos ultimamente.', 'Você tem jeito de quem resolve problemas.',
  'Chegou na hora certa.', 'Ouvi histórias sobre você.', 'O vento mudou. Coisa boa não é.',
];
