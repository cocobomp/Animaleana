// Comprend ce qu'un enfant écrit ou dicte sur les marques de son animal (« tu as oublié une tâche noir sur l'oreil »), en
// français ou en anglais, sans Internet. Règle pure : une phrase entre, des ordres sortent.
//
// readWords(texte) → { orders, lacks, heard } :
// - orders : ajouter une tache (add), l'enlever (remove), la retailler (resize), changer la robe (coat, shade) ou les yeux (eyes) ;
// - lacks : ce qui manque pour en faire un, 'place', 'colour' ou 'all' (rien compris), sinon null ;
// - heard (s'il manque l'endroit ou la couleur) : ce qui a été compris quand même.
//
// Le chemin d'une phrase : ses mots (markTokens, avec la liste de markVocabulary et les fautes de markSpelling), les tournures
// (markIdioms, markInstead), les endroits et les couleurs (markHeads, markPlaces, sur l'état de markReading), qui va avec qui
// (markParts), et les ordres (markOrders).

import { isStory } from './markAside.js';
import { putLast, readCorrections, remind } from './markCorrections.js';
import { readHeads } from './markHeads.js';
import { settleIdioms } from './markIdioms.js';
import { readPart } from './markOrders.js';
import { splitParts } from './markParts.js';
import { readTokens } from './markTokens.js';
import { settleUsual } from './markUsual.js';

/** Les mots qui parlent peut-être de la tache et non de l'animal (« elle est trop grande », « it's too big »). */
const MARK_PRONOUNS = ['elle', 'it'];
/** … et ceux qui parlent peut-être d'un endroit (mais « he », « she », c'est toujours l'animal). */
const PLACE_PRONOUNS = ['il', ...MARK_PRONOUNS];

/** Un morceau de phrase, résumé : ses endroits, ses couleurs, et ce qu'on en dit. */
function describe(heads) {
  const has = (key) => heads.some((head) => head[key]);
  const [first, last] = [heads[0], heads.at(-1)];
  const isRepeated = (head, i) => heads.findIndex(({ color, tone }) => color === head.color && tone === head.tone) < i; // « blanc, les pattes blanches »
  const zones = heads.filter(({ kind }) => kind === 'zone');
  const colours = heads.filter((head, i) => head.kind === 'colour' && !isRepeated(head, i));
  const size = heads.map((head) => head.size).filter(Boolean).at(-1);
  // « toute l'oreille » en grand, « le bout de l'oreille » en petit.
  const saidSize = size ?? ((has('isWhole') && 'l') || (has('isSmallTip') && 's') || undefined);
  const hasMark = has('hasMark') || has('isMarking');
  const isAboutMark = hasMark || colours.length > 0 || (first.kind === 'bare' && (!first.who || MARK_PRONOUNS.includes(first.who)));
  return {
    first,
    zones,
    colours,
    hasMark,
    isNewMark: has('hasMark') && !has('isSame'),
    isKnownMark: has('isKnownMark'), // « la tache », et non « une tache »
    saidSize,
    size: saidSize ?? 'm',
    isStep: !!last.isStep,
    shade: !zones.length && !hasMark && first.isCompared && first.tone,
    isLine: has('isLine'),
    isAround: has('isAround') || has('isNear'), // « autour des yeux », « au-dessus des yeux »
    isCoat: !!first.isCoat,
    isNone: !!last.isNone,
    isRemoved: !!last.isRemoved,
    isResized: !!size && !!last.isCompared && !last.isSame, // mais « … et une plus petite sur le dos »
    isShaped: has('isShaped'),
    isKept: has('isKept'), // « garde la tache du dos »
    isOnly: has('isOnly'),
    // « il a de grandes oreilles », « pas noire » : rien à peindre ni à enlever.
    isIgnored: last.isRemoved ? !zones.length && !last.isNone : (!!size || has('isShaped')) && !isAboutMark,
  };
}

/** « pas de noir sur sa queue, elle est blanche » : sa queue ; « pas de blanc sur ses pattes, il est noir » : l'animal. */
const isAboutPlace = ({ first }, { zones }) => PLACE_PRONOUNS.includes(first.who) && zones.length === 1 && !zones[0].isMany;

