/**
 * Procedural quest board. Anti-repetition:
 * - a quest signature (type:target) is not offered again while it is in the history (last HISTORY quests) or active;
 * - the same type is never offered twice in a row, and the two most recent types are avoided when possible;
 * - an NPC rests COOLDOWN seconds after a finished quest, and its offer never changes until accepted.
 */
const HISTORY = 60;
const COOLDOWN = 300;
export const MAX_ACTIVE = 5;

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

export class QuestBoard {
  /**
   * @param save persisted plain object
   * @param world { enemies: [catalog defs], locations: [{id,name}], puzzles: [locId], camps: [locId], npcs: [{id,name,loc}] }
   */
  constructor(save, world, rng = Math.random, persist = () => {}) {
    this.state = save;
    this.world = world;
    this.rng = rng;
    this.persist = persist;
    const s = this.state;
    s.active ||= []; s.offers ||= {}; s.history ||= []; s.types ||= []; s.cooldown ||= {}; s.time ||= 0; s.serial ||= 0; s.done ||= 0;
    this.byId = Object.fromEntries(world.enemies.map((e) => [e.id, e]));
  }

  tick(dt) {
    this.state.time += dt;
    for (const q of this.state.active) {
      if (q.type === 'race' && q.status === 'active' && this.state.time > q.deadline) q.status = 'failed';
    }
  }

  activeOf(npcId) { return this.state.active.find((q) => q.giver === npcId) || null; }

  /** Every (type, target) this NPC could ask for. */
  candidates(npcId) {
    const W = this.world, here = npcId.split('/')[0], out = [];
    for (const e of W.enemies) {
      out.push({ type: 'kill', target: e.id });
      if (!e.boss) out.push({ type: 'gather', target: e.id });
    }
    for (const L of W.locations) {
      if (L.id === here) continue;
      out.push({ type: 'visit', target: L.id }, { type: 'race', target: L.id });
    }
    for (const id of W.puzzles) out.push({ type: 'puzzle', target: id });
    for (const id of W.camps) out.push({ type: 'camp', target: id });
    for (const n of W.npcs) if (n.id !== npcId && n.loc !== here) out.push({ type: 'deliver', target: n.id });
    return out;
  }

  /** Current offer of an NPC (creating one), or null while it rests / already gave you a quest. */
  offer(npcId) {
    const s = this.state;
    if (this.activeOf(npcId) || (s.cooldown[npcId] || 0) > s.time) return null;
    if (s.offers[npcId]) return s.offers[npcId];
    const busy = new Set([...s.active, ...Object.values(s.offers)].map((q) => `${q.type}:${q.target}`));
    const all = this.candidates(npcId).filter((c) => !busy.has(`${c.type}:${c.target}`));
    if (!all.length) return null;
    let pool = all.filter((c) => !s.history.includes(`${c.type}:${c.target}`));
    while (!pool.length && s.history.length) {
      s.history.splice(0, Math.ceil(s.history.length / 2));
      pool = all.filter((c) => !s.history.includes(`${c.type}:${c.target}`));
    }
    // choose the type first (uniform), so the many visit/deliver targets do not drown the other kinds
    const [last, before] = [s.types.at(-1), s.types.at(-2)];
    let types = [...new Set(pool.map((c) => c.type))];
    const fresh = types.filter((t) => t !== last && t !== before);
    types = fresh.length ? fresh : types.filter((t) => t !== last).length ? types.filter((t) => t !== last) : types;
    const type = pick(types, this.rng);
    const c = pick(pool.filter((p) => p.type === type), this.rng);
    const q = this.build(npcId, c);
    s.offers[npcId] = q;
    s.types.push(type);
    if (s.types.length > 4) s.types.shift();
    this.persist();
    return q;
  }

