// Page expression for scripts/shot.mjs (SHOT_EVAL): renders every sound of design/sfx/sounds.json with the game's own synth and measures it.
// Usage: SHOT_EVAL="$(cat scripts/audit-sounds.js)" node scripts/shot.mjs "http://localhost:5179/?autotest=0.1" out.png
// Per sound: lufs = loudest 200 ms (K weighted), small = the same on a small speaker (nothing under 180 Hz), peak dBFS, dur s until -45 dB,
// bright = spectral centroid Hz, start / end = jump of the wave at the edges (above 0.08 it clicks). alike = pairs an ear would confuse.
(async () => {
  window.__game.composer.render = () => {}; // software drawing would hold every await for a whole frame
  const { Audio } = await import('/src/sfx/audio.js');
  const cfg = window.__game.design.sfx, R = 44100, out = { sons: {}, musica: {}, alike: [] };
  const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647, random = Math.random; Math.random = seeded(11);
  const host = new Audio(cfg); host.ctx = new OfflineAudioContext(1, R, R); host.noiseBuf = host.makeNoise(false); host.pinkBuf = host.makeNoise(true); host.buffers = new Map(); await host.loadFiles();
  const db = (v) => 20 * Math.log10(Math.max(v, 1e-6));
  const render = async (secs, build) => { const c = new OfflineAudioContext(1, Math.ceil(R * secs), R); build(c); return (await c.startRendering()).getChannelData(0); };
  const weigh = (data, small) => render(data.length / R, (c) => {
    const b = c.createBuffer(1, data.length, R); b.copyToChannel(data, 0); const s = c.createBufferSource(); s.buffer = b; let n = s;
    for (const [type, f, gain] of [['highpass', small ? 180 : 38], ['highshelf', 1500, 4], ...(small ? [['highpass', 180]] : [])]) { const q = c.createBiquadFilter(); q.type = type; q.frequency.value = f; if (gain) q.gain.value = gain; n.connect(q); n = q; }
    n.connect(c.destination); s.start();
  });
  const loudest = (d, win = 0.2) => { const w = Math.floor(R * win), hop = w >> 2; let top = 0; for (let i = 0; i + hop <= d.length; i += hop) { let e = 0; for (let k = i; k < Math.min(d.length, i + w); k++) e += d[k] * d[k]; top = Math.max(top, e / w); } return -0.7 + 10 * Math.log10(Math.max(top, 1e-9)); };
  // 16 bands x 8 slices, by single-bin transforms: a fingerprint of the timbre and its movement
  const F = Array.from({ length: 16 }, (_, i) => 70 * 2 ** (i * 0.46));
  const print = (d, dur) => { const v = []; const n = 1024; for (let t = 0; t < 8; t++) { const at = Math.floor((d.length - n) * Math.min(1, (t / 8) * (dur * R) / (d.length - n))); for (const f of F) { let re = 0, im = 0; for (let k = 0; k < n; k++) { const w = (0.5 - 0.5 * Math.cos((2 * Math.PI * k) / n)) * (d[at + k] || 0), a = (2 * Math.PI * f * k) / R; re += w * Math.cos(a); im += w * Math.sin(a); } v.push(Math.hypot(re, im)); } } return v; };
  const prints = {};
  for (const [name, s] of Object.entries(cfg.sounds)) {
    const len = s.files ? Math.max(...s.files.map((f) => host.buffers.get(f)?.duration || 0)) + 0.1 : 0.1 + Math.max(0, ...(s.layers || []).map((l) => (l.delay || 0) + (l.attack || 0.005) + (l.hold || 0) + (l.decay ?? 0.1) + (l.release ?? 0.05)));
    const d = await render(Math.max(0.3, len), (c) => { const a = new Audio(cfg); Object.assign(a, { ctx: c, noiseBuf: host.noiseBuf, pinkBuf: host.pinkBuf, buffers: host.buffers, master: c.createGain() }); a.master.gain.value = cfg.master; a.master.connect(c.destination); a.play(name); });
    let peak = 0, last = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak * 0.0056) last = i;
    const V = (prints[name] = print(d, last / R)); let a = 0, b = 0; V.forEach((v, i) => { a += v * F[i % 16]; b += v; });
    out.sons[name] = { lufs: +loudest(await weigh(d, false)).toFixed(1), small: +loudest(await weigh(d, true)).toFixed(1), peak: +db(peak).toFixed(1), dur: +(last / R).toFixed(2), bright: Math.round(a / (b || 1)), start: +Math.abs(d[1] - d[0] + d[0]).toFixed(3), end: +Math.abs(d[d.length - 1]).toFixed(3), file: !!s.files };
  }
  const norm = Object.entries(prints).map(([n, v]) => { const m = Math.max(...v), l = v.map((x) => Math.max(-40, db(x / m)) + 40), k = Math.hypot(...l) || 1; return [n, l.map((x) => x / k)]; });
  for (let i = 0; i < norm.length; i++) for (let j = i + 1; j < norm.length; j++) { const c = norm[i][1].reduce((a, v, k) => a + v * norm[j][1][k], 0); if (c > 0.95) out.alike.push([norm[i][0], norm[j][0], +c.toFixed(3)]); }
  out.alike.sort((a, b) => b[2] - a[2]);
  for (const [k, m] of Object.entries(cfg.music || {})) if (m.file) { const b = await (await import('/src/design/assets.js')).loadAudio(m.file, host.ctx); const d = b.getChannelData(0).slice(0, R * 20).map((v) => v * m.volume * cfg.master); out.musica[k] = { lufs: +loudest(await weigh(d, false), 3).toFixed(1), small: +loudest(await weigh(d, true), 3).toFixed(1), dur: +b.duration.toFixed(1) }; }
  Math.random = random;
  return JSON.stringify(out);
})()
