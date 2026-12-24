// Nommer une tache de son vrai animal : « tache noire sur l'oreille ». (src/ui/petMaker.js)

import { t } from '../i18n.js';
import { colourKey } from '../sim/markNames.js';
import { MARK_ZONES } from '../sim/ownMarks.js';

/** « sur l'oreille », « sur les deux oreilles ». (Sans gauche ni droite : on la voit, et « autre côté » la déplace.) */
export function placeName(species, { zone, side }) {
  const isBoth = MARK_ZONES[zone].isPair && side === 'both';
  return t(`mk_at_${zone}${isBoth ? '_2' : ''}`, { leg: t(species === 'horse' ? 'mk_leg_h' : 'mk_leg') });
}

export const colourName = (color) => t(`mk_${colourKey(color)}`);

export const spotName = (species, mark) => t('mk_spot', { colour: colourName(mark.color), place: placeName(species, mark) });
