/**
 * ?bench or ?bench=SECONDS — measures the real frame rate of this machine: a few places with the camera turning and one fight, then a panel
 * with the numbers. Resolution stays fixed (no governor) unless &auto is given. Nothing is saved to the player's game.
 */
import { tela } from '../core/tela.js';
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];

/** GPU time of whole frames, where the browser allows it. */
class GpuTimer {
  constructor(gl) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.open = []; this.ms = []; }
  begin() { if (!this.ext || this.open.length > 6) return; this.q = this.gl.createQuery(); this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.q); }
  end() {
    const { gl, ext } = this;
    if (this.q) { gl.endQuery(ext.TIME_ELAPSED_EXT); this.open.push(this.q); this.q = null; }
    while (this.open.length && gl.getQueryParameter(this.open[0], gl.QUERY_RESULT_AVAILABLE)) {
      const q = this.open.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) this.ms.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q);
    }
  }
}

export async function runBench({ update, composer, renderer, player, orbit, locations, game, grass, camera, root, governor, seconds = 6 }) {
  const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'não informada';
  const timer = new GpuTimer(gl), rows = [];
  game.enemies.onHurtPlayer = () => {};
  const go = (id) => {
    const L = locations.list.find((l) => l.id === id), w = locations.waypoints.find((q) => q.loc === L);
    if (w) player.spawnAt(w.pos.x + Math.sin(w.yaw) * 2, null, w.pos.z + Math.cos(w.yaw) * 2, w.yaw);
    orbit.snap(player.pos, player.yaw); grass.update(player.pos, camera.position, Infinity);
  };
  const places = ['avelume', 'trigo', 'quatro-fontes', 'nona-lua'].filter((id) => locations.list.some((l) => l.id === id)).map((id) => ({ name: id, start: () => go(id) }));
  places.push({ name: 'luta com 6 inimigos', start: () => {
    go(places[0].name);
    ['goblin', 'goblin', 'wolf', 'goblin_archer', 'skeleton', 'golem'].forEach((t, i) => {
      const a = (i / 6) * Math.PI * 2, x = player.pos.x + Math.sin(a) * 5, z = player.pos.z + Math.cos(a) * 5, e = game.enemies.spawn(t, x, player.pos.y, z); e.noloot = true;
    });
  } });
  const panel = document.createElement('div'); panel.className = 'hud-bench'; root.appendChild(panel);
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  for (const P of places) {
    panel.textContent = `Medindo: ${P.name}…`;
    P.start();
    for (let i = 0, s0 = performance.now(); i < 40 && performance.now() - s0 < 3000; i++) { update(1 / 60); composer.render(); await frame(); } // shaders and grass settle
    const wall = [], sim = [], draw = []; timer.ms.length = 0;
    const t0 = performance.now(); let last = await frame();
    renderer.info.autoReset = false; let calls = 0, tris = 0;
    while (performance.now() - t0 < seconds * 1000) {
      const now = await frame(), dt = now - last; last = now; wall.push(dt); governor?.push(dt);
      orbit.yaw += dt * 0.001; // the whole circle passes in front of the camera
      const a = performance.now(); update(Math.min(dt / 1000, 1 / 20));
      const b = performance.now(); renderer.info.reset(); timer.begin(); composer.render(); timer.end();
      draw.push(performance.now() - b); sim.push(b - a); calls = Math.max(calls, renderer.info.render.calls); tris = Math.max(tris, renderer.info.render.triangles);
    }
    renderer.info.autoReset = true;
    for (const l of [wall, sim, draw, timer.ms]) l.sort((x, y) => x - y);
    rows.push({ lugar: P.name, fps: +(1000 / pct(wall, 0.5)).toFixed(0), fps5piores: +(1000 / pct(wall, 0.95)).toFixed(0), quadroMs: +pct(wall, 0.5).toFixed(1), jogoMs: +pct(sim, 0.5).toFixed(1), desenhoMs: +pct(draw, 0.5).toFixed(1), gpuMs: timer.ms.length ? +pct(timer.ms, 0.5).toFixed(1) : null, chamadas: calls, triangulos: tris });
  }
  const res = { gpu, tela: `${tela.w}x${tela.h}`, escala: +renderer.getPixelRatio().toFixed(2), linhas: rows };
  const text = [`Placa: ${gpu}`, `Tela: ${res.tela} × ${res.escala}`, '', ...rows.map((r) => `${r.lugar}: ${r.fps} fps (5% piores: ${r.fps5piores}) · jogo ${r.jogoMs} ms · desenho ${r.desenhoMs} ms · placa ${r.gpuMs ?? '—'} ms · ${r.chamadas} chamadas · ${(r.triangulos / 1e6).toFixed(1)} M triângulos`)].join('\n');
  panel.innerHTML = '<h3>Teste de desempenho</h3><pre></pre><button class="hud-btn">Copiar resultado</button>';
  panel.querySelector('pre').textContent = text;
  panel.querySelector('button').onclick = (e) => navigator.clipboard?.writeText(text).then(() => { e.target.textContent = 'Copiado'; });
  console.log(`[bench] ${JSON.stringify(res)}`);
  return res;
}
