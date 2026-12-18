/** Press the mechanisms of a place in a hidden order; a wrong one resets the progress. */
export class SequencePuzzle {
  constructor(ids, rng = Math.random) {
    this.order = [...ids];
    for (let i = this.order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
    }
    this.step = 0;
  }
  /** 'step' | 'wrong' | 'solved' */
  press(id) {
    if (id !== this.order[this.step]) { this.step = 0; return 'wrong'; }
    if (++this.step < this.order.length) return 'step';
    this.step = 0;
    return 'solved';
  }
}
