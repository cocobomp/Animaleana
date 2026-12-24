// 🤚 La main qui tient le joystick, sur un écran tactile : « droite » (le joystick en bas à droite, les boutons de vue à
// gauche : le réglage par défaut) ou « gauche » (l'ancienne disposition). Un confort mémorisé sur l'appareil, pas dans
// la sauvegarde ; la mise en page est dans src/ui/handedness.css (body.hand-right).

const HAND_KEY = 'animaleana.hand';
export const HANDS = ['right', 'left'];
const DEFAULT_HAND = 'right';
let applied = null;

/** La main choisie ; rien de choisi, ou une valeur inconnue : la droite. */
export function readHand() {
  try {
    const v = localStorage.getItem(HAND_KEY);
    return HANDS.includes(v) ? v : DEFAULT_HAND;
  } catch {
    return DEFAULT_HAND; // (pas de stockage : navigation privée…)
  }
}

/** Pose la disposition sur la page (body.hand-right) et rend la main appliquée. */
export function applyHand(hand = readHand()) {
  const side = HANDS.includes(hand) ? hand : DEFAULT_HAND;
  document.body.classList.toggle('hand-right', side === 'right');
  applied = side;
  return side;
}

/** La disposition à l'écran en ce moment (la caméra à cheval laisse libre le côté de ses boutons). */
export const shownHand = () => applied ?? readHand();

/** Choisit la main, la mémorise et l'applique tout de suite. */
export function setHand(hand) {
  const side = HANDS.includes(hand) ? hand : DEFAULT_HAND;
  try {
    localStorage.setItem(HAND_KEY, side);
  } catch {
    /* pas de stockage : le choix dure jusqu'au rechargement */
  }
  return applyHand(side);
}
