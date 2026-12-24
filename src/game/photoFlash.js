// 📸 La photo d'un souvenir vient d'être prise : un éclair blanc, doux et très bref, sous les boutons. (Avant, deux
// appareils photo noirs montaient de la tête de la cavalière.) Rien si on a demandé moins d'animations.

import { reducedMotion } from '../ui/dom.js';

const FLASH_MS = 320;
const BRIGHTEST = 0.42;

/** Un éclair au-dessus du jeu (canvas), retiré dès qu'il est fini. */
export function photoFlash(canvas) {
  if (!canvas?.after || reducedMotion()) return;
  const node = document.createElement('div');
  node.className = 'photo-flash';
  Object.assign(node.style, { position: 'fixed', inset: '0', background: '#fff', opacity: '0', pointerEvents: 'none' });
  canvas.after(node);
  const light = node.animate?.([{ opacity: 0 }, { opacity: BRIGHTEST, offset: 0.25 }, { opacity: 0 }], { duration: FLASH_MS, easing: 'ease-in-out' });
  if (light) light.onfinish = () => node.remove();
  else node.remove();
}
