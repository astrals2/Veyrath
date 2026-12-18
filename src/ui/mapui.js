import { opt } from '../design/loader.js';

/**
 * World map (fullscreen, pan/zoom, location panel with teleport) and minimap (corner, follows the camera).
 * The terrain renders its own top-down image; icons come from locations.json, colors from hud.json.
 */
export class WorldMap {
  constructor(root, cfg, terrain, locations) {
    this.cfg = cfg || {};
    this.terrain = terrain;
    this.locs = locations;
    const MP = this.cfg.map || {};
    this.img = terrain.mapImage(1024, { waterColor: MP.waterColor || '#3a6a8a', shading: opt(MP.shading, 0.6) });
    // structures (bridges, walkways, floors) on top of the relief
    if (locations.collision?.geometry) {
      const k = this.img.width / terrain.size;
      locations.collision.drawTopDown(this.img.getContext('2d'), (x, z) => [(x + terrain.half) * k, (z + terrain.half) * k], MP.structureColor || '#888888');
    }
    this.icons = {};
    for (const L of locations.list) this.icon(L.type);
    this.icon('waypoint'); this.icon('player');

    // ---- fullscreen map
    this.el = document.createElement('div');
    this.el.className = 'hud-map';
    this.el.innerHTML = `<canvas></canvas><div class="title">Mapa</div>
      <div class="legend">arraste: mover · roda: zoom · clique num ícone: detalhes · <span class="kc">M</span>/<span class="kc">Esc</span> fechar</div>
      <div class="panel"><div class="type"></div><h3></h3><p></p><div class="btns"></div></div>`;
    root.appendChild(this.el);
    this.cv = this.el.querySelector('canvas');
    this.panel = this.el.querySelector('.panel');
    this.isOpen = false;
    this.center = { x: 0, z: 0 };
    this.zoom = 1; // screen px per meter
    this.onTeleport = null;
    this.onClose = null;
    let drag = null;
    this.el.addEventListener('mousedown', (e) => {
      if (e.target !== this.cv) return;
      drag = { x: e.clientX, y: e.clientY, cx: this.center.x, cz: this.center.z, moved: false };
      this.el.style.cursor = 'grabbing';
    });
    addEventListener('mousemove', (e) => {
      if (!drag || !this.isOpen) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      this.center.x = drag.cx - dx / this.zoom; this.center.z = drag.cz - dy / this.zoom;
      this.hover = this.pick(e.clientX, e.clientY);
    });
    addEventListener('mouseup', (e) => {
      if (!drag || !this.isOpen) { drag = null; return; }
      if (!drag.moved) this.select(this.pick(e.clientX, e.clientY));
      drag = null;
      this.el.style.cursor = '';
    });
    this.el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = this.cv.getBoundingClientRect();
      const before = this.toWorld(e.clientX - r.left, e.clientY - r.top);
      this.zoom = Math.min(8, Math.max(this.minZoom(), this.zoom * (e.deltaY > 0 ? 0.85 : 1.18)));
      const after = this.toWorld(e.clientX - r.left, e.clientY - r.top);
      this.center.x += before.x - after.x; this.center.z += before.z - after.z;
    }, { passive: false });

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

  minZoom() { return Math.min(innerWidth, innerHeight) / this.terrain.size * 0.9; }
  toScreen(x, z) { return { x: (x - this.center.x) * this.zoom + this.cv.width / 2, y: (z - this.center.z) * this.zoom + this.cv.height / 2 }; }
  toWorld(sx, sy) { return { x: (sx - this.cv.width / 2) / this.zoom + this.center.x, z: (sy - this.cv.height / 2) / this.zoom + this.center.z }; }

  open(player) {
    this.isOpen = true;
    this.el.classList.add('on');
    this.el.parentElement?.classList.add('map-open');
    this.cv.width = innerWidth; this.cv.height = innerHeight;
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
  pick(cx, cy) {
    let best = null, bd = 22;
    for (const L of this.locs.list) {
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
    this.panel.querySelector('.type').textContent = known ? L.type : 'não descoberto';
    this.panel.querySelector('h3').textContent = known ? L.name : '???';
    this.panel.querySelector('p').textContent = known ? L.description || '' : 'Explore a região para revelar este local.';
    const btns = this.panel.querySelector('.btns');
    btns.innerHTML = '';
    if (wp?.active) {
      const b = document.createElement('button');
      b.className = 'hud-btn primary';
      b.textContent = 'Teleportar';
      b.onclick = () => { this.onTeleport?.(wp); };
      btns.appendChild(b);
    } else if (wp) {
      btns.innerHTML = '<p style="opacity:.7">Ative o ponto de teleporte deste local para viajar até ele.</p>';
    }
  }

  draw(player) {
    if (!this.isOpen) return;
    const MP = this.cfg.map || {};
    const ctx = this.cv.getContext('2d');
    const W = this.cv.width, H = this.cv.height, T = this.terrain;
    ctx.clearRect(0, 0, W, H);
    const o = this.toScreen(-T.half, -T.half);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.img, o.x, o.y, T.size * this.zoom, T.size * this.zoom);
    // undiscovered areas darker (discovered location circles stay bright)
    const und = opt(MP.undiscovered, 0.45);
    if (und < 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(o.x, o.y, T.size * this.zoom, T.size * this.zoom);
      for (const L of this.locs.list) {
        if (!this.locs.isDiscovered(L.id)) continue;
        const s = this.toScreen(L.position[0], L.position[1]);
        const r = Math.max(L.radius * 2.2, 70) * this.zoom;
        ctx.moveTo(s.x + r, s.y);
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2, true);
      }
      ctx.fillStyle = `rgba(0,0,0,${1 - und})`;
      ctx.fill('evenodd');
      ctx.restore();
    }
    // region names
    ctx.font = '600 13px ' + (this.cfg.font || 'sans-serif');
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const r of T.regions) {
      const c = r.circle ? [r.circle.x, r.circle.z] : r.polygon ? centroid(r.polygon) : null;
      if (!c || !r.name) continue;
      const s = this.toScreen(c[0], c[1]);
      ctx.fillText(r.name.toUpperCase(), s.x, s.y);
    }
    // locations + waypoints
    for (const L of this.locs.list) {
      const known = this.locs.isDiscovered(L.id);
      const s = this.toScreen(L.position[0], L.position[1]);
      this.drawIcon(ctx, L.type, s.x, s.y, 30, known ? 1 : 0.45, MP.markerColor || '#ffffff', this.sel?.L === L || this.hover?.L === L);
    }
    for (const wp of this.locs.waypoints) {
      const s = this.toScreen(wp.pos.x, wp.pos.z);
      this.drawIcon(ctx, 'waypoint', s.x + 18, s.y + 14, 18, wp.active ? 1 : 0.4, MP.waypointColor || '#80c0ff', false);
    }
    const p = this.toScreen(player.pos.x, player.pos.z);
    drawArrow(ctx, p.x, p.y, Math.atan2(Math.cos(player.yaw), Math.sin(player.yaw)), 13, MP.playerColor || '#ffffff');
    if (this.hover && this.hover !== this.sel) {
      const s = this.toScreen(this.hover.L.position[0], this.hover.L.position[1]);
      ctx.fillStyle = '#fff';
      ctx.font = '600 14px ' + (this.cfg.font || 'sans-serif');
      ctx.fillText(this.locs.isDiscovered(this.hover.L.id) ? this.hover.L.name : '???', s.x, s.y - 26);
    }
  }

  drawIcon(ctx, type, x, y, size, alpha, color, highlight) {
    const im = this.icons[type];
    ctx.save();
    ctx.globalAlpha = alpha;
    if (highlight) { ctx.beginPath(); ctx.arc(x, y, size * 0.72, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill(); }
    if (im?.complete && im.naturalWidth) ctx.drawImage(im, x - size / 2, y - size / 2, size, size);
    else { // neutral fallback marker
      ctx.beginPath(); ctx.arc(x, y, size * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.stroke();
    }
    ctx.restore();
  }

  /** Minimap redraw (throttled) + current region / location name under it. */
  updateMinimap(dt, player, camYaw) {
    this.mmTimer -= dt;
    if (this.mmTimer > 0) return;
    this.mmTimer = 1 / 30;
    const MM = this.cfg.minimap || {};
    const cv = this.mmCv, ctx = cv.getContext('2d');
    const S = cv.width, k = S / (2 * this.mmRange), T = this.terrain;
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
    for (const L of this.locs.list) {
      const dx = (L.position[0] - px) * k, dz = (L.position[1] - pz) * k;
      if (Math.hypot(dx, dz) > S / 2 + 20 || !this.locs.isDiscovered(L.id)) continue;
      ctx.save(); ctx.translate(dx, dz); ctx.rotate(-rot);
      this.drawIcon(ctx, L.type, 0, 0, 22 * (S / this.mmSize), 1, (this.cfg.map || {}).markerColor || '#ffffff', false);
      ctx.restore();
    }
    for (const wp of this.locs.waypoints) {
      const dx = (wp.pos.x - px) * k, dz = (wp.pos.z - pz) * k;
      if (Math.hypot(dx, dz) > S / 2) continue;
      ctx.save(); ctx.translate(dx, dz); ctx.rotate(-rot);
      this.drawIcon(ctx, 'waypoint', 0, 0, 14 * (S / this.mmSize), wp.active ? 1 : 0.45, (this.cfg.map || {}).waypointColor || '#80c0ff', false);
      ctx.restore();
    }
    drawArrow(ctx, 0, 0, Math.atan2(Math.cos(player.yaw), Math.sin(player.yaw)), 9 * (S / this.mmSize), MM.playerColor || '#ffffff');
    ctx.restore();
    // ring + north marker
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2);
    ctx.lineWidth = 3 * (S / this.mmSize); ctx.strokeStyle = MM.border || '#ffffff'; ctx.stroke();
    const na = rot - Math.PI / 2;
    ctx.fillStyle = MM.border || '#ffffff';
    ctx.font = `700 ${11 * (S / this.mmSize)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', S / 2 + Math.cos(na) * (S / 2 - 12 * (S / this.mmSize)), S / 2 + Math.sin(na) * (S / 2 - 12 * (S / this.mmSize)));
    // label: current location, else region with most weight
    let label = this.locs.current?.name || '';
    if (!label && T.regions.length) {
      const w = T.regionWeights(px, pz);
      let bi = -1, bw = 0.3;
      T.regions.forEach((r, i) => { if (w[i] > bw) { bw = w[i]; bi = i; } });
      label = bi >= 0 ? T.regions[bi].name || '' : '';
    }
    if (label !== this.lastLabel) { this.regionEl.textContent = label; this.lastLabel = label; }
  }
}

function drawArrow(ctx, x, y, ang, size, color) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(size, 0); ctx.lineTo(-size * 0.7, size * 0.65); ctx.lineTo(-size * 0.35, 0); ctx.lineTo(-size * 0.7, -size * 0.65);
  ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.stroke();
  ctx.restore();
}
function centroid(poly) {
  let x = 0, z = 0;
  for (const p of poly) { x += p[0]; z += p[1]; }
  return [x / poly.length, z / poly.length];
}
