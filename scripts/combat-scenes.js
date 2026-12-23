// Scenes for scripts/combat-shots.mjs, run inside the page. Each one returns nothing (page screenshot) or a canvas (contact sheet).
(() => {
  const g = window.__game, G = g.game, p = g.player, S = (window.__scenes = {});
  const DT = 1 / 60;
  window.requestAnimationFrame = () => 0; // the scenes drive the clock; no frame is rendered in between
  let cam = null;
  const orbitUpdate = g.orbit.update;
  g.orbit.update = (...a) => { orbitUpdate(...a); if (cam) applyCam(); };
  function applyCam() {
    const c = g.camera, t = cam.target ? cam.target() : [p.pos.x, p.pos.y, p.pos.z], y = cam.yaw;
    c.fov = cam.fov || 40; c.updateProjectionMatrix();
    c.position.set(t[0] + Math.sin(y) * cam.dist, t[1] + cam.h, t[2] + Math.cos(y) * cam.dist);
    const floor = g.terrain.heightAt(c.position.x, c.position.z) + 0.3;
    if (c.position.y < floor) c.position.y = floor;
    c.lookAt(t[0], t[1] + (cam.look ?? 1), t[2]); c.updateMatrixWorld();
  }
  const step = (s, each) => { for (let i = 0, n = Math.max(1, Math.round(s / DT)); i < n; i++) { each?.(i * DT); g.step(DT); } };
  const until = (f, max = 6) => { let t = 0; while (!f() && t < max) { g.step(DT); t += DT; } return t; };
  /** Clean stage: no enemies, hero healthy at a spot facing `yaw`. */
  function stage(x = -60, z = 200, yaw = 0) {
    cam = null; G.enemies.clearAll?.(); G.enemies.random = false; G.dead = 0; G.hp = G.maxHp; G.invuln = 0;
    g.input.held = () => false; g.input.tapped = () => false;
    window.__auto.axes = () => ({ x: 0, y: 0 });
    p.spawnAt(x, null, z, yaw); g.orbit.snap(p.pos, yaw); step(0.2);
    for (const el of document.querySelectorAll('.hud-hint,.hud-hints')) el.style.display = 'none';
  }
  const spawn = (type, ahead = 5, side = 0) => {
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), x = p.pos.x + s * ahead + c * side, z = p.pos.z + c * ahead - s * side;
    const e = G.enemies.spawn(type, x, g.terrain.heightAt(x, z), z); e.yaw = p.yaw + Math.PI; e.noloot = true; return e;
  };
  const view = (dist, h, yaw, look, target, fov) => { cam = { dist, h, yaw, look, target, fov }; };
  const mid = (e, k = 0.5) => () => [p.pos.x + (e.pos.x - p.pos.x) * k, p.pos.y, p.pos.z + (e.pos.z - p.pos.z) * k];
  const at = (e) => () => [e.pos.x, e.pos.y, e.pos.z];
  /** Contact sheet: frames = [[label, advance()], ...] */
  function sheet(frames, cols = 4, w = 480, h = 360) {
    const c = document.createElement('canvas'); c.width = cols * w; c.height = Math.ceil(frames.length / cols) * h;
    const x = c.getContext('2d'), cv = g.renderer.domElement;
    frames.forEach(([label, go], i) => {
      go(); applyCam(); g.composer.render();
      const s = Math.min(cv.width / w, cv.height / h), sw = w * s, sh = h * s, X = (i % cols) * w, Y = Math.floor(i / cols) * h;
      x.drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, X, Y, w, h);
      x.font = '600 15px sans-serif'; x.fillStyle = '#000a'; x.fillRect(X, Y, x.measureText(label).width + 12, 22); x.fillStyle = '#fff'; x.fillText(label, X + 6, Y + 16);
    });
    return c;
  }
  Object.assign(window, { __k: { g, G, p, S, step, until, stage, spawn, view, mid, at, sheet, applyCam } });
  window.__runScene = async (name) => {
    const t0 = performance.now(), r = await S[name](), t1 = performance.now();
    if (r instanceof HTMLCanvasElement) return { png: r.toDataURL('image/png'), info: r.info };
    applyCamIf(); g.composer.render();
    return { info: { sim: Math.round(t1 - t0), render: Math.round(performance.now() - t1), ...r } };
  };
  const applyCamIf = () => { if (cam) { g.step(0.0001); } };

  const ALL = Object.keys(g.design.enemies.enemies);
  S.linha = () => { // every enemy side by side
    stage(); let x = -13; const list = ALL.map((t) => { const e = spawn(t, 9, x); x += t === 'golem' || t === 'dragon_young' ? 3.6 : t === 'goblin_chief' ? 3 : 2; return e; });
    G.enemies.updateEnemy0 = G.enemies.updateEnemy; step(0.1); view(17, 5, 0.0, 1, null, 60);
  };
})();
