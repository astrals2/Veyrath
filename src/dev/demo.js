// ?demo : vitrine de animações. ↑/↓ escolhe, Enter repete, ←/→ gira, +/- aproxima, S câmera lenta.
export function startDemo({ animator, game, orbit, camera, player, hud, design }) {
  const moves = Object.keys(design.weapon?.moves || {});
  const roles = Object.keys(animator.roles).filter((r) => animator.roles[r] && !animator.roles[r].alias && !r.startsWith('move:'));
  const list = [...roles.map((r) => ({ label: r, role: r })), ...moves.map((m) => ({ label: `espada: ${m}`, move: m }))];
  game.sword = null; // a vitrine comanda a arma; a lógica de combate fica fora
  let i = 0, t = 0, yaw = 0.6, dist = 3.2, slow = 1;

  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:12px;top:12px;bottom:12px;width:220px;overflow:auto;background:#141226cc;color:#eee;font:13px/1.5 system-ui;padding:10px;border-radius:8px;z-index:50';
  document.body.appendChild(el);
  const draw = () => {
    el.innerHTML = '<b>Vitrine</b><br>↑↓ escolher · Enter repetir<br>←→ girar · +/- zoom · S lento<hr>'
      + list.map((x, k) => `<div data-k="${k}" style="cursor:pointer;padding:0 4px;${k === i ? 'background:#6a4fc0' : ''}">${x.label}</div>`).join('');
    el.querySelector(`[data-k="${i}"]`)?.scrollIntoView({ block: 'nearest' });
  };
  const select = (k) => {
    i = (k + list.length) % list.length; t = 0;
    const x = list[i];
    animator.demo = x.role || null;
    animator.demoT = 0;
    if (x.move) game.weapon?.play(x.move);
    else game.weapon?.sync('sheathed', 0);
    draw();
  };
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
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  hud.showOverlay(false);
  orbit.update = () => {
    const a = player.yaw + yaw;
    camera.position.set(player.pos.x + Math.sin(a) * dist, player.pos.y + 1.35, player.pos.z + Math.cos(a) * dist);
    camera.lookAt(player.pos.x, player.pos.y + 1.0, player.pos.z);
  };
  select(0);

  /** Chamado a cada quadro; devolve o dt já com a câmera lenta. */
  return (dt) => {
    const d = dt * slow;
    const x = list[i];
    t += d;
    animator.demoT = t;
    if (x.move) {
      const M = design.weapon.moves[x.move];
      const len = M.duration || M.keys?.[M.keys.length - 1]?.t || 1.2;
      if (t > len + 0.5) select(i);
      else game.weapon?.sync(x.move, Math.min(t, len));
    }
    return d;
  };
}
