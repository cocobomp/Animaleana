// L'animal en gros plan couvre presque toute l'image, et son poil en couches se peint plusieurs fois par point : sur un
// téléphone à la peine, la scène de soin baisse un peu sa définition (jamais sous 1) au lieu de saccader. Elle ne
// remonte pas pendant le soin : l'image ne change pas sans cesse sous les yeux.

const SLOW_FRAME = 24; // ms : en dessous d'environ 42 images par seconde
const WINDOW = 45; // images regardées avant de décider
const PAUSE = 250; // ms : au-delà, l'onglet dormait ou un chargement passait, on ne compte pas
const STEP = 0.8;
const MIN_RATIO = 1;

/**
 * ratio : la définition de départ ; stretch : rythme de l'écran (frameCadence.js). Renvoie tick(now) → la nouvelle définition
 * quand il faut baisser, sinon null.
 */
export function pixelEase(ratio, stretch = 1) {
  let last = null;
  let times = [];
  return (now) => {
    const spent = last === null ? 0 : now - last;
    last = now;
    if (ratio <= MIN_RATIO || spent <= 0 || spent > PAUSE) return null;
    times.push(spent);
    if (times.length < WINDOW) return null;
    const median = times.sort((a, b) => a - b)[WINDOW >> 1];
    times = [];
    if (median < SLOW_FRAME * stretch) return null;
    ratio = Math.max(MIN_RATIO, ratio * STEP);
    return ratio;
  };
}
