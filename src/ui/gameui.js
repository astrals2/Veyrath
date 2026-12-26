/**
 * Gameplay HUD: health, mikis, drop pop-ups, quest tracker, floating bars / names / damage numbers, dialog panel.
 * Layout in gameui.css; colours and the miki icon come from design/ui/hud.json (SCHEMA §24).
 */
import * as THREE from 'three';
import './gameui.css';
import { assetUrl } from '../design/assets.js';
import { Fluxo } from './fluxo.js';
import { arruma, forca } from './rotulos.js';

const DROP_SECONDS = 3.2;
const CALM = matchMedia('(prefers-reduced-motion: reduce)');
const SPECIAL_NAMES = { azul: 'Lâmina Azul', danca: 'Círculo Incandescente', solar: 'Investida Solar' };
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
    set('--focus-color', G.focusColor); set('--boss-color', G.bossBarColor); set('--boss-bg', G.bossBarBackground);
    set('--say-bg', G.speechBackground); set('--say-ink', G.speechColor);
    set('--poise-color', G.poiseColor); set('--doubt-color', G.doubtColor); set('--alert-color', G.alertColor);
    for (const k of ['dodge', 'counter', 'surprise', 'bad']) set(`--word-${k}`, G[`${k}Color`]); // short words of the duel (SCHEMA §47)
    set('--ink-color', G.inkColor); set('--threat-color', G.threatColor); // names under the ink, blows from outside the picture (SCHEMA §48)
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
    this.focusEl = el('div', 'g-focus', root);
    this.focusFill = el('i', '', this.focusEl);
    this.specialsEl = el('div', 'g-specials', root);
    this.bossEl = el('div', 'g-boss', root);
    this.bossName = el('strong', '', this.bossEl);
    const bar = el('div', 'bar', this.bossEl);
    this.bossLag = el('b', '', bar); this.bossFill = el('i', '', bar);
    this.bossMarks = el('div', 'marks', bar);
    this.bossPoise = el('i', '', el('div', 'poise', this.bossEl));
    this.potions = el('div', 'g-potions', root);
    this.potionKey = el('span', 'kc', this.potions); this.potionN = el('b', '', this.potions); this.potionWord = el('span', '', this.potions);
    this.drops = el('div', 'g-drops', root);
    this.world = el('div', 'g-world', root);
    this.wordEl = el('div', 'g-word', this.world); this.wordT = 0;
    this.finishEl = el('div', 'g-finish', this.world);
    this.finishKey = el('span', 'kc', this.finishEl); el('b', '', this.finishEl, 'Golpe final');
    this.flash = el('div', 'g-hurt', root);
    this.bannerEl = el('div', 'g-banner', root);
    this.panelEl = el('div', 'g-panel', root);
    this.panelEl.onclick = () => this.completa();
    this.ritmo = design.hud?.fala; this.trechos = []; // pace of the conversations
    this.tagOf = new Map(); this.livres = []; this.quadro = 0; // tags over the bodies: each keeps its own while it is on the screen
    this.fila = []; // names of this frame, nearest first (reused)
    this.numbers = [];
    this.threats = [];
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

  /** kind 'nome': a small name that came back; it becomes legible in front of the player. */
  banner(title, text, seconds = 2.6, kind = '') {
    this.bannerEl.className = `g-banner ${kind}`;
    this.bannerEl.textContent = '';
    el('strong', '', this.bannerEl, title);
    el('small', '', this.bannerEl, text);
    this.bannerEl.classList.add('on');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => this.bannerEl.classList.remove('on'), seconds * 1000);
  }

  hush() { this.bannerEl.classList.remove('on'); }

  /** Card of a new blow, blade or glider. */
  reward(kind, name, text, color) {
    this.rewardEl ||= el('div', 'g-reward', this.root);
    const e = this.rewardEl;
    e.textContent = '';
    e.style.setProperty('--reward', color || '#888');
    el('i', '', e); const t = el('div', '', e);
    el('small', '', t, kind); el('strong', '', t, name); el('span', '', t, text);
    e.classList.add('on');
    clearTimeout(this.rewardTimer);
    this.rewardTimer = setTimeout(() => e.classList.remove('on'), 6500);
  }

  hurt() {
    this.flash.classList.remove('on');
    void this.flash.offsetWidth;
    this.flash.classList.add('on');
  }

  /** kind: sword | energy | fire | heavy | weak | blocked | finish | broken (class of the number). */
  damage(x, y, z, amount, kind = 'sword') {
    if (this.numbers.length > 24) { this.numbers[0].e.remove(); this.numbers.shift(); }
    this.numbers.push({ e: el('div', `g-dmg ${kind}`, this.world, String(amount)), pos: new THREE.Vector3(x + (Math.random() - 0.5) * 0.7, y + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.7), t: 0.8 });
  }

  /** A short word beside the hero: what just happened in the duel. kind: dodge | counter | surprise | bad (colour). */
  word(text, kind = 'dodge') {
    this.wordEl.textContent = text;
    this.wordEl.className = 'g-word';
    void this.wordEl.offsetWidth; // starts the animation again
    this.wordEl.className = `g-word on ${kind}`;
    this.wordT = 1.15;
  }

  focusShake() { this.focusEl.classList.remove('empty'); void this.focusEl.offsetWidth; this.focusEl.classList.add('empty'); }

  /** Focus bar and the three specials with their keys. */
  updateFocus(s) {
    const k = s.focus / s.focusMax;
    this.focusFill.style.width = `${k * 100}%`;
    this.focusEl.classList.toggle('full', k >= 1);
    const key = s.specialKeys.map(([n, l]) => `${n}${l}${s.focus >= s.costs[n] ? 1 : 0}`).join();
    if (key === this.specialKey) return;
    this.specialKey = key;
    this.specialsEl.textContent = '';
    for (const [n, label] of s.specialKeys) {
      const e = el('span', `${n}${s.focus >= s.costs[n] ? ' on' : ''}`, this.specialsEl);
      el('kbd', '', e, label); el('em', '', e, SPECIAL_NAMES[n]);
    }
  }

  /** Bar at the top: name, life, one mark per phase. */
  updateBoss(dt, b) {
    this.bossEl.classList.toggle('on', !!b);
    if (!b) { this.bossOf = null; return; }
    const k = b.hp / b.maxHp;
    if (this.bossOf !== b) {
      this.bossOf = b; this.lag = k;
      this.bossName.textContent = b.titulo || b.def.name;
      this.bossEl.classList.toggle('ink', !!b.ink); this.bossName.style.filter = ''; this.smudge = 0;
      this.bossMarks.textContent = '';
      for (const p of (b.D.phases || []).slice(1)) el('u', '', this.bossMarks).style.left = `${p.below * 100}%`;
    }
    if (b.ink) { const px = Math.round(Math.max(0, k - 0.05) * 10) / 2; if (px !== this.smudge) this.bossName.style.filter = (this.smudge = px) ? `blur(${px}px)` : ''; } // the more ink it loses, the better the name reads
    this.lag = Math.max(k, this.lag - dt * 0.18);
    this.bossFill.style.width = `${k * 100}%`; this.bossLag.style.width = `${this.lag * 100}%`;
    [...this.bossMarks.children].forEach((u, i) => u.classList.toggle('past', b.actor.phase > i));
    this.poise(this.bossPoise, b);
  }

  /** Balance of an enemy that can be broken (ai.breakTime): what is left of it, or of the time it stands open. */
  poise(fill, e) {
    const A = e.actor, has = !!A.cfg.breakTime, box = fill.parentNode;
    if (box.hidden === has) box.hidden = !has;
    if (!has) return;
    box.classList.toggle('open', A.broken);
    fill.style.width = `${100 * (A.broken ? Math.max(0, 1 - A.t / A.end) : Math.max(0, A.poise / A.maxPoise))}%`;
  }

  /**
   * kind: extra class of the box ('loja' puts an icon on each ware). In 'fala' and 'conto' the text comes out at the pace of speech
   * and the answers wait for its end, unless `inteiro` (or who prefers less motion) wants all of it at once.
   */
  /** pessoa: somebody stands before the camera; a list too tall to leave the face in view goes to the left (`aoLado`: how far the picture slides, in widths). */
  panel(title, text, options, kind = '', inteiro = false, pessoa = false) {
    this.options = options; this.sel = options.length === 1 ? 0 : -1; // a list waits for a choice; a single answer is one key away
    this.fluxo = kind === 'fala' || kind === 'conto' ? new Fluxo(text, this.ritmo, kind === 'conto') : null;
    this.correndo = !!this.fluxo && !inteiro && !this.imediato && !CALM.matches;
    this.panelEl.textContent = '';
    const box = el('div', `box ${kind}`, this.panelEl);
    el('h2', title.length > 30 ? 'longo' : '', box, title);
    const p = el('p', '', box);
    let from = 0;
    this.trechos = text.split(/(◆[^\n]*)/).filter(Boolean).map((s) => { // each stretch: what is out, and what is still to come (keeps its place, unseen)
      const e = el('span', s[0] === '◆' ? 'tarefa' : '', p), out = e.appendChild(document.createTextNode('')), rest = el('i', '', e), a = from;
      return { s, a, b: (from += s.length), out, rest };
    });
    this.escreve(this.correndo ? 0 : text.length);
    box.classList.toggle('correndo', this.correndo);
    options.forEach((o, i) => {
      const b = el('button', '', box, `${i + 1}. ${o.label}`);
      b.onclick = (ev) => { ev.stopPropagation(); this.choose(i); };
      b.classList.toggle('sel', i === this.sel);
    });
    this.panelEl.className = 'g-panel on'; this.aoLado = 0;
    if (!pessoa || box.offsetHeight < innerHeight * 0.5) return;
    this.panelEl.classList.add('lado');
    const right = box.getBoundingClientRect().right;
    if (innerWidth - right > innerHeight * 0.34) this.aoLado = right / innerWidth / 2; else this.panelEl.classList.remove('lado'); // room for a person beside it
  }
  escreve(n) {
    for (const t of this.trechos) {
      const k = Math.max(0, Math.min(t.s.length, n - t.a));
      if (t.k !== k) { t.k = k; t.out.nodeValue = t.s.slice(0, k); t.rest.textContent = t.s.slice(k); }
    }
  }
  /** Lets the text run. Returns { tom: pitch of a syllable that starts now or 0, voz: someone speaks at this point }, or null when it is over. */
  flui(dt) {
    const F = this.fluxo;
    if (!F || F.fim) return null;
    const tom = F.anda(dt);
    if (this.correndo) { this.escreve(F.n); if (F.fim) this.completa(); }
    return { tom, voz: F.voz };
  }
  /** All of the text, and the answers. */
  completa() {
    if (!this.correndo) return;
    this.fluxo.completa(); this.correndo = false; this.escreve(Infinity);
    this.panelEl.firstChild?.classList.remove('correndo');
  }
  /** Keyboard and gamepad: moves the highlighted answer. */
  move(d) {
    const n = this.options.length;
    if (!n) return;
    this.sel = this.sel < 0 ? (d > 0 ? 0 : n - 1) : (this.sel + d + n) % n;
    this.panelEl.querySelectorAll('button').forEach((b, i) => { b.classList.toggle('sel', i === this.sel); if (i === this.sel) b.scrollIntoView({ block: 'nearest' }); });
  }
  /** A long text goes up or down by most of what is in view. */
  rola(d) { const b = this.panelEl.firstChild; b?.scrollBy({ top: d * b.clientHeight * 0.7, behavior: CALM.matches ? 'auto' : 'smooth' }); }
  confirm() { if (this.sel >= 0) this.choose(this.sel); }
  choose(i) { this.options[i]?.fn(); }
  close() {
    this.panelEl.classList.remove('on');
    this.options = []; this.fluxo = null; this.correndo = false;
    this.onClose?.();
  }

  /** Mark, name and bars over a body. */
  tag(who) {
    let t = this.tagOf.get(who);
    if (!t) {
      t = this.livres.pop();
      if (!t) {
        const e = el('div', 'g-tag', this.world);
        t = { e, mark: el('em', '', e), name: el('span', '', e), bar: el('u', '', e), fill: null, poise: null, say: el('q', '', null), kind: '' };
        e.prepend(t.say);
        t.fill = el('i', '', t.bar);
        t.poise = el('i', '', el('u', 'poise', e));
      }
      t.e.style.display = t.name.style.opacity = ''; t.k = t.w = 0; t.olho = 0; t.visto = false; t.o = -1; // nothing left of whoever had it before
      this.tagOf.set(who, t);
    }
    t.quadro = this.quadro;
    return t;
  }
  /** The size of the text changed: the names are measured again. */
  remede() { for (const t of this.tagOf.values()) t.w = 0; }

  /** Screen position of a world point, or null when behind / off screen. */
  project(camera, x, y, z, edge = 1.1) {
    _p.set(x, y, z).project(camera);
    if (_p.z > 1 || Math.abs(_p.x) > edge || Math.abs(_p.y) > edge) return null;
    return [(_p.x * 0.5 + 0.5) * innerWidth, (-_p.y * 0.5 + 0.5) * innerHeight];
  }

  /** An arc around the centre for whoever prepares a blow outside the picture: where it comes from, and how close it is to land. */
  updateThreats(s) {
    let n = 0;
    for (const e of s.enemies) {
      const A = e.actor;
      if (n >= 4 || e.dead || A.state !== 'windup' || e.dist > (A.move?.projectile ? 34 : 13) || this.project(s.camera, e.pos.x, e.pos.y + e.alt + e.height * 0.5, e.pos.z, 0.96)) continue;
      const t = (this.threats[n] ||= this.threat()), k = Math.min(1, A.t / A.end);
      // seen from the hero, not from the camera: up is where the view looks
      s.camera.getWorldDirection(_p); const f = Math.hypot(_p.x, _p.z) || 1, dx = e.pos.x - s.playerPos.x, dz = e.pos.z - s.playerPos.z;
      const a = Math.atan2((dz * _p.x - dx * _p.z) / f, (dx * _p.x + dz * _p.z) / f), r = Math.min(innerHeight * 0.29, innerWidth * 0.3);
      t.style.transform = `translate(${(innerWidth / 2 + Math.sin(a) * r).toFixed(1)}px, ${(innerHeight / 2 - Math.cos(a) * r).toFixed(1)}px) rotate(${a.toFixed(3)}rad) scale(${(0.75 + 0.35 * k).toFixed(3)})`;
      t.style.opacity = (0.6 + 0.4 * k).toFixed(2);
      t.classList.toggle('now', k > 0.72);
      t.hidden = false;
      n++;
    }
    for (; n < this.threats.length; n++) this.threats[n].hidden = true;
  }
  threat() {
    const t = el('div', 'g-threat', this.world);
    t.innerHTML = '<svg viewBox="-64 -30 128 52"><path d="M-60 18Q0 -34 60 18Q32 2 0 2Q-32 2 -60 18Z"/><path d="M-14 -12L0 -29L14 -12Z"/></svg>';
    return t;
  }

  update(dt, s) {
    this.updateFocus(s);
    this.updateBoss(dt, s.boss);
    this.coins.textContent = s.mikis;
    this.hpFill.style.width = `${(100 * s.hp) / s.maxHp}%`;
    this.hpText.textContent = `${Math.ceil(s.hp)} / ${s.maxHp}`;
    const pot = `${s.potionKey}|${s.potions}`;
    if (pot !== this.potionShown) {
      this.potionShown = pot;
      this.potionKey.textContent = s.potionKey; this.potionN.textContent = s.potions; this.potionWord.textContent = s.potions === 1 ? 'poção' : 'poções';
      this.potions.classList.toggle('none', !s.potions);
    }
    const key = s.tracker === this.trackerOf ? this.trackerKey : JSON.stringify((this.trackerOf = s.tracker));
    if (key !== this.trackerKey) {
      this.trackerKey = key;
      this.tracker.textContent = '';
      for (const q of s.tracker) {
        const row = el('div', '', this.tracker);
        el('b', '', row, q.title);
        el('span', '', row, q.distance === null ? q.status : `${q.status} · ${q.distance}\u00a0m`);
      }
    }

    this.quadro++;
    const place = (who, x, y, z, name, mark, ratio, say = '', kind = '', foe = null) => {
      const at = this.project(s.camera, x, y, z);
      if (!at) return null;
      const t = this.tag(who);
      if (t.kind !== kind) t.e.className = `g-tag ${(t.kind = kind)}`;
      if (foe && ratio !== null) this.poise(t.poise, foe); else t.poise.parentNode.hidden = true;
      t.x = at[0]; t.y = at[1] - 10; // middle of the name
      t.e.style.transform = `translate(${at[0]}px, ${at[1]}px) translate(-50%, -100%)`;
      if (t.name.textContent !== name) { t.name.textContent = name; t.w = 0; }
      if (t.mark.textContent !== mark) t.mark.textContent = mark;
      t.bar.style.display = ratio === null ? 'none' : '';
      if (t.said !== say) { t.said = say; t.say.textContent = say; t.say.classList.toggle('on', !!say); }
      if (ratio !== null) t.fill.style.width = `${Math.max(0, ratio) * 100}%`;
      return t;
    };
    for (const e of s.enemies) {
      // only the wounded and the unbalanced show a bar (bosses have theirs at the top); '?' while it wonders, '!' when it finds out
      if (e.dead || e.away || e.downed || e === s.boss || e.pos.distanceToSquared(s.playerPos) > 30 * 30) continue;
      const mark = e.alarm > 0 ? '!' : !e.engaged && e.senses.doubting ? '?' : '', hurt = e.hp < e.maxHp || (e.engaged && e.actor.poise < e.actor.maxPoise && !!e.actor.cfg.breakTime);
      if (mark || hurt) place(e, e.pos.x, e.pos.y + e.alt + e.height + 0.3, e.pos.z, '', mark, hurt ? e.hp / e.maxHp : null, '', mark === '!' ? 'alert' : mark ? 'doubt' : '', e);
    }
    let n = 0;
    for (const c of s.npcs) {
      const d = c.pos.distanceTo(s.playerPos), t = d < 25 && place(c, c.pos.x, c.pos.y + c.height + 0.2, c.pos.z, c.name, c.mark || '', null, c.say?.text || '');
      if (!t) continue;
      if (!t.w) { t.w = t.name.offsetWidth; t.h = t.name.offsetHeight; }
      t.d = d;
      if ((t.olho -= dt) <= 0) { t.olho = 0.2 + Math.random() * 0.1; t.visto = !s.avista || s.avista(c); } // a few looks a second are enough
      this.fila[n++] = t;
    }
    this.fila.length = n;
    if (n && (this.mede = (this.mede || 0) - dt) <= 0) { // the corners of the screen that are taken: names go under them, not through them
      this.mede = 1;
      this.fixos = [...this.root.querySelectorAll('.hud-minimap, .hud-region, .g-tracker')].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }));
    }
    arruma(this.fila.sort(MAIS_PERTO), this.fixos);
    for (const t of this.fila) {
      const want = t.cabe && t.visto ? forca(t.d) : 0, k = Math.round((t.k += (want - t.k) * Math.min(1, dt * 9)) * 50) / 50;
      if (k !== t.o) t.name.style.opacity = t.o = k;
    }
    for (const [who, t] of this.tagOf) if (t.quadro !== this.quadro) { t.e.style.display = 'none'; this.tagOf.delete(who); this.livres.push(t); }

    this.updateThreats(s);

    // the enemy that can be finished, with the key; the word of the duel beside the hero
    const F = s.finish, at = F && this.project(s.camera, F.pos.x, F.pos.y + F.alt + Math.min(2.2, F.height * 0.55), F.pos.z);
    this.finishEl.classList.toggle('on', !!at);
    if (at) {
      this.finishEl.style.transform = `translate(${at[0]}px, ${at[1]}px)`;
      if (this.finishKey.textContent !== s.finishKey) this.finishKey.textContent = s.finishKey;
    }
    if (this.wordT > 0) {
      this.wordT -= dt;
      const w = this.project(s.camera, s.playerPos.x, s.playerPos.y + 1.25, s.playerPos.z);
      if (w) this.wordEl.style.transform = `translate(${w[0]}px, ${w[1]}px)`;
      if (this.wordT <= 0) this.wordEl.classList.remove('on');
    }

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
const MAIS_PERTO = (a, b) => a.d - b.d;
