/**
 * What the player may choose in the options, and how it is kept (localStorage `gn.settings.v1`, SCHEMA §51). Pure, tested.
 * The screen is src/ui/menu.js; who takes each choice to whoever obeys it is `aplicar` in main.js. A value that is missing, broken or from
 * another version falls back to the default, so an old save never stops the game.
 */
const STORE = 'gn.settings.v1';
const pct = (v) => `${Math.round(v * 100)}%`, vezes = (v) => `${v.toFixed(2).replace('.', ',')}×`;

/** Tabs of the options. An item is a switch (`padrao` true/false), a scale (`min`, `max`, `passo`, `mostra`) or a choice (`valores`: [id, name, help]). */
export const OPCOES = [
  { id: 'jogo', nome: 'Jogo', itens: [
    { id: 'difficulty', nome: 'Dificuldade', padrao: 'equilibrado', valores: [
      ['historia', 'História', 'Golpes doem metade, esquivar no último instante fica mais fácil e um inimigo ataca por vez.'],
      ['equilibrado', 'Equilibrado', 'O jogo como ele foi pensado: até dois inimigos atacam juntos.'],
      ['desafio', 'Desafio', 'Golpes doem bem mais, a vida não volta sozinha e até três inimigos atacam juntos.'],
    ] },
    { id: 'textScale', nome: 'Tamanho do texto', padrao: 1, min: 0.9, max: 1.5, passo: 0.1, mostra: pct, ajuda: 'Conversas, legendas, missões, dicas e nomes.' },
    { id: 'instantText', nome: 'Falas inteiras de uma vez', padrao: false, ajuda: 'O texto das conversas aparece pronto, sem correr.' },
    { id: 'tips', nome: 'Dicas de controle', padrao: true, ajuda: 'Ensina um botão de cada vez, quando ele passa a servir para alguma coisa.' },
  ] },
  { id: 'camera', nome: 'Câmera', itens: [
    { id: 'sensitivity', nome: 'Sensibilidade do mouse', padrao: 1, min: 0.2, max: 3, passo: 0.05, mostra: vezes },
    { id: 'padSensitivity', nome: 'Sensibilidade do controle', padrao: 1, min: 0.3, max: 2.5, passo: 0.05, mostra: vezes },
    { id: 'invertY', nome: 'Inverter o eixo vertical', padrao: false, ajuda: 'Empurrar para cima olha para baixo.' },
    { id: 'shake', nome: 'Tremor da câmera', padrao: 1, min: 0, max: 1, passo: 0.1, mostra: pct, ajuda: 'O quanto a imagem treme com golpes, quedas e rugidos.' },
  ] },
  { id: 'imagem', nome: 'Imagem', itens: [
    { id: 'brightness', nome: 'Brilho', padrao: 1, min: 0.7, max: 1.5, passo: 0.05, mostra: pct, ajuda: 'Suba se a noite estiver escura demais na sua tela.' },
    { id: 'autoResolution', nome: 'Nitidez automática', padrao: true, ajuda: 'Troca nitidez por fluidez quando o computador não acompanha.' },
    { id: 'calm', nome: 'Menos clarões', padrao: false, ajuda: 'Suaviza os clarões dos golpes e tira o piscar da interface.' },
    { id: 'showFps', nome: 'Mostrar quadros por segundo', padrao: false, ajuda: 'Um número pequeno no canto de cima, para saber como o computador está indo.' },
  ] },
  { id: 'som', nome: 'Som', itens: [
    { id: 'master', nome: 'Volume geral', padrao: 1, min: 0, max: 1, passo: 0.05, mostra: pct, ajuda: 'Tudo o que o jogo toca.' },
    { id: 'music', nome: 'Música', padrao: 1, min: 0, max: 1, passo: 0.05, mostra: pct, ajuda: 'As cantigas da viagem, das lutas e dos chefes.' },
    { id: 'effects', nome: 'Efeitos e vozes', padrao: 1, min: 0, max: 1, passo: 0.05, mostra: pct, ajuda: 'Golpes, passos, conversas e os avisos da tela.' },
    { id: 'ambience', nome: 'Ambiente', padrao: 1, min: 0, max: 1, passo: 0.05, mostra: pct, ajuda: 'Vento, água, chuva, pássaros e grilos.' },
  ] },
  { id: 'controles', nome: 'Controles', itens: [
    { id: 'vibration', nome: 'Vibração do controle', padrao: true, ajuda: 'O controle treme quando um golpe entra, é aparado ou acerta a heroína.' },
  ] },
];
export const ITENS = new Map(OPCOES.flatMap((a) => a.itens.map((i) => [i.id, i])));
export const PADRAO = Object.fromEntries([...ITENS].map(([k, i]) => [k, i.padrao]));

/** The value an item accepts that is closest to `v`; the default when `v` makes no sense. */
export function acerta(item, v) {
  if (item.valores) return item.valores.some(([id]) => id === v) ? v : item.padrao;
  if (typeof item.padrao === 'boolean') return typeof v === 'boolean' ? v : item.padrao;
  if (typeof v !== 'number' || !Number.isFinite(v)) return item.padrao;
  return Math.round(Math.min(item.max, Math.max(item.min, item.min + Math.round((v - item.min) / item.passo) * item.passo)) * 1000) / 1000;
}
/** The next value for a press to the right (+1) or to the left (-1). Scales stop at the ends; choices and switches go round. */
export function muda(item, v, d) {
  if (item.valores) { const n = item.valores.length, i = item.valores.findIndex(([id]) => id === v); return item.valores[(i + d + n) % n][0]; }
  return typeof item.padrao === 'boolean' ? !v : acerta(item, v + d * item.passo);
}
/** Whatever was saved, made whole. */
export const completos = (salvo) => Object.fromEntries([...ITENS].map(([k, i]) => [k, acerta(i, salvo?.[k])]));

export class Ajustes {
  constructor(store = globalThis.localStorage) {
    this.store = store;
    let salvo = null;
    try { salvo = JSON.parse(store.getItem(STORE)); } catch { /* corrupt or private mode */ }
    this.v = completos(salvo);
    this.aoMudar = null; // (values, id of what changed)
  }
  por(id, valor) {
    const v = acerta(ITENS.get(id), valor);
    if (v === this.v[id]) return;
    this.v[id] = v;
    try { this.store.setItem(STORE, JSON.stringify(this.v)); } catch { /* private mode */ }
    this.aoMudar?.(this.v, id);
  }
  /** Back to the defaults of a tab. */
  restaurar(aba) { for (const i of OPCOES.find((a) => a.id === aba).itens) this.por(i.id, i.padrao); }
}
