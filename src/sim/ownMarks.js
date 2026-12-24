// Les vraies marques d'un animal (« Mon vrai animal ») : les taches vues sur sa photo, celles que l'enfant a dites ou
// posées du doigt. Règles pures, sans 3D ; leur peinture sur le pelage : src/game/models/ownMarks.js.
//
// Une marque : { zone, side, color, size, at }.
// - zone : une partie du corps (MARK_ZONES) ; side : 'left' (son côté gauche à lui), 'right' ou 'both' ;
// - color : une couleur de pelage (0xrrggbb) ; size : 's', 'm' ou 'l' ;
// - at (facultatif) : l'endroit touché du doigt, en écart au milieu de la zone ([x, y, z], en longueurs de tronc).
// L'animal les garde dans look.marks ; la dernière est peinte par-dessus les autres. Ses petits n'en héritent pas.

import { toFurColour } from './coatColors.js';

export const MAX_MARKS = 12;

/**
 * Les parties du corps qu'on peut nommer ; isPair : il y en a une de chaque côté ; isWhole : trop petite pour y viser un
 * point, un doigt posé là la colore en entier.
 */
export const MARK_ZONES = {
  ear: { isPair: true, isWhole: true }, eye: { isPair: true, isWhole: true }, cheek: { isPair: true },
  forehead: {}, blaze: { isWhole: true }, muzzle: { isWhole: true }, chin: { isWhole: true }, head: {},
  neck: {}, chest: {}, back: {}, belly: {}, rump: {},
  shoulder: { isPair: true }, side: { isPair: true }, thigh: { isPair: true },
  foreleg: { isPair: true }, hindleg: { isPair: true },
  forepaw: { isPair: true, isWhole: true }, hindpaw: { isPair: true, isWhole: true },
  tail: {}, tailTip: { isWhole: true },
};

/** Les couleurs de pelage qu'on peut nommer (jamais un noir ni un blanc pur, comme un vrai poil). */
export const MARK_COLOURS = {
  black: 0x1b1817, white: 0xf2ede4, brown: 0x5f3d26, chocolate: 0x3c2519, red: 0xa4582b, tan: 0xb58450,
  gold: 0xc99a52, cream: 0xe0cda9, grey: 0x7e7b78, lightGrey: 0xb9b6b1, darkGrey: 0x47444a,
};

export const MARK_SIZES = ['s', 'm', 'l'];
const SIDES = ['left', 'right', 'both'];
const MAX_COLOUR = 0xffffff;
/** Un point touché reste sur l'animal : jamais plus loin que cela du milieu de sa zone (longueurs de tronc). */
const FARTHEST = 3;
const DECIMALS = 1000;

const isPair = (zone) => !!MARK_ZONES[zone].isPair;
export const otherSide = (side) => ({ left: 'right', right: 'left' })[side] ?? side;

function cleanPoint(at) {
  if (!Array.isArray(at) || at.length !== 3) return null;
  return at.every((v) => Number.isFinite(v) && Math.abs(v) <= FARTHEST) ? at.map((v) => Math.round(v * DECIMALS) / DECIMALS) : null;
}

/** Une marque vérifiée (elle vient d'une sauvegarde, du relais ou d'une phrase), ou null si le jeu ne la connaît pas. */
export function cleanMark(raw) {
  if (typeof raw?.zone !== 'string' || !Object.hasOwn(MARK_ZONES, raw.zone)) return null;
  if (!Number.isInteger(raw.color) || raw.color < 0 || raw.color > MAX_COLOUR) return null;
  const at = cleanPoint(raw.at);
  return {
    zone: raw.zone,
    side: isPair(raw.zone) && SIDES.includes(raw.side) ? raw.side : 'both',
    color: toFurColour(raw.color),
    size: MARK_SIZES.includes(raw.size) ? raw.size : 'm',
    ...(at ? { at } : {}),
  };
}

/** Les marques d'une apparence, vérifiées : toujours une liste, jamais plus de MAX_MARKS. */
export function cleanMarks(list) {
  return Array.isArray(list) ? list.map(cleanMark).filter(Boolean).slice(0, MAX_MARKS) : [];
}

/** Ce qui reste d'une marque quand on efface ce côté de sa zone : rien, l'autre côté, ou elle tout entière. */
function wipe(mark, side) {
  if (side === 'both' || mark.side === side) return [];
  if (mark.side !== 'both' || !isPair(mark.zone)) return [mark];
  return [{ ...mark, side: otherSide(side) }];
}

const isAlike = (a, b) => a.zone === b.zone && a.color === b.color && a.size === b.size && !a.at && !b.at;

const isBigger = (a, b) => MARK_SIZES.indexOf(a.size) > MARK_SIZES.indexOf(b.size);
/** Deux marques au même endroit, au moins d'un côté. */
export const isSamePlace = (a, b) => a.zone === b.zone && (a.side === b.side || a.side === 'both' || b.side === 'both');

/**
 * Ajoute une marque, par-dessus les autres. Une zone nommée n'en a qu'une par côté : la nouvelle remplace l'ancienne, et
 * deux côtés pareils n'en font plus qu'une. Les points posés du doigt, eux, s'ajoutent. Liste pleine : rien ne change.
 * isOver : posée sur une plus grande d'une autre couleur, elle ne la remplace pas (« la queue est noire et blanche »).
 */
export function addMark(marks, raw, { isOver = false } = {}) {
  const mark = cleanMark(raw);
  if (!mark) return marks;
  if (mark.at) return marks.length < MAX_MARKS ? [...marks, mark] : marks;
  const isKept = (m) => m.zone !== mark.zone || m.at || (isOver && m.color !== mark.color && isBigger(m, mark));
  const kept = marks.flatMap((m) => (isKept(m) ? [m] : wipe(m, mark.side)));
  const twin = kept.find((m) => isAlike(m, mark));
  const next = twin ? [...kept.filter((m) => m !== twin), { ...mark, side: 'both' }] : [...kept, mark];
  return next.length <= MAX_MARKS ? next : marks;
}

/** La même apparence sans ses marques : elles ne sont qu'à lui, ses petits n'en héritent pas. */
export function withoutMarks(look) {
  const plain = { ...look };
  delete plain.marks;
  return plain;
}

/** Enlève une marque ; side : d'un seul côté, si elle est sur les deux. */
export const removeMark = (marks, index, side = 'both') => marks.flatMap((m, i) => (i === index ? wipe(m, side) : [m]));

/** Enlève les marques d'une zone (de tout le corps si zone est null), d'un côté ou des deux, d'une couleur ou de toutes. */
export function removeMarks(marks, { zone = null, side = 'both', color = null } = {}) {
  return marks.flatMap((m) => {
    const isConcerned = (zone === null || m.zone === zone) && (color === null || m.color === color);
    return isConcerned ? wipe(m, side) : [m];
  });
}
