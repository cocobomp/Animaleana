// Ce que le jeu doit faire d'un morceau de phrase déjà découpé (src/sim/markParts.js) : des ordres, ou ce qui manque pour
// en faire. (src/sim/markWords.js)

import { isHalf } from './markReading.js';
import { toned } from './markTones.js';
import { MARK_ZONES } from './ownMarks.js';

/** « une ligne sur le nez » : une liste. */
const LINES = { muzzle: 'blaze', head: 'blaze', forehead: 'blaze' };
const ANYWHERE = { zone: null, side: 'both' };

/** Les pattes : « une patte », c'est devant ; « deux », les deux de devant ; « trois », une de plus ; « les pattes », les quatre. */
function legSpots({ zone, end, isMany, count, side: said }, side) {
  if (end) return [{ zone: `${end}${zone}`, side }];
  const [front, back] = [`fore${zone}`, `hind${zone}`];
  const isFrontOnly = !isMany || (count === 2 && !said);
  return isFrontOnly ? [{ zone: front, side }] : [{ zone: front, side }, { zone: back, side: count === 3 ? 'one' : side }];
}

/** Les parties du corps que dit un mot, avec leur côté. */
function spotsOf(head, { isLine }) {
  const side = head.side ?? (head.isMany ? 'both' : 'one');
  if (isHalf(head)) return [{ zone: 'cheek', side }];
  if (head.zone === 'leg' || head.zone === 'paw') return legSpots(head, side);
  const zone = (isLine && LINES[head.zone]) || head.zone;
  return [{ zone, side: MARK_ZONES[zone].isPair ? side : 'both' }];
}

/** Les endroits d'un morceau que le jeu peint, une fois chacun (« une ligne du front au nez » : une seule liste). */
export function placesOf(part, zones = part.zones) {
  const isLong = part.isLine && zones.some(({ zone }) => ['back', 'tail'].includes(zone)); // « une ligne de la tête à la queue » : pas sur le nez
  const spots = zones.filter(({ zone }) => zone && !(isLong && LINES[zone])).flatMap((head) => spotsOf(head, part));
  return spots.filter(({ zone, side }, i) => spots.findIndex((spot) => spot.zone === zone && spot.side === side) === i);
}

/** Pour enlever ou retailler une tache déjà là, ce qu'on ne dit pas ne se devine pas : c'est partout où elle peut être. */
function spotsWithMark(part) {
  if (!part.zones.length) return [ANYWHERE];
  const isExact = part.first.isExcept; // « … sauf la patte gauche » : une seule
  return placesOf(part, part.zones.map((head) => ({ ...head, isMany: head.isMany || !isExact })));
}

/** Un œil d'une couleur d'œil, c'est l'œil lui-même ; sinon, ou si on parle d'une tache, c'est le poil autour. */
function eyeColour({ zone, side }, colour, part) {
  if (zone !== 'eye' || part.isAround || part.hasMark) return undefined;
  return colour.eye ?? (side === 'both' ? colour.eyes : undefined);
}

function removeOrders(part) {
  if (!part.colours.length) return spotsWithMark(part).map((spot) => ({ do: 'remove', ...spot, color: null }));
  // « il n'a pas les yeux bleus » : ce n'est pas une tache à enlever. Et le jeu n'a pas mis de rose.
  const isMark = (spot, colour) => colour.color && (part.isNone || !eyeColour(spot, colour, part));
  return spotsWithMark(part).flatMap((spot) => part.colours.filter((colour) => isMark(spot, colour))
    .map((colour) => ({ do: 'remove', ...spot, color: toned(colour.color, colour.tone) })));
}

/** Deux couleurs au même endroit : la première en grand, les autres en petit par-dessus. */
export function addOrders(part) {
  const line = part.colours.slice(1).find(({ isLine }) => isLine);
  if (line && part.zones.some(({ zone }) => LINES[zone])) { // « la tête noire avec une ligne blanche » : la tête, et sa liste
    const others = { ...part, isLine: false, size: 'm', colours: part.colours.filter((colour) => colour !== line) };
    return [...addOrders(others), ...addOrders({ ...part, colours: [line] })];
  }
  const tone = part.zones.find((head) => head.tone)?.tone;
  const colours = part.colours.filter(({ color, eye }) => color || eye);
  return placesOf(part).flatMap((spot) => colours.map((colour, i) => {
    const eye = eyeColour(spot, colour, part);
    if (eye) return { do: 'eyes', side: spot.side, color: eye };
    const layer = i === 0 ? 'l' : 's';
    return { do: 'add', ...spot, color: toned(colour.color, colour.tone ?? (colour.isIs ? undefined : tone)), size: colours.length > 1 ? layer : part.size };
  })).filter(({ color }) => color);
}

/** « trois balzanes », « une étoile et une liste fine » : chaque marque dans sa couleur habituelle. */
const usualOrders = (part) => part.usual.flatMap((zone) => (
  addOrders({ ...part, zones: [zone], colours: [{ color: zone.usual }], size: zone.size ?? 'm' })
));

/** Une couleur sans endroit : toute la robe (« il est noir »), ou une tache dont on ne sait pas où elle est. */
function readColours({ colours, isCoat, size }) {
  const known = colours.filter(({ color }) => color);
  const orders = known.slice(0, isCoat ? 1 : 0).map((colour) => ({ do: 'coat', color: toned(colour.color, colour.tone) }));
  const lost = known[orders.length]; // « il est noir et blanc » : où est le blanc ?
  if (!lost) return { orders };
  return { orders, missing: { lacks: 'place', heard: { zone: null, side: colours[0].side ?? null, color: toned(lost.color, lost.tone), size } } };
}

/** Les ordres d'un morceau de phrase, et ce qui manque s'il n'en sort aucun. */
export function readPart(part) {
  if (part.isIgnored) return { orders: [] };
  if (part.isRemoved) return { orders: removeOrders(part) };
  if (part.isResized) return { orders: spotsWithMark(part).map((spot) => ({ do: 'resize', ...spot, size: part.size })) };
  if (part.shade) return { orders: [{ do: 'shade', by: part.shade }] };
  if (!part.zones.length) return readColours(part);
  const orders = part.usual.length ? usualOrders(part) : addOrders(part);
  const [place] = placesOf(part);
  if (orders.length || !place) return { orders };
  return { orders, missing: { lacks: 'colour', heard: { ...place, color: null, size: part.size } } };
}