/** « une tache sur le dos et une sur la fesse, elles sont noires » : celles qui attendaient leur couleur. */
function colourThem(part, before) {
  const waiting = before.filter(({ zones, colours, isRemoved, isIgnored }) => zones.length && !colours.length && !isRemoved && !isIgnored);
  if (!part.first.isThey || part.zones.length || !part.colours.length || !waiting.length) return;
  part.zones = waiting.flatMap(({ zones }) => zones);
  waiting.forEach((one) => { one.isIgnored = true; });
}

/** « l'oreille n'est pas noire, elle est blanche » : l'endroit est celui qu'on vient de dire, et l'ancienne couleur s'oublie. */
function findPlace(part, before) {
  if (part.zones.length || !part.colours.length) return;
  const { isBut, isIs } = part.first;
  if (isBut) part.isCoat = before.isCoat; // « il n'est pas noir mais brun »
  // « il a une barbichette et elle est blanche » ; mais « il a une longue queue et il est noir »
  const isWaiting = !before.colours.length && !before.isRemoved && !before.hasMark && (part.first.who === 'it' || !before.saidSize) && isAboutPlace(part, before);
  const isSamePlace = part.isCoat ? isWaiting || (before.isRemoved && (!before.isNone || isAboutPlace(part, before))) : isIs || before.isRemoved;
  if (!before.zones.length || !isSamePlace) return;
  part.zones = before.zones;
  before.isIgnored = part.colours.some(({ color, eye }) => color || eye); // « pas noir, rose » : au moins, pas noir
}

/** « c'est une chaussette, pas une botte » : la même patte, rien à enlever. */
function skipOtherName(part, before) {
  const isSame = part.zones.some(({ usual, side, zone }) => usual && !side && before.zones.some((place) => place.zone === zone));
  if (part.isRemoved && !part.isNone && isSame) part.isIgnored = true;
}

/** « son nez est rose, pas noir » : le jeu n'a pas de rose, mais il peut enlever le noir. */
function denyColour(part, before) {
  const isUnknown = before.zones.length && before.colours.length && !before.colours.some(({ color, eye }) => color || eye);
  if (!isUnknown || part.zones.length || !part.isRemoved || !part.colours.length) return;
  Object.assign(part, { zones: before.zones, isIgnored: false });
  before.isIgnored = true;
}

/** « … et sur le dos », « pas sur la droite » : la couleur est celle qu'on vient de dire, sauf si c'est celle de sa robe. */
function findColour(part, before) {
  if (part.isIgnored) return;
  const { isAnd, isOn, isToo } = part.first;
  const isOthersTip = part.zones.every(({ isOther, isAgain, zone }) => (isOther || isAgain) && zone === 'paw'); // « les autres juste au bout »
  const isGoingOn = (isAnd && !part.isShaped) || isOn || isToo || part.isRemoved || before.isRemoved || isOthersTip; // « … et les oreilles tombantes »
  const isUsual = !isToo && !part.isRemoved && part.zones.some(({ usual, isAgain }) => usual && !isAgain); // « la tête noire et une liste »
  const isMissing = !part.colours.length && !part.isNone && !part.isNewMark && !isUsual;
  if (isGoingOn && isMissing && (isToo || !before.isCoat)) part.colours = before.colours; // mais « alezane avec une liste »
}

/** « la tache du nez est trop grande, fais-la plus petite » : la même tache, et la dernière taille dite. */
function findMark(part, before) {
  if (part.first.kind !== 'bare' || !part.isResized || !before.isResized) return;
  part.zones = before.zones;
  before.isIgnored = true;
}

