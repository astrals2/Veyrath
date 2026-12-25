/**
 * The story in the world: what each place answers, clues, writing names, missions, puzzles, rewards. The rules live in
 * historia.js / nomes.js (pure); here they meet the scenery, the panels, the sounds and the hero.
 */
import * as THREE from 'three';
import { opt } from '../design/loader.js';
import { makeFrame } from '../world/frame.js';
import { Historia } from './historia.js';
import { Escrita } from './escrita.js';

const _v = new THREE.Vector3();
const short = (s, n = 110) => { const t = s.split('\n')[0]; if (t.length <= n) return t; const c = t.slice(0, n), i = Math.max(c.lastIndexOf('. '), c.lastIndexOf('? '), c.lastIndexOf('! ')); return i > 30 ? c.slice(0, i + 1) : `${c.slice(0, c.lastIndexOf(' '))}…`; };

export class Aventura {
  constructor(game) {
    this.g = game;
    const d = game.design;
    game.save.historia ||= {};
    this.h = new Historia({ nomes: d.nomes, interacoes: d.interacoes, missoes: d.missoes, enigmas: d.enigmas, recompensas: d.recompensas, borrados: d.borrados }, game.save.historia, () => game.persist(),
      () => ({ noite: !!game.tempo?.noite, clima: game.tempo?.clima || 'limpo' }));
    this.escrita = new Escrita(game, d.nomes?.escrita);
    this.cenario = game.cenario;
    this.seen = '';
    this.saltos = {}; // lit mechanisms of a puzzle: seconds left
    if (this.cenario) { this.cenario.vale = (c) => this.h.vale(c); this.cenario.nome = (id) => this.h.nomes.escrito(id) || ''; }
    this.moradas = (d.missoes?.moradas || []).map((m) => ({ ...m, n: game.npcs.list.find((n) => n.id === m.npc), feita: false }));
    this.refresh(true);
    for (const l of Object.keys(d.enigmas || {})) this.luzEnigma(l);
  }
  get ocupada() { return this.escrita.ativa; }
  get hoje() { return this.g.tempo?.dia || 0; }

  // ------------------------------------------------------------------ the world follows the story
  refresh(now = false) {
    this.cenario?.refresh(now);
    for (const a of this.g.locations.anchors) {
      const id = `${a.loc.id}/${a.a.id}`;
      if (a.kind === 'item') a.off = !!this.h.s.pegos[id];
      else if (a.kind === 'chest') a.off = this.h.s.baus.includes(id);
    }
    for (const m of this.moradas) {
      if (m.feita || !m.n || !this.h.vale(m.quando)) continue;
      m.feita = true;
      if (m.nome) m.n.name = m.nome;
      if (!m.local) continue;
      const L = this.g.locations.list.find((l) => l.id === m.local), f = makeFrame(L.position, L.rotation), [x, z] = f.point(...m.posicao);
      m.n.pos.set(x, this.g.locations.ground(x, z), z); m.n.home.copy(m.n.pos); m.n.stops = [m.n.home]; m.n.stop = 0; m.n.yaw = m.n.homeYaw = f.yaw + (opt(m.rotacao, 0) * Math.PI) / 180;
      m.n.loc = m.local;
    }
  }

  update(dt) {
    const T = this.g.tempo, key = `${this.h.versao}|${T?.noite}|${T?.clima}`;
    if (key !== this.seen) { this.seen = key; this.refresh(); this.g.applyRewards?.(); }
    if (this.vermelho && (this.vermelho.t -= dt) <= 0) { this.luzEnigma(this.vermelho.loc); this.vermelho = null; }
    this.escrita.update(dt, this.g.input);
    this.cenario?.update(dt);
  }

  /** Line above the interaction key while writing. */
  get aviso() { return this.escrita.fase === 'traco' ? { key: this.g.input.labels(['look'])[0], text: `siga o traço · ${this.g.input.labels(['forward', 'left', 'back', 'right']).join('')} também serve · ${this.g.input.label('block')}: parar` } : null; }

