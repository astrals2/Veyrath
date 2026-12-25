/**
 * Keyboard + mouse (pointer lock) + gamepad, through named actions with rebindable keys (saved in localStorage).
 * Defaults follow the usual open-world action-RPG layout on PC.
 */
export const ACTIONS = [
  { id: 'forward', name: 'Andar para frente', keys: ['KeyW', 'ArrowUp'] },
  { id: 'back', name: 'Andar para trás', keys: ['KeyS', 'ArrowDown'] },
  { id: 'left', name: 'Andar para a esquerda', keys: ['KeyA', 'ArrowLeft'] },
  { id: 'right', name: 'Andar para a direita', keys: ['KeyD', 'ArrowRight'] },
  { id: 'jump', name: 'Pular', keys: ['Space'] },
  { id: 'sprint', name: 'Dash (toque) / Correr (segurar)', keys: ['ShiftLeft'] },
  { id: 'walk', name: 'Alternar andar / correr', keys: ['KeyC'] },
  { id: 'interact', name: 'Interagir', keys: ['KeyF', 'KeyE'] },
  { id: 'attack', name: 'Atacar (segurar: golpe carregado)', keys: ['Mouse0'] },
  { id: 'block', name: 'Defender / desviar', keys: ['Mouse2', 'KeyQ'] },
  { id: 'mira', name: 'Travar / soltar a mira', keys: ['Tab', 'Mouse1'] },
  { id: 'azul', name: 'Especial: Lâmina Azul', keys: ['Digit1'] },
  { id: 'danca', name: 'Especial: Círculo Incandescente', keys: ['Digit2'] },
  { id: 'solar', name: 'Especial: Investida Solar', keys: ['Digit3'] },
  { id: 'potion', name: 'Usar poção', keys: ['KeyR'] },
  { id: 'quests', name: 'Diário de missões', keys: ['KeyJ'] },
  { id: 'map', name: 'Mapa', keys: ['KeyM'] },
  { id: 'cursor', name: 'Liberar o cursor', keys: ['AltLeft'] },
  { id: 'hints', name: 'Mostrar/ocultar dicas', keys: ['KeyH'] },
];
// standard-mapping gamepad buttons per action
const PAD = { jump: [0], sprint: [1, 5], interact: [2], attack: [7, 3], block: [6], potion: [4], mira: [11], azul: [14], danca: [13], solar: [15], quests: [12], map: [8], walk: [10], menu: [9] };
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Select', 'Start', 'L3', 'R3', '↑', '↓', '←', '→'];
const PAD_MOVE = 'Analógico esq.', PAD_LOOK = 'Analógico dir.';
const LOOK_X = 840, LOOK_Y = 600; // full stick, in the mouse pixels it is worth per second
const STORE = 'gn.bindings.v2'; // v2: right mouse blocks instead of dashing

/** Stick with a round dead zone that starts from zero at its edge; `curve` > 1 gives finer control near the centre (pure). */
export function stick(x, y, dead = 0.16, curve = 1) {
  const l = Math.hypot(x, y);
  if (!(l > dead)) return { x: 0, y: 0 };
  const k = Math.min(1, (l - dead) / (1 - dead)) ** curve / l;
  return { x: x * k, y: y * k };
}

