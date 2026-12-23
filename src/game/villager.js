/** What an NPC decides to do. Pure (tested in Node); npcs.js moves the body. Values from design/game/npcs.json → roles. */

export const VILLAGER = {
  notice: 6,          // m: turns the head and greets
  fight: 15,          // m: a fight this close is a threat
  react: 'flee',      // flee | hide | help | watch
  leash: 14,          // m from home when running or helping
  calm: 4,            // s without a threat before going back
  pause: [5, 20],     // s at each stop
  greetEvery: 45,     // s before greeting again
  walk: 1, run: 1,    // multiplies the speed of the clips
  tooClose: 5,        // m: who hides starts running
};

/** Answer to a fight at `foe` metres (Infinity: none): null | 'flee' | 'hide' | 'help' | 'watch'. */
export function react(cfg, foe, fromHome) {
  if (!(foe < cfg.fight)) return null;
  if (cfg.react === 'help') return fromHome < cfg.leash ? 'help' : 'watch';
  if (cfg.react === 'hide') return foe < cfg.tooClose && fromHome < cfg.leash ? 'flee' : 'hide';
  if (cfg.react === 'flee') return fromHome < cfg.leash ? 'flee' : 'hide';
  return 'watch';
}

/** Next thing to do while standing: never the same twice in a row. */
export function nextBeat(list, last, rnd = Math.random()) {
  const free = list.length > 1 ? list.filter((x) => x !== last) : list;
  return free[Math.min(free.length - 1, Math.floor(rnd * free.length))];
}

export const pauseOf = (cfg, rnd = Math.random()) => cfg.pause[0] + (cfg.pause[1] - cfg.pause[0]) * rnd;