  // ------------------------------------------------------------------ interactions
  /** Anything that is not talking to someone. */
  tocar(ev) {
    const id = `${ev.location}/${ev.anchor}`, a = this.g.locations.anchors.find((q) => q.loc.id === ev.location && q.a.id === ev.anchor);
    if (a?.acao) return this.acao(a);
    if (ev.kind === 'puzzle') return this.apertar(ev.location, ev.anchor, a);
    const c = this.h.caso(id);
    if (c) {
      if (ev.kind === 'item') this.h.s.pegos[id] = true;
      const out = this.h.aplicar(c.efeitos, this.hoje);
      if (out.escrever) return this.escolher(out.escrever, a);
      if (out.abrir) return this.abrir(id);
      const pista = out.novas.find((n) => n.tipo === 'pista' || n.tipo === 'molhou');
      if (ev.kind === 'item') { this.g.vfx.emit('itemPego', a.pos); this.g.audio.event('itemPego'); this.g.ui.banner(this.item(Object.keys(c.efeitos.item)[0]).nome, c.texto, 5); this.executar(out); if (pista) this.lerPista(c.efeitos.pista, pista.tipo); return; }
      this.executar(out);
      const lines = [c.texto, c.efeitos?.pista && this.h.nomes.pistas[c.efeitos.pista]?.texto].filter(Boolean).join('\n\n');
      if (out.viagem) return this.viajar(lines);
      return this.g.openPanel(a?.titulo || a?.a.titulo || a?.label || '', lines, [{ label: 'Seguir', fn: () => this.g.closePanel() }]);
    }
    if (ev.kind === 'chest') this.abrir(id);
  }

  /** Clues and signs placed by design/world/cenario.json. */
  acao(a) {
    const A = a.acao;
    if (A.escrever) return this.escolher(A.escrever, a);
    if (A.enigma) {
      const P = this.h.d.enigmas[A.enigma], hidden = P.pistaQuando && !this.h.vale(P.pistaQuando);
      const back = !hidden && this.h.recomecar(A.enigma);
      if (back) { this.g.audio.event('puzzleFail'); this.luzEnigma(A.enigma); }
      return this.g.openPanel(P.titulo, `${hidden ? P.pistaOculta : P.pista}${back ? '\n\nVocê passa a mão pela pedra, e os mecanismos voltam ao começo.' : ''}`, [{ label: 'Seguir', fn: () => this.g.closePanel() }]);
    }
    if (A.pista) {
      const n = this.h.nomes.donoDa(A.pista);
      if (A.depois && this.h.nomes.escrito(n.id)) return this.g.openPanel(this.h.nomes.pistas[A.pista].titulo, this.cenario.texto(A.depois), [{ label: 'Seguir', fn: () => this.g.closePanel() }]);
      const r = this.h.aplicar({ pista: A.pista, ...A.efeitos }, this.hoje), show = () => this.lerPista(A.pista, r.novas.find((q) => q.tipo === 'pista' || q.tipo === 'molhou')?.tipo);
      return A.cena ? this.escrita.olhar(this.cenaDe(A.cena, a.loc.id), show) : show();
    }
    const out = this.h.aplicar(A.efeitos, this.hoje);
    this.executar(out);
    if (A.descricao) this.g.openPanel(A.titulo || a.label, A.descricao, [{ label: 'Seguir', fn: () => this.g.closePanel() }]);
  }

  /** The page of a clue: what it says, and how many signs of that name are known. */
  lerPista(id, novo) {
    const N = this.h.nomes, p = N.pistas[id], n = N.donoDa(id), k = N.conhecidas(n.id).length;
    if (novo) { this.g.audio.event('pistaNova'); this.g.vfx.emit('pistaNova', _v.copy(this.g.player.pos).setY(this.g.player.pos.y + 1)); }
    const foot = novo === 'molhou' ? 'A tinta volta a molhar a ponta da lâmina.' : k >= n.pistas.length ? 'A lâmina treme. Os sinais bastam para escrever o nome.' : `Sinais deste nome: ${k} de ${n.pistas.length}.`;
    this.g.openPanel(p.titulo, `${p.texto}\n\n${N.escrito(n.id) ? '' : foot}`.trim(), [{ label: 'Guardar na lâmina', fn: () => this.g.closePanel() }]);
  }

