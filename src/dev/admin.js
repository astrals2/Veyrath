/**
 * Testing panel (F10 or the key under Esc; on a phone, the button of ?admin=1). Loaded only in development or with ?admin=1 (SCHEMA §47).
 * It is a tool, not a lock: anybody who knows the address opens it, and the game runs on the player's machine anyway.
 * The hooks wrap methods of the live objects and do nothing while their switch is off, so the game knows nothing about this file.
 */
import './admin.css';
import * as THREE from 'three';
import { ENEMIES, SHOP } from '../game/catalog.js';
import { damp, dampAngle } from '../util/noise.js';
import * as Save from './adminSave.js';
import * as Estado from './estado.js';
import { Caixas } from './caixas.js';

const NADA = [0, 0], TAMPA = [0, 0];
const RITMOS = [0.1, 0.25, 0.5, 1, 2], QUADRO = 1 / 60;
const CLIPES = { idle: 'parado', walk: 'andar', run: 'correr', sprint: 'correr muito', jump: 'pular', fall: 'cair', land: 'aterrissar', dash: 'dash', swim: 'nadar', talk: 'conversar', greet: 'saudar', flee: 'fugir', hide: 'esconder', strike: 'golpe', gesture: 'gesto', work: 'ofício', hit: 'atingido', hurt: 'atingida', death: 'morrer', move: 'andar', fly: 'voar', attack: 'ataque', stagger: 'atordoado', climb: 'escalar' };
const nomeClipe = (r) => (CLIPES[r] ? `${CLIPES[r]} (${r})` : r.replace(/^move:/, 'golpe: ').replace(/^idle:/, 'parado: '));
const horas = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;

