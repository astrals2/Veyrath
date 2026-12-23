// Contact sheet of the NPCs in the real game (SHOT_EVAL / Playwright evaluate). window.__sheet = { ids, roles, cell, cols, dist, t, side }
// roles: one column per role ('idle', 'walk', 'talk', ...); without it each NPC takes one cell in 'idle'.
(async () => {
  const G = window.__game, { npcs } = G.game, O = window.__sheet || {}, roles = O.roles || ['idle'];
  const list = npcs.list.filter((n) => !O.ids || O.ids.includes(n.id)), cw = O.cell?.[0] || 300, ch = O.cell?.[1] || 420;
  const cols = O.cols || (roles.length > 1 ? roles.length : 7), rows = Math.ceil((list.length * roles.length) / cols);
  const out = document.createElement('canvas'); out.width = cols * cw; out.height = rows * ch;
  const c = out.getContext('2d'), R = G.renderer, cam = G.camera, keep = cam.aspect;
  let k = 0;
  for (const n of list) {
    n.object.visible = true;
    G.player.spawnAt(n.home.x + Math.sin(n.homeYaw) * 9, null, n.home.z + Math.cos(n.homeYaw) * 9, 0);
    G.step(0.03); G.step(0.03);
    n.pos.copy(n.home); n.yaw = n.homeYaw; n.lookX = n.lookY = 0; n.say = null;
    for (const r of roles) {
      npcs.play(n, r, 0); const steps = Math.round((O.t ?? 0.6) / 0.05);
      for (let i = 0; i < steps; i++) npcs.settle(n, 0.05, { x: n.pos.x + Math.sin(n.yaw) * 20, y: n.pos.y, z: n.pos.z + Math.cos(n.yaw) * 20 }, 20);
      n.object.updateMatrixWorld(true);
      const d = O.dist || 3.3, a = n.yaw + (O.side ?? 0.35), y = n.pos.y + n.height * 0.5;
      cam.position.set(n.pos.x + Math.sin(a) * d, y + 0.25, n.pos.z + Math.cos(a) * d); cam.lookAt(n.pos.x, y, n.pos.z);
      cam.clearViewOffset(); cam.updateMatrixWorld(true);
      G.hero.root.visible = false; G.composer.render(); G.hero.root.visible = true;
      const s = R.domElement, h = s.height, w = Math.min(s.width, (h * cw) / ch), x = (k % cols) * cw, yy = Math.floor(k / cols) * ch;
      c.drawImage(s, (s.width - w) / 2, 0, w, h, x, yy, cw, ch);
      c.fillStyle = 'rgba(10,20,40,.75)'; c.fillRect(x, yy + ch - 22, cw, 22); c.fillStyle = '#fff'; c.font = '14px sans-serif'; c.fillText(`${n.id.split('/')[1]}${roles.length > 1 ? ` · ${r}` : ''}`, x + 6, yy + ch - 6);
      k++;
    }
  }
  cam.aspect = keep;
  return out.toDataURL('image/png');
})()
