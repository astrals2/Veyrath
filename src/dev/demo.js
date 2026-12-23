// ?demo : vitrine de animações. ↑/↓ escolhe, Enter repete, ←/→ gira, +/- aproxima, S câmera lenta, C câmera do golpe.
import { cameraAt } from '../game/game.js';

const rad = (a) => (a * Math.PI) / 180;
const REACTION = /^(hurt|hurtBack|knockdown|getup|death)$/;

export function startDemo({ animator, game, orbit, camera, player, hud, design }) {
  const moves = Object.keys(design.weapon?.moves || {});
  const roles = Object.keys(animator.roles).filter((r) => animator.roles[r] && !animator.roles[r].alias && !r.startsWith('move:'));
  const list = [...roles.map((r) => ({ label: r, role: r })), ...moves.map((m) => ({ label: `espada: ${m}`, move: m }))];
  // reações também com a espada na mão
  for (const r of roles.filter((x) => REACTION.test(x))) list.push({ label: `espada: ${r}`, role: r, armed: true });
  game.sword = null; // a vitrine comanda a arma; a lógica de combate fica fora
  game.updateReaction = () => {};
  let i = 0, t = 0, yaw = 0.6, dist = 3.2, slow = 1, stop = 0, shake = 0, cine = true;
  const home = { pos: player.pos.clone(), yaw: player.yaw };

  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:12px;top:12px;bottom:12px;width:220px;overflow:auto;background:#141226cc;color:#eee;font:13px/1.5 system-ui;padding:10px;border-radius:8px;z-index:50';
  document.body.appendChild(el);
  const draw = () => {
    el.innerHTML = '<b>Vitrine</b><br>↑↓ escolher · Enter repetir<br>←→ girar · +/- zoom · S lento<br>C câmera do golpe<hr>'
      + list.map((x, k) => `<div data-k="${k}" style="cursor:pointer;padding:0 4px;${k === i ? 'background:#6a4fc0' : ''}">${x.label}</div>`).join('');
    el.querySelector(`[data-k="${i}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  const select = (k) => {
    i = (k + list.length) % list.length; t = 0; stop = 0;
    const x = list[i];
    player.pos.copy(home.pos); player.yaw = home.yaw; player.vel.set(0, 0, 0); player.drive = null;
    animator.demo = x.role || null;
    animator.demoT = 0;
    if (x.move) game.weapon?.play(x.move);
    else game.weapon?.sync(x.armed ? 'ready' : 'sheathed', 0);
    animator.reaction = x.armed ? { name: x.role, t: 0 } : null;
    if (x.role === 'getup') for (const r in animator.weights) animator.weights[r] = r === 'getup' ? 1 : 0; // continua do chão, não do idle
    const push = animator.roles[x.role]?.push;
    if (push) { const s = x.role === 'hurtBack' ? 1 : -1; step({ ...push, distance: push.distance * s }); }
    if (/^(stop|turn[LR])$/.test(x.role || '')) player.vel.set(Math.sin(home.yaw) * 5.35, 0, Math.cos(home.yaw) * 5.35);
    draw();
  };
  /** Avanço do golpe ou empurrão da reação, como no jogo. */
  const step = (L, from = 0) => { player.drive = { x: Math.sin(player.yaw), z: Math.cos(player.yaw), t: from, T: L.duration || 0.15, d: L.distance || 0 }; };
  el.addEventListener('click', (e) => { const k = e.target.dataset.k; if (k !== undefined) select(Number(k)); });
  addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowDown') select(i + 1);
    else if (k === 'ArrowUp') select(i - 1);
    else if (k === 'Enter') select(i);
    else if (k === 'ArrowLeft') yaw -= 0.25;
    else if (k === 'ArrowRight') yaw += 0.25;
    else if (k === '+' || k === '=') dist = Math.max(1, dist * 0.85);
    else if (k === '-') dist = Math.min(8, dist / 0.85);
    else if (k === 's' || k === 'S') slow = slow === 1 ? 0.25 : 1;
    else if (k === 'c' || k === 'C') cine = !cine;
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  hud.showOverlay(false);
  orbit.update = () => {
    const x = list[i], A = (cine && x.move && cameraAt(design.weapon.moves[x.move].camera, t)) || {};
    const a = home.yaw + yaw + rad(A.yaw || 0), d = Math.max(1.4, dist + (A.dist || 0)), p = rad(A.pitch || 0);
    // a mira acompanha o avanço, a câmera não gira com o corpo
    const s = shake * shake * 0.09, j = () => (Math.random() - 0.5) * 2 * s;
    camera.position.set(player.pos.x + Math.sin(a) * d * Math.cos(p) + j(), player.pos.y + 1.35 + (A.height || 0) + Math.sin(p) * d + j(), player.pos.z + Math.cos(a) * d * Math.cos(p) + j());
    camera.lookAt(player.pos.x, player.pos.y + 1.0 + (A.height || 0) * 0.6, player.pos.z);
    camera.rotateZ(rad(A.roll || 0));
    camera.fov = 45 + (A.fov || 0);
    camera.updateProjectionMatrix();
  };
  select(0);

  /** Chamado a cada quadro; devolve o dt já com a câmera lenta. */
  const tick = (dt) => {
    let d = dt * slow;
    const x = list[i];
    shake = Math.max(0, shake - dt * 3);
    stop -= d;
    player.driveRate = stop > 0 ? 0.05 : 1;
    const before = t;
    t += stop > 0 ? d * 0.05 : d;
    const crossed = (at) => at !== undefined && before < at && t >= at;
    animator.demoT = t;
    if (x.armed) { if (animator.reaction) animator.reaction.t = t;
      if (t >= animator.seconds(x.role) && !animator.roles[x.role].hold) { animator.reaction = null; animator.demo = null; } // volta à guarda
      game.weapon?.sync('ready', t); }
    if (/^turn[LR]$/.test(x.role || '')) {
      // a inversão que o controlador faz: velocidade a 37 m/s², giro amortecido a 15/s
      const s = x.role === 'turnL' ? 1 : -1, v = Math.max(-5.35, 5.35 - 37 * t);
      player.yaw = home.yaw + s * Math.PI * (1 - Math.exp(-15 * t));
      player.drive = { x: Math.sin(home.yaw), z: Math.cos(home.yaw), t: 0, T: 1, d: v / 2 };
    }
    if (x.move) {
      const M = design.weapon.moves[x.move];
      const len = M.duration || 1.2, total = M.loop ? len * 2 : len + 0.5;
      for (const L of [M.lunge].flat()) if (crossed(L?.t)) step(L, t - L.t - d);
      if (crossed([M.hit].flat()[0])) {
        stop = M.hitStop || 0; shake = M.shake || 0;
        const at = M.burstAt ?? 1.2, sx = Math.sin(player.yaw), sz = Math.cos(player.yaw);
        if (M.burst) game.vfx.emit(M.burst, player.pos.clone().add({ x: sx * at, y: 0.1, z: sz * at }), [sx, 0.6, sz]);
      }
      if (t > total) select(i);
      else game.weapon?.sync(x.move, M.loop ? t : Math.min(t, len));
    } else if (x.role && (animator.roles[x.role].push || /^(stop|turn|getup)/.test(x.role)) && t > animator.seconds(x.role) + 0.6) select(i);
    return d;
  };
  /** window.__demo.select('espada: slash1') ou .view(ângulo, distância), para capturas. */
  tick.select = (label) => select(Math.max(0, list.findIndex((x) => x.label === label)));
  tick.view = (a, d) => { yaw = a ?? yaw; dist = d ?? dist; };
  tick.list = list.map((x) => x.label);
  return tick;
}
