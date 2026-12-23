import { opt } from '../design/loader.js';
import { tela } from '../core/tela.js';
import { locaisVisiveis, semSobrepor, regioesConhecidas } from './mapaItens.js';

const TYPE_NAMES = {
  castle: 'Castelo', temple: 'Templo', statue: 'Estátua', shrine: 'Santuário', village: 'Vila', camp: 'Acampamento',
  tower: 'Torre', cave: 'Caverna', bridge: 'Ponte', harbor: 'Porto', tree: 'Árvore', arena: 'Arena', farm: 'Fazenda',
  ruin: 'Ruína', viewpoint: 'Mirante', other: 'Local',
};

/**
 * World map (fullscreen, pan/zoom, location panel with teleport) and minimap (corner, follows the camera).
 * Base: the terrain's illustrated top-down image (+ structure floors). Drawn on top every frame, in screen space so
 * they stay crisp at any zoom: paths, fog of war (soft clouds), region names, location badges, waypoints,
 * player arrow with view cone, compass and scale bar. Colors from hud.json (map / minimap).
 */
export class WorldMap {
  constructor(root, cfg, terrain, locations) {
    this.cfg = cfg || {};
    this.terrain = terrain;
    this.locs = locations;
    const MP = this.cfg.map || {};
    this.font = this.cfg.font || 'sans-serif';
    this.img = terrain.mapImage(1024, { waterColor: MP.waterColor || '#3a6a8a', shading: opt(MP.shading, 0.6), contour: opt(MP.contour, 8) });
    // structures (bridges, walkways, floors) on top of the relief
    if (locations.collision?.geometry) {
      const k = this.img.width / terrain.size;
      locations.collision.drawTopDown(this.img.getContext('2d'), (x, z) => [(x + terrain.half) * k, (z + terrain.half) * k], MP.structureColor || '#888888');
    }
    this.icons = {};
    for (const L of locations.list) this.icon(L.type);
    this.icon('waypoint'); this.icon('player');
    this.fogKey = '';
    this.fog = null;
    this.clouds = makeClouds(256, MP.fogColor || '#d9e2e8');

    // ---- fullscreen map
    this.el = document.createElement('div');
    this.el.className = 'hud-map';
    this.el.innerHTML = `<canvas></canvas><div class="title">Mapa</div>
      <div class="legend"><span class="de-mouse">arraste: mover · roda: zoom · clique num ícone: detalhes · <span class="kc">M</span>/<span class="kc">Esc</span> fechar</span><span class="de-toque">arraste: mover · dois dedos: zoom · toque num ícone: detalhes</span></div>
      <button class="hud-btn fechar" aria-label="Fechar o mapa">Fechar</button>
      <div class="panel"><div class="type"></div><h3></h3><p></p><div class="btns"></div></div>`;
    root.appendChild(this.el);
    this.cv = this.el.querySelector('canvas');
    this.panel = this.el.querySelector('.panel');
    this.isOpen = false;
    this.center = { x: 0, z: 0 };
    this.zoom = 1; // screen px per meter
    this.onTeleport = null;
    this.onClose = null;
    // one pointer drags, two pinch, a short touch or click selects; the wheel zooms
    const pts = new Map(); let grab = null;
    const anchor = () => {
      const p = [...pts.values()], x = p.reduce((s, q) => s + q.x, 0) / p.length, y = p.reduce((s, q) => s + q.y, 0) / p.length;
      grab = { ...grab, at: this.toWorld(x, y), span: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0, zoom: this.zoom };
    };
    this.cv.addEventListener('pointerdown', (e) => {
      try { this.cv.setPointerCapture(e.pointerId); } catch { /* a synthetic event */ }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) grab = { x: e.clientX, y: e.clientY, moved: false }; else grab.moved = true;
      anchor();
    });
    this.cv.addEventListener('pointermove', (e) => {
      if (!this.isOpen) return;
      const p = pts.get(e.pointerId);
      if (p) {
        p.x = e.clientX; p.y = e.clientY;
        if (Math.hypot(p.x - grab.x, p.y - grab.y) > (e.pointerType === 'touch' ? 10 : 3)) grab.moved = true;
        const q = [...pts.values()], x = q.reduce((s, k) => s + k.x, 0) / q.length, y = q.reduce((s, k) => s + k.y, 0) / q.length;
        if (grab.span && q.length > 1) this.zoom = this.clampZoom(grab.zoom * Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) / grab.span);
        if (grab.moved) this.hold(x, y, grab.at);
      }
      this.hover = e.pointerType === 'touch' ? null : this.pick(e.clientX, e.clientY);
      this.el.style.cursor = p ? 'grabbing' : this.hover ? 'pointer' : '';
    });
    const up = (e) => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size) { anchor(); return; }
      if (e.type === 'pointerup' && !grab.moved && this.isOpen) this.select(this.pick(e.clientX, e.clientY, e.pointerType === 'touch' ? 34 : 24));
      this.el.style.cursor = '';
    };
    this.cv.addEventListener('pointerup', up); this.cv.addEventListener('pointercancel', up);
    this.el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const at = this.toWorld(e.clientX, e.clientY);
      this.zoom = this.clampZoom(this.zoom * (e.deltaY > 0 ? 0.85 : 1.18));
      this.hold(e.clientX, e.clientY, at);
    }, { passive: false });
    this.el.querySelector('.fechar').onclick = () => this.onClosePress?.();

    // ---- minimap
    const MM = this.cfg.minimap || {};
    this.mmSize = opt(MM.size, 180);
    this.mmRange = opt(MM.range, 90);
    this.mmRotate = MM.rotate !== false;
    const corner = MM.position === 'top-right' ? 'tr' : 'tl';
    this.mm = document.createElement('div');
    this.mm.className = `hud-minimap ${corner}`;
    this.mmCv = document.createElement('canvas');
    this.mmCv.width = this.mmCv.height = this.mmSize * Math.min(2, devicePixelRatio || 1);
    this.mmCv.style.width = this.mmCv.style.height = `${this.mmSize}px`;
    this.mm.appendChild(this.mmCv);
    root.appendChild(this.mm);
    this.regionEl = document.createElement('div');
    this.regionEl.className = `hud-region ${corner}`;
    root.appendChild(this.regionEl);
    this.mmTimer = 0;
  }

  icon(type) {
    if (this.icons[type] !== undefined) return this.icons[type];
    const url = this.locs.iconUrl(type);
    if (!url) return (this.icons[type] = null);
    const im = new Image();
    im.src = url;
    return (this.icons[type] = im);
  }

  minZoom() { return Math.min(tela.w, tela.h) / this.terrain.size * 0.9; }
  clampZoom(z) { return Math.min(8, Math.max(this.minZoom(), z)); }
  /** Zoomed out: only what is known, the goal and the active waypoints. */
  get longe() { return this.zoom < this.minZoom() * opt(this.cfg.map?.farZoom, 1.5); }
  toScreen(x, z) { return { x: (x - this.center.x) * this.zoom + tela.w / 2, y: (z - this.center.z) * this.zoom + tela.h / 2 }; }
  toWorld(sx, sy) { return { x: (sx - tela.w / 2) / this.zoom + this.center.x, z: (sy - tela.h / 2) / this.zoom + this.center.z }; }
  /** Moves the map so that the world point `at` lies under the screen point; the map never leaves the screen. */
  hold(sx, sy, at) {
    const now = this.toWorld(sx, sy), lim = this.terrain.half;
    this.center.x = clampN(this.center.x + at.x - now.x, -lim, lim); this.center.z = clampN(this.center.z + at.z - now.z, -lim, lim);
  }
  /** Follows the window (core/tela.js). Drawn in CSS pixels, with up to twice the dots of a sharp screen. */
  resize() {
    if (!this.isOpen) return;
    this.dpr = Math.min(2, tela.dpr || 1);
    this.cv.width = Math.round(tela.w * this.dpr); this.cv.height = Math.round(tela.h * this.dpr);
    this.zoom = this.clampZoom(this.zoom);
  }

  open(player) {
    this.isOpen = true;
    this.el.classList.add('on');
    this.el.parentElement?.classList.add('map-open');
    this.resize();
    const fit = !!(this.cfg.map || {}).fitWorld;
    this.center = fit ? { x: 0, z: 0 } : { x: player.pos.x, z: player.pos.z };
    this.zoom = fit ? this.minZoom() : Math.max(this.minZoom(), 1.4);
    this.select(null);
  }
  close() {
    this.isOpen = false;
    this.el.classList.remove('on');
    this.el.parentElement?.classList.remove('map-open');
    this.onClose?.();
  }

  /** Item under the cursor: { L, wp } or null. */
  pick(cx, cy, reach = 24) {
    let best = null, bd = reach;
    for (const { L } of this.shown || []) {
      const s = this.toScreen(L.position[0], L.position[1]);
      const d = Math.hypot(s.x - cx, s.y - cy);
      if (d < bd) { bd = d; best = { L, wp: this.locs.waypoints.find((w) => w.loc === L) || null }; }
    }
    return best;
  }

  select(item) {
    this.sel = item;
    this.panel.classList.toggle('on', !!item);
    if (!item) return;
    const { L, wp } = item;
    const known = this.locs.isDiscovered(L.id);
    this.panel.querySelector('.type').textContent = known ? TYPE_NAMES[L.type] || L.type : 'não descoberto';
    this.panel.querySelector('h3').textContent = known ? L.name : 'Lugar por descobrir';
    this.panel.querySelector('p').textContent = known ? L.description || '' : 'Há alguma coisa aqui. Chegue mais perto para saber o que é.';
    const btns = this.panel.querySelector('.btns');
    btns.innerHTML = '';
    if (wp?.active && known) {
      const b = document.createElement('button');
      b.className = 'hud-btn primary';
      b.textContent = 'Teleportar';
      b.onclick = () => { this.onTeleport?.(wp); };
      btns.appendChild(b);
    } else if (wp && known) {
      btns.innerHTML = '<p style="opacity:.7">Ative o ponto de teleporte deste local para viajar até ele.</p>';
    }
  }

  /** Fog of war at world scale (soft clouds with holes around discovered places); rebuilt when discovery changes. */
  fogCanvas() {
    const MP = this.cfg.map || {};
    const known = this.locs.list.filter((L) => this.locs.isDiscovered(L.id));
    const key = known.map((L) => L.id).join(',');
    if (this.fog && key === this.fogKey) return this.fog;
    this.fogKey = key;
    const S = 256, T = this.terrain, k = S / T.size;
    const cv = this.fog || document.createElement('canvas');
    cv.width = cv.height = S;
    const ctx = cv.getContext('2d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, S, S);
    ctx.globalAlpha = opt(MP.fogOpacity, 1 - opt(MP.undiscovered, 0.45));
    ctx.drawImage(this.clouds, 0, 0, S, S);
    ctx.globalAlpha = 1;
    // only over land (soft coast), the sea stays clear
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(this.landMask(S), 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    for (const L of known) {
      const r = Math.max(L.radius * 2.4, 80) * k;
      const x = (L.position[0] + T.half) * k, y = (L.position[1] + T.half) * k;
      const g = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    return (this.fog = cv);
  }

  /** Blurred land mask at world scale (alpha 1 on land). */
  landMask(S) {
    if (this._mask) return this._mask;
    const T = this.terrain, raw = document.createElement('canvas');
    raw.width = raw.height = S;
    const rc = raw.getContext('2d'), img = rc.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const h = T.heightAt(-T.half + ((i + 0.5) / S) * T.size, -T.half + ((j + 0.5) / S) * T.size) - T.waterLevel;
      img.data[(j * S + i) * 4 + 3] = 255 * Math.min(1, Math.max(0, (h + 2) / 3));
    }
    rc.putImageData(img, 0, 0);
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const ctx = cv.getContext('2d');
    ctx.filter = 'blur(3px)';
    ctx.drawImage(raw, 0, 0);
    return (this._mask = cv);
  }

  /** Paths as two-tone strokes; toPx maps world x,z to canvas px, scale = px per meter. */
  drawPaths(ctx, toPx, scale, alpha = 1) {
    const MP = this.cfg.map || {};
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.globalAlpha = alpha;
    for (const pass of [0, 1]) {
      for (const p of this.terrain.paths) {
        const pts = p.points;
        if (!pts || pts.length < 2) continue;
        const w = Math.max(pass ? 1.1 : 2.6, opt(p.width, 2) * scale * (pass ? 0.55 : 1));
        ctx.lineWidth = pass ? w : w + 1.5;
        ctx.strokeStyle = pass ? MP.pathColor || '#f6ead0' : 'rgba(60,45,30,0.35)';
        ctx.beginPath();
        pts.forEach(([x, z], i) => { const [a, b] = toPx(x, z); if (i) ctx.lineTo(a, b); else ctx.moveTo(a, b); });
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  draw(player, camYaw = null) {
    if (!this.isOpen) return;
    const MP = this.cfg.map || {};
    const ctx = this.cv.getContext('2d');
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const W = tela.w, H = tela.h, T = this.terrain, Z = this.zoom;
    // open sea around the world
    ctx.fillStyle = MP.seaColor || shade(MP.waterColor || '#3a6a8a', -0.35);
    ctx.fillRect(0, 0, W, H);
    const o = this.toScreen(-T.half, -T.half);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.img, o.x, o.y, T.size * Z, T.size * Z);
    // map frame
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1;
    ctx.strokeRect(o.x + 0.5, o.y + 0.5, T.size * Z, T.size * Z);
    const toPx = (x, z) => { const s = this.toScreen(x, z); return [s.x, s.y]; };
    this.drawPaths(ctx, toPx, Z);
    // fog of war
    ctx.drawImage(this.fogCanvas(), o.x, o.y, T.size * Z, T.size * Z);

    // goal, places and waypoints; where two would touch, the more important one stays
    const goals = this.markers?.() || [], far = this.longe;
    this.shown = locaisVisiveis(this.locs.list, {
      descoberto: (id) => this.locs.isDiscovered(id), revelados: this.revelados?.(), x: player.pos.x, z: player.pos.z, perto: opt(MP.revealDistance, 120), longe: far,
    });
    const showNames = Z > 1.3, items = [];
    for (const it of this.shown) {
      const { L } = it, hot = this.sel?.L === L || this.hover?.L === L, known = it.estado === 'conhecido';
      items.push({ ...it, ...this.toScreen(L.position[0], L.position[1]), r: known ? (hot ? 19 : 16) : 9, hot, known, fixo: hot, peso: hot ? 3 : known ? 2 : 1, wp: this.locs.waypoints.find((w) => w.loc === L && w.active) });
    }
    const drawn = semSobrepor(items);
    this.shown = drawn;
    // region names
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.round(clampN(11 + Z * 4, 12, 22))}px ${this.font}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0.22em';
    const named = regioesConhecidas(this.locs.list, (id) => this.locs.isDiscovered(id), (x, z) => this.regionAt(x, z), player.pos.x, player.pos.z);
    for (const [i, r] of T.regions.entries()) {
      if (!named.has(i)) continue;
      const c = r.circle ? [r.circle.x, r.circle.z] : r.polygon ? centroid(r.polygon) : null;
      if (!c || !r.name) continue;
      const s = this.toScreen(c[0], c[1]), half = ctx.measureText(r.name.toUpperCase()).width / 2;
      const y0 = s.y, busy = () => drawn.some((it) => Math.abs(it.x - s.x) < half + it.r && Math.abs(it.y - s.y) < it.r + 12);
      for (const dy of [0, -26, 26, -52, 52]) { s.y = y0 + dy; if (!busy()) break; } // a badge never covers the name
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,30,45,0.45)';
      ctx.strokeText(r.name.toUpperCase(), s.x, s.y);
      ctx.fillStyle = 'rgba(255,250,235,0.92)';
      ctx.fillText(r.name.toUpperCase(), s.x, s.y);
    }
    ctx.restore();

    for (const it of drawn) {
      if (!it.known) { drawHint(ctx, it.x, it.y, it.hot ? 8 : 6, MP.markerColor || '#ffffff'); continue; }
      this.drawBadge(ctx, it.L.type, it.x, it.y, it.r, MP.markerColor || '#ffffff', it.hot);
      if (it.wp) drawWaypoint(ctx, it.x + it.r * 0.8, it.y + it.r * 0.8, 7, true, MP.waypointColor || '#80c0ff');
    }
    // names below the badges, never one over another
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    const boxes = [];
    for (const it of [...drawn].reverse()) {
      if (!it.known || !(showNames || it.hot)) continue;
      ctx.font = `600 13px ${this.font}`;
      const w = ctx.measureText(it.L.name).width / 2 + 4, y = it.y + it.r + 13;
      if (!it.hot && boxes.some((b) => Math.abs(b.x - it.x) < b.w + w && Math.abs(b.y - y) < 17)) continue;
      boxes.push({ x: it.x, y, w }); label(ctx, it.L.name, it.x, y, this.font, 13);
    }
    const marked = [];
    for (const m of goals) {
      const s = this.toScreen(m.x, m.z), over = drawn.some((it) => Math.hypot(it.x - s.x, it.y - s.y) < it.r + 11);
      if (marked.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < 22)) continue;
      marked.push(s); drawMark(ctx, s.x, s.y - (over ? 30 : 0), 11, m, this.font, 0);
    }

    // player: view cone + arrow
    const p = this.toScreen(player.pos.x, player.pos.z);
    if (camYaw !== null) {
      const a = Math.atan2(-Math.cos(camYaw), -Math.sin(camYaw));
      const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 70);
      g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.arc(p.x, p.y, 70, a - 0.55, a + 0.55); ctx.closePath(); ctx.fill();
    }
    drawArrow(ctx, p.x, p.y, Math.atan2(Math.cos(player.yaw), Math.sin(player.yaw)), 13, MP.playerColor || '#ffffff');

    drawCompass(ctx, W - 58, 58, 30, this.font);
    this.drawScale(ctx, W - 40, H - (this.el.parentElement?.classList.contains('toque') ? 84 : 34));
  }

  /** Index of the region with most weight at a point, or -1. */
  regionAt(x, z) {
    const w = this.terrain.regionWeights(x, z);
    let bi = -1, bw = 0.3;
    this.terrain.regions.forEach((_, i) => { if (w[i] > bw) { bw = w[i]; bi = i; } });
    return bi;
  }

  /** Icon of a discovered place. */
  drawBadge(ctx, type, x, y, r, color, hot) {
    const MP = this.cfg.map || {};
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = MP.badgeColor || 'rgba(30,42,62,0.92)'; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = hot ? 3 : 2; ctx.strokeStyle = color; ctx.stroke();
    const im = this.icons[type];
    if (im?.complete && im.naturalWidth) ctx.drawImage(im, x - r * 0.68, y - r * 0.68, r * 1.36, r * 1.36);
    else { ctx.beginPath(); ctx.arc(x, y, r * 0.25, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); }
    ctx.restore();
  }

  drawScale(ctx, right, y) {
    const target = 130 / this.zoom; // meters for ~130 px
    const nice = [10, 20, 50, 100, 200, 500].find((m) => m >= target * 0.6) || 500;
    const w = nice * this.zoom;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,250,235,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(right - w, y - 5); ctx.lineTo(right - w, y); ctx.lineTo(right, y); ctx.lineTo(right, y - 5); ctx.stroke();
    label(ctx, `${nice} m`, right - w / 2, y - 14, this.font, 12);
    ctx.restore();
  }

  /** Minimap redraw (throttled) + current region / location name under it. */
  updateMinimap(dt, player, camYaw) {
    this.mmTimer -= dt;
    if (this.mmTimer > 0) return;
    this.mmTimer = 1 / 30;
    const MM = this.cfg.minimap || {}, MP = this.cfg.map || {};
    const cv = this.mmCv, ctx = cv.getContext('2d');
    const S = cv.width, k = S / (2 * this.mmRange), T = this.terrain, u = S / this.mmSize;
    const px = player.pos.x, pz = player.pos.z;
    ctx.save();
    ctx.clearRect(0, 0, S, S);
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = MM.background || '#202020'; ctx.fillRect(0, 0, S, S);
    ctx.translate(S / 2, S / 2);
    // camera forward (-sin yaw, -cos yaw) points up
    const rot = this.mmRotate ? -Math.PI / 2 - Math.atan2(-Math.cos(camYaw), -Math.sin(camYaw)) : 0;
    ctx.rotate(rot);
    const ipm = this.img.width / T.size; // image px per meter
    const R = this.mmRange * 1.5;
    ctx.drawImage(this.img, (px - R + T.half) * ipm, (pz - R + T.half) * ipm, 2 * R * ipm, 2 * R * ipm, -R * k, -R * k, 2 * R * k, 2 * R * k);
    this.drawPaths(ctx, (x, z) => [(x - px) * k, (z - pz) * k], k, 0.9);
    for (const wp of this.locs.waypoints) {
      if (!wp.active && !this.locs.isDiscovered(wp.loc.id)) continue;
      const dx = (wp.pos.x - px) * k, dz = (wp.pos.z - pz) * k;
      if (Math.hypot(dx, dz) > S / 2) continue;
      drawWaypoint(ctx, dx, dz, 6 * u, wp.active, MP.waypointColor || '#80c0ff', -rot);
    }
    for (const L of this.locs.list) {
      const dx = (L.position[0] - px) * k, dz = (L.position[1] - pz) * k;
      if (Math.hypot(dx, dz) > S / 2 + 20 || !this.locs.isDiscovered(L.id)) continue;
      ctx.save(); ctx.translate(dx, dz); ctx.rotate(-rot);
      this.drawBadge(ctx, L.type, 0, 0, 11 * u, MP.markerColor || '#ffffff', false);
      ctx.restore();
    }
    // gameplay markers (quest targets, givers); far ones stick to the rim
    for (const m of this.markers?.() || []) {
      let dx = (m.x - px) * k, dz = (m.z - pz) * k;
      const d = Math.hypot(dx, dz), rim = S / 2 - 10 * u;
      if (d > rim) { dx *= rim / d; dz *= rim / d; }
      drawMark(ctx, dx, dz, 7 * u, m, this.font, -rot);
    }
    ctx.rotate(-rot);
    // view cone (always up when the map rotates)
    const a = this.mmRotate ? -Math.PI / 2 : Math.atan2(-Math.cos(camYaw), -Math.sin(camYaw));
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, S * 0.32);
    g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, S * 0.32, a - 0.6, a + 0.6); ctx.closePath(); ctx.fill();
    ctx.rotate(rot);
    drawArrow(ctx, 0, 0, Math.atan2(Math.cos(player.yaw), Math.sin(player.yaw)), 9 * u, MM.playerColor || '#ffffff');
    ctx.restore();
    // double ring + north marker
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2 * u, 0, Math.PI * 2);
    ctx.lineWidth = 3 * u; ctx.strokeStyle = MM.border || '#ffffff'; ctx.stroke();
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 6 * u, 0, Math.PI * 2);
    ctx.lineWidth = 1 * u; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();
    const na = rot - Math.PI / 2;
    const nx = S / 2 + Math.cos(na) * (S / 2 - 2 * u), ny = S / 2 + Math.sin(na) * (S / 2 - 2 * u);
    ctx.beginPath(); ctx.arc(nx, ny, 8 * u, 0, Math.PI * 2);
    ctx.fillStyle = MM.background || '#202020'; ctx.fill();
    ctx.lineWidth = 1.5 * u; ctx.strokeStyle = MM.border || '#ffffff'; ctx.stroke();
    ctx.fillStyle = MM.border || '#ffffff';
    ctx.font = `700 ${10 * u}px ${this.font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5 * u);
    // label: current location, else region with most weight
    let text = this.locs.current?.name || '';
    if (!text && T.regions.length) {
      const bi = this.regionAt(px, pz);
      text = bi >= 0 ? T.regions[bi].name || '' : '';
    }
    if (text !== this.lastLabel) { this.regionEl.textContent = text; this.lastLabel = text; }
  }
}

function drawMark(ctx, x, y, r, mark, font, rot) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = mark.color || '#ffffff'; ctx.fill();
  ctx.fillStyle = '#000000';
  ctx.font = `700 ${r * 1.5}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(mark.glyph || '!', 0, r * 0.1);
  ctx.restore();
}

