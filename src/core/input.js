/**
 * Keyboard + mouse (pointer lock) + gamepad, through named actions with rebindable keys (saved in localStorage).
 * Defaults follow the usual open-world action-RPG layout on PC. `live` says that the game has the player's hands: with the mouse
 * captured, or with a gamepad in the lead, which needs no capture. Menus read `nav()`, the same steps from keyboard and gamepad.
 */
export const ACTIONS = [
  { id: 'forward', name: 'Andar para frente', keys: ['KeyW', 'ArrowUp'] },
  { id: 'back', name: 'Andar para trás', keys: ['KeyS', 'ArrowDown'] },
  { id: 'left', name: 'Andar para a esquerda', keys: ['KeyA', 'ArrowLeft'] },
  { id: 'right', name: 'Andar para a direita', keys: ['KeyD', 'ArrowRight'] },
  { id: 'jump', name: 'Pular', keys: ['Space'] },
  { id: 'sprint', name: 'Esquivar (toque) / Correr (segurar)', keys: ['ShiftLeft'] },
  { id: 'walk', name: 'Alternar andar / correr', keys: ['KeyC'] },
  { id: 'interact', name: 'Interagir', keys: ['KeyF', 'KeyE'] },
  { id: 'attack', name: 'Atacar (segurar: golpe carregado)', keys: ['Mouse0'] },
  { id: 'block', name: 'Defender / aparar', keys: ['Mouse2', 'KeyQ'] },
  { id: 'mira', name: 'Travar / soltar a mira', keys: ['Tab', 'Mouse1'] },
  { id: 'azul', name: 'Especial: Lâmina Azul', keys: ['Digit1'] },
  { id: 'danca', name: 'Especial: Círculo Incandescente', keys: ['Digit2'] },
  { id: 'solar', name: 'Especial: Investida Solar', keys: ['Digit3'] },
  { id: 'potion', name: 'Usar poção', keys: ['KeyR'] },
  { id: 'quests', name: 'Caderno', keys: ['KeyJ'] },
  { id: 'map', name: 'Mapa', keys: ['KeyM'] },
  { id: 'cursor', name: 'Liberar o cursor', keys: ['AltLeft'] },
  { id: 'hints', name: 'Lista de comandos', keys: ['KeyH'] },
];
// standard-mapping gamepad buttons per action
export const PAD = { jump: [0], sprint: [1, 5], interact: [2], attack: [7, 3], block: [6], potion: [4], mira: [11], azul: [14], danca: [13], solar: [15], quests: [12], map: [8], walk: [10], menu: [9] };
const CROSS = ['↑', '↓', '←', '→'];
const PAD_NAMES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Select', 'Start', 'L3', 'R3', ...CROSS],
  sony: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', ...CROSS],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L3', 'R3', ...CROSS],
};
/** Whose names the buttons of a gamepad carry, from its id (pure). */
export const padBrand = (id = '') => (/054c|dualsense|dualshock|playstation/i.test(id) ? 'sony' : /057e|switch|joy-?con|pro controller/i.test(id) ? 'nintendo' : 'xbox');
const PAD_MOVE = 'Analógico esq.', PAD_LOOK = 'Analógico dir.';
const NAV = { dead: 0.5, first: 0.36, every: 0.11 }; // menus: how far the stick goes to count; s until a held direction repeats, and between repeats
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

