/**
 * What the story remembers and what each place answers (pure; tested in Node).
 * Conditions (`quando`) and effects (`efeitos`) are the same everywhere: interactions, missions, lines, scenery (SCHEMA §40).
 */
import { Nomes } from './nomes.js';

const arr = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
/** Short mark of a line in the save. */
const selo = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };

export class Historia {
  /** design: { nomes, interacoes, missoes, enigmas, recompensas, borrados? }; ctx: () => ({ noite, clima, chefeVivo(id) }) */
  constructor(design, save, persist = () => {}, ctx = () => ({})) {
    this.d = design;
    this.s = save;
    for (const k of ['marcas', 'itens', 'missoes', 'pegos', 'enigmas', 'dias']) this.s[k] ||= {};
    for (const k of ['chefes', 'recompensas', 'baus']) this.s[k] ||= [];
    this.s.nomes ||= {}; this.s.uso ||= {}; this.s.folego ||= 0;
    this.persist = persist;
    this.ctx = ctx;
    this.nomes = new Nomes(design.nomes, this.s.nomes, persist);
    this.ultima = {}; // the last line of each person in this session
    this.versao = 0; // grows with every change: scenery and panels only look again when it moves
  }
  marca(id) { return !!this.s.marcas[id]; }
  item(id) { return this.s.itens[id] || 0; }
  mudou() { this.versao++; this.persist(); }

  /** Is the condition true now? Every key must hold; a list inside a key means all of them. */
  vale(c) {
    if (!c) return true;
    const x = this.ctx();
    for (const [k, v] of Object.entries(c)) {
      const ok = {
        marca: () => arr(v).every((m) => this.marca(m)),
        sem: () => arr(v).every((m) => !this.marca(m)),
        item: () => (typeof v === 'string' ? this.item(v) > 0 : Object.entries(v).every(([i, n]) => this.item(i) >= n)),
        semItem: () => arr(v).every((i) => !this.item(i)),
        pista: () => arr(v).every((p) => this.nomes.tem(p)),
        semPista: () => arr(v).every((p) => !this.nomes.tem(p)),
        nomes: () => this.nomes.total >= v,
        noite: () => !!x.noite === v,
        clima: () => arr(v).includes(x.clima),
        semClima: () => !arr(v).includes(x.clima),
        chefe: () => this.s.chefes.includes(v),
        chefeVivo: () => !this.s.chefes.includes(v),
        nunca: () => !this.s.baus.includes(v),
        semPego: () => !this.s.pegos[v],
        marcaOuItem: () => arr(v).some((m) => this.marca(m) || this.item(m) > 0),
        missao: () => this.estadoMissao(v) === 'ativa',
      }[k];
      if (!ok) throw new Error(`condição desconhecida: ${k}`);
      if (!ok()) return false;
    }
    return true;
  }

  /** The first case of an interaction that holds, or null. */
  caso(id) { return this.d.interacoes?.interacoes?.[id]?.casos.find((c) => this.vale(c.quando)) || null; }

  /**
   * Applies what is state (marks, items, clues, rewards, missions) and returns what the game still has to do:
   * { mikis, pocoes, cura, foco, hora, tempo, escrever, chefe, som, abrir, viagem, novas: [{tipo, id, ...}] }.
   */
  aplicar(e = {}, hoje = 0) {
    const out = { novas: [] };
    for (const m of arr(e.marca)) this.s.marcas[m] = true;
    for (const [i, n] of Object.entries(e.item || {})) { this.s.itens[i] = this.item(i) + n; out.novas.push({ tipo: 'item', id: i, n }); }
    for (const [i, n] of Object.entries(e.gasta || {})) this.s.itens[i] = Math.max(0, this.item(i) - n);
    if (e.pista) { const r = this.nomes.ler(e.pista); if (r) out.novas.push({ tipo: r === 'nova' ? 'pista' : 'molhou', id: e.pista }); }
    if (e.recompensa && this.ganhar(e.recompensa)) out.novas.push({ tipo: 'recompensa', id: e.recompensa });
    if (e.missao && this.aceitar(e.missao)) out.novas.push({ tipo: 'missao', id: e.missao });
    if (e.folego) this.s.folego += e.folego;
    for (const k of ['mikis', 'pocoes', 'cura', 'foco', 'hora', 'tempo', 'escrever', 'chefe', 'som', 'abrir', 'viagem', 'folego']) if (e[k] !== undefined) out[k] = e[k];
    if (e.porDia) { if (this.s.dias[e.porDia] === hoje) delete out.mikis; else this.s.dias[e.porDia] = hoje; }
    this.mudou();
    return out;
  }

