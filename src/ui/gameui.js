/**
 * Gameplay HUD: health, mikis, drop pop-ups, quest tracker, floating bars / names / damage numbers, dialog panel.
 * Layout in gameui.css; colours and the miki icon come from design/ui/hud.json (SCHEMA §24).
 */
import * as THREE from 'three';
import './gameui.css';
import { assetUrl } from '../design/assets.js';

const DROP_SECONDS = 3.2;
const el = (tag, cls, parent, text) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
};

export class GameUI {
  constructor(root, design) {
    const G = design.hud?.game || {};
    const set = (v, val) => { if (val) root.style.setProperty(v, val); };
    set('--hp-color', G.hpColor); set('--hp-bg', G.hpBackground); set('--enemy-hp', G.enemyHpColor);
    set('--miki-color', G.mikiColor); set('--panel-bg', G.panelBackground); set('--panel-accent', G.panelAccent);
    this.root = root;
    const icon = G.mikiIcon ? assetUrl(G.mikiIcon) : null;
    this.icon = () => {
      if (!icon) return el('span', 'miki missing', null, 'M'); // magenta: waiting for the designer's logo
      const i = el('img', 'miki');
      i.src = icon; i.alt = 'mikis';
      return i;
    };

    this.top = el('div', 'g-top', root);
    const purse = el('div', 'g-purse', this.top);
    purse.appendChild(this.icon());
    this.coins = el('b', '', purse, '0');
    this.tracker = el('div', 'g-tracker', this.top);

    const hp = el('div', 'g-hp', root);
    this.hpFill = el('i', '', hp);
    this.hpText = el('span', '', hp);
    this.potions = el('div', 'g-potions', root);
    const spirit = el('div', 'g-spirit', root);
    this.spiritEl = spirit;
    this.spiritFill = el('i', '', spirit);
    this.spiritText = el('span', '', spirit);
    set('--spirit-color', G.spiritColor); set('--spirit-ready', G.spiritReadyColor);
    this.drops = el('div', 'g-drops', root);
    this.world = el('div', 'g-world', root);
    this.flash = el('div', 'g-hurt', root);
    this.bannerEl = el('div', 'g-banner', root);
    this.panelEl = el('div', 'g-panel', root);
    this.tags = [];
    this.numbers = [];
    this.options = [];
    this.onClose = null;
  }

