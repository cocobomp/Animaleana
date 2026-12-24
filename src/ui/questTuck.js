// 📱 Sur téléphone, le suivi de quête (src/ui/tutorial.js) se range tout seul en pastille après quelques secondes : le haut
// de l'écran reste au jeu. Il se rouvre dès que la quête avance ou change, et quand on touche la pastille.

import './questTuck.css';

const OPEN_S = 12; // (assez pour lire le nom, trouver 🧭 et le toucher)
const MAX_STEP_S = 0.5; // (une fenêtre l'a caché : ce temps-là ne compte pas)

/**
 * Renvoie { isTucked, open(), update(now, { key, isPhone, isHeld }) }. now : en secondes ; key : ce que dit le suivi (il
 * change : rouvert) ; isHeld : il reste ouvert (quête suivie avec 🧭, bulle de la quête, chargement).
 */
export function questTuck() {
  let left = OPEN_S;
  let last = null;
  let was = null;
  return {
    get isTucked() { return left <= 0; },
    open() { left = OPEN_S; },
    update(now, { key, isPhone, isHeld }) {
      const step = last === null ? 0 : Math.min(MAX_STEP_S, now - last);
      last = now;
      if (key !== was || !isPhone || isHeld) left = OPEN_S;
      else left = Math.max(0, left - step);
      was = key;
    },
  };
}