/** A place not discovered yet: a small hollow dot, without letter or name. */
function drawHint(ctx, x, y, r, color) {
  ctx.save();
  ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,30,45,0.45)'; ctx.fill();
  ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5; ctx.strokeStyle = color; ctx.stroke();
  ctx.restore();
}
function drawArrow(ctx, x, y, ang, size, color) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.moveTo(size, 0); ctx.lineTo(-size * 0.7, size * 0.65); ctx.lineTo(-size * 0.35, 0); ctx.lineTo(-size * 0.7, -size * 0.65);
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
  ctx.restore();
}
function drawWaypoint(ctx, x, y, r, active, color, rot = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot + Math.PI / 4);
  ctx.beginPath(); ctx.rect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
  ctx.fillStyle = active ? color : 'rgba(40,50,60,0.75)'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = active ? 'rgba(255,255,255,0.95)' : 'rgba(200,210,220,0.7)'; ctx.stroke();
  ctx.restore();
}
function drawCompass(ctx, x, y, r, font) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,30,45,0.55)'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,250,235,0.8)'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -r + 6); ctx.lineTo(6, 0); ctx.lineTo(0, r - 6); ctx.lineTo(-6, 0); ctx.closePath();
  ctx.fillStyle = 'rgba(255,250,235,0.35)'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -r + 6); ctx.lineTo(6, 0); ctx.lineTo(-6, 0); ctx.closePath();
  ctx.fillStyle = '#ffd377'; ctx.fill();
  ctx.fillStyle = 'rgba(255,250,235,0.95)';
  ctx.font = `700 11px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -r - 9);
  ctx.restore();
}
function label(ctx, text, x, y, font, size) {
  ctx.save();
  ctx.font = `600 ${size}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(15,22,35,0.75)'; ctx.strokeText(text, x, y);
  ctx.fillStyle = 'rgba(255,250,235,0.97)'; ctx.fillText(text, x, y);
  ctx.restore();
}
/** Soft cloud texture (value noise, 4 octaves) tinted with the fog color; alpha varies so the terrain shows faintly. */
function makeClouds(S, color) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(S, S);
  const c = hexRgb(color);
  const rnd = (i, j, o) => { const v = Math.sin(i * 127.1 + j * 311.7 + o * 74.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x, y, o, cells) => {
    const fx = (x / S) * cells, fy = (y / S) * cells, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    const w = (a) => a * a * (3 - 2 * a), m = (a) => ((a % cells) + cells) % cells;
    const a = rnd(m(i), m(j), o), b = rnd(m(i + 1), m(j), o), cc = rnd(m(i), m(j + 1), o), d = rnd(m(i + 1), m(j + 1), o);
    return a + (b - a) * w(u) + (cc - a) * w(v) + (a - b - cc + d) * w(u) * w(v);
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = noise(x, y, 1, 4) * 0.5 + noise(x, y, 2, 8) * 0.25 + noise(x, y, 3, 16) * 0.15 + noise(x, y, 4, 32) * 0.1;
    const o = (y * S + x) * 4, sh = 0.88 + n * 0.16;
    img.data[o] = Math.min(255, c[0] * sh); img.data[o + 1] = Math.min(255, c[1] * sh); img.data[o + 2] = Math.min(255, c[2] * sh);
    img.data[o + 3] = 255 * (0.82 + n * 0.18);
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}
function hexRgb(h) { const n = parseInt((h || '#888888').slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function shade(hex, t) {
  const [r, g, b] = hexRgb(hex), f = (v) => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
function clampN(v, a, b) { return Math.min(b, Math.max(a, v)); }
function centroid(poly) {
  let x = 0, z = 0;
  for (const p of poly) { x += p[0]; z += p[1]; }
  return [x / poly.length, z / poly.length];
}