  // ------------------------------------------------------------------ writing
  /** Which name to write: the player reads the signs again and decides. */
  escolher(id, a) {
    const N = this.h.nomes, n = N.get(id), st = N.estado(id), G = this.g, back = { label: 'Ainda não', fn: () => G.closePanel() };
    if (st === 'escrito') return G.openPanel(a?.label || n.oQue, `“${N.escrito(id)}.” A tinta secou e ficou.`, [{ label: 'Seguir', fn: () => G.closePanel() }]);
    if (st === 'sem-pista') return G.openPanel(n.oQue, 'Aqui faltou um nome. A lâmina está limpa: sem nenhum sinal, ela não tem o que escrever.\n\nProcure em volta e converse com quem mora aqui.', [back]);
    if (st === 'seco') { G.audio.event('noFocus'); return G.openPanel(n.oQue, 'A ponta da lâmina secou com o nome errado. Volte a um dos sinais e leia de novo, que ela torna a molhar.', [back]); }
    const known = N.conhecidas(id), signs = known.map((p) => `• ${N.pistas[p].titulo}: ${N.pistas[p].resumo || N.pistas[p].texto}`).join('\n');
    const foot = n.escolha ? 'Os três servem. Só um fica.' : known.length < n.pistas.length ? `Você tem ${known.length} de ${n.pistas.length} sinais. Dá para arriscar, mas um nome errado seca a lâmina.` : 'Só um destes nomes combina com todos os sinais.';
    const opts = N.candidatos(id).map((c) => ({ label: c.sentido ? `${c.texto} — ${c.sentido}` : c.texto, fn: () => { G.closePanel(); this.tracar(n, c, a); } }));
    G.openPanel(n.oQue, `Os sinais que você leu:\n${signs}\n\n${foot}`, [...opts, back]);
  }

  tracar(n, c, a) {
    const S = c.cena || n.cena;
    this.escrita.comecar({
      gesto: n.gesto, alvo: a.pos, cena: S && this.cenaDe(S, n.local),
      fim: () => this.h.escrever(n.id, c.id),
    });
    this.escrevendo = { n, c };
  }
  /** World points of a `cena` written in metres of its place. */
  cenaDe(S, loc) {
    const L = this.g.locations.list.find((l) => l.id === loc), f = makeFrame(L.position, L.rotation), base = this.g.locations.base(L);
    const at = ([x, y, z]) => { const [wx, wz] = f.point(x, z); return [wx, base + y, wz]; };
    return { ...S, olho: at(S.olho), alvo: at(S.alvo) };
  }
  /** Called once when the ink settles (the world has already changed). */
  depoisDeEscrever() {
    const { n, c } = this.escrevendo, G = this.g;
    this.escrevendo = null;
    if (!this.h.nomes.escrito(n.id)) return G.ui.banner('A tinta escorre', 'o lugar não atende por esse nome', 3.5);
    if (n.chefe) G.enemies.resetBoss?.(n.chefe);
    if (n.escolha) return this.final(c);
    G.openPanel(c.texto, `${n.confirmacao}\n\n${n.efeitoTexto}`, [{ label: 'Seguir', fn: () => G.closePanel() }]);
  }

  final(c) {
    const G = this.g, A = G.locations.list.find((l) => l.id === 'avelume');
    G.tempo?.escolher(c.id);
    const depois = () => { // the scene leaves her in the village; whoever skipped it goes there too
      if (A && Math.hypot(G.player.pos.x - A.position[0], G.player.pos.z - A.position[1]) > A.radius) G.onTravel?.(A.id);
      G.ui.banner('O mundo continua aberto', 'e as pessoas vão falar com você de outro jeito', 6);
    };
    if (G.cena.tocar('final', {}, depois)) return;
    G.openPanel(c.texto, `“${c.fala}”`, [{ label: 'Abrir os olhos', fn: () => G.openPanel('A tinta que fugiu', `${c.mundo}\n\nSeis nomes voltaram. O mundo continua aberto, e as pessoas vão falar com você de outro jeito.`, [{ label: 'Continuar andando', fn: () => G.closePanel() }]) }]);
  }