/** « sauf la gauche » : à enlever, si on vient d'en mettre. « Enlève tout sauf… » ne peut pas se dire au jeu : on ne touche à rien. */
function readException(part, before) {
  const isLeftOut = part.isRemoved && !part.colours.length && before.zones.some(({ count }) => count); // « 3 balzanes, pas devant à droite »
  if (!part.first.isExcept && !isLeftOut) return;
  const isNothing = !before.zones.length && !before.isCoat; // « des taches partout sauf sur la tête » : le jeu demandera où
  if (before.isRemoved || isNothing) {
    before.isIgnored = before.isRemoved;
    part.isIgnored = true;
  } else {
    part.isRemoved = !part.colours.length && !before.isCoat;
    if (part.isRemoved) before.zones.forEach((zone) => { zone.count = undefined; }); // « trois balzanes sauf devant à droite » : toutes, sauf elle
  }
}

/** « c'est marron, pas noir, la tache du dos » : l'endroit, dit à la fin, est celui de la couleur d'avant. */
function placeBefore(part, before) {
  const [colour] = before.filter(({ zones, colours, isRemoved }) => !zones.length && colours.length && !isRemoved);
  if (!colour || !part.isKnownMark || part.colours.length || part.isRemoved || !before.at(-1).isRemoved) return;
  Object.assign(colour, { zones: part.zones, isCoat: false, isKnownMark: true });
  part.isIgnored = true;
}

/** « la queue est blanche au bout » : la queue annonce seulement l'endroit, elle n'attend pas de couleur. */
const isTopic = ({ colours, hasMark, isRemoved, first: { isToo: isSame } }, { first, zones }) => (
  !colours.length && !hasMark && !isRemoved && !isSame && ((first.kind === 'colour' && !first.isAnd) || zones.some(({ isOneHalf }) => isOneHalf))
);

/** « noir, le ventre blanc », « blanc avec des taches noires » : la couleur seule qui vient en premier est celle de sa robe. */
const isCoatFirst = ({ zones, hasMark, first }, others) => (
  !zones.length && !hasMark && !first.isOf && others.some((part) => part.zones.length || part.hasMark)
);

/** Ce qu'un morceau doit à ceux d'à côté : son endroit, sa couleur, ou plus rien à dire. */
function relate(part, i, parts) {
  if (i === 0) {
    part.isCoat ||= isCoatFirst(part, parts.slice(1));
    return;
  }
  const before = parts[i - 1];
  readException(part, before);
  colourThem(part, parts.slice(0, i));
  findPlace(part, before);
  denyColour(part, before);
  skipOtherName(part, before);
  if (i === parts.length - 1) placeBefore(part, parts.slice(0, i));
  findColour(part, before);
  findMark(part, before);
}

/**
 * Ce que veut dire une phrase : les ordres pour le jeu, et ce qui manque pour en faire un de plus. marks : les marques que
 * l'animal a déjà, si on les connaît ; la dernière est celle dont on parle (« non, l'autre oreille »).
 */
export function readWords(text, marks = null) {
  const said = readTokens(text);
  const known = putLast(marks ?? [], said);
  const words = settleIdioms([...remind(known), ...said]);
  const heads = readHeads(words);
  const parts = splitParts(heads.filter(({ isReminder }) => !isReminder)).map(describe);
  parts.forEach((part, i) => { part.isIgnored ||= !!parts[i + 1] && isTopic(part, parts[i + 1]); });
  parts.forEach(relate);
  settleUsual(parts);
  const isUndone = heads.some(({ isReminder, isRemoved }) => isReminder && isRemoved);
  const isSaid = isUndone || parts.some(({ zones, colours }) => zones.length && colours.length) || words.some(({ isFix }) => isFix);
  const isOnlyTalk = !isSaid && isStory(words);
  const read = marks && !isOnlyTalk ? readCorrections(parts, { marks: known, words, isUndone }) : parts.map(readPart);
  const orders = read.flatMap((part) => part.orders);
  // « noire et feu, avec les pattes feu » : on sait déjà où va le feu.
  const isKnown = ({ heard }) => heard.color && orders.some(({ do: what, color }) => what === 'add' && color === heard.color);
  const missing = isOnlyTalk && !orders.length ? undefined : read.map((part) => part.missing).find((lost) => lost && !isKnown(lost));
  return missing ? { orders, ...missing } : { orders, lacks: orders.length ? null : 'all' };
}