  // ------------------------------------------------------------------ rewards
  recompensa(id) {
    const R = this.d.recompensas || {};
    for (const tipo of ['golpes', 'laminas', 'planador']) if (R[tipo]?.[id]) return { tipo, id, ...R[tipo][id] };
    return null;
  }
  tem(id) { return this.s.recompensas.includes(id); }
  /** False when it was already there. A blade colour or a glider cloth is put on at once. */
  ganhar(id) {
    const r = this.recompensa(id);
    if (!r || this.tem(id)) return false;
    this.s.recompensas.push(id);
    if (r.tipo !== 'golpes') this.s.uso[r.tipo] = id;
    this.mudou();
    return true;
  }
  usar(tipo, id) { this.s.uso[tipo] = id && this.tem(id) ? id : null; this.mudou(); }
  /** What is in use: the blade colour or the glider cloth. */
  emUso(tipo) { const id = this.s.uso[tipo]; return id ? this.recompensa(id) : null; }

  // ------------------------------------------------------------------ missions
  missao(id) { return this.d.missoes?.missoes.find((m) => m.id === id); }
  /** 'fechada' (an earlier one is not done) | 'aberta' | 'ativa' | 'pronta' | 'feita' */
  estadoMissao(id) {
    const m = this.missao(id), st = this.s.missoes[id];
    if (st === 'feita') return 'feita';
    if (st !== 'ativa') return m.depois && this.s.missoes[m.depois] !== 'feita' ? 'fechada' : 'aberta';
    return this.passo(m) ? 'ativa' : 'pronta';
  }
  passoFeito(p) { return p.conta ? p.conta.every((c) => this.nomes.tem(c)) : this.vale(p.quando); }
  /** The step in course, or null when all are done. Writing the name makes the clues before it unnecessary. */
  passo(m) {
    const done = m.passos.map((p) => this.passoFeito(p));
    const last = done.lastIndexOf(true), i = done.findIndex((d, k) => !d && !(m.passos[k].conta && k < last));
    return i < 0 ? null : m.passos[i];
  }
  aceitar(id) {
    if (!this.missao(id) || this.s.missoes[id]) return false;
    this.s.missoes[id] = 'ativa';
    this.mudou();
    return true;
  }
  /** Closes a finished mission; returns its effects, still to be applied, or null. */
  entregar(id) {
    if (this.estadoMissao(id) !== 'pronta') return null;
    this.s.missoes[id] = 'feita';
    this.mudou();
    return this.missao(id).efeitos || {};
  }
  /** The mission this person has something to say about: a finished one first, then the one in course, then a new one. */
  missaoDe(npc) {
    const mine = (this.d.missoes?.missoes || []).filter((m) => m.de === npc);
    for (const st of ['pronta', 'ativa', 'aberta']) { const m = mine.find((q) => this.estadoMissao(q.id) === st); if (m) return { m, estado: st }; }
    return null;
  }
  get ativas() { return (this.d.missoes?.missoes || []).filter((m) => ['ativa', 'pronta'].includes(this.estadoMissao(m.id))); }

  /** All that someone can say now, the most particular first; what the name given back brought comes before the line that has no condition. */
  falas(npc) {
    const out = (this.d.missoes?.falas || []).filter((q) => q.npc === npc && this.vale(q.quando)), b = this.miudoEntregue(npc), last = out[out.length - 1];
    if (b) out.splice(last && !last.quando ? out.length - 1 : out.length, 0, { npc, texto: b.depois });
    return out;
  }
  /** The next thing to hear from someone: a clue still to be read, then what is new, then around again. Null: only the usual greeting. */
  fala(npc) {
    const l = this.falas(npc), D = this.s.ditas || {};
    if (!l.length) return null;
    return l.find((q) => q.pista && !this.nomes.tem(q.pista)) || l.find((q) => !D[selo(q.texto)]) || l[(l.findIndex((q) => q.texto === this.ultima[npc]) + 1) % l.length];
  }
  /** Someone said it (null: the usual greeting). Only the first time goes to the save. */
  disse(npc, line) {
    const D = (this.s.ditas ||= {}), novas = [npc, line && selo(line.texto)].filter((k) => k && !D[k]);
    this.ultima[npc] = line?.texto;
    for (const k of novas) D[k] = 1;
    if (novas.length) this.mudou();
  }
  /** Someone she has already talked to has something new to say. */
  novidade(npc) { const D = this.s.ditas || {}; return !!D[npc] && this.falas(npc).some((q) => !D[selo(q.texto)]); }
  trocas(npc) { return [...(this.d.interacoes?.trocas || []).filter((t) => t.npc === npc && this.vale(t.quando)), ...this.conversaMiuda(npc)]; }