  // ------------------------------------------------------------------ effects
  item(id) { return this.h.d.interacoes?.itens?.[id] || { nome: id, uso: '' }; }
  /** Carries out what Historia.aplicar left for the game. */
  executar(o, fonte = '') {
    const G = this.g, P = G.player;
    if (o.som) G.audio.event(o.som);
    if (o.mikis) G.earn(o.mikis, fonte || 'Achado');
    if (o.pocoes) { G.save.wallet.potions += o.pocoes; G.ui.drop(o.pocoes, fonte || 'Achado', o.pocoes > 1 ? 'poções' : 'poção'); }
    if (o.cura) { G.hp = G.maxHp; G.vfx.emit('potion', _v.copy(P.pos).setY(P.pos.y + 0.5)); G.audio.event('potion'); }
    if (o.foco) { G.focus.value = G.focus.max; G.audio.event('charge'); }
    if (o.folego) { G.applyUpgrades(); G.ui.banner('Fôlego maior', 'correr, planar e escalar cansam menos', 4); }
    if (o.hora !== undefined) G.tempo?.irPara(o.hora);
    if (o.tempo) G.tempo?.mudar(o.tempo);
    if (o.chefe) G.enemies.summon?.(o.chefe);
    for (const n of o.novas) {
      if (n.tipo === 'item') G.ui.drop(n.n, fonte || 'Bolsa', this.item(n.id).nome);
      else if (n.tipo === 'recompensa') this.mostrar(n.id);
      else if (n.tipo === 'missao') { G.ui.banner('Missão', this.h.missao(n.id).titulo, 4); G.audio.event('questAccept'); }
      else if (n.tipo === 'pista') { G.audio.event('pistaNova'); }
    }
  }
  /** A new blow, blade or glider: name, what it does, and a flare. */
  mostrar(id) {
    const r = this.h.recompensa(id), G = this.g, kind = { golpes: 'Golpe novo', laminas: 'Lâmina nova', planador: 'Planador melhor' }[r.tipo];
    G.applyRewards?.();
    G.ui.reward?.(kind, r.nome, r.descricao, r.paleta?.colors?.[2] || r.cor || r.rastro);
    G.audio.event('recompensa');
    G.vfx.emit('recompensa', _v.copy(G.player.pos).setY(G.player.pos.y + 1));
  }

  abrir(id) {
    const G = this.g, B = this.h.d.interacoes?.baus?.[id] || { mikis: 40 + Math.floor(Math.random() * 60) };
    this.h.s.baus.push(id);
    G.audio.event('bau');
    G.vfx.emit('itemPego', _v.copy(G.player.pos).setY(G.player.pos.y + 0.8));
    this.executar(this.h.aplicar(B, this.hoje), 'Baú');
  }

  apertar(loc, id, a) {
    const G = this.g, r = this.h.apertar(loc, id);
    if (!r) return;
    const at = _v.copy(a.pos).setY(a.pos.y + 1);
    if (r.r === 'feito') return G.ui.banner('Já resolvido', r.texto, 3);
    if (r.r === 'certo') { G.vfx.emit('enigmaCerto', at); G.audio.event('puzzleStep'); G.ui.banner(`${r.passo} de ${r.total}`, r.texto, 3.2); this.luzEnigma(loc); return; }
    if (r.r === 'errado') { G.vfx.emit('enigmaErrado', at); G.audio.event('puzzleFail'); G.ui.banner('De volta ao começo', r.texto, 3.5); this.cenario?.acender?.(loc, this.h.d.enigmas[loc].ordem, '#ff4a4a'); this.vermelho = { loc, t: 0.9 }; return; }
    G.audio.event('puzzleSolved'); G.vfx.emit('puzzleSolved', at);
    this.luzEnigma(loc);
    const e = this.h.aplicar(r.efeitos, this.hoje);
    G.ui.banner('Enigma resolvido', r.texto, 5);
    this.executar(e, 'Enigma');
  }
  /** The light over each mechanism: kept while the order is right, red flash and out when it is wrong. */
  luzEnigma(loc) {
    const P = this.h.d.enigmas[loc], n = this.h.s.enigmas[loc], C = this.cenario;
    if (!C?.mec) return;
    if (n === true) C.acender(loc, P.ordem, '#ffd77a');
    else C.acender(loc, P.ordem.slice(0, n || 0), '#7dffb0');
  }

