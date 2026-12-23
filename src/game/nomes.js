/**
 * The names that lost their ink (pure; tested in Node). Content: design/game/nomes.json (SCHEMA §39).
 * DISCOVER: each clue rules out one candidate, so only all of them together leave a single name.
 * WRITE: a wrong name dries the blade for that place until a clue is read again. Each name is written once.
 */
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

/** Does `name` agree with a clue's rule? { letras, comeca, termina, tem, sem } */
export function combina(name, regra = {}) {
  const n = plain(name);
  if (regra.letras !== undefined && [...n].length !== regra.letras) return false;
  if (regra.comeca && !n.startsWith(regra.comeca)) return false;
  if (regra.termina && !n.endsWith(regra.termina)) return false;
  if (regra.tem && !n.includes(regra.tem)) return false;
  if (regra.sem && n.includes(regra.sem)) return false;
  return true;
}

export class Nomes {
  /** save: { pistas: [], escritos: {id: name}, secos: {id: true} }, persisted by the caller. */
  constructor(design, save, persist = () => {}) {
    this.list = design?.nomes || [];
    this.pistas = design?.pistas || {};
    this.s = save;
    this.s.pistas ||= []; this.s.escritos ||= {}; this.s.secos ||= {};
    this.persist = persist;
  }
  get(id) { return this.list.find((n) => n.id === id); }
  /** The name a clue belongs to. */
  donoDa(pista) { return this.list.find((n) => n.pistas.includes(pista)); }
  tem(pista) { return this.s.pistas.includes(pista); }
  escrito(id) { return this.s.escritos[id] || null; }
  get total() { return this.list.filter((n) => !n.escolha && this.escrito(n.id)).length; }
  conhecidas(id) { return this.get(id).pistas.filter((p) => this.tem(p)); }

  /** Reads a clue. Returns 'nova', 'molhou' (the dry blade took ink again) or null (nothing new). */
  ler(pista) {
    const n = this.donoDa(pista);
    if (!n) return null;
    const dry = this.s.secos[n.id];
    delete this.s.secos[n.id];
    if (!this.tem(pista)) { this.s.pistas.push(pista); this.persist(); return 'nova'; }
    if (dry) this.persist();
    return dry ? 'molhou' : null;
  }

  /** Can this name be written now? 'ok' | 'escrito' | 'seco' | 'sem-pista' */
  estado(id) {
    if (this.escrito(id)) return 'escrito';
    if (this.s.secos[id]) return 'seco';
    return this.conhecidas(id).length ? 'ok' : 'sem-pista';
  }

  /** What may be written there: [{ id, texto, sentido }]. */
  candidatos(id) {
    const n = this.get(id);
    return n.escolha ? n.opcoes : n.candidatos.map((texto) => ({ id: texto, texto }));
  }

  /** Writes a candidate (its id). Returns { certo, nome, opcao } or null when it cannot be written. */
  escrever(id, candidato) {
    const n = this.get(id);
    if (!n || this.estado(id) !== 'ok') return null;
    const opcao = this.candidatos(id).find((c) => c.id === candidato);
    if (!opcao) return null;
    const certo = !!n.escolha || opcao.texto === n.nome;
    if (certo) this.s.escritos[id] = opcao.texto; else this.s.secos[id] = true;
    this.persist();
    return { certo, nome: n, opcao };
  }
}
