/**
 * Title screen, pause and options (SCHEMA §51). One list on the left, one sheet on the right; the same steps (`input.nav()`) move it by
 * keyboard and gamepad, and the mouse points at the same focus. What each choice does is given by main.js in `on`; the values of the
 * options are in src/core/ajustes.js.
 */
import './menu.css';
import { ACTIONS, PAD, keyLabel } from '../core/input.js';
import { ITENS, OPCOES, muda } from '../core/ajustes.js';
import { Letreiro } from './letreiro.js';
import { vizinho } from './foco.js';

const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
const teclas = (list) => list.map((t) => `<span class="kc">${t}</span>`).join('');
const ROLO = 46; // s of the credits on the title screen

export class Menu {
  /** cfg: design/ui/hud.json. */
  constructor(root, input, ajustes, cfg = {}) {
    Object.assign(this, { root, input, A: ajustes, cfg });
    this.on = {};          // continuar, pular, novo, trazer, titulo, caderno, mapa, creditos(on), som(event)
    this.modo = null;      // 'titulo' | 'pausa'
    this.dados = {};       // what main.js says about the game: resumo, sub, agora, cena, antes
    this.pagina = 'lista'; // | 'opcoes' | 'confirma' | 'creditos'
    this.aba = OPCOES[0].id;
    this.f = []; this.at = -1; // controls of the page: { el, alvo, ok, lado, ajuda }
    this.el = el('div', 'hud-menu', root);
    this.lado = el('div', 'lado', this.el);
    this.cab = el('header', '', this.lado);
    this.nav = el('nav', '', this.lado);
    this.nota = el('p', 'nota', this.lado); this.nota.setAttribute('role', 'status');
    this.folha = el('section', 'folha', this.el);
    this.pe = el('footer', 'pe', this.el);
    this.el.addEventListener('click', (e) => { if (e.detail) input.use('keys'); }, true); // a real mouse click asks for the mouse, whatever a gamepad says
  }
  get visible() { return !!this.modo; }

  abrir(modo, dados = {}) {
    const novo = this.modo !== modo;
    this.modo = modo; this.dados = dados;
    this.el.className = `hud-menu on ${modo}`; this.root.classList.toggle('no-titulo', modo === 'titulo');
    if (novo) this.cabeca();
    this.aviso('');
    this.lista(0);
  }
  fechar() {
    if (!this.modo) return;
    if (this.pagina === 'creditos') this.on.creditos?.(false);
    this.modo = null; this.pagina = 'lista'; this.f = []; this.at = -1; this.letreiro = null; this.input.capture = null;
    this.el.className = 'hud-menu'; this.root.classList.remove('no-titulo');
    this.folha.textContent = ''; this.folha.className = 'folha';
    if (this.el.contains(document.activeElement)) document.activeElement.blur();
  }
  aviso(text) { this.nota.textContent = text; }

  cabeca() {
    this.cab.textContent = '';
    if (this.modo === 'titulo') { this.letreiro = new Letreiro(this.cab, this.cfg.titulo, this.cfg.game?.inkColor); return; }
    this.letreiro = null;
    el('h2', '', this.cab, 'Pausado');
    el('p', '', this.cab, this.dados.sub || '');
  }

