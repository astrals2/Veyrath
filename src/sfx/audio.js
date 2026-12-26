import { opt, pick } from '../design/loader.js';
import { clamp } from '../util/noise.js';
import { loadAudio } from '../design/assets.js';
import { ouvir } from './espaco.js';

const CLEAR = 20000; // Hz: a filter that lets everything through

/**
 * Procedural WebAudio synth driven by design/sfx/sounds.json recipes. Three buses (music, effects, ambience) meet in the
 * master; the player sets the four volumes in the menu. A sound with `pos` comes from its side of the screen.
 */
export class Audio {
  constructor(cfg) {
    this.cfg = cfg || {};
    this.sounds = this.cfg.sounds || {};
    this.events = this.cfg.events || {};
    this.ctx = null;
    this.vol = { geral: 1, musica: 1, efeitos: 1, ambiente: 1 };
    this.ear = { x: 0, z: 0, rx: 1, rz: 0 };
    this.birdTimer = 0; this.dull = 0; this.fundo = 1;
    this.zoneWant = null; // ambience of the place the player is in; it may be asked for before the sound exists
  }

  /** Volumes of the player, 0..1: { geral, musica, efeitos, ambiente }. */
  volumes(v) {
    Object.assign(this.vol, v);
    if (!this.ctx) return;
    const now = this.ctx.currentTime, set = (g, k) => g.gain.setTargetAtTime(k, now, 0.05);
    set(this.master, opt(this.cfg.master, 0.8) * this.vol.geral);
    set(this.bus.music, this.vol.musica); set(this.bus.sfx, this.vol.efeitos); set(this.bus.amb, this.vol.ambiente);
  }

  /** Music steps back while somebody speaks: k = share of it that stays. */
  recuar(k) {
    if (!this.ctx || k === this.fundo) return;
    this.fundo = k;
    this.back.gain.setTargetAtTime(k, this.ctx.currentTime, k < 1 ? 0.25 : 0.9);
  }
  /** Nothing sounds while the page is out of sight. */
  dormir(v) { if (this.ctx) v ? this.ctx.suspend() : this.ctx.resume(); }

  /** The listener stands at the hero, turned like the camera (right: its right hand on the ground). */
  listen(pos, right) { const E = this.ear; E.x = pos.x; E.z = pos.z; E.rx = right.x; E.rz = right.z; }

  /** Puts a node on a bus, on its side of the screen when it has a place. Returns the loudness left by the distance. */
  place(node, bus, pos, range) {
    if (!pos) { node.connect(bus); return 1; }
    const { pan, gain } = ouvir(this.ear, pos.x, pos.z, range), p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(p).connect(bus);
    return gain;
  }

