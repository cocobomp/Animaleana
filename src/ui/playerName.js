// ✏️ Le champ « Ton prénom » d'une nouvelle partie (src/ui/quickStart.js, et « Tout choisir » dans src/ui/screens.js) :
// un dé 🎲 qui propose un prénom, et, si on appuie sur « C'est parti » sans rien écrire, un petit mot gentil sous le
// champ (lu par les lecteurs d'écran) et le champ qui remue un peu, au lieu de ne rien faire.

import { getLang, t } from '../i18n.js';
import { pickPlayerName } from '../sim/playerNames.js';
import { listProfiles } from '../sim/profile.js';
import { h, reducedMotion } from './dom.js';
import { focusField } from './viewport.js';

/** input : le champ du prénom, déjà fait. Renvoie { el : le bloc à poser, nudge() : « écris ton prénom » }. */
export function playerNameField(input) {
  const hint = h('p', { class: 'name-hint', role: 'status' }); // (vide et présent dès le début : l'annonce est lue)
  const clearHint = () => { hint.textContent = ''; };
  const dice = h('button', {
    type: 'button', class: 'name-dice', 'aria-label': t('qs_dice'), title: t('qs_dice'),
    onClick: () => {
      // (pas le prénom déjà écrit, ni celui d'une autre partie de l'appareil)
      input.value = pickPlayerName(getLang(), [input.value, ...listProfiles().map((p) => p.name)]);
      clearHint();
      replay(dice, 'roll');
    },
  }, '🎲');
  input.addEventListener('input', clearHint);
  const nudge = () => {
    hint.textContent = t('qs_needName');
    replay(input, 'shake');
    focusField(input); // (sans faire défiler la page, le champ gardé visible au-dessus du clavier)
  };
  const el = h('div', { class: 'name-field' },
    h('div', { class: 'name-row' }, h('label', { class: 'field' }, h('span', {}, t('profileName')), input), dice),
    hint);
  return { el, nudge };
}

/** Rejoue l'animation cls de el (ôtée à la fin) ; rien si « moins d'animations » est demandé. */
function replay(el, cls) {
  if (reducedMotion()) return;
  el.classList.remove(cls);
  void el.offsetWidth; // (sans quoi la classe remise tout de suite ne relance pas l'animation)
  el.classList.add(cls);
  el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
}