/** Steps of a held direction (pure): one at once, then after `first` s, one every `every` s. `held` is the direction now, 0 when none. */
export class Repeat {
  constructor({ first, every } = NAV) { this.first = first; this.every = every; this.last = 0; this.t = 0; }
  step(held, dt) {
    if (held !== this.last) { this.last = held; this.t = this.first; return held; }
    if (!held || (this.t -= dt) > 0) return 0;
    this.t += this.every;
    return held;
  }
}

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered this frame
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
    this.locked = false;  // the mouse is captured
    this.padLead = false; // a gamepad plays, no capture needed
    this.onLive = null;   // (live) when the game gets or loses the player's hands
    this.capture = null; // rebinding: next key/button goes here
    this.padPrev = []; this.padOff = []; // buttons of the last frame; buttons a menu has used, deaf until they are let go
    this.pad = null; this.padRead = false; // one snapshot of the gamepad per frame
    this.brand = 'xbox';
    this.sens = { mouse: 1, pad: 1 }; this.vibrate = true; // player settings
    this.navY = new Repeat(); this.navX = new Repeat(); this.navRead = false; this.steps = { x: 0, y: 0, tab: 0, ok: false, back: false };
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
      if (['Space', 'Tab', 'AltLeft', 'AltRight', 'Enter', 'NumpadEnter', 'PageUp', 'PageDown'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault(); // menus answer to nav(), never twice
      if (e.repeat) return;
      press(e.code, e);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space') e.preventDefault(); }); // or some browsers click the focused button as well
    addEventListener('blur', () => { this.keys.clear(); if (this.padLead) this.unlock(); });
    addEventListener('gamepaddisconnected', () => { if (this.padLead) this.unlock(); });
    addEventListener('mousedown', (e) => {
      const code = `Mouse${e.button}`;
      if (this.capture) { press(code, e); return; }
      this.use('keys');
      if (!this.locked) return;
      press(code, e);
    });
    addEventListener('mouseup', (e) => this.keys.delete(`Mouse${e.button}`));
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3) this.use('keys');
      if (!this.locked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (this.locked) this.padLead = false; else this.keys.clear();
      this.onLive?.(this.live);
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
    return PAD[action] ? this.padLabel(PAD[action][0]) : /^(forward|back|left|right)$/.test(action) ? PAD_MOVE : keyLabel(this.bindings[action]?.[slot]);
  }
  /** Name of a raw gamepad button on the gamepad in the player's hands. */
  padLabel(b) { return PAD_NAMES[this.brand][b]; }
  /** The same for a list of actions, without repeating (the four directions are one stick). 'look' is the camera. */
  labels(actions) { return [...new Set(actions.map((a) => (a === 'look' ? (this.device === 'pad' ? PAD_LOOK : 'Mouse') : this.label(a))))]; }
  use(device) { if (device !== this.device) { this.device = device; this.onDevice?.(device); } }

  /** The game has the player's hands: the mouse is captured, or a gamepad leads. */
  get live() { return this.locked || this.padLead; }
  lock() {
    if (this.device === 'pad') { if (!this.live) { this.padLead = true; this.swallow(); this.onLive?.(true); } return; }
    try { const p = this.canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* needs a user gesture */ }
  }
  unlock() {
    if (this.padLead) { this.padLead = false; if (!this.locked) this.onLive?.(false); }
    if (document.pointerLockElement) document.exitPointerLock();
  }
  /** What is pressed now was meant for a menu: the game does not see it until it is pressed again. */
  swallow() {
    this.pressed.clear();
    this.gamepad()?.buttons.forEach((b, i) => { if (b.pressed) this.padOff[i] = true; });
  }
  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }
  held(action) { return (this.bindings[action] || []).some((c) => this.keys.has(c)) || this.padHeld(action); }
  tapped(action) { return (this.bindings[action] || []).some((c) => this.pressed.has(c)) || this.padTapped(action); }

  gamepad() {
    if (this.padRead) return this.pad;
    this.padRead = true; this.pad = null;
    for (const p of navigator.getGamepads?.() || []) if (p?.connected && (!this.pad || (p.mapping === 'standard' && this.pad.mapping !== 'standard'))) this.pad = p;
    const P = this.pad;
    if (!P) return null;
    if (P.id !== this.padId) { this.brand = padBrand(this.padId = P.id); this.rest = [...P.axes]; } // pedals and old sticks rest away from zero
    P.buttons.forEach((b, i) => { if (!b.pressed) this.padOff[i] = false; });
    if (P.buttons.some((b) => b.pressed) || P.axes.some((a, i) => Math.abs(a - (Math.abs(this.rest[i]) > 0.4 ? this.rest[i] : 0)) > 0.4)) this.use('pad');
    return P;
  }
  /** A raw gamepad button: held, or pressed now (12 and 13: the cross, up and down). */
  padDown(b) { return !!this.gamepad()?.buttons[b]?.pressed && !this.padOff[b]; }
  padHit(b) { return this.padDown(b) && !this.padPrev[b]; }
  padHeld(action) { return (PAD[action] || []).some((b) => this.padDown(b)); }
  padTapped(action) { return (PAD[action] || []).some((b) => this.padHit(b)); }

  /**
   * Steps in a menu, once per frame: x, y in -1, 0, 1, repeating while held (arrows, WASD, Tab, cross, left stick), tab (Q and E, Page Up
   * and Down, LB and RB), ok (Enter, Space, F, A) and back (Esc, Backspace, B).
   */
  nav() {
    const N = this.steps;
    if (this.navRead) return N;
    this.navRead = true;
    // a tap may begin and end between two frames of a slow computer: `pressed` still has it
    const gp = this.gamepad(), D = (b) => this.padDown(b), H = (...c) => c.some((k) => this.pressed.has(k)), K = (...c) => (H(...c) || c.some((k) => this.keys.has(k)) ? 1 : 0);
    if (this.capture && this.padHit(1)) { const cb = this.capture; this.capture = null; cb('Escape'); this.swallow(); }
    let x = K('ArrowRight', 'KeyD') - K('ArrowLeft', 'KeyA'), y = K('ArrowDown', 'KeyS') - K('ArrowUp', 'KeyW');
    if (!y && this.keys.has('Tab')) y = K('ShiftLeft', 'ShiftRight') ? -1 : 1;
    if (gp && !x && !y) {
      x = (D(15) ? 1 : 0) - (D(14) ? 1 : 0); y = (D(13) ? 1 : 0) - (D(12) ? 1 : 0);
      const [sx, sy] = gp.axes;
      if (!x && !y && Math.max(Math.abs(sx), Math.abs(sy)) > NAV.dead) { if (Math.abs(sx) > Math.abs(sy)) x = Math.sign(sx); else y = Math.sign(sy); }
    }
    if (H('ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA')) this.navX.last = 0; // pressed again: a step of its own, not the same one going on
    if (H('ArrowDown', 'KeyS', 'ArrowUp', 'KeyW', 'Tab')) this.navY.last = 0;
    N.x = this.navX.step(x, this.dt); N.y = this.navY.step(y, this.dt);
    N.tab = (H('KeyE', 'PageDown') || this.padHit(5) ? 1 : 0) - (H('KeyQ', 'PageUp') || this.padHit(4) ? 1 : 0);
    N.ok = H('Enter', 'NumpadEnter', 'Space', 'KeyF') || this.padHit(0); N.back = H('Escape', 'Backspace') || this.padHit(1);
    return N;
  }
  /** Shakes the gamepad (0..1 for the heavy and the light motor), if it is what the player holds. */
  rumble(strong, weak = strong, seconds = 0.12) {
    if (!this.vibrate || this.device !== 'pad') return;
    const c = (v) => Math.min(1, Math.max(0, v)), m = this.gamepad()?.vibrationActuator;
    m?.playEffect?.('dual-rumble', { startDelay: 0, duration: seconds * 1000, strongMagnitude: c(strong), weakMagnitude: c(weak) })?.catch?.(() => {});
  }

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
    let dx = this.mouseDX * this.sens.mouse, dy = this.mouseDY * this.sens.mouse;
    const gp = this.gamepad(), k = this.sens.pad * this.dt;
    if (gp) { const s = stick(gp.axes[2], gp.axes[3], 0.16, 1.6); dx += s.x * LOOK_X * k; dy += s.y * LOOK_Y * k; }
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
    this.padRead = this.navRead = false;
  }
}
