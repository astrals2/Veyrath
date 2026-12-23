// ?demo : vitrine de animações. ↑/↓ escolhe, Enter repete, ←/→ gira, +/- aproxima, S câmera lenta.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadModel } from '../design/assets.js';

const REACTION = /^(hurt|hurtBack|knockdown|getup|death)$/;

export function startDemo({ scene, animator, game, orbit, camera, player, hud, design }) {
  const moves = Object.keys(design.weapon?.moves || {});
  const roles = Object.keys(animator.roles).filter((r) => animator.roles[r] && !animator.roles[r].alias && !r.startsWith('move:'));
  const list = [...roles.map((r) => ({ label: r, role: r })), ...moves.map((m) => ({ label: `espada: ${m}`, move: m }))];
  // reações também com a espada na mão
  for (const r of roles.filter((x) => REACTION.test(x))) list.push({ label: `espada: ${r}`, role: r, armed: true });
  // inimigos, chefes e NPCs: todos os clipes de cada modelo (os golpes no tempo do jogo)
  for (const [group, all] of [['inimigo', design.enemies?.enemies], ['npc', design.npcs?.npcs]]) for (const [id, d] of Object.entries(all || {})) {
    const add = (name, clip, m) => { if (!list.some((x) => x.body === d && x.clip === clip && x.name === name)) list.push({ label: `${group} ${id.split('/').pop()}: ${name}`, body: d, clip, name, m }); };
    for (const [role, clip] of Object.entries(d.animations || {})) if (!/^attack/.test(role)) add(role, clip);
    for (const [n, m] of Object.entries(d.moves || {})) if (m.clip) add(`golpe ${n}`, m.clip, m);
    for (const n of d.work || []) add(n, n);
  }
  let beast = null;
  const hero = player.model;
  const showBeast = async (x) => {
    if (beast && beast.d !== x?.body) { beast.o.removeFromParent(); beast = null; }
    if (hero) hero.visible = !x;
    if (!x) return;
    if (!beast) {
      const g = await loadModel(x.body.model);
      if (list[i] !== x) return;
      const o = clone(g.scene); o.scale.setScalar(x.body.scale ?? 1); o.position.copy(home.pos); o.rotation.y = home.yaw; o.traverse((c) => { c.frustumCulled = false; });
      scene.add(o); beast = { d: x.body, o, mix: new THREE.AnimationMixer(o), clips: g.animations };
    }
    beast.mix.stopAllAction();
    const c = THREE.AnimationClip.findByName(beast.clips, x.clip);
    if (!c) return;
    beast.a = beast.mix.clipAction(c).reset(); beast.a.setLoop(x.m || /^(hit|stagger|knock|getup|death|takeoff|land|greet|strike|block|roar)/.test(x.name) ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); beast.a.clampWhenFinished = true; beast.a.play(); beast.t = 0; beast.m = x.m;
  };
  const stepBeast = (dt) => {
    if (!beast?.a) return;
    if (beast.m) { // aviso até 45% do clipe, golpe até 65%
      let t = (beast.t += dt), k = 0; const T = [beast.m.telegraph, beast.m.active, beast.m.recover], cut = [0, 0.45, 0.65, 1];
      while (k < 2 && t > T[k]) t -= T[k++];
      beast.a.time = (cut[k] + (cut[k + 1] - cut[k]) * Math.min(1, t / T[k])) * beast.a.getClip().duration; dt = 0;
    }
    beast.mix.update(dt);
  };
  game.sword = null; // a vitrine comanda a arma; a lógica de combate fica fora
  let i = 0, t = 0, yaw = 0.6, dist = 3.2, slow = 1, stop = 0, shake = 0;
  const home = { pos: player.pos.clone(), yaw: player.yaw };

  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:12px;top:12px;bottom:12px;width:220px;overflow:auto;background:#141226cc;color:#eee;font:13px/1.5 system-ui;padding:10px;border-radius:8px;z-index:50';
  document.body.appendChild(el);
  const draw = () => {
    el.innerHTML = '<b>Vitrine</b><br>↑↓ escolher · Enter repetir<br>←→ girar · +/- zoom · S lento<hr>'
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
    showBeast(x.body ? x : null);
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
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  hud.showOverlay(false);
  orbit.update = () => {
    const a = home.yaw + yaw, d = Math.max(1.4, dist);
    // a mira acompanha o avanço, a câmera não gira com o corpo
    const s = shake * shake * 0.09, j = () => (Math.random() - 0.5) * 2 * s;
    camera.position.set(player.pos.x + Math.sin(a) * d + j(), player.pos.y + 1.35 + j(), player.pos.z + Math.cos(a) * d + j());
    camera.lookAt(player.pos.x, player.pos.y + 1.0, player.pos.z);
    camera.fov = 45;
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
    stepBeast(d);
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
  tick.beast = () => beast;
  tick.list = list.map((x) => x.label);
  return tick;
}
