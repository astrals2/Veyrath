/**
 * Keeps the frame rate by trading sharpness: a slow machine first gives up multisampled edges (a cheap filter takes over), then draws
 * fewer pixels, then refreshes shadows every other frame; a fast one gets it all back, in the opposite order. Pure (tested in Node).
 * Numbers: map.json → performance (SCHEMA §37).
 */
const opt = (v, d) => (v === undefined || v === null ? d : v);

export class Governor {
  constructor(cfg = {}, max = 1) {
    this.target = 1000 / opt(cfg.targetFps, 60);
    this.max = Math.min(max, opt(cfg.maxPixelRatio, 1.75));
    this.min = Math.min(this.max, opt(cfg.minPixelRatio, 0.7));
    this.window = opt(cfg.window, 45);        // frames judged together
    this.patience = opt(cfg.patience, 6);     // good windows before trying more pixels
    this.ratio = this.max; this.shadowEvery = 1;
    this.maxSamples = opt(cfg.antialias, 4); this.samples = this.maxSamples; this.tries = 1; // times smooth edges may come back after being dropped
    this.times = []; this.good = 0; this.ceiling = Infinity; this.wait = opt(cfg.warmup, 60);
  }

  /** ms since the previous frame. Returns true when `samples`, `ratio` or `shadowEvery` changed. */
  push(ms) {
    if (ms > 250) { this.times.length = 0; this.wait = 20; return false; } // hidden tab, loading: says nothing about speed
    if (this.wait > 0) { this.wait--; return false; }
    this.times.push(ms);
    if (this.times.length < this.window) return false;
    const m = this.times.sort((a, b) => a - b)[this.times.length >> 1]; this.times.length = 0; this.median = m;
    if (m > this.target * 1.15) {
      this.good = 0;
      if (this.samples) this.samples = 0;
      else if (this.ratio > this.min + 1e-3) {
        this.ceiling = this.ratio;            // this many pixels were too many: come back only up to a little below
        this.ratio = Math.max(this.min, this.ratio * Math.max(0.75, Math.min(0.92, Math.sqrt(this.target / m))));
      } else if (this.shadowEvery === 1) this.shadowEvery = 2; else return false;
      this.wait = 10; return true;
    }
    if (m > this.target * 1.05 || ++this.good < this.patience) return false;
    this.good = 0;
    if (this.shadowEvery > 1) { this.shadowEvery = 1; this.wait = 10; return true; }
    const up = Math.min(this.max, this.ratio * 1.1);
    if (up <= this.ratio + 1e-3 && this.samples < this.maxSamples && this.tries > 0) { this.tries--; this.samples = this.maxSamples; this.wait = 10; return true; }
    if (up <= this.ratio + 1e-3 || up >= this.ceiling - 1e-3) return false;
    this.ratio = up; this.wait = 10;
    return true;
  }
}