  // ------------------------------------------------------------------ people
  fala(npc) { return this.h.fala(npc.id); }
  falar(npc) {
    const G = this.g, H = this.h, bye = { label: 'Até logo', fn: () => G.closePanel() }, options = [], again = G.modal && this.dito?.npc === npc; // back from the shop: the same conversation
    const line = again ? this.dito.line : H.fala(npc.id), greet = line?.texto || G.design.npcs?.npcs?.[npc.id]?.greeting || '…';
    let text = greet;
    const M = H.missaoDe(npc.id);
    if (M?.estado === 'aberta') { H.aceitar(M.m.id); if (H.estadoMissao(M.m.id) === 'pronta') M.estado = 'pronta'; } // the name was written before the talk
    const heard = (H.s.ouvidas ||= {});
    if (M?.estado === 'ativa' && !heard[M.m.id]) M.estado = 'aberta'; // taken from the board: the story is still to be told
    if (M?.estado === 'pronta') {
      text = M.m.fim || greet;
      G.audio.event('questReady');
      this.executar(H.aplicar(H.entregar(M.m.id), this.hoje), npc.name);
    } else if (M?.estado === 'aberta') {
      text = M.m.inicio;
      heard[M.m.id] = true; H.mudou();
      G.audio.event('questAccept');
      text += `\n\n◆ ${M.m.titulo}: ${H.passo(M.m)?.texto || 'conte o que descobriu'}.`;
    } else if (M?.estado === 'ativa') text = `${greet}\n\n◆ ${M.m.titulo}: ${H.passo(M.m).texto}.`;
    let clue = null;
    if (line?.pista && text.startsWith(greet)) clue = H.aplicar({ pista: line.pista }).novas[0];
    if (clue) G.audio.event('pistaNova');
    H.disse(npc.id, text.startsWith(greet) ? line : null);
    this.dito = { npc, line };
    for (const t of H.trocas(npc.id)) options.push({ label: t.rotulo, fn: () => {
      const o = H.aplicar(t.efeitos, this.hoje), P = t.miudo ? H.premioMiudo() : null;
      G.openPanel(npc.name, P ? `${t.texto}\n\n${P.texto}` : t.texto, [bye], 'conto');
      if (t.miudo) G.vfx.emit('nomeEntregue', _v.copy(npc.pos).setY(npc.pos.y + npc.height + 0.25));
      this.executar(o, npc.name);
      if (P) this.executar(H.aplicar(P.efeitos, this.hoje), 'Nomes miúdos');
    } });
    G.npcs.talk(npc, short(text));
    return { text, options };
  }
  /** Said in passing, in the balloon: what the story put in their mouth, if anything. */
  dePassagem(npc) { const l = this.h.fala(npc.id); return l ? short(l.texto, 96) : null; }
  /** Mark over the head: a mission to give (!), to finish (?) or in course (…), or something new to say (“). */
  sinal(npc) {
    const M = this.h.missaoDe(npc.id);
    if (M && M.estado !== 'ativa') return { aberta: '!', pronta: '?' }[M.estado];
    if (this.h.miudos.some((b) => b.dono === npc.id && this.h.estadoMiudo(b.id) === 'solto')) return '?'; // there is a name to give back
    if (M) return '…';
    return this.h.trocas(npc.id).some((t) => t.quando?.item) ? '!' : this.h.novidade(npc.id) ? '“' : null;
  }

