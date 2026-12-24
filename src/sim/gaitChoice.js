// 🐴 L'allure choisie au bouton (tests/gaitChoice.test.js) : le cheval la tient, le joystick ne fait que la moduler ; seuls Maj et
// 🏃 le lancent au grand galop. Tant qu'on n'a rien choisi, pousser le joystick jusqu'au bord suffit.

/**
 * L'allure voulue à cette image.
 * gait : celle du bouton ; isChosen : quelqu'un l'a vraiment choisie (sinon, c'est celle du départ) ;
 * run : on court (joystick au bord, Maj ou 🏃) ; isRunHeld : Maj ou 🏃 seulement.
 */
export function wantedGait({ gait, isChosen, run, isRunHeld }) {
  if (gait === 'halt') return gait;
  return run && (isRunHeld || !isChosen) ? 'gallop' : gait;
}

/** Le seul bouton allumé (le grand galop est sur « Galop »). */
export const litGait = (gait, gaitNow) => (gaitNow === 'gallop' ? 'canter' : gait);