  build(giver, { type, target }) {
    const e = this.byId[target];
    const n = (a, b) => a + Math.floor(this.rng() * (b - a + 1));
    let count = 1, reward = 80;
    if (type === 'kill' || type === 'gather') {
      count = e.boss ? 1 : e.coins[0] >= 35 ? n(1, 3) : n(3, 7);
      reward = Math.round(((e.coins[0] + e.coins[1]) / 2) * count * (type === 'gather' ? 1.4 : 1) + 30);
    } else if (type === 'visit') reward = n(60, 110);
    else if (type === 'race') reward = n(140, 220);
    else if (type === 'puzzle') reward = n(180, 260);
    else if (type === 'camp') reward = n(220, 320);
    else if (type === 'deliver') reward = n(70, 130);
    return { id: `q${++this.state.serial}`, giver, type, target, count, progress: 0, reward, status: 'offered' };
  }

  accept(npcId) {
    const s = this.state, q = s.offers[npcId];
    if (!q || s.active.length >= MAX_ACTIVE) return null;
    delete s.offers[npcId];
    q.status = 'active';
    if (q.type === 'race') q.deadline = s.time + 150;
    s.active.push(q);
    this.remember(q);
    this.persist();
    return q;
  }

  decline(npcId) {
    const q = this.state.offers[npcId];
    if (!q) return;
    delete this.state.offers[npcId];
    this.remember(q);
    this.state.cooldown[npcId] = this.state.time + 60;
    this.persist();
  }

  abandon(id) {
    this.state.active = this.state.active.filter((q) => q.id !== id);
    this.persist();
  }

  remember(q) {
    const h = this.state.history;
    h.push(`${q.type}:${q.target}`);
    if (h.length > HISTORY) h.splice(0, h.length - HISTORY);
  }

  complete(id) {
    const q = this.state.active.find((x) => x.id === id);
    if (q) { q.progress = q.count; q.status = 'ready'; this.persist(); }
  }

  /**
   * Gameplay event: ('kill', enemyId) ('loot', enemyId) ('visit', locId) ('puzzle', locId) ('camp', locId) ('talk', npcId).
   * Returns the quests that advanced.
   */
  event(kind, target) {
    const match = { kill: ['kill'], loot: ['gather'], visit: ['visit', 'race'], puzzle: ['puzzle'], camp: ['camp'], talk: ['deliver'] }[kind] || [];
    const hit = this.state.active.filter((q) => q.status === 'active' && match.includes(q.type) && q.target === target);
    for (const q of hit) {
      q.progress = Math.min(q.count, q.progress + 1);
      if (q.progress >= q.count) q.status = 'ready';
    }
    if (hit.length) this.persist();
    return hit;
  }

  /** Hands in the finished quest of this NPC (or drops a failed one). Returns it, or null. */
  turnIn(npcId) {
    const s = this.state, q = s.active.find((x) => x.giver === npcId && (x.status === 'ready' || x.status === 'failed'));
    if (!q) return null;
    s.active = s.active.filter((x) => x !== q);
    s.cooldown[npcId] = s.time + COOLDOWN;
    if (q.status === 'ready') s.done++;
    else q.reward = 0;
    this.persist();
    return q;
  }

  /** Player-facing text of a quest. */
  describe(q) {
    const W = this.world, e = this.byId[q.target];
    const loc = W.locations.find((l) => l.id === q.target)?.name || q.target;
    const npc = W.npcs.find((n) => n.id === q.target);
    const place = npc && W.locations.find((l) => l.id === npc.loc)?.name;
    switch (q.type) {
      case 'kill': return { title: `Caça: ${e.name}`, text: `Derrote ${q.count} × ${e.name}.` };
      case 'gather': return { title: `Coleta: ${e.loot}`, text: `Consiga ${q.count} × ${e.loot} (cai de ${e.name}).` };
      case 'visit': return { title: `Viagem: ${loc}`, text: `Vá até ${loc}.` };
      case 'race': return { title: `Corrida: ${loc}`, text: `Chegue a ${loc} antes do tempo acabar.` };
      case 'puzzle': return { title: `Enigma: ${loc}`, text: `Descubra a ordem certa dos mecanismos em ${loc}.` };
      case 'camp': return { title: `Limpeza: ${loc}`, text: `Derrote todos os inimigos acampados em ${loc}.` };
      default: return { title: `Recado para ${npc?.name || q.target}`, text: `Leve o recado a ${npc?.name || q.target}, em ${place || '?'}.` };
    }
  }
}
