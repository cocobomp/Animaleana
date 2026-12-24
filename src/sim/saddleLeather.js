// 🏇 Le cuir d'une selle dont la joueuse n'a pas choisi la couleur : plus foncé ou plus clair que la robe, pour qu'on la
// lise bien. Une couleur choisie ne change jamais.

import { luminance } from './coatColors.js';
import { COLORS, GEAR } from './gear.js';

/** Écart de clarté (0 à 1) à partir duquel un cuir se détache tout seul de la robe. */
const CLEAR_GAP = 0.3;
/** Les deux autres cuirs naturels d'une sellerie : un brun presque noir, un fauve. */
const DARK = 0x2f1c12;
const LIGHT = 0x80502f;

/** Le cuir qui se lit sur cette robe (couleurs 0xrrggbb) : celui du modèle s'il se détache, sinon le plus éloigné. */
export function leatherOn(coat, leather) {
  const gapTo = (c) => Math.abs(luminance(coat) - luminance(c));
  if (gapTo(leather) >= CLEAR_GAP) return leather;
  return [DARK, LIGHT].reduce((best, c) => (gapTo(c) > gapTo(best) ? c : best), leather);
}

/** Le cuir d'origine d'une selle anglaise, ou null : selle western, ou couleur choisie. */
function plainLeather({ item, color }, picked) {
  const def = GEAR[item];
  if (!def?.colors || def.discipline === 'western') return null;
  const [first] = def.colors;
  return picked?.[item] || (color ?? first) !== first ? null : COLORS[first];
}

/** L'équipement à montrer sur un cheval de robe coat ; picked : les couleurs choisies par la joueuse (profil.tackColors). */
export function readableGear(gear, coat, picked) {
  const leather = gear?.saddle && Number.isFinite(coat) ? plainLeather(gear.saddle, picked) : null;
  return leather === null ? gear : { ...gear, saddle: { ...gear.saddle, leather: leatherOn(coat, leather) } };
}
