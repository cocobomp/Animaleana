// 📱 Le haut de l'écran sur téléphone : une seule ligne (pièces, niveau, heure ; le jour, la météo et la vitesse se
// déplient au toucher), des messages un par un, et les annonces peu utiles de l'arrivée (« Bon retour », défis du
// jour) réduites à une pastille sur les pièces. La mise en page est dans src/ui/phone.css.

import { isPhone } from './dom.js';
import { formatClock } from '../sim/time.js';

/** Messages à l'écran en même temps, à pied : un seul sur téléphone (il ne passe jamais sur le personnage). */
export const PHONE_TOASTS = 1;
export const WIDE_TOASTS = 2;
export const footToasts = () => (isPhone() ? PHONE_TOASTS : WIDE_TOASTS);

/** L'heure seule, avec la vitesse du temps si elle n'est pas normale : « 08:01 », « 08:01 ⏸ », « 08:01 ⏩ ». */
export function shortClock(clock, timeScale = 1) {
  let speed = '';
  if (timeScale === 0) speed = ' ⏸';
  else if (timeScale > 1) speed = ' ⏩';
  return `${formatClock(clock)}${speed}`;
}

/** L'élément est-il vraiment affiché (ni caché par le CSS, ni hors de la page) ? */
export const isShown = (el) => !!el && el.getClientRects().length > 0;

/**
 * Le détail du temps déplié sous la barre du haut ({ left, right, top, bottom, width }), ou null : sur téléphone il
 * se pose par-dessus la scène, hors du flux ; la bulle du guide et le suivi de quête qui sont dans sa colonne se
 * posent dessous (la bulle cachait ⏩, que le guide montre).
 */
export function hudMoreBox(hud) {
  const more = isPhone() ? hud.querySelector('.hud-info.open .hud-more') : null;
  const r = more?.getBoundingClientRect();
  return r?.height > 0 ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width } : null;
}

/**
 * Une annonce peu utile sur un petit écran (opts.quiet) : pas de message. 'jobs' (les défis du jour) : une pastille sur
 * le compteur de pièces, qui ouvre les petits boulots où ils se lisent ; elle part quand on l'ouvre. 'word' (« Bon
 * retour ») : rien, le mot de fête le dit déjà. Renvoie true si le message ne doit pas s'afficher.
 */
export function quietNote(ui, opts) {
  if (!opts?.quiet || !isPhone()) return false;
  if (opts.quiet === 'jobs') setCoinDot(ui, true);
  return true;
}

export function setCoinDot(ui, on) {
  ui.coinDot = !!on;
  ui.hudCoin?.classList.toggle('has-dot', !!on);
}
