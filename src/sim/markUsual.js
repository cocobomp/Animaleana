// La couleur qu'on ne dit pas : une balzane, une liste, une étoile sont blanches, une raie de mulet est noire.
// (src/sim/markWords.js ; usual et isEveryday : src/sim/markVocabulary.js)

import { isLeg } from './markReading.js';

/** « des étoiles dans le ciel », « j'ai mis mes bottes » : un mot de tous les jours, si rien ne montre qu'on parle de son corps. */
function isElsewhere(place, { places, isCoatSaid }) {
  if (!place.isEveryday || isCoatSaid) return false;
  const isPlaced = place.isPlaced || place.isWorn || place.who || place.isOn || place.end || place.side;
  return !isPlaced && !places.some(({ zone }) => zone && zone !== place.zone);
}

/** « balzanes antérieur gauche, postérieur droit », « du ladre autour des yeux et du nez » : le deuxième endroit aussi a la sienne. */
function shareMarking(place, i, places) {
  const before = places[i - 1];
  if (place.usual || !before?.usual) return;
  if (isLeg(before) && isLeg(place)) Object.assign(place, { zone: before.zone, usual: before.usual });
  else if (before.isOn && place.isAnd && (place.isOn || place.isOf) && !place.hasMark) place.usual = before.usual;
}

/** Donne sa couleur habituelle à chaque marque dite sans couleur ; les autres attendent la leur. */
export function settleUsual(parts) {
  const places = parts.flatMap(({ zones, colours, isRemoved }) => (colours.length || isRemoved ? [{}] : zones));
  places.forEach(shareMarking);
  const isCoatSaid = parts.some(({ isCoat }) => isCoat);
  const said = parts.flatMap(({ zones }) => zones);
  const isUsual = (place) => place.usual && !place.hasMark && !isElsewhere(place, { places: said, isCoatSaid });
  for (const part of parts) part.usual = part.colours.length ? [] : part.zones.filter(isUsual);
}