  /** What to do now: the mission in course, or who has the next one. */
  objetivos() {
    const H = this.h, G = this.g, out = [];
    const place = (id) => { const L = G.locations.list.find((l) => l.id === id); return L && { x: L.position[0], z: L.position[1] }; };
    for (const m of H.ativas) {
      const step = H.passo(m), who = G.npcs.list.find((n) => n.id === m.de);
      const count = step?.conta ? ` (${step.conta.filter((c) => H.nomes.tem(c)).length} de ${step.conta.length})` : '';
      if (!step && !m.fim) continue;
      out.push({ titulo: m.titulo, texto: step ? step.texto + count : `Conte a ${who?.name}`, pos: step ? place(step.local || m.local) : who && { x: who.pos.x, z: who.pos.z }, glyph: step ? '!' : '?', pronta: !step });
    }
    if (!out.length) {
      const m = (H.d.missoes?.missoes || []).find((q) => H.estadoMissao(q.id) === 'aberta'), who = m && G.npcs.list.find((n) => n.id === m.de);
      if (who) out.push({ titulo: 'Alguém precisa de ajuda', texto: `Fale com ${who.name}, em ${G.locations.list.find((l) => l.id === who.loc)?.name}`, pos: { x: who.pos.x, z: who.pos.z }, glyph: '!' });
    }
    for (const b of H.miudos.filter((q) => H.estadoMiudo(q.id) === 'solto').slice(0, 2)) {
      const who = G.npcs.list.find((n) => n.id === b.dono);
      if (who) out.push({ titulo: 'Devolver um nome', texto: `Diga “${b.nome}” a ${who.name}`, pos: { x: who.pos.x, z: who.pos.z }, glyph: '?', pronta: true });
    }
    return out;
  }

  // ------------------------------------------------------------------ those that swallowed a name (SCHEMA §48)
  /** The hero saw its pool: the map and the journal remember the place. */
  viuPoca(b) { if (this.h.estadoMiudo(b.id) === 'calado') this.h.aplicar({ marca: `viu-${b.id}` }); }
  /** It stood up. */
  acordou(b) { this.viuPoca(b); this.g.ui.banner('Um nome borrado', 'a tinta engoliu, e alguém deu falta', 3); }
  /** The last drop of ink ran off: the name can be read. */
  nomeSolto(b) { this.g.ui.banner(b.nome, b.quem, 5.5, 'nome'); }

  /** Long crossings by boat, open once the lighthouse is lit. */
  viajar(text) {
    const G = this.g, T = this.h.d.interacoes?.travessias || [], here = G.locations.current?.id;
    G.openPanel('Travessias', `${text}\n\nPara onde?`, [
      ...T.filter((id) => id !== here).map((id) => ({ label: G.locations.list.find((l) => l.id === id).name, fn: () => { G.closePanel(); G.audio.event('boatBoard'); G.onTravel?.(id); } })),
      { label: 'Ficar', fn: () => G.closePanel() },
    ]);
  }

  /** A boss fell: never again. */
  venceu(chefe) {
    const v = this.h.venceu(chefe);
    if (!v) return;
    this.executar(this.h.aplicar(v, this.hoje), 'Vitória');
    if (v.texto) setTimeout(() => this.g.ui.banner(this.h.recompensa(v.recompensa)?.nome || 'A tinta se mexe', v.texto, 5), 2800);
  }

  frame() {
    // the writing just ended: say what happened
    if (this.escrevendo && !this.escrita.ativa) { if (this.h.nomes.escrito(this.escrevendo.n.id) || this.escrita.traco.pronto) this.depoisDeEscrever(); else this.escrevendo = null; }
  }

  comecar() {
    if (this.h.marca('prologo') || this.g.cena.ativa) return;
    const visto = () => this.h.aplicar({ marca: ['prologo'] });
    if (this.g.cena.tocar('abertura', {}, visto)) return;
    visto();
    const P = this.h.d.missoes?.prologo;
    if (P) this.g.openPanel(P.titulo, P.texto, [{ label: P.botao || 'Começar', fn: () => this.g.closePanel() }]);
  }
}
