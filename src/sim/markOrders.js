// Ce que le jeu doit faire d'un morceau de phrase déjà découpé (src/sim/markParts.js) : des ordres, ou ce qui manque pour
// en faire. (src/sim/markWords.js)

import { MARK_ZONES } from './ownMarks.js';

/** La couleur voisine, plus claire ou plus foncée ; les autres restent les mêmes. */
const LIGHTER = {
  black: 'darkGrey', darkGrey: 'grey', grey: 'lightGrey', lightGrey: 'white', chocolate: 'brown', brown: 'tan', red: 'tan', tan: 'cream', gold: 'cream',
};
const DARKER = {
  white: 'cream', cream: 'tan', gold: 'tan', tan: 'brown', red: 'brown', brown: 'chocolate', lightGrey: 'grey', grey: 'darkGrey', darkGrey: 'black',
};
/** « une ligne sur le nez » : une liste. */
const LINES = { muzzle: 'blaze', head: 'blaze', forehead: 'blaze' };
const ANYWHERE = { zone: null, side: 'both' };

function toned({ color, tone }, partTone) {
  const way = tone ?? partTone;
  if (!way) return color;
  return (way > 0 ? LIGHTER : DARKER)[color] ?? color;
}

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
  if (head.zone === 'leg' || head.zone === 'paw') return legSpots(head, side);
  const zone = (isLine && LINES[head.zone]) || head.zone;
  return [{ zone, side: MARK_ZONES[zone].isPair ? side : 'both' }];
}

/** Les endroits d'un morceau, une fois chacun (« une ligne du front au nez » : une seule liste). */
function placesOf(part, zones = part.zones) {
  const spots = zones.flatMap((head) => spotsOf(head, part));
  return spots.filter(({ zone, side }, i) => spots.findIndex((spot) => spot.zone === zone && spot.side === side) === i);
}

/** Pour enlever ou retailler une tache déjà là, ce qu'on ne dit pas ne se devine pas : c'est partout où elle peut être. */
function spotsWithMark(part) {
  if (!part.zones.length) return [ANYWHERE];
  const isExact = part.first.isExcept; // « … sauf la patte gauche » : une seule
  return placesOf(part, part.zones.map((head) => ({ ...head, isMany: head.isMany || !isExact })));
}

function removeOrders(part) {
  const colours = part.colours.length ? part.colours.map(({ color }) => color) : [null];
  return spotsWithMark(part).flatMap((spot) => colours.map((color) => ({ do: 'remove', ...spot, color })));
}

/** Un œil d'une couleur d'œil, c'est l'œil lui-même ; sinon, ou si on parle d'une tache, c'est le poil autour. */
function eyeColour({ zone, side }, colour, part) {
  if (zone !== 'eye' || part.isAround || part.hasMark) return undefined;
  return colour.eye ?? (side === 'both' ? colour.eyes : undefined);
}

/** Deux couleurs au même endroit : la première en grand, les autres en petit par-dessus. */
function addOrders(part) {
  const tone = part.zones.find((head) => head.tone)?.tone;
  return placesOf(part).flatMap((spot) => part.colours.map((colour, i) => {
    const eye = eyeColour(spot, colour, part);
    if (eye) return { do: 'eyes', side: spot.side, color: eye };
    const layer = i === 0 ? 'l' : 's';
    return { do: 'add', ...spot, color: toned(colour, tone), size: part.colours.length > 1 ? layer : part.size };
  })).filter(({ color }) => color);
}

/** Une couleur sans endroit : toute la robe (« il est noir »), ou une tache dont on ne sait pas où elle est. */
function readColours({ colours, isCoat, size }) {
  const known = colours.filter(({ color }) => color);
  if (!known.length) return { orders: [] };
  if (isCoat) return { orders: [{ do: 'coat', color: toned(known[0]) }] };
  const heard = { zone: null, side: colours[0].side ?? null, color: toned(known[0]), size };
  return { orders: [], missing: { lacks: 'place', heard } };
}

/** Les ordres d'un morceau de phrase, et ce qui manque s'il n'en sort aucun. */
export function readPart(part) {
  if (part.isIgnored) return { orders: [] };
  if (part.isRemoved) return { orders: removeOrders(part) };
  if (part.isResized) return { orders: spotsWithMark(part).map((spot) => ({ do: 'resize', ...spot, size: part.size })) };
  if (part.shade) return { orders: [{ do: 'shade', by: part.shade }] };
  if (!part.zones.length) return readColours(part);
  const orders = addOrders(part);
  const heard = { ...placesOf(part)[0], color: null, size: part.size };
  return orders.length ? { orders } : { orders, missing: { lacks: 'colour', heard } };
}