export function criarAdmin(C) {
  const { game, player, orbit, camera, renderer, terrain, locations, animator, input } = C;
  const h = game.aventura.h, E = game.enemies, D = game.design, N = game.npcs;
  const S = { deus: false, folego: false, foco: false, voar: false, veloz: 1, ritmo: 1, pausa: false, quadros: 0, gelo: false, caixas: false, livre: false, semHud: false, numeros: false, relogio: false, clima: false };
  let aberto = false, sairSalvo = false;
  const caixas = new Caixas(game, C.scene);

  // ------------------------------------------------------------------ hooks into the game
  const hurt = game.hurt.bind(game);
  game.hurt = (...a) => (S.deus ? null : hurt(...a));
  const strike = game.strike.bind(game);
  game.strike = (move, i = 0, last = true) => {
    if (S.caixas) {
      const M = move === 'impacto' ? D.weapon.moves.air?.plunge : D.weapon?.moves[move], b = M?.box;
      caixas.golpe((Array.isArray(b) ? b[Math.min(i, b.length - 1)] : b) || { shape: 'cone', range: 2.5, angle: 130 });
    }
    return strike(move, i, last);
  };
  const andar = player.update.bind(player), M0 = player.M;
  player.update = (dt, inp, basis, time) => (S.voar ? voar(dt, inp, basis, time) : andar(dt, inp, basis, time));
  const _v = new THREE.Vector3();
  function voar(dt, inp, basis, time = player.time + dt) {
    const p = player, a = inp.axes();
    p.time = time;
    p.justJumped = p.justDashed = p.justLeapt = p.justMantled = p.justGrabbed = p.justClimbJumped = false;
    p.swimming = p.gliding = p.sliding = p.wishing = false; p.climbing = p.mantling = p.drive = null; p.dashTime = 0; p.grounded = true; p.vel.set(0, 0, 0);
    _v.set(0, 0, 0).addScaledVector(basis.forward, a.y).addScaledVector(basis.right, a.x);
    if (_v.lengthSq() > 0.01) p.yaw = dampAngle(p.yaw, Math.atan2(_v.x, _v.z), 10, dt);
    _v.y = (inp.jumpHeld() ? 1 : 0) - (inp.held('walk') ? 1 : 0);
    p.pos.addScaledVector(_v, dt * 12 * S.veloz * (inp.sprintHeld() ? 3 : 1));
    const lim = terrain.half * 0.98;
    p.pos.x = Math.max(-lim, Math.min(lim, p.pos.x)); p.pos.z = Math.max(-lim, Math.min(lim, p.pos.z));
    p.pos.y = Math.max(p.pos.y, terrain.heightAt(p.pos.x, p.pos.z));
    p.sync(dt);
  }
  function porVoo(v) {
    if (v && player.boating) C.sairDoBarco();
    S.voar = v;
    if (v) { player.pos.y += 1.5; return; }
    const { x, z } = player.pos;
    if (locations.collision.blocked(x, z, 0.4)) player.spawnAt(x, null, z); else player.grounded = false;
  }
  function porVelocidade(k) {
    S.veloz = k;
    player.M = k === 1 ? M0 : { ...M0, ...Object.fromEntries(['walkSpeed', 'runSpeed', 'sprintSpeed', 'swimSpeed'].filter((q) => M0[q]).map((q) => [q, M0[q] * k])) };
  }

  // people and enemies that hold a pose or stand frozen
  const pensar = N.think.bind(N);
  N.think = (n, ...a) => { if (!n.posando) return pensar(n, ...a); if (n.role !== n.posando || n.action.time >= n.action.getClip().duration) N.play(n, n.posando); };
  function gelado(dt) { const A = this.actor; A.flash = Math.max(0, A.flash - dt); A.invuln = Math.max(0, A.invuln - dt); this.sync(0); return true; }
  function posado(dt) { if (this.anim !== this.actions?.[this.posando]) this.play(this.posando); this.sync(dt); return true; }
  const lutar = E.update.bind(E);
  E.update = (dt, ...a) => {
    for (const e of E.list) {
      const u = e.dead ? null : e.posando ? posado : S.gelo ? gelado : null;
      if (u) e.update = u; else if (Object.hasOwn(e, 'update')) delete e.update;
    }
    lutar(dt, ...a);
  };

  // ------------------------------------------------------------------ poses
  let pose = null; // { quem: 'heroi'|npc|enemy, papel }
  function parar() {
    if (!pose) return;
    if (pose.quem === 'heroi') { animator.demo = null; if (pose.espada) { game.sword = pose.espada; game.sword.cancel(); } game.weapon?.stow?.(); } else { pose.quem.posando = null; if (pose.quem.play) pose.quem.play('idle'); else N.play(pose.quem, 'idle'); }
    pose = null;
  }
  function posar(quem, papel) {
    parar();
    pose = { quem, papel, t: 0 };
    if (quem === 'heroi') {
      pose.espada = game.sword; game.sword = null;
      if (papel.startsWith('espada:')) { pose.golpe = papel.slice(7); game.weapon.play(pose.golpe); } else { game.weapon?.sync('sheathed', 0); animator.demo = papel; animator.demoT = 0; }
    } else quem.posando = papel;
  }
  function passoPose(dt) {
    if (pose?.quem !== 'heroi') { if (pose?.quem.actor && !E.list.includes(pose.quem)) pose = null; return; }
    pose.t += dt; animator.demoT = pose.t;
    if (pose.golpe) { const m = D.weapon.moves[pose.golpe], T = m.duration || 1.2; if (pose.t > (m.loop ? T * 2 : T + 0.5)) { pose.t = 0; game.weapon.play(pose.golpe); } }
  }

  // ------------------------------------------------------------------ free camera
  const cam = { yaw: 0, pitch: 0.3, dist: 5, off: new THREE.Vector3(), alvo: new THREE.Vector3() };
  const vidro = document.createElement('div'); vidro.className = 'adm-camera'; document.body.append(vidro);
  const seguir = orbit.update.bind(orbit);
  orbit.update = (dt, ...a) => (S.livre ? camera_(dt) : seguir(dt, ...a));
  function camera_(dt) {
    const q = pose && pose.quem !== 'heroi' ? pose.quem : player, k = dt * Math.max(4, cam.dist), d = (c) => teclas.has(c);
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), fr = (d('KeyW') ? 1 : 0) - (d('KeyS') ? 1 : 0), la = (d('KeyD') ? 1 : 0) - (d('KeyA') ? 1 : 0);
    cam.off.x += (-s * fr + c * la) * k; cam.off.z += (-c * fr - s * la) * k; cam.off.y += ((d('KeyE') ? 1 : 0) - (d('KeyQ') ? 1 : 0)) * k;
    cam.alvo.copy(q.pos).add(cam.off); cam.alvo.y += (q.alt || 0) + (q === player ? 1 : (q.height || 1.8) * 0.55);
    const cp = Math.cos(cam.pitch);
    camera.position.set(cam.alvo.x + s * cp * cam.dist, cam.alvo.y + Math.sin(cam.pitch) * cam.dist, cam.alvo.z + c * cp * cam.dist);
    camera.position.y = Math.max(camera.position.y, terrain.heightAt(camera.position.x, camera.position.z) + 0.15);
    camera.lookAt(cam.alvo); camera.updateMatrixWorld();
  }
  function porCamera(v) {
    if (v === S.livre) return;
    S.livre = v; vidro.classList.toggle('on', v); teclas.clear();
    if (v) { cam.yaw = orbit.yaw; cam.pitch = Math.max(0.05, orbit.pitch); cam.dist = 5; cam.off.set(0, 0, 0); if (!aberto) input.unlock(); } else { orbit.snap(player.pos, orbit.yaw - Math.PI); if (!aberto) C.fechar(); }
  }
  const teclas = new Set(), dedos = new Map();
  vidro.addEventListener('pointerdown', (e) => { vidro.setPointerCapture(e.pointerId); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey }); });
  vidro.addEventListener('pointermove', (e) => {
    const f = dedos.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y, outro = [...dedos.entries()].find(([id]) => id !== e.pointerId)?.[1], arrastar = (k) => {
      const m = cam.dist * 0.0016 * k; cam.off.x -= Math.cos(cam.yaw) * dx * m; cam.off.z += Math.sin(cam.yaw) * dx * m; cam.off.y += dy * m;
    };
    if (outro) { // two fingers: closer, farther and sideways
      const a = Math.hypot(f.x - outro.x, f.y - outro.y), b = Math.hypot(e.clientX - outro.x, e.clientY - outro.y);
      if (a > 10 && b > 10) cam.dist = Math.max(0.6, Math.min(120, cam.dist * (a / b)));
      arrastar(0.5);
    } else if (f.pan) arrastar(1); else { cam.yaw -= dx * 0.006; cam.pitch = Math.max(-1.2, Math.min(1.5, cam.pitch + dy * 0.005)); }
    f.x = e.clientX; f.y = e.clientY;
  });
  for (const ev of ['pointerup', 'pointercancel']) vidro.addEventListener(ev, (e) => dedos.delete(e.pointerId));
  vidro.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = Math.max(0.6, Math.min(120, cam.dist * Math.exp(Math.sign(e.deltaY) * 0.12))); }, { passive: false });

  // ------------------------------------------------------------------ actions
  const aFrente = (d) => { const a = orbit.yaw + Math.PI; return [player.pos.x + Math.sin(a) * d, player.pos.z + Math.cos(a) * d]; };
  function criar(tipo, n = 1) {
    const def = ENEMIES[tipo], out = [];
    for (let i = 0; i < n; i++) {
      let [x, z] = aFrente(5 + def.radius * 2); const lado = (i - (n - 1) / 2) * (def.radius * 2 + 1), a = orbit.yaw + Math.PI;
      x += Math.cos(a) * lado; z -= Math.sin(a) * lado;
      const e = E.spawn(tipo, x, E.ground(x, z, player.pos.y + 1), z);
      e.yaw = orbit.yaw; e.noloot = true; e.sync(0); out.push(e);
    }
    return out;
  }
  function matar() {
    let n = 0;
    for (const e of [...E.list]) { if (e.dead) continue; delete e.update; e.posando = null; e.downed = false; e.actor.invuln = 0; if (e.hurt({ damage: 1e7, poise: 0, heavy: true, dx: 0, dz: 1, knock: 0, final: true })) n++; }
    return n;
  }
  const comFases = () => E.list.filter((e) => !e.dead && e.D.phases?.length > 1).sort((a, b) => a.pos.distanceToSquared(player.pos) - b.pos.distanceToSquared(player.pos))[0];
  function fase(e, i) {
    const A = e.actor, P = e.D.phases;
    for (const b of e.hidden || []) b.scale.setScalar(1);
    e.hidden = null; E.fx.stop(e.auraFx); e.auraFx = null; e.drop(); A.set('aggro');
    A.hp = Math.max(1, Math.round(A.maxHp * (i ? P[i].below : 1))); A.phase = i;
    for (let k = 1; k <= i; k++) e.onPhase(k);
  }
  function irPara(x, z, y = null, yaw = player.yaw) { C.teleport({ pos: new THREE.Vector3(x - Math.sin(yaw) * 1.8, 0, z - Math.cos(yaw) * 1.8), yaw }); if (y !== null) { player.pos.y = y; player.sync(0); } orbit.snap(player.pos, player.yaw); }
  function irAoLocal(L) { const wp = locations.waypoints.find((w) => w.loc === L); if (wp) C.teleport(wp); else irPara(L.position[0], L.position[1]); }
  function irAPessoa(n) { player.spawnAt(n.pos.x + Math.sin(n.yaw) * 2, null, n.pos.z + Math.cos(n.yaw) * 2, n.yaw + Math.PI); if (Math.abs(player.pos.y - n.pos.y) > 1.5) player.pos.y = n.pos.y; player.sync(0); orbit.snap(player.pos, player.yaw); C.grass.update(player.pos, player.pos, Infinity); }
  function conhecer(L, v) {
    const s = locations.state, w = locations.waypoints.find((q) => q.loc === L);
    for (const l of [s.discovered, s.waypoints]) { const i = l.indexOf(L.id); if (i >= 0) l.splice(i, 1); }
    if (v) { s.discovered.push(L.id); if (w) s.waypoints.push(L.id); }
    if (w) w.active = v;
  }
  const mexeu = () => { // the story changed under the game's feet
    const f = Estado.final(h), T = game.tempo;
    if (T && (T.save.final || null) !== f) { if (f) T.escolher(f); else delete T.save.final; }
    for (const l of Object.keys(D.enigmas || {})) game.aventura.luzEnigma(l);
    h.mudou(); game.applyRewards(); game._goals = null;
  };
  const efeitos = (e) => { if (e) game.aventura.executar(h.aplicar(e, game.aventura.hoje), 'Teste'); mexeu(); };
  /** The game must not write over what was just placed. */
  function recarregar() { sairSalvo = true; game.persist = () => {}; locations.save = () => {}; location.reload(); }
  function copiar(motivo) { game.persist(); locations.save(); try { return Save.copiar(localStorage, motivo); } catch { dizer('Sem espaço para guardar a cópia do save.', true); return false; } }

  // ------------------------------------------------------------------ interface
  const el = document.createElement('section'); el.className = 'adm'; el.setAttribute('aria-label', 'Painel de administrador');
  const ver = []; // refreshers of the tab on screen
  const cria = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k !== null)); return e; };
  let recadoT = 0;
  const recado = cria('div', { className: 'recado' }); recado.setAttribute('role', 'status');
  function dizer(t, erro = false) { recado.textContent = t; recado.classList.toggle('erro', erro); clearTimeout(recadoT); if (!erro) recadoT = setTimeout(() => { recado.textContent = ''; }, 6000); }
  const agir = (fn) => () => { try { const t = fn(); if (typeof t === 'string') dizer(t); } catch (e) { if (!e.recado) console.error(e); dizer(e.message, true); } atualizar(); };
  const botao = (txt, fn, o = {}) => { const b = cria('button', { type: 'button', textContent: txt, onclick: agir(fn), ...o }); return b; };
  /** Asks for a second tap. */
  const perigo = (txt, sim, fn) => { let t = 0; const b = cria('button', { type: 'button', textContent: txt, className: 'perigo' }); const volta = () => { t = 0; b.textContent = txt; b.classList.remove('certeza'); }; b.onclick = () => { if (!t) { t = setTimeout(volta, 4000); b.textContent = sim; b.classList.add('certeza'); return; } clearTimeout(t); volta(); agir(fn)(); }; return b; };
  const chave = (txt, ler, por, o = {}) => { const b = botao(txt, () => por(!ler()), o); ver.push(() => b.setAttribute('aria-pressed', !!ler())); return b; };
  const escolha = (ops, ler, por) => ops.map(([v, t]) => { const b = botao(t, () => por(v)); ver.push(() => b.setAttribute('aria-pressed', ler() === v)); return b; });
  const grade = (...k) => cria('div', { className: 'grade' }, ...k.flat());
  const linha = (t, sub, ...k) => cria('div', { className: 'linha' }, cria('span', {}, t, sub ? cria('small', { textContent: sub }) : null), ...k.flat());
  const vivo = (texto, l) => { ver.push(() => { l.querySelector('small').textContent = texto(); }); return l; };
  const h3 = (t) => cria('h3', { textContent: t });
  const p = (t) => cria('p', { textContent: t });
  const contador = (t, sub, ler, por) => { const v = cria('span', { className: 'valor' }); ver.push(() => { v.textContent = ler(); }); return linha(t, sub, botao('−', () => por(ler() - 1), { ariaLabel: `${t}: tirar um` }), v, botao('+', () => por(ler() + 1), { ariaLabel: `${t}: somar um` })); };
  const lista = (rot, ops, valor, mudou) => { const s = cria('select', { ariaLabel: rot }); for (const [v, t] of ops) s.append(cria('option', { value: v, textContent: t })); if (valor !== undefined) s.value = valor; s.onchange = () => { try { mudou?.(s.value); } catch (e) { console.error(e); dizer(e.message, true); } atualizar(); }; return s; };
  const dobra = (t, ...k) => cria('details', {}, cria('summary', { textContent: t }), ...k.flat());
  const guardado = {}; // what the lists had chosen, kept between tabs

  const ABAS = {
    jogador: ['Jogador', () => [
      h3('Ajudas'),
      grade(
        chave('Modo deus', () => S.deus, (v) => { S.deus = v; if (v) game.hp = game.maxHp; }), chave('Fôlego infinito', () => S.folego, (v) => { S.folego = v; }), chave('Foco infinito', () => S.foco, (v) => { S.foco = v; }),
        chave('Voar e atravessar', () => S.voar, porVoo), botao('Curar tudo', () => { game.hp = game.maxHp; player.stamina = player.staminaMax; player.exhausted = false; game.focus.value = game.focus.max; return 'Vida, fôlego e foco cheios.'; }),
      ),
      p(input.toque ? 'Voando: Pular sobe, Passo desce, Correr acelera.' : 'Voando: Espaço sobe, C desce, Shift acelera.'),
      h3('Velocidade'), grade(escolha([[0.5, '0,5×'], [1, 'Normal'], [2, '2×'], [4, '4×']], () => S.veloz, porVelocidade)),
      h3('Bolsa'),
      linha('Mikis', null, cria('span', { className: 'valor', textContent: '' }), botao('+100', () => { game.earn(100, 'Teste'); }), botao('+1000', () => { game.earn(1000, 'Teste'); }), botao('Zerar', () => { game.wallet.s.mikis = 0; game.persist(); })),
      contador('Poções', null, () => game.save.wallet.potions, (v) => { game.save.wallet.potions = Math.max(0, v); game.persist(); }),
      chave('Licença de barco', () => !!game.save.license, (v) => { game.save.license = v; game.persist(); }),
      h3('Itens'), ...Object.entries(D.interacoes.itens).map(([id, i]) => contador(i.nome, i.uso, () => h.item(id), (v) => { h.s.itens[id] = Math.max(0, v); mexeu(); })),
      h3('Melhorias'), ...SHOP.filter((i) => i.id !== 'potion').map((i) => contador(i.name, `até ${i.max}`, () => game.wallet.count(i.id), (v) => { game.wallet.s.bought[i.id] = Math.max(0, Math.min(i.max, v)); game.persist(); game.applyUpgrades(); game.hp = game.hp; })),
      h3('Golpes ganhos na história'), grade(Object.entries(D.recompensas.golpes).map(([id, r]) => chave(r.nome, () => h.tem(id), (v) => { Estado.porRecompensa(h, id, v); mexeu(); }))),
      ...[['laminas', 'Efeito da lâmina', 'Azul comum'], ['planador', 'Pano do planador', 'Pano comum']].flatMap(([tipo, t, nada]) => [h3(t), grade(
        ...escolha([[null, nada], ...Object.entries(D.recompensas[tipo]).map(([id, r]) => [id, r.nome])], () => h.s.uso[tipo] || null, (id) => { if (id) Estado.porRecompensa(h, id, true); h.usar(tipo, id); mexeu(); return id ? `${D.recompensas[tipo][id].nome} em uso.` : undefined; }))]),
    ]],
    mundo: ['Mundo', () => {
      const L = [...locations.list].sort((a, b) => a.name.localeCompare(b.name)), loc = () => L.find((l) => l.id === (guardado.local ||= L[0].id)), gente = [...N.list].sort((a, b) => a.name.localeCompare(b.name));
      const T = game.tempo, hv = cria('span', { className: 'valor' }), hr = cria('input', { type: 'range', min: 0, max: 23.95, step: 0.05, ariaLabel: 'Hora do dia', oninput: () => { T.jump = null; T.save.hora = Number(hr.value); T.apply(); atualizar(); } });
      ver.push(() => { if (T) { hv.textContent = horas(T.hora); if (document.activeElement !== hr || !hr.matches(':active')) hr.value = T.hora; } });
      return [
        h3('Teleporte'), lista('Local', L.map((l) => [l.id, l.name]), loc().id, (v) => { guardado.local = v; }),
        grade(botao('Ir para o local', () => { irAoLocal(loc()); return `Você está em ${loc().name}.`; }), chave('No mapa', () => locations.isDiscovered(loc().id), (v) => { conhecer(loc(), v); locations.save(); })),
        lista('Pessoa', gente.map((n) => [n.id, n.name]), (guardado.gente ||= gente[0].id), (v) => { guardado.gente = v; }),
        grade(botao('Ir até a pessoa', () => { const n = N.list.find((q) => q.id === guardado.gente); irAPessoa(n); return `Você está com ${n.name}.`; }), botao('Voltar ao início', () => irPara(...game.spawnPoint))),
        h3('Mapa'), grade(botao('Descobrir tudo', () => { for (const l of L) conhecer(l, true); locations.save(); return 'Mapa inteiro descoberto, com os teleportes.'; }), botao('Esconder tudo', () => { for (const l of L) conhecer(l, false); locations.save(); return 'Mapa escondido. O lugar onde você está volta a aparecer.'; })),
        h3('Hora e clima'), linha('Hora', null, hv), hr,
        grade(botao('Amanhecer', () => { T.save.hora = 6.5; T.apply(); }), botao('Meio-dia', () => { T.save.hora = 12; T.apply(); }), botao('Pôr do sol', () => { T.save.hora = 18; T.apply(); }), botao('Noite', () => { T.save.hora = 22; T.apply(); }), chave('Parar o relógio', () => T.parado, (v) => { T.parado = v; })),
        grade(escolha(Object.entries(T.C.climas).map(([id, c]) => [id, c.nome]), () => T.clima, (c) => { T.mudar(c, true); })),
        h3('Velocidade do tempo'), grade(escolha(RITMOS.map((r) => [r, `${String(r).replace('.', ',')}×`]), () => S.ritmo, (v) => { S.ritmo = v; }), chave('Pausar', () => S.pausa, (v) => { S.pausa = v; }), botao('Avançar 1 quadro', () => { S.pausa = true; S.quadros++; }), botao('Avançar 10', () => { S.pausa = true; S.quadros += 10; })),
      ];
    }],
    combate: ['Combate', () => {
      const nomeCamp = (c) => { const L = locations.list.find((l) => l.id === c.loc); return [ENEMIES[c.slots[0].type].name, L?.name || c.loc]; }, fases = cria('div', { className: 'grade' }), alvo = p(''); let antes = '';
      ver.push(() => {
        const e = comFases(), k = e ? `${e.def.id}${e.D.phases.length}` : '';
        alvo.textContent = e ? `Mais perto: ${e.titulo}, na fase ${e.actor.phase + 1} de ${e.D.phases.length}.` : 'Nenhum chefe com fases por perto. Crie um acima.';
        if (k !== antes) { antes = k; fases.replaceChildren(...(e ? e.D.phases.map((_, i) => botao(`Fase ${i + 1}`, () => { const q = comFases(); if (q) fase(q, Math.min(i, q.D.phases.length - 1)); })) : [])); }
        [...fases.children].forEach((b, i) => b.setAttribute('aria-pressed', i === e?.actor.phase));
      });
      const quantos = () => (guardado.n ||= 1);
      return [
        h3('Criar perto de você'), grade(escolha([[1, 'Um'], [3, 'Três'], [6, 'Seis']], quantos, (v) => { guardado.n = v; })),
        grade(Object.values(ENEMIES).map((e) => botao(e.boss ? `${e.name} ★` : e.name, () => { const n = e.boss ? 1 : quantos(); criar(e.id, n); return `${e.name}: ${n} na sua frente.`; }))),
        p('★ chefe: sai sempre um. Os criados aqui não dão mikis nem contam para a história.'),
        h3('Todos os inimigos'), grade(botao('Matar todos', () => `${matar()} derrotados.`), botao('Sumir com todos', () => { E.clearAll(); }), chave('Congelar IA', () => S.gelo, (v) => { S.gelo = v; }), chave('Ver hitboxes', () => S.caixas, (v) => { S.caixas = v; caixas.obj.visible = v; })),
        h3('Fase do chefe'), alvo, fases,
        h3('Chefes da história'), ...E.camps.filter((c) => c.boss).map((c) => { const [a, b] = nomeCamp(c); return linha(a, b, botao('Ir', () => { const q = c.slots[0].pos; irPara(q.x, q.z - 6, null, 0); }), chave('Vencido', () => h.s.chefes.includes(c.id), (v) => { Estado.porChefe(h, c.id, v); if (v) { for (const e of [...c.alive]) if (E.list.includes(e)) E.remove(e); c.alive.length = 0; c.active = false; } else E.resetBoss(c.id); mexeu(); return v ? 'Marcado como vencido.' : 'Reviveu: está no lugar dele.'; })); }),
        botao('Reviver todos', () => { for (const c of E.camps) if (c.boss) { Estado.porChefe(h, c.id, false); E.resetBoss(c.id); } mexeu(); return 'Todos os chefes estão de volta.'; }),
      ];
    }],
    historia: ['História', () => {
      const LOCAL = (id) => locations.list.find((l) => l.id === id)?.name || id;
      return [
        p('Mudar um item muda o que depende dele. Quem já se mudou de casa só volta ao recarregar.'),
        h3('Nomes'), ...h.nomes.list.filter((n) => !n.escolha).map((n) => vivo(() => `${n.id}, ${h.nomes.conhecidas(n.id).length} de ${n.pistas.length} pistas`, linha(n.nome, ' ',
          chave('Pistas', () => n.pistas.every((q) => h.nomes.tem(q)), (v) => { Estado.porPistas(h, n.id, v); mexeu(); }), chave('Escrito', () => !!h.nomes.escrito(n.id), (v) => { if (v) Estado.porNome(h, n.id); else Estado.tirarNome(h, n.id); if (n.chefe) E.resetBoss(n.chefe); mexeu(); })))),
        h3('Final'), grade(escolha([[null, 'Sem final'], ...h.nomes.list.find((n) => n.escolha).opcoes.map((o) => [o.id, o.texto])], () => Estado.final(h), (v) => { const n = h.nomes.list.find((q) => q.escolha); if (v) Estado.porNome(h, n.id, v); else Estado.tirarNome(h, n.id); mexeu(); })),
        h3('Missões'), ...D.missoes.missoes.map((m) => { const s = lista(m.titulo || m.id, [['fechada', 'Fechada'], ['aberta', 'Aberta'], ['ativa', 'Em curso'], ['pronta', 'Para entregar'], ['feita', 'Feita']], undefined, (v) => { if (v !== 'fechada') efeitos(Estado.porMissao(h, m.id, v)); }); s.options[0].disabled = true; s.style.width = '150px'; ver.push(() => { if (document.activeElement !== s) s.value = h.estadoMissao(m.id); }); return linha(m.titulo || m.id, null, s); }),
        h3('Enigmas'), ...Object.keys(D.enigmas).map((id) => linha(LOCAL(id), null, botao('Ir', () => irAoLocal(locations.list.find((l) => l.id === id))), chave('Resolvido', () => h.s.enigmas[id] === true, (v) => { efeitos(Estado.porEnigma(h, id, v)); }))),
        h3('Achados'), grade(botao('Baús e itens de volta', () => { h.s.baus.length = 0; h.s.pegos = {}; mexeu(); return 'Baús fechados e itens de volta no mundo.'; })),
        dobra('Marcas da história (avançado)', grade(Estado.todasAsMarcas({ a: D.interacoes, b: D.missoes, c: D.enigmas, d: D.nomes, e: D.cenario }).map((m) => chave(m, () => h.marca(m), (v) => { if (v) h.s.marcas[m] = true; else delete h.s.marcas[m]; mexeu(); })))),
      ];
    }],
    visual: ['Visual', () => {
      const quem = [['heroi', 'Protagonista'], ...N.list.map((n) => [`n:${n.id}`, n.name]), ...Object.values(ENEMIES).map((e) => [`i:${e.id}`, `${e.name} (inimigo)`])];
      const achar = (v) => (v === 'heroi' ? 'heroi' : v[0] === 'n' ? N.list.find((n) => n.id === v.slice(2)) : E.list.filter((e) => !e.dead && e.def.id === v.slice(2)).sort((a, b) => a.pos.distanceToSquared(player.pos) - b.pos.distanceToSquared(player.pos))[0]);
      const papeis = (q) => (q === 'heroi' ? [...Object.keys(animator.roles).filter((r) => animator.roles[r] && !animator.roles[r].alias && !r.startsWith('move:')).map((r) => [r, nomeClipe(r)]), ...Object.keys(D.weapon.moves).map((m) => [`espada:${m}`, `espada: ${m}`])] : Object.keys(q?.actions || {}).map((r) => [r, nomeClipe(r)]));
      const caixa = cria('div'), montar = () => {
        const q = achar(guardado.quem ||= 'heroi');
        if (!q) { caixa.replaceChildren(p('Nenhum deles por perto.'), botao('Criar um na sua frente', () => { criar(guardado.quem.slice(2)); montar(); })); return; }
        const s = lista('Animação', papeis(q), undefined, (v) => posar(achar(guardado.quem), v));
        const pular = (d) => { s.selectedIndex = (s.selectedIndex + d + s.options.length) % s.options.length; posar(achar(guardado.quem), s.value); return s.selectedOptions[0].textContent; };
        caixa.replaceChildren(s, grade(botao('Tocar', () => { const a = achar(guardado.quem); if (!a) return montar(); if (a !== 'heroi' && a.pos.distanceTo(player.pos) > 25) irAPessoa(a); posar(a, s.value); }), botao('Anterior', () => pular(-1)), botao('Próxima', () => pular(1)), botao('Voltar ao normal', parar)));
      };
      montar();
      return [
        h3('Animações'), lista('Quem', quem, guardado.quem, (v) => { parar(); guardado.quem = v; montar(); }), caixa,
        h3('Câmera e tela'), grade(chave('Câmera livre', () => S.livre, porCamera), botao('Centralizar', () => { cam.off.set(0, 0, 0); cam.dist = 5; }), chave('Esconder HUD', () => S.semHud, (v) => { S.semHud = v; document.documentElement.classList.toggle('adm-semhud', v); })),
        p(input.toque ? 'Câmera livre: um dedo gira, dois aproximam e deslocam.' : 'Câmera livre: arraste para girar, botão direito para deslocar, roda para aproximar, WASD, Q e E para andar.'),
        h3('Qualidade'), grade(escolha([['auto', 'Automática'], ['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta']], () => (C.menu.settings.autoResolution ? 'auto' : guardado.q || 'alta'), (v) => {
          C.menu.settings.autoResolution = v === 'auto'; guardado.q = v;
          const g = C.governor; if (v !== 'auto') C.setQuality({ baixa: g.min, media: (g.min + g.max) / 2, alta: g.max }[v], v === 'baixa' ? 2 : 1);
        })),
        h3('Medidas'), chave('FPS e chamadas de desenho', () => S.numeros, (v) => { S.numeros = v; numeros.hidden = !v; renderer.info.autoReset = !v; }),
      ];
    }],
    save: ['Save', () => {
      const texto = cria('textarea', { placeholder: 'Cole aqui um save exportado', ariaLabel: 'Texto do save', spellcheck: false }), arq = cria('input', { type: 'file', accept: '.json,application/json', hidden: true });
      arq.onchange = async () => { const f = arq.files[0]; if (f) { texto.value = await f.text(); arq.value = ''; dizer('Arquivo lido. Toque em Importar.'); } };
      const guardar = () => { game.persist(); locations.save(); return Save.exportar(localStorage); };
      return [
        h3('Exportar'), grade(botao('Baixar arquivo', () => { const a = cria('a', { href: URL.createObjectURL(new Blob([guardar()], { type: 'application/json' })), download: `veyrath-save-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return 'Save baixado.'; }), botao('Mostrar como texto', () => { texto.value = guardar(); texto.select(); navigator.clipboard?.writeText(texto.value).then(() => dizer('Copiado.'), () => dizer('Selecione o texto e copie.')); })),
        h3('Importar'), texto, arq, grade(botao('Escolher arquivo', () => arq.click()), perigo('Importar', 'Trocar o save atual?', () => { const d = Save.ler(texto.value); copiar('antes de importar'); Save.aplicar(localStorage, d); recarregar(); })),
        h3('Cópias de segurança'), p('Uma cópia é feita quando o painel abre pela primeira vez, e antes de importar ou resetar. Ficam as 5 últimas.'),
        ...Save.copias(localStorage).map((c) => linha(new Date(c.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), c.motivo, perigo('Restaurar', 'Restaurar?', () => { Save.aplicar(localStorage, c.dados); recarregar(); }))),
        h3('Recomeçar'), p('Apaga missões, itens, mikis e mapa. As teclas e os ajustes ficam.'), perigo('Resetar o progresso', 'Apagar mesmo?', () => { copiar('antes de resetar'); Save.resetar(localStorage); recarregar(); }),
        botao('Recarregar o jogo', () => { game.persist(); locations.save(); recarregar(); }),
      ];
    }],
  };

  const nav = cria('nav'); nav.setAttribute('role', 'tablist');
  const corpo = cria('div', { className: 'corpo' });
  for (const [id, [t]] of Object.entries(ABAS)) { const b = cria('button', { type: 'button', textContent: t, onclick: () => aba(id) }); b.dataset.aba = id; b.setAttribute('role', 'tab'); nav.append(b); }
  el.append(cria('header', {}, cria('b', { textContent: 'Administrador' }), botao('Desligar ajudas', () => { desligar(); return 'Tudo de volta ao normal.'; }), botao('Fechar', () => mostrar(false))), nav, corpo, recado);
  document.body.append(el);
  function aba(id) { ver.length = 0; for (const b of nav.children) b.setAttribute('aria-selected', b.dataset.aba === id); guardado.aba = id; corpo.replaceChildren(...ABAS[id][1]()); corpo.scrollTop = 0; atualizar(); }
  function atualizar() {
    for (const f of ver) f();
    const mk = corpo.querySelector('.linha .valor'); if (guardado.aba === 'jogador' && mk) mk.textContent = game.wallet.mikis;
    const on = [['Voando', () => porVoo(false), S.voar], ['Tempo parado', () => { S.pausa = false; }, S.pausa], ['+1 quadro', () => { S.quadros++; }, S.pausa], [`Tempo ${String(S.ritmo).replace('.', ',')}×`, () => { S.ritmo = 1; }, S.ritmo !== 1], ['Câmera livre', () => porCamera(false), S.livre], ['Animação', parar, !!pose], ['Sem HUD', () => { S.semHud = false; document.documentElement.classList.remove('adm-semhud'); }, S.semHud && !!input.toque]];
    const quer = aberto ? [] : on.filter((q) => q[2]), k = quer.map((q) => q[0]).join();
    if (tira.dataset.k !== k) { tira.dataset.k = k; tira.replaceChildren(...quer.map(([t, f]) => botao(t === '+1 quadro' ? t : `${t}: parar`, f))); }
  }
  function desligar() {
    parar(); porCamera(false); if (S.voar) porVoo(false); porVelocidade(1);
    Object.assign(S, { deus: false, folego: false, foco: false, ritmo: 1, pausa: false, quadros: 0, gelo: false, caixas: false, semHud: false });
    caixas.obj.visible = false; document.documentElement.classList.remove('adm-semhud'); if (game.tempo) game.tempo.parado = false;
  }

  const tira = cria('div', { className: 'adm-tira' }), numeros = cria('div', { className: 'adm-numeros', hidden: true });
  document.body.append(tira, numeros);
  const abre = C.botao ? cria('button', { type: 'button', className: 'adm-abrir', textContent: 'ADM', ariaLabel: 'Abrir o painel de administrador', onclick: () => mostrar(true) }) : null;
  if (abre) document.body.append(abre);

  let copiou = false;
  function mostrar(v) {
    if (v === aberto) return;
    aberto = v;
    el.classList.toggle('on', v); document.documentElement.classList.toggle('adm-aberto', v); if (abre) abre.hidden = v;
    if (v) { C.abrir(); if (!copiou) { copiou = true; if (copiar('ao abrir o painel')) dizer('Cópia do save feita.'); } aba(guardado.aba || 'jogador'); } else { document.activeElement?.blur?.(); atualizar(); if (!S.livre) C.fechar(); }
  }
  // before everybody else: while the panel or the free camera holds the keys, the game does not hear them
  addEventListener('keydown', (e) => {
    // the grave accent: its own key on most keyboards, Shift + ´ on the Brazilian one
    const crase = e.code === 'Backquote' || e.key === '`' || (e.code === 'BracketLeft' && e.shiftKey && e.key === 'Dead');
    if (e.code === 'F10' || (crase && !e.target.closest?.('textarea'))) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) mostrar(!aberto); return; }
    if (!aberto && !S.livre) return;
    if (e.code === 'Escape') { e.preventDefault(); if (aberto) mostrar(false); else { porCamera(false); atualizar(); } }
    if (S.livre && !e.target.closest?.('textarea,select,input')) teclas.add(e.code);
    e.stopImmediatePropagation();
  }, true);
  addEventListener('keyup', (e) => teclas.delete(e.code), true);
  addEventListener('blur', () => teclas.clear());

  // ------------------------------------------------------------------ frame
  let t0 = performance.now(), fps = 0, verT = 0, numT = 0;
  const visao = (dt) => { if (S.caixas) caixas.desenhar(dt); };
  return {
    S, caixas, mostrar, aba, criar, matar, posar, parar, fase, comFases, dizer, cam,
    get aberto() { return aberto; },
    get pose() { return pose; },
    /** The game does not take keys, mouse or fingers now. */
    get segura() { return aberto || S.livre; },
    /** Shares of the screen the panel covers, right and bottom: the picture moves aside. */
    get tampa() { if (!aberto) return NADA; const r = el.getBoundingClientRect(), folha = r.width >= innerWidth * 0.9; TAMPA[0] = folha ? 0 : r.width / innerWidth; TAMPA[1] = folha ? r.height / innerHeight : 0; return TAMPA; },
    /** Start of a frame: the step to simulate, or null while time stands still. */
    passo(dt) {
      if (S.numeros) renderer.info.reset();
      if (S.deus && game.dead <= 0) game.hp = game.maxHp;
      if (S.folego) { player.stamina = player.staminaMax; player.exhausted = false; }
      if (S.foco) game.focus.value = game.focus.max;
      let d = Math.min(0.05, dt * S.ritmo);
      if (S.pausa) { if (!S.quadros) return null; S.quadros--; d = QUADRO; }
      if (pose) passoPose(d);
      visao(d);
      return d;
    },
    /** Instead of the update of the game: only what the eye needs. */
    parado(dt) {
      if (S.livre) { camera_(dt); C.grass.update(player.pos, camera.position); C.props.update(camera.position); terrain.updateLOD(camera.position); C.sky.position.copy(camera.position); }
      visao(0);
      input.endFrame();
    },
    depois() {
      const now = performance.now(), ms = now - t0; t0 = now; fps = fps ? damp(fps, 1000 / ms, 2, ms / 1000) : 1000 / ms;
      if ((verT -= ms) < 0) { verT = 400; if (!sairSalvo) atualizar(); }
      if (S.numeros && (numT -= ms) < 0) {
        numT = 250; const r = renderer.info.render, q = player.pos;
        numeros.textContent = `${fps.toFixed(0)} fps  ${(1000 / fps).toFixed(1)} ms\n${r.calls} chamadas  ${(r.triangles / 1e6).toFixed(2)} M triângulos\nnitidez ${renderer.getPixelRatio().toFixed(2)}  inimigos ${E.list.length}\n${q.x.toFixed(1)}, ${q.y.toFixed(1)}, ${q.z.toFixed(1)}`;
      }
    },
  };
}
