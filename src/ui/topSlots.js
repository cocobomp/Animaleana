// 📱 Le haut de l'écran : une carte et un message court à la fois, dans le tiers haut, jamais sur la cavalière. Les règles,
// sans DOM (tests/topSlots.test.js) ; la mise en place est dans src/ui/topStack.js.

/** Les cartes, de la plus pressée à la moins pressée : le saut (chrono, appel), le guide, « Ta balade » (12 s), un événement, le suivi de quête. */
export const CARDS = ['jump', 'bubble', 'ride', 'event', 'tracker'];
/** Les messages courts : ce qui vient d'arriver, ce qui attend (« Des visiteurs… »), l'aide du début. */
export const SHORTS = ['toast', 'chip', 'help'];

const SCREEN_PART = 3; // (le tiers haut)
const ONE_LINE = 48; // px : il reste toujours la place d'une ligne, même vue de très près
const AIR = 6; // px entre la pile et sa tête

/** La carte et le message court à montrer parmi ce qui voudrait l'être ({ bubble: true, toast: true… }) ; null : rien. */
export function pickTop(wanted) {
  const first = (names) => names.find((k) => wanted[k]) ?? null;
  return { card: first(CARDS), short: first(SHORTS) };
}

/** Jusqu'où la pile peut descendre (px) : le tiers haut, ou sa tête (riderTop, null si on ne la voit pas) si elle est plus haut. */
export function stackLimit({ height, top, riderTop = null }) {
  const third = Math.floor(height / SCREEN_PART);
  const limit = riderTop === null ? third : Math.min(third, Math.floor(riderTop) - AIR);
  return Math.max(limit, top + ONE_LINE);
}

/** Un message court tient-il sous la carte ? Sans carte, ou sous le petit suivi de quête, toujours. */
export function fitsUnder({ card, bottom, limit }) {
  return !card || card === 'tracker' || bottom <= limit;
}