  // ------------------------------------------------------------------ pages
  /** The list of the left. at: which one starts with the focus. */
  lista(at = this.volta || 0) {
    const O = this.on, D = this.dados;
    this.pagina = 'lista'; this.volta = at; this.f = []; this.at = -1;
    this.nav.textContent = '';
    const opcoes = ['Opções', () => this.opcoes()], creditos = ['Créditos', () => this.creditos()];
    const list = this.modo === 'titulo'
      ? [D.resumo ? ['Continuar', O.continuar, D.resumo] : ['Começar', O.continuar], D.resumo && ['Novo jogo', () => this.confirmar('Começar de novo?', 'A viagem atual fica guardada. Para trazê-la de volta, abra Opções e escolha “Trazer a viagem anterior”.', 'Começar de novo', O.novo)], opcoes, creditos]
      : [['Continuar', O.continuar], D.cena && ['Pular a cena', O.pular], !D.cena && ['Caderno', O.caderno], !D.cena && ['Mapa', O.mapa], opcoes, !D.cena && ['Voltar ao título', O.titulo]];
    for (const [nome, fn, nota] of list.filter(Boolean)) {
      const b = el('button', 'item', this.nav); el('span', '', b, nome); if (nota) el('small', '', b, nota);
      this.junta({ el: b, ok: () => { this.volta = this.at; fn?.(); } });
    }
    this.folha.textContent = ''; this.folha.className = 'folha';
    if (this.modo === 'pausa' && D.agora?.length) {
      this.folha.className = 'folha agora on';
      el('h3', '', this.folha, 'Agora');
      for (const o of D.agora) { const d = el('div', '', this.folha); el('strong', '', d, o.title); el('span', '', d, o.distance === null ? o.status : `${o.status} · ${o.distance}\u00a0m`); }
    }
    this.pes();
    this.foca(Math.min(at, this.f.length - 1), false);
  }

  /** A sheet that asks before doing something. */
  confirmar(titulo, texto, sim, fn) {
    this.pagina = 'confirma'; this.f = []; this.at = -1;
    this.folha.className = 'folha livro pergunta on'; this.folha.textContent = '';
    el('h3', '', this.folha, titulo); el('p', '', this.folha, texto);
    const box = el('div', 'botoes', this.folha);
    this.botao(box, 'Voltar', () => this.recua()); this.botao(box, sim, fn);
    this.pes(); this.foca(0, false);
  }

  creditos() {
    this.pagina = 'creditos'; this.f = []; this.at = -1; this.rolo = ROLO;
    this.folha.textContent = ''; this.folha.className = 'folha';
    this.el.classList.add('rolando');
    this.on.creditos?.(true, ROLO);
    this.pes();
  }

  opcoes(aba = this.aba, at = 0) {
    this.pagina = 'opcoes'; this.aba = aba; this.f = []; this.at = -1;
    const F = this.folha, mesmo = F.classList.contains('opcoes'), rola = mesmo && at ? F.querySelector('.corpo')?.scrollTop : 0;
    F.className = 'folha livro opcoes on'; F.textContent = '';
    const abas = el('div', 'abas', F); abas.setAttribute('role', 'tablist');
    for (const a of OPCOES) {
      const b = el('button', a.id === aba ? 'aba on' : 'aba', abas, a.nome); b.tabIndex = -1;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', a.id === aba);
      b.onclick = () => { this.on.som?.('uiClick'); this.opcoes(a.id); };
    }
    const corpo = el('div', 'corpo', F);
    for (const i of OPCOES.find((a) => a.id === aba).itens) this.linha(corpo, i);
    if (aba === 'imagem' && document.fullscreenEnabled) this.telaCheia(corpo);
    if (aba === 'controles') this.controles(corpo);
    const box = el('div', 'botoes', corpo);
    this.botao(box, 'Voltar ao padrão', () => { this.A.restaurar(aba); if (aba === 'controles') { this.input.resetBindings(); this.on.teclas?.(); } this.opcoes(aba, this.at); });
    if (aba === 'jogo' && this.dados.antes) this.botao(box, 'Trazer a viagem anterior', () => this.confirmar('Trazer a viagem anterior?', 'Ela volta para o lugar da atual, e a atual fica guardada no lugar dela.', 'Trazer', this.on.trazer));
    this.ajuda = el('p', 'ajuda', F);
    if (rola) corpo.scrollTop = rola;
    this.pes(); this.foca(Math.min(at, this.f.length - 1), !rola);
  }

  // ------------------------------------------------------------------ controls
  /** One control of the page; `el` is what lights up, `alvo` what takes the keyboard focus. */
  junta(c) {
    c.alvo ||= c.el;
    const i = this.f.push(c) - 1;
    c.el.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch' && this.at !== i) this.foca(i, false); });
    if (c.ok) c.el.addEventListener('click', () => { this.foca(i, false, true); this.on.som?.('uiClick'); c.ok(); });
    return c;
  }
  botao(pai, nome, fn) { return this.junta({ el: el('button', 'hud-btn', pai, nome), ok: fn }); }