  /** "+12 [logo] mikis — Slime Verde" (or a loot item), gone after a few seconds. */
  drop(amount, source, item = null) {
    const d = el('div', 'g-drop', this.drops);
    el('b', '', d, `+${amount}`);
    if (!item) d.appendChild(this.icon());
    el('span', '', d, item || 'mikis');
    el('small', '', d, source);
    while (this.drops.children.length > 6) this.drops.firstChild.remove();
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 400); }, DROP_SECONDS * 1000);
  }

  banner(title, text) {
    this.bannerEl.textContent = '';
    el('strong', '', this.bannerEl, title);
    el('small', '', this.bannerEl, text);
    this.bannerEl.classList.add('on');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => this.bannerEl.classList.remove('on'), 2600);
  }

  hurt() {
    this.flash.classList.remove('on');
    void this.flash.offsetWidth;
    this.flash.classList.add('on');
  }

  damage(x, y, z, amount) {
    this.numbers.push({ e: el('div', 'g-dmg', this.world, String(amount)), pos: new THREE.Vector3(x, y, z), t: 0.8 });
  }

  panel(title, text, options) {
    this.options = options;
    this.panelEl.textContent = '';
    const box = el('div', 'box', this.panelEl);
    el('h2', '', box, title);
    el('p', '', box, text);
    options.forEach((o, i) => {
      const b = el('button', '', box, `${i + 1}. ${o.label}`);
      b.onclick = (ev) => { ev.stopPropagation(); this.choose(i); };
    });
    this.panelEl.classList.add('on');
  }
  choose(i) { this.options[i]?.fn(); }
  close() {
    this.panelEl.classList.remove('on');
    this.options = [];
    this.onClose?.();
  }

  tag(i) {
    if (!this.tags[i]) {
      const e = el('div', 'g-tag', this.world);
      this.tags[i] = { e, mark: el('em', '', e), name: el('span', '', e), bar: el('u', '', e), fill: null };
      this.tags[i].fill = el('i', '', this.tags[i].bar);
    }
    return this.tags[i];
  }

  /** Screen position of a world point, or null when behind / off screen. */
  project(camera, x, y, z) {
    _p.set(x, y, z).project(camera);
    if (_p.z > 1 || Math.abs(_p.x) > 1.1 || Math.abs(_p.y) > 1.1) return null;
    return [(_p.x * 0.5 + 0.5) * innerWidth, (-_p.y * 0.5 + 0.5) * innerHeight];
  }

  update(dt, s) {
    this.coins.textContent = s.mikis;
    this.hpFill.style.width = `${(100 * s.hp) / s.maxHp}%`;
    this.hpText.textContent = `${Math.ceil(s.hp)} / ${s.maxHp}`;
    this.potions.textContent = `${s.potionKey} · poções: ${s.potions}`;
    const S = s.spirit;
    if (S) {
      this.spiritFill.style.width = `${100 * (S.awake > 0 ? S.awake : S.energy)}%`;
      this.spiritEl.classList.toggle('ready', S.ready || S.awake > 0);
      const text = S.awake > 0 ? 'desperta' : S.ready ? `${S.ultKey} · despertar` : S.cool > 0 ? `${S.skillKey} · ${S.cool.toFixed(1)} s` : `${S.skillKey} · chama`;
      if (this.spiritText.textContent !== text) this.spiritText.textContent = text;
    }

    const key = JSON.stringify(s.tracker);
    if (key !== this.trackerKey) {
      this.trackerKey = key;
      this.tracker.textContent = '';
      for (const q of s.tracker) {
        const row = el('div', '', this.tracker);
        el('b', '', row, q.title);
        el('span', '', row, q.distance === null ? q.status : `${q.status} · ${q.distance} m`);
      }
    }

    let n = 0;
    const place = (x, y, z, name, mark, ratio) => {
      const at = this.project(s.camera, x, y, z);
      if (!at) return;
      const t = this.tag(n++);
      t.e.style.display = '';
      t.e.style.transform = `translate(${at[0]}px, ${at[1]}px) translate(-50%, -100%)`;
      if (t.name.textContent !== name) t.name.textContent = name;
      if (t.mark.textContent !== mark) t.mark.textContent = mark;
      t.bar.style.display = ratio === null ? 'none' : '';
      if (ratio !== null) t.fill.style.width = `${Math.max(0, ratio) * 100}%`;
    };
    for (const e of s.enemies) {
      if (e.state !== 'dead' && e.pos.distanceToSquared(s.playerPos) < 30 * 30) place(e.pos.x, e.pos.y + e.alt + e.height + 0.35, e.pos.z, e.def.name, '', e.hp / e.def.hp);
    }
    for (const c of s.npcs) {
      if (c.pos.distanceToSquared(s.playerPos) < 25 * 25) place(c.pos.x, c.pos.y + c.height + 0.2, c.pos.z, c.name, c.mark || '', null);
    }
    for (let i = n; i < this.tags.length; i++) this.tags[i].e.style.display = 'none';

    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const d = this.numbers[i];
      d.t -= dt;
      d.pos.y += dt * 1.2;
      if (d.t <= 0) { d.e.remove(); this.numbers.splice(i, 1); continue; }
      const at = this.project(s.camera, d.pos.x, d.pos.y, d.pos.z);
      d.e.style.display = at ? '' : 'none';
      if (at) d.e.style.transform = `translate(${at[0]}px, ${at[1]}px) translate(-50%, -50%)`;
    }
  }
}
const _p = new THREE.Vector3();
