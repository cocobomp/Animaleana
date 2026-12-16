// 🪙 Repli des emoji trop récents pour les vieux téléphones. La pièce 🪙 (Unicode 13) n'existe pas avant
// Android 11 : elle s'affichait en carré vide, alors qu'elle est la monnaie du jeu. Sur un appareil qui ne sait pas
// la dessiner, on la remplace par 💰 (connu partout) dans la page (textes déjà posés et à venir) et sur les canvas des
// mini-jeux (src/ui/minigames/draw.js). Ailleurs (ordinateur, téléphone récent, tests), rien ne change.

const FALLBACKS = [['🪙', '💰']];
const PROBE_PX = 32;
const PROBE_FONT = `${PROBE_PX - 4}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
/** Écart entre deux canaux (rouge, vert, bleu) au-delà duquel un pixel est « en couleur » (un carré vide est gris). */
const COLOR_GAP = 24;

let missing = null;

/**
 * Le système sait-il dessiner cet emoji en couleur ? Un emoji absent devient un carré vide (ou rien), dessiné dans la
 * couleur du texte : aucun pixel coloré. Sans canvas (tests, très vieux navigateur), on fait confiance au système.
 */
export function emojiRenders(ch) {
  if (typeof globalThis.document?.createElement !== 'function') return true;
  const canvas = document.createElement('canvas');
  if (!canvas) return true;
  canvas.width = PROBE_PX;
  canvas.height = PROBE_PX;
  const g = canvas.getContext?.('2d', { willReadFrequently: true });
  if (typeof g?.fillText !== 'function' || typeof g.getImageData !== 'function') return true;
  g.font = PROBE_FONT;
  g.textBaseline = 'top';
  g.fillStyle = '#000';
  g.fillText(ch, 0, 2);
  const px = g.getImageData(0, 0, PROBE_PX, PROBE_PX)?.data;
  if (!px) return true;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const [r, gr, b] = [px[i], px[i + 1], px[i + 2]];
    if (Math.abs(r - gr) > COLOR_GAP || Math.abs(gr - b) > COLOR_GAP || Math.abs(r - b) > COLOR_GAP) return true;
  }
  return false;
}

/** Les emoji absents de cet appareil, avec leur repli : [[emoji, repli]]. Testé une seule fois. */
export function missingEmoji() {
  missing ??= FALLBACKS.filter(([ch]) => !emojiRenders(ch));
  return missing;
}

/** Le texte, avec les emoji absents de cet appareil remplacés par leur repli. */
export function fixEmoji(text) {
  const list = missingEmoji();
  if (!list.length || typeof text !== 'string') return text;
  let out = text;
  for (const [ch, alt] of list) if (out.includes(ch)) out = out.split(ch).join(alt);
  return out;
}

function fixTextNode(node) {
  const fixed = fixEmoji(node.data);
  if (fixed !== node.data) node.data = fixed;
}

function fixTree(root) {
  if (root.nodeType === Node.TEXT_NODE) return fixTextNode(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) fixTextNode(n);
}

/**
 * Surveille la page : chaque texte posé (fenêtres, panneau, HUD, toasts) passe par fixEmoji. Ne fait rien du tout
 * sur un appareil qui dessine tous les emoji (le cas courant) : aucun observateur n'est posé.
 */
export function watchEmojiFallback(root = globalThis.document?.body) {
  if (typeof MutationObserver === 'undefined' || !root || !missingEmoji().length) return null;
  fixTree(root);
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') fixTextNode(r.target);
      else r.addedNodes.forEach((n) => fixTree(n));
    }
  });
  observer.observe(root, { childList: true, subtree: true, characterData: true });
  return observer;
}