  /** Must be called from a user gesture. */
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = new AudioContext();
    this.wire(ctx);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    this.master.connect(comp).connect(ctx.destination);
    this.noiseBuf = this.makeNoise(false);
    this.pinkBuf = this.makeNoise(true);
    this.buffers = new Map();
    this.loadFiles().then(() => this.startAmbience());
    this.applyZone();
  }

  /** Master and the three buses on a context (scripts/audit-sounds.js uses an offline one). */
  wire(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = opt(this.cfg.master, 0.8) * this.vol.geral;
    this.bus = {}; this.veil = {};
    for (const [k, v] of [['music', 'musica'], ['sfx', 'efeitos'], ['amb', 'ambiente']]) {
      const g = (this.bus[k] = ctx.createGain()); g.gain.value = this.vol[v];
      let out = this.master;
      if (k === 'music') { out = this.back = ctx.createGain(); out.connect(this.master); } // steps back under the voices
      if (k === 'sfx' || !this.cfg.slow) { g.connect(out); continue; }
      const f = (this.veil[k] = ctx.createBiquadFilter()); f.type = 'lowpass'; f.frequency.value = CLEAR; f.Q.value = 0.5;
      g.connect(f).connect(out);
    }
  }

  /** Slow time (SCHEMA §47): music and landscape go behind a veil, the blows stay clear. k 0..1; cut-off in Hz from sounds.json → slow. */
  muffle(k) {
    if (!this.ctx || Math.abs(k - this.dull) < 0.02 && !(k === 0 && this.dull)) return;
    this.dull = k;
    const S = this.cfg.slow, now = this.ctx.currentTime;
    for (const [bus, name] of [['music', 'music'], ['amb', 'ambience']]) this.veil[bus]?.frequency.setTargetAtTime(CLEAR * Math.pow(opt(S[name], CLEAR) / CLEAR, k), now, 0.04);
  }

  async loadFiles() {
    const all = new Set();
    for (const snd of Object.values(this.sounds)) for (const f of snd.files || []) all.add(f);
    for (const k of ['wind', 'water']) if (this.cfg.ambience?.[k]?.file) all.add(this.cfg.ambience[k].file);
    await Promise.all([...all].map(async (f) => {
      try { const b = await loadAudio(f, this.ctx); if (b) this.buffers.set(f, b); } catch (e) { console.warn(`[design] áudio inválido ${f}`, e); }
    }));
  }

  playFile(s, volume, rate, bus, pos, range) {
    const list = (s.files || []).filter((f) => this.buffers.has(f));
    if (!list.length) return;
    // avoid repeating the same variation twice in a row
    let f = list[Math.floor(Math.random() * list.length)];
    if (list.length > 1 && f === s._last) f = list[(list.indexOf(f) + 1) % list.length];
    s._last = f;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.get(f);
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    src.connect(g);
    g.gain.value = opt(s.volume, 0.5) * volume * this.place(g, bus, pos, range);
    src.onended = () => g.disconnect();
    src.start();
  }

  makeNoise(pink) {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (!pink) { d[i] = w; continue; }
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    return buf;
  }

  /** pos: {x, z} of the source (side of the screen, fades out at `range` metres); amb: true for the voices of the landscape. */
  play(name, { volume = 1, pitch = 1, pos = null, range = 45, amb = false } = {}) {
    const s = this.sounds[name];
    if (!this.ctx || !s) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pv = opt(s.pitchVariance, 0);
    const rate = pitch * (1 + (Math.random() * 2 - 1) * pv);
    const bus = amb ? this.bus.amb : this.bus.sfx;
    if (s.files) { this.playFile(s, volume, rate, bus, pos, range); return; }
    const out = ctx.createGain();
    out.gain.value = opt(s.volume, 0.5) * volume * this.place(out, bus, pos, range);
    let end = now;
    for (const L of s.layers || []) {
      const t0 = now + opt(L.delay, 0);
      const a = opt(L.attack, 0.005), h = opt(L.hold, 0), dcy = opt(L.decay, 0.1), sus = opt(L.sustain, 0), rel = opt(L.release, 0.05);
      const dur = a + h + dcy + rel;
      let src;
      if (L.source === 'noise' || L.source === 'pinkNoise') {
        src = ctx.createBufferSource();
        src.buffer = L.source === 'noise' ? this.noiseBuf : this.pinkBuf;
        src.playbackRate.value = rate;
        src.loopStart = Math.random();
      } else {
        src = ctx.createOscillator();
        src.type = L.source || 'sine';
        const f = Array.isArray(L.freq) ? L.freq : [opt(L.freq, 440), opt(L.freq, 440)];
        src.frequency.setValueAtTime(Math.max(1, f[0] * rate), t0);
        if (L.freqCurve === 'linear') src.frequency.linearRampToValueAtTime(Math.max(1, f[1] * rate), t0 + dur);
        else src.frequency.exponentialRampToValueAtTime(Math.max(1, f[1] * rate), t0 + dur);
        src.detune.value = opt(L.detune, 0);
      }
      let node = src;
      if (L.filter) {
        const fl = ctx.createBiquadFilter();
        fl.type = L.filter.type || 'lowpass';
        fl.Q.value = opt(L.filter.q, 1);
        const ff = Array.isArray(L.filter.freq) ? L.filter.freq : [opt(L.filter.freq, 1000), opt(L.filter.freq, 1000)];
        fl.frequency.setValueAtTime(Math.max(10, ff[0]), t0);
        fl.frequency.exponentialRampToValueAtTime(Math.max(10, ff[1]), t0 + dur);
        node.connect(fl);
        node = fl;
      }
      const g = ctx.createGain();
      const peak = opt(L.gain, 1);
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + a);
      g.gain.setValueAtTime(peak, t0 + a + h);
      g.gain.linearRampToValueAtTime(peak * sus, t0 + a + h + dcy);
      g.gain.linearRampToValueAtTime(0, t0 + dur);
      node.connect(g).connect(out);
      src.start(t0, src instanceof AudioBufferSourceNode ? Math.random() : undefined);
      src.stop(t0 + dur + 0.05);
      end = Math.max(end, t0 + dur + 0.1);
    }
    setTimeout(() => out.disconnect(), (end - now) * 1000 + 200);
  }

  /** Crossfades to the music loop of a state: 'explore' | 'combat' | 'boss' | 'titulo' (sounds.json → music). */
  async music(state) {
    const M = this.cfg.music;
    if (!this.ctx || !M || this.musicState === state) return;
    this.musicState = state;
    const track = M[state] || M.explore, fade = opt(M.crossfade, 2) / 3;
    if (track?.file && !this.buffers.has(track.file)) {
      try { const b = await loadAudio(track.file, this.ctx); if (b) this.buffers.set(track.file, b); } catch (e) { console.warn(`[design] música: ${e.message}`); }
    }
    if (this.musicState !== state || this.track?.name === track?.file) return;
    if (this.track) { const old = this.track; old.g.gain.setTargetAtTime(0, this.ctx.currentTime, fade); setTimeout(() => old.src.stop(), fade * 6000); this.track = null; }
    if (!track?.file || !this.buffers.has(track.file)) return;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = this.buffers.get(track.file);
    src.loop = true;
    g.gain.value = 0;
    g.gain.setTargetAtTime(opt(track.volume, 0.4), this.ctx.currentTime, fade);
    src.connect(g).connect(this.bus.music);
    src.start();
    this.track = { src, g, name: track.file };
  }

  /** Plays the sound mapped to a gameplay event. */
  event(ev, opts) {
    const name = this.events[ev];
    if (name) this.play(name, opts);
  }

  loopNoise(pink, filterType, freq, q = 0.7) {
    const src = this.ctx.createBufferSource();
    src.buffer = pink ? this.pinkBuf : this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.bus.amb);
    src.start();
    return { f, g };
  }

  loopFile(file) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.get(file);
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 20000;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.bus.amb);
    src.start(0, Math.random() * src.buffer.duration);
    return { f, g, src, file: true };
  }

  /** Location ambience loop: crossfades to `file` at `volume` (null file fades the current one out). */
  zoneLoop(file, volume = 0.5) {
    this.zoneWant = file ? { file, volume } : null;
    if (this.ctx) this.applyZone();
  }
  async applyZone() {
    const want = this.zoneWant, now = this.ctx.currentTime;
    if (this.zone && want && this.zone.name === want.file) { this.zone.g.gain.setTargetAtTime(want.volume, now, 0.8); return; }
    if (this.zone) { const z = this.zone; z.g.gain.setTargetAtTime(0, now, 0.8); setTimeout(() => z.src.stop(), 4000); this.zone = null; }
    if (!want) return;
    if (!this.buffers.has(want.file)) {
      try { const b = await loadAudio(want.file, this.ctx); if (b) this.buffers.set(want.file, b); } catch (e) { console.warn(`[design] ambience: ${e.message}`); }
    }
    if (this.zoneWant?.file !== want.file || this.zone || !this.buffers.has(want.file)) return; // the player left while it loaded
    const l = this.loopFile(want.file);
    l.g.gain.setTargetAtTime(this.zoneWant.volume, this.ctx.currentTime, 1.2);
    this.zone = { ...l, name: want.file };
  }

  startAmbience() {
    const amb = this.cfg.ambience || {};
    if (amb.wind?.file && this.buffers.has(amb.wind.file)) {
      this.wind = { ...this.loopFile(amb.wind.file), cfg: amb.wind, fr: [2000, 12000], t: Math.random() * 100 };
    } else if (amb.wind) {
      const fr = amb.wind.filterFreq || [300, 900];
      this.wind = { ...this.loopNoise(true, 'bandpass', fr[0]), cfg: amb.wind, fr, t: Math.random() * 100 };
    }
    if (amb.water?.file && this.buffers.has(amb.water.file)) this.water = { ...this.loopFile(amb.water.file), cfg: amb.water };
    else if (amb.water) this.water = { ...this.loopNoise(false, 'lowpass', 700), cfg: amb.water };
    this.birdTimer = amb.birds ? pick(amb.birds.interval || [3, 9]) : Infinity;
  }

  /** Rain loop and how much the wind of the weather adds (src/world/tempo.js). */
  clima(rain, wind, volume = 0.15) {
    if (!this.ctx) return;
    this.windK = 0.7 + wind * 1.3;
    if (rain < 0.01 && !this.rain) return;
    this.rain ||= this.loopNoise(true, 'highpass', 900, 0.4);
    this.rain.g.gain.setTargetAtTime(rain * volume, this.ctx.currentTime, 0.4);
  }

  /** Per-frame ambience mix. waterDist = distance from the listener to the nearest water (m); noite, chuva: what the clock says. */
  update(dt, { waterDist = Infinity, speed = 0, gust = null, noite = false, chuva = 0 } = {}) {
    if (!this.ctx) return;
    this.gust = gust;
    const now = this.ctx.currentTime;
    if (this.wind) {
      const w = this.wind;
      w.t += dt * opt(w.cfg.gustSpeed, 0.1);
      // follow the world's gust field when available, so audio matches the grass waves
      const gust = this.gust ?? (0.5 + 0.5 * Math.sin(w.t * 6.1) * Math.sin(w.t * 2.3 + 1));
      w.g.gain.setTargetAtTime(opt(w.cfg.volume, 0.15) * (this.windK || 1) * (0.5 + gust * 0.7 + Math.min(speed / 20, 0.4)), now, 0.3);
      w.f.frequency.setTargetAtTime(w.fr[0] + (w.fr[1] - w.fr[0]) * gust, now, 0.4);
    }
    if (this.water) {
      const r = opt(this.water.cfg.radius, 25);
      this.water.g.gain.setTargetAtTime(opt(this.water.cfg.volume, 0.1) * clamp(1 - waterDist / r, 0, 1), now, 0.5);
    }
    // birds by day, crickets and owls by night; the rain sends them all home
    const voz = noite ? this.cfg.ambience?.night : this.cfg.ambience?.birds;
    if (!voz || chuva > 0.25) return;
    this.birdTimer = Math.min(this.birdTimer, Array.isArray(voz.interval) ? voz.interval[1] : 9) - dt;
    if (this.birdTimer > 0) return;
    this.birdTimer = pick(voz.interval || [3, 9]);
    const list = Array.isArray(voz.sound) ? voz.sound : [voz.sound], a = Math.random() * 6.28, d = 8 + Math.random() * 16;
    this.play(list[Math.floor(Math.random() * list.length)], { volume: opt(voz.volume, 0.3) * (0.6 + Math.random() * 0.6), amb: true, pos: { x: this.ear.x + Math.cos(a) * d, z: this.ear.z + Math.sin(a) * d } });
  }
}
