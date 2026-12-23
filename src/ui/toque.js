/**
 * Playing with fingers: a stick under the left thumb, the camera under the right one and round buttons for the actions. It feeds the same
 * `Input` as the keyboard (codes `T_<action>`), so the rest of the game does not know the difference. Phones have no pointer lock:
 * `input.toque` turns the lock into a plain flag. Sizes and opacity: hud.json → touch (SCHEMA §46).
 */
import { opt } from '../util/opt.js';

/** Stick position for a thumb displaced (dx, dy) px from where it landed: dead zone in the middle, 1 at the rim. Pure. */
export function manche(dx, dy, raio, morto = 0.16) {
  const d = Math.hypot(dx, dy) / raio;
  if (d < morto) return { x: 0, y: 0 };
  const k = Math.min(1, (d - morto) / (1 - morto)) / (d * raio);
  return { x: dx * k, y: -dy * k || 0 };
}

export const ehToque = () => navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;

const BOTOES = [ // action, name, place (CSS class)
  ['attack', 'Atacar', 'a1'], ['jump', 'Pular', 'a2'], ['sprint', 'Correr', 'a3'], ['block', 'Aparar', 'a4'], ['mira', 'Mira', 'a5'],
  ['azul', 'Azul', 'e1'], ['danca', 'Círculo', 'e2'], ['solar', 'Solar', 'e3'], ['potion', 'Poção', 'e4'],
  ['quests', 'Caderno', 't2'], ['map', 'Mapa', 't3'], ['walk', 'Passo', 'e5'],
];
/** What the tips call each control on a phone. */
export const NOMES_TOQUE = { ...Object.fromEntries(BOTOES.map(([a, n]) => [a, n])), forward: 'Direcional', back: '', left: '', right: '', interact: 'Toque', cursor: 'Pausa', hints: 'Ajuda' };

export class Toque {
  constructor(root, input, cfg = {}, { onPausa } = {}) {
    this.input = input; input.toque = NOMES_TOQUE;
    this.raio = opt(cfg.stickRadius, 58); this.sens = opt(cfg.lookSpeed, 1.6);
    root.classList.add('toque');
    if (cfg.buttonSize) root.style.setProperty('--tq', `${cfg.buttonSize}px`);
    if (cfg.opacity !== undefined) root.style.setProperty('--tq-op', cfg.opacity);
    this.el = document.createElement('div');
    this.el.className = 'tq';
    this.el.innerHTML = `<div class="tq-manche"><i></i></div><button class="tq-b t1" data-pausa aria-label="Pausar">Pausa</button>${BOTOES.map(([a, n, c]) => `<button class="tq-b ${c}" data-a="${a}">${n}</button>`).join('')}`;
    root.prepend(this.el);
    const stick = this.el.querySelector('.tq-manche'), knob = stick.firstChild, por = new Map(); // finger -> what it does
    const box = () => this.el.getBoundingClientRect();
    this.soltar = () => { por.clear(); input.stick = null; for (const c of [...input.keys]) if (c.startsWith('T_')) input.keys.delete(c); stick.classList.remove('on'); for (const b of this.el.querySelectorAll('.on')) b.classList.remove('on'); };
    this.el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false }); // no emulated mouse, no zoom, no selection
    this.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const b = e.target.closest('button');
      if (b?.dataset.pausa !== undefined) { onPausa?.(); return; }
      if (b) { por.set(e.pointerId, { b, code: `T_${b.dataset.a}` }); b.classList.add('on'); input.press(`T_${b.dataset.a}`); return; }
      const r = box(), left = e.clientX - r.left < r.width * 0.42 && !root.classList.contains('escrevendo'); // writing a name: any finger is the pen
      if (left && ![...por.values()].some((f) => f.stick)) {
        por.set(e.pointerId, { stick: true, x: e.clientX, y: e.clientY });
        stick.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`; knob.style.transform = ''; stick.classList.add('on');
        input.stick = { x: 0, y: 0 };
      } else por.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    addEventListener('pointermove', (e) => {
      const f = por.get(e.pointerId);
      if (!f || f.b) return;
      const dx = e.clientX - f.x, dy = e.clientY - f.y;
      if (f.stick) {
        input.stick = manche(dx, dy, this.raio);
        const k = Math.min(1, this.raio / (Math.hypot(dx, dy) || 1)); knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      } else { const k = this.sens * (root.classList.contains('escrevendo') ? 1.6 : 1); input.look(dx * k, dy * k); // the pen keeps pace with the finger
        f.x = e.clientX; f.y = e.clientY; }
    });
    const up = (e) => {
      const f = por.get(e.pointerId);
      if (!f) return;
      por.delete(e.pointerId);
      if (f.stick) { input.stick = null; stick.classList.remove('on'); }
      if (f.b) { f.b.classList.remove('on'); if (![...por.values()].some((g) => g.code === f.code)) input.keys.delete(f.code); }
    };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    document.addEventListener('pointerlockchange', () => { this.soltar(); this.el.classList.toggle('livre', !input.locked); });
    this.el.classList.add('livre');
    // the prompt is the button of what it says
    root.addEventListener('pointerdown', (e) => { if (e.target.closest('.hud-prompt')) { e.preventDefault(); input.press('T_interact'); setTimeout(() => input.keys.delete('T_interact'), 60); } });
  }
}
