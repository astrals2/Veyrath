/**
 * The size of the picture, in one place. CSS decides how big the canvas is on the page (always the whole window, SCHEMA §46);
 * this module only measures that box and tells the renderer, the post effects, the camera and the interface.
 * Everything that needs the size of the screen reads `tela.w` / `tela.h`, never `innerWidth`.
 */

/** Size to draw for a measured box: whole pixels, never zero (a hidden page measures 0). Null when nothing changed. Pure. */
export function medir(box, atual) {
  const w = Math.round(box.width), h = Math.round(box.height);
  if (!(w > 0 && h > 0) || (w === atual.w && h === atual.h && box.dpr === atual.dpr)) return null;
  return { w, h, dpr: box.dpr };
}

const page = typeof window !== 'undefined';
export const tela = { w: page ? innerWidth || 1 : 1, h: page ? innerHeight || 1 : 1, x: 0, y: 0, dpr: page ? devicePixelRatio : 1 };

/**
 * canvas: the element whose CSS box is the picture; root: the interface (its corner may be moved by the safe area of the phone).
 * Returns `ajustar(force)`, to be called right before drawing: resizing a canvas clears it, so it happens only when a frame follows.
 */
export function vigiar(canvas, root, aplicar) {
  let sujo = true, conta = 0;
  const olhar = () => { sujo = true; };
  // rotation and full screen settle over a few frames, and some phones announce them with the size of before
  const insistir = () => { sujo = true; conta = 40; };
  new ResizeObserver(olhar).observe(canvas);
  addEventListener('resize', insistir);
  addEventListener('orientationchange', insistir);
  addEventListener('pageshow', insistir);
  visualViewport?.addEventListener('resize', olhar);
  for (const e of ['fullscreenchange', 'webkitfullscreenchange', 'visibilitychange']) document.addEventListener(e, insistir);
  return (force = false) => {
    if (conta > 0) { conta--; sujo = true; }
    if (!sujo && !force) return false;
    sujo = false;
    const r = canvas.getBoundingClientRect(), novo = medir({ width: r.width, height: r.height, dpr: devicePixelRatio }, tela);
    const q = root.getBoundingClientRect(), moved = q.left !== tela.x || q.top !== tela.y;
    tela.x = q.left; tela.y = q.top;
    if (!novo && !moved && !force) return false;
    const dprMudou = !!novo && novo.dpr !== tela.dpr;
    Object.assign(tela, novo);
    aplicar(tela, dprMudou);
    return true;
  };
}

// ---------- full screen ----------
const atual = () => document.fullscreenElement || document.webkitFullscreenElement;
export const cheia = {
  /** The iPhone has no full screen for pages; there, the way is the icon on the home screen. */
  get pode() { const e = document.documentElement; return !!(e.requestFullscreen || e.webkitRequestFullscreen) && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? true); },
  get ativa() { return !!atual() || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches; },
  /** Needs a click, touch or key. Resolves to null, or to the sentence for the player when it cannot be done. */
  async alternar() {
    const d = document, e = d.documentElement;
    try {
      if (atual()) { await (d.exitFullscreen || d.webkitExitFullscreen).call(d); return null; }
      if (!this.pode) return /iP(hone|od)/.test(navigator.userAgent)
        ? 'O iPhone não abre páginas em tela cheia. No Safari: Compartilhar → Adicionar à Tela de Início, e abra por lá.'
        : 'Este navegador não permite tela cheia nesta página.';
      await (e.requestFullscreen ? e.requestFullscreen({ navigationUI: 'hide' }) : e.webkitRequestFullscreen());
      return null;
    } catch { return 'O navegador recusou a tela cheia. Toque no botão de novo.'; }
  },
};
