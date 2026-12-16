// 👻 Sortie animée des fenêtres et du panneau, sans toucher à leur logique (file des fenêtres, focus, état) : au
// moment où la vraie fenêtre se cache, une copie inerte est posée exactement à sa place, par-dessus le jeu, et
// s'efface (200 ms, style.css .ui-ghost). Elle ne se touche pas, ne prend pas le focus et part toute seule.

const GHOST_SAFETY_MS = 600; // filet : la copie part même si la fin de son animation n'arrive jamais

let layer = null;

function ghostLayer() {
  if (!layer?.isConnected) {
    layer = document.createElement('div');
    layer.className = 'ui-ghosts';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
  }
  return layer;
}

/** Une copie qui ne se touche pas, ne se lit pas et ne double aucun id de la page. */
function inertCopy(el) {
  const copy = el.cloneNode(true);
  copy.removeAttribute('id');
  copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  copy.setAttribute('inert', '');
  copy.inert = true;
  return copy;
}

function removeWhenDone(node) {
  const done = () => node.remove();
  // (seulement la fin de son propre fondu : celle d'un enfant cloné remonte aussi jusqu'ici)
  const onEnd = (e) => {
    if (e && e.target !== node) return;
    node.removeEventListener?.('animationend', onEnd);
    done();
  };
  node.addEventListener('animationend', onEnd);
  setTimeout(done, GHOST_SAFETY_MS);
}

/** Les défilements de la copie reprennent ceux de l'original (cloneNode les remet en haut). */
function copyScroll(from, to) {
  const src = [from, ...from.querySelectorAll('*')];
  const dst = [to, ...to.querySelectorAll('*')];
  src.forEach((n, i) => {
    if (n.scrollTop && dst[i]) dst[i].scrollTop = n.scrollTop;
  });
}

/**
 * Pose la copie de el à sa place et la fait partir. kind : 'modal' (la boîte, plus le voile qui s'éclaircit) ou
 * 'panel'. Sans page (tests) ou si el n'est pas affiché, ne fait rien.
 */
export function leaveGhost(el, kind) {
  if (typeof document === 'undefined' || !el?.isConnected || !el.getBoundingClientRect) return null;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const root = ghostLayer();
  if (kind === 'modal') {
    const veil = document.createElement('div');
    veil.className = 'ui-ghost veil-ghost';
    root.append(veil);
    removeWhenDone(veil);
  }
  const copy = inertCopy(el);
  copy.classList.add('ui-ghost', `${kind}-ghost`);
  Object.assign(copy.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  root.append(copy);
  copyScroll(el, copy);
  removeWhenDone(copy);
  return copy;
}