const NAMES = {
  Space: 'Espaço', ShiftLeft: 'Shift', ShiftRight: 'Shift D', ControlLeft: 'Ctrl', ControlRight: 'Ctrl D', AltLeft: 'Alt',
  AltRight: 'Alt Gr', Mouse0: 'Botão esq.', Mouse1: 'Botão meio', Mouse2: 'Botão dir.', Tab: 'Tab', Enter: 'Enter',
  Escape: 'Esc', Backspace: 'Backspace', CapsLock: 'Caps', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
};
/** Short label for a key code ("KeyW" -> "W"). */
export function keyLabel(code) {
  if (!code) return '—';
  if (NAMES[code]) return NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered this frame
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
    this.locked = false;
    this.capture = null; // rebinding: next key/button goes here
    this.padPrev = [];
    this.pad = null; this.padRead = false; // one snapshot of the gamepad per frame
    this.device = 'keys'; // 'keys' | 'pad': what the player touched last, for the names of the buttons on the screen
    this.onDevice = null;
    this.dt = 1 / 60;     // s of this frame (set by the loop), for what the sticks turn
    this.bindings = Object.fromEntries(ACTIONS.map((a) => [a.id, [...a.keys]]));
    try { Object.assign(this.bindings, JSON.parse(localStorage.getItem(STORE)) || {}); } catch { /* ignore */ }
    this.reverse();

    const press = (code, e) => {
      if (this.capture) { const cb = this.capture; this.capture = null; e?.preventDefault(); cb(code); return; }
      this.keys.add(code);
      this.pressed.add(code);
      this.use('keys');
    };
    addEventListener('keydown', (e) => {
      if (['Space', 'Tab', 'AltLeft', 'AltRight'].includes(e.code) || (this.locked && e.code.startsWith('Arrow'))) e.preventDefault();
      if (e.repeat) return;
      press(e.code, e);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('mousedown', (e) => {
      const code = `Mouse${e.button}`;
      if (this.capture) { press(code, e); return; }
      if (!this.locked) return;
      press(code, e);
    });
    addEventListener('mouseup', (e) => this.keys.delete(`Mouse${e.button}`));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3) this.use('keys');
    });
    addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.keys.clear();
    });
  }

  reverse() {
    this.codeAction = new Map();
    for (const [id, codes] of Object.entries(this.bindings)) for (const c of codes) this.codeAction.set(c, id);
  }
  /** Replaces one slot (0 = primary, 1 = secondary) of an action; removes the key from other actions. */
  bind(action, slot, code) {
    for (const [id, codes] of Object.entries(this.bindings)) if (id !== action) this.bindings[id] = codes.filter((c) => c !== code);
    const list = [...(this.bindings[action] || [])];
    list[slot] = code;
    this.bindings[action] = list.filter(Boolean);
    this.reverse();
    try { localStorage.setItem(STORE, JSON.stringify(this.bindings)); } catch { /* ignore */ }
  }
  resetBindings() {
    this.bindings = Object.fromEntries(ACTIONS.map((a) => [a.id, [...a.keys]]));
    this.reverse();
    try { localStorage.removeItem(STORE); } catch { /* ignore */ }
  }
  /** Name of the button of an action on what the player is holding: keyboard and mouse, or gamepad. */
  label(action, slot = 0) {
    if (this.device !== 'pad') return keyLabel(this.bindings[action]?.[slot]);
    return PAD[action] ? PAD_NAMES[PAD[action][0]] : /^(forward|back|left|right)$/.test(action) ? PAD_MOVE : keyLabel(this.bindings[action]?.[slot]);
  }
  /** The same for a list of actions, without repeating (the four directions are one stick). 'look' is the camera. */
  labels(actions) { return [...new Set(actions.map((a) => (a === 'look' ? (this.device === 'pad' ? PAD_LOOK : 'Mouse') : this.label(a))))]; }
  use(device) { if (device !== this.device) { this.device = device; this.onDevice?.(device); } }

  lock() { try { const p = this.canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* needs a user gesture */ } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }
  held(action) { return (this.bindings[action] || []).some((c) => this.keys.has(c)) || this.padHeld(action); }
  tapped(action) { return (this.bindings[action] || []).some((c) => this.pressed.has(c)) || this.padTapped(action); }

  gamepad() {
    if (this.padRead) return this.pad;
    this.padRead = true; this.pad = null;
    for (const p of navigator.getGamepads?.() || []) if (p) { this.pad = p; break; }
    const P = this.pad;
    if (P && (P.buttons.some((b) => b.pressed) || P.axes.some((a) => Math.abs(a) > 0.4))) this.use('pad');
    return P;
  }
  padHeld(action) { const gp = this.gamepad(); return !!gp && (PAD[action] || []).some((b) => gp.buttons[b]?.pressed); }
  padTapped(action) { const gp = this.gamepad(); return !!gp && (PAD[action] || []).some((b) => gp.buttons[b]?.pressed && !this.padPrev[b]); }

  /** A raw gamepad button, pressed now (12 and 13: the cross, up and down). */
  padHit(b) { const gp = this.gamepad(); return !!gp?.buttons[b]?.pressed && !this.padPrev[b]; }

  /** Movement axes in [-1,1] (x = right, y = forward). */
  axes() {
    let x = 0, y = 0;
    if (this.held('forward')) y += 1;
    if (this.held('back')) y -= 1;
    if (this.held('right')) x += 1;
    if (this.held('left')) x -= 1;
    const gp = this.gamepad();
    if (gp) { const s = stick(gp.axes[0], gp.axes[1]); x += s.x; y -= s.y; }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }
  /** Camera turn of this frame in mouse pixels; a stick turns at the same speed at any frame rate. */
  lookDelta() {
    let dx = this.mouseDX, dy = this.mouseDY;
    const gp = this.gamepad();
    if (gp) { const s = stick(gp.axes[2], gp.axes[3], 0.16, 1.6); dx += s.x * LOOK_X * this.dt; dy += s.y * LOOK_Y * this.dt; }
    return { dx, dy };
  }
  jump() { return this.tapped('jump'); }
  jumpHeld() { return this.held('jump'); }
  sprintHeld() { return this.held('sprint'); }
  dash() { return this.tapped('sprint'); }
  walkToggle() { return this.tapped('walk'); }

  endFrame() {
    this.pressed.clear();
    this.mouseDX = this.mouseDY = 0;
    this.wheel = 0;
    const gp = this.gamepad();
    const prev = this.padPrev; prev.length = gp ? gp.buttons.length : 0;
    for (let i = 0; i < prev.length; i++) prev[i] = gp.buttons[i].pressed;
    this.padRead = false;
  }
}
