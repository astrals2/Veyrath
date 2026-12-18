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
  E('slime_green', 'Slime Verde', { ...slime('#3fae4a'), hp: 36, damage: 6, speed: 2.0, coins: [3, 6], loot: 'núcleo de slime' }),
  E('slime_blue', 'Slime Azul', { ...slime('#3b7ddd'), hp: 70, damage: 10, speed: 2.4, coins: [7, 12], loot: 'núcleo de slime' }),
  E('slime_red', 'Slime Vermelho', { ...slime('#d64545'), hp: 120, damage: 16, speed: 2.9, coins: [13, 20], loot: 'núcleo de slime' }),
  E('wolf', 'Lobo', { hp: 80, damage: 12, speed: 5.0, aggro: 16, height: 1.0, radius: 0.5, coins: [15, 22], loot: 'presa de lobo' }),
  E('goblin', 'Goblin', { hp: 90, damage: 12, speed: 3.6, height: 1.3, coins: [18, 26], loot: 'orelha de goblin' }),
  E('goblin_archer', 'Goblin Arqueiro', { behavior: 'ranged', hp: 70, damage: 11, speed: 3.0, range: 12, aggro: 18, windup: 0.9, cooldown: 2.4, height: 1.3, coins: [20, 30], loot: 'orelha de goblin' }),
  E('skeleton', 'Esqueleto', { hp: 130, damage: 15, speed: 2.8, height: 1.7, coins: [24, 34], loot: 'osso antigo' }),
  E('goblin_armored', 'Goblin de Armadura', { hp: 200, damage: 18, speed: 2.8, armor: 0.4, height: 1.5, radius: 0.55, coins: [38, 55], loot: 'placa de ferro' }),
  E('golem', 'Golem de Pedra', { hp: 420, damage: 30, speed: 1.8, armor: 0.35, range: 2.6, windup: 1.2, cooldown: 2.8, height: 2.8, radius: 1.1, coins: [70, 100], loot: 'coração de pedra' }),
  E('goblin_chief', 'Chefe Goblin', { hp: 600, damage: 28, speed: 3.2, armor: 0.3, range: 2.4, height: 2.1, radius: 0.8, coins: [130, 170], loot: 'estandarte goblin', boss: true }),
  E('dragon_young', 'Dragonete', { behavior: 'flyer', hp: 700, damage: 26, speed: 4.5, aggro: 26, range: 14, windup: 1.0, cooldown: 2.6, height: 2.2, radius: 1.3, coins: [220, 300], loot: 'escama de dragão', boss: true }),
  E('dragon', 'Dragão Ancião', { behavior: 'flyer', hp: 1600, damage: 40, speed: 5.0, armor: 0.2, aggro: 34, range: 20, windup: 1.3, cooldown: 2.4, height: 4, radius: 2.4, coins: [650, 850], loot: 'escama de dragão', boss: true }),
].map((e) => [e.id, e]));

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

export const PLAYER = { hp: 100, attack: 22, range: 2.5, arc: 130, comboDamage: [1, 1.05, 1.15, 1.25, 1.6], moveDamage: { iai: 1.3, dashcut: 1.25, air: 1.3, charged: 2.4 }, blockReduction: 0.75, comboTime: [0.36, 0.36, 0.62], hitAt: 0.14, comboReset: 0.9, regen: 0.04, regenDelay: 6 };

export const SHOP = [
  { id: 'potion', name: 'Poção de cura (+60% de vida, tecla R)', price: 60, grow: 1, max: 99 },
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