  // ------------------------------------------------------------------ small names (borrados.json, SCHEMA §48)
  get miudos() { return this.d.borrados?.borrados || []; }
  /** 'calado' | 'ouvido' (someone told, or it was seen) | 'solto' (won: to be taken to its owner) | 'entregue' */
  estadoMiudo(id) { return this.marca(`entregue-${id}`) ? 'entregue' : this.marca(`nome-${id}`) ? 'solto' : this.marca(`ouvido-${id}`) || this.marca(`viu-${id}`) ? 'ouvido' : 'calado'; }
  get entregues() { return this.miudos.filter((b) => this.marca(`entregue-${b.id}`)).length; }
  miudoEntregue(npc) { return this.miudos.find((b) => b.dono === npc && this.marca(`entregue-${b.id}`)) || null; }
  /** The ink let go of a name. False when it was free already. */
  soltar(id) { if (this.marca(`nome-${id}`)) return false; this.aplicar({ marca: `nome-${id}` }); return true; }
  /** What can be said to the owner of a lost name: ask what is missing, or give it back. */
  conversaMiuda(npc) {
    const out = [];
    for (const b of this.miudos) {
      if (b.dono !== npc || this.marca(`entregue-${b.id}`)) continue;
      if (this.marca(`nome-${b.id}`)) { const e = b.devolve.efeitos || {}; out.push({ npc, miudo: b.id, rotulo: `Dizer: ${b.nome}`, texto: b.devolve.texto, efeitos: { som: 'nomeEntregue', ...e, marca: [`entregue-${b.id}`, ...arr(e.marca)] } }); }
      else if (!this.marca(`ouvido-${b.id}`)) out.push({ npc, rotulo: b.pergunta.rotulo, texto: b.pergunta.texto, efeitos: { marca: `ouvido-${b.id}` } });
    }
    return out;
  }
  /** What the last name given back is worth, when it completes a set. */
  premioMiudo() { return this.d.borrados?.premios?.[this.entregues] || null; }

  // ------------------------------------------------------------------ naming
  /** Writes a name; when it takes, applies its lasting effect. Returns Nomes.escrever's answer. */
  escrever(id, candidato) {
    const r = this.nomes.escrever(id, candidato);
    if (r?.certo) this.aplicar({ marca: [...arr(r.nome.efeito?.marca), ...(r.nome.escolha ? ['fim', r.opcao.marca] : [])] });
    else if (r) this.mudou();
    return r;
  }
  /** Phases a named boss no longer has. */
  nomeDoChefe(chefe) { const n = this.nomes.list.find((q) => q.chefe === chefe); return n ? this.nomes.escrito(n.id) || null : null; }
  semFases(chefe) { const n = this.nomes.list.find((q) => q.chefe === chefe); return n && this.nomes.escrito(n.id) ? n.tiraFase || 0 : 0; }
  venceu(chefe) {
    if (this.s.chefes.includes(chefe)) return null;
    this.s.chefes.push(chefe);
    this.mudou();
    return this.d.interacoes?.chefes?.[chefe] || {};
  }

  // ------------------------------------------------------------------ puzzles
  /** One press. Returns { r: 'certo'|'errado'|'resolvido'|'feito', passo, total, texto, efeitos }. */
  apertar(local, id) {
    const P = this.d.enigmas?.[local];
    if (!P) return null;
    if (this.s.enigmas[local] === true) return { r: 'feito', texto: P.resolvido };
    const k = this.s.enigmas[local] || 0;
    if (P.ordem[k] !== id) {
      this.s.enigmas[local] = 0; this.mudou();
      return { r: 'errado', passo: 0, total: P.ordem.length, texto: P.errado };
    }
    if (k + 1 < P.ordem.length) {
      this.s.enigmas[local] = k + 1; this.mudou();
      return { r: 'certo', passo: k + 1, total: P.ordem.length, texto: P.certo[k] };
    }
    this.s.enigmas[local] = true; this.mudou();
    return { r: 'resolvido', passo: k + 1, total: P.ordem.length, texto: P.resolvido, efeitos: P.efeitos };
  }
  /** Reading the painting starts the sequence again, unless it is solved. */
  recomecar(local) {
    if (this.s.enigmas[local] === true || !this.s.enigmas[local]) return false;
    this.s.enigmas[local] = 0; this.mudou();
    return true;
  }
}
