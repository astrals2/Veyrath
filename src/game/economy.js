/** Wallet of mikis, bag of loot and bought upgrades. `save` is a plain object persisted by the caller. */
export class Wallet {
  constructor(save, persist = () => {}) {
    this.s = save;
    this.s.mikis ||= 0;
    this.s.bought ||= {};
    this.s.potions ||= 0;
    this.persist = persist;
  }
  get mikis() { return this.s.mikis; }
  earn(n) { this.s.mikis += Math.max(0, Math.round(n)); this.persist(); }
  spend(n) {
    if (n > this.s.mikis) return false;
    this.s.mikis -= n;
    this.persist();
    return true;
  }
  count(id) { return this.s.bought[id] || 0; }
  price(item) { return Math.round(item.price * item.grow ** this.count(item.id)); }
  /** Buys a shop item; false when sold out or too expensive. */
  buy(item) {
    if (this.count(item.id) >= item.max && item.id !== 'potion') return false;
    if (!this.spend(this.price(item))) return false;
    if (item.id === 'potion') this.s.potions++;
    else this.s.bought[item.id] = this.count(item.id) + 1;
    this.persist();
    return true;
  }
}