  linha(corpo, item) {
    const row = el('div', 'linha', corpo), v = this.A.v[item.id];
    const nome = el('span', 'nome', row, item.nome); nome.id = `op-${item.id}`;
    if (item.valores) {
      const g = el('div', 'escolha', row); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-labelledby', nome.id); g.tabIndex = -1;
      const mostra = () => [...g.children].forEach((b, k) => { const on = item.valores[k][0] === this.A.v[item.id]; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
      const c = this.junta({ el: row, alvo: g, gira: true, lado: (d) => { this.A.por(item.id, muda(item, this.A.v[item.id], d)); mostra(); this.ajudar(c); }, ajuda: () => item.valores.find(([id]) => id === this.A.v[item.id])[2] });
      for (const [id, n] of item.valores) { const b = el('button', '', g, n); b.tabIndex = -1; b.setAttribute('role', 'radio'); b.onclick = () => { this.on.som?.('uiClick'); this.A.por(item.id, id); mostra(); this.ajudar(c); }; }
      mostra();
    } else if (typeof item.padrao === 'boolean') {
      const b = el('button', 'chave', row); b.setAttribute('role', 'switch'); b.setAttribute('aria-labelledby', nome.id); el('i', '', b);
      const t = el('span', '', b), mostra = () => { const on = this.A.v[item.id]; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); t.textContent = on ? 'Sim' : 'Não'; };
      const troca = () => { this.A.por(item.id, !this.A.v[item.id]); mostra(); };
      this.junta({ el: row, alvo: b, ok: troca, lado: troca, ajuda: item.ajuda }); mostra();
    } else {
      const r = el('input', '', row), o = el('output', '', row);
      Object.assign(r, { type: 'range', min: item.min, max: item.max, step: item.passo, value: v }); r.setAttribute('aria-labelledby', nome.id);
      const mostra = () => { const x = this.A.v[item.id]; r.value = x; o.textContent = item.mostra(x); r.style.setProperty('--k', `${(100 * (x - item.min)) / (item.max - item.min)}%`); };
      r.oninput = () => { this.A.por(item.id, Number(r.value)); mostra(); };
      this.junta({ el: row, alvo: r, lado: (d) => { this.A.por(item.id, muda(item, this.A.v[item.id], d)); mostra(); }, ajuda: item.ajuda }); mostra();
    }
  }
  telaCheia(corpo) {
    const row = el('div', 'linha', corpo), nome = el('span', 'nome', row, 'Tela cheia'), b = el('button', 'chave', row); nome.id = 'op-cheia'; el('i', '', b);
    b.setAttribute('role', 'switch'); b.setAttribute('aria-labelledby', nome.id);
    const t = el('span', '', b), mostra = () => { const on = !!document.fullscreenElement; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); t.textContent = on ? 'Sim' : 'Não'; };
    const troca = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); await navigator.keyboard?.lock?.(['Escape']); } } catch { this.aviso('O navegador não deixou. Tente com a tecla F11.'); } mostra(); };
    this.junta({ el: row, alvo: b, ok: troca, lado: troca, ajuda: 'Em tela cheia, Esc abre a pausa sem sair do jogo (Chrome e Edge).' }); mostra();
  }

  /** What each button does on what the player is holding; the keys can be changed. */
  controles(corpo) {
    const I = this.input, pad = I.device === 'pad';
    el('h4', '', corpo, pad ? 'Botões do controle' : 'Teclas: escolha uma para trocar');
    const g = el('div', pad ? 'binds pad' : 'binds', corpo);
    if (pad) {
      const linha = (nomes, texto) => { const r = el('div', 'bind', g); r.innerHTML = `<span class="keys">${teclas(nomes)}</span>`; el('span', '', r, texto); };
      linha(['Analógico esq.'], 'Andar'); linha(['Analógico dir.'], 'Câmera');
      for (const a of ACTIONS) if (PAD[a.id]) linha(PAD[a.id].map((b) => I.padLabel(b)), a.name);
      linha(PAD.menu.map((b) => I.padLabel(b)), 'Pausa');
      return;
    }
    for (const a of ACTIONS) {
      const row = el('div', 'bind', g); el('span', '', row, a.name);
      for (const slot of [0, 1]) {
        const b = el('button', '', row, keyLabel(I.bindings[a.id]?.[slot])); b.setAttribute('aria-label', `${a.name}, ${slot ? 'segunda' : 'primeira'} tecla: ${b.textContent}`);
        const i = this.f.length;
        this.junta({ el: b, ajuda: 'Enter e a tecla nova. Esc desiste.', ok: () => {
          b.textContent = 'aperte…'; b.classList.add('espera');
          // next turn, so this very press is not taken for the new key
          setTimeout(() => { I.capture = (code) => { if (code !== 'Escape') { I.bind(a.id, slot, code); this.on.teclas?.(); } this.opcoes('controles', i); }; }, 0);
        } });
      }
    }
  }

  // ------------------------------------------------------------------ focus
  foca(i, rola = true, quieto = false) {
    const c = this.f[i];
    if (!c) return;
    if (i !== this.at) { this.f[this.at]?.el.classList.remove('foco'); if (this.at >= 0 && !quieto) this.on.som?.('uiHover'); }
    this.at = i;
    c.el.classList.add('foco');
    c.alvo.focus({ preventScroll: true });
    if (rola) c.el.scrollIntoView({ block: 'nearest' });
    this.ajudar(c);
  }
  ajudar(c) { if (this.pagina === 'opcoes') this.ajuda.textContent = (typeof c.ajuda === 'function' ? c.ajuda() : c.ajuda) || ''; }

  /** One page back; from the first one, back to the game. */
  recua() {
    if (this.pagina === 'lista') { if (this.modo === 'pausa') this.on.continuar?.(); return; }
    if (this.pagina === 'creditos') { this.el.classList.remove('rolando'); this.on.creditos?.(false); }
    this.lista();
  }

  /** The names of the keys changed: another device in the player's hands. */
  dispositivo() { if (!this.modo) return; this.pes(); if (this.pagina === 'opcoes' && this.aba === 'controles' && !this.input.capture) this.opcoes('controles'); }
  pes() {
    const I = this.input, pad = I.device === 'pad', p = (b) => I.padLabel(b), page = this.pagina;
    const rows = [];
    if (page !== 'creditos') rows.push([['↑', '↓'], 'escolher']);
    if (page === 'opcoes') rows.push([['←', '→'], 'mudar'], [pad ? [p(4), p(5)] : ['Q', 'E'], 'abas']);
    if (page !== 'creditos') rows.push([[pad ? p(0) : 'Enter'], 'confirmar']);
    if (page !== 'lista' || this.modo === 'pausa') rows.push([[pad ? p(1) : 'Esc'], page === 'lista' ? 'voltar ao jogo' : 'voltar']);
    this.pe.innerHTML = rows.map(([k, t]) => `<span>${teclas(k)} ${t}</span>`).join('');
  }

  /** Every frame, in real seconds. */
  update(dt) {
    if (!this.modo) return;
    this.letreiro?.update(dt);
    const N = this.input.nav();
    if (this.pagina === 'creditos') { if (N.back || N.ok || (this.rolo -= dt) <= 0) { this.on.som?.('uiClick'); this.recua(); } return; }
    if (this.input.capture || !this.f.length) return;
    if (N.back) { this.on.som?.('uiClick'); return this.recua(); }
    if (N.tab && this.pagina === 'opcoes') { const i = OPCOES.findIndex((a) => a.id === this.aba); this.on.som?.('uiClick'); return this.opcoes(OPCOES[(i + N.tab + OPCOES.length) % OPCOES.length].id); }
    const c = this.f[this.at];
    if (N.ok && c) { if (c.ok || c.gira) this.on.som?.('uiClick'); if (c.ok) c.ok(); else if (c.gira) c.lado(1); return; }
    if (N.x && c?.lado) { this.on.som?.('uiHover'); c.lado(N.x); return; }
    if (N.x || N.y) { const i = vizinho(this.f.map((q) => q.el.getBoundingClientRect()), this.at, N.y ? 0 : N.x, N.y); if (i >= 0) this.foca(i); }
  }
}
