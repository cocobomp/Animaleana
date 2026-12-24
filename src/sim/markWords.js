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

import { readHeads } from './markHeads.js';
import { settleIdioms } from './markIdioms.js';
import { readPart } from './markOrders.js';
import { splitParts } from './markParts.js';
import { readTokens } from './markTokens.js';

/** Les mots qui parlent peut-être de la tache et non de l'animal (« elle est trop grande », « it's too big »). */
const MARK_PRONOUNS = ['elle', 'it'];
/** … et ceux qui parlent peut-être d'un endroit (mais « he », « she », c'est toujours l'animal). */
const PLACE_PRONOUNS = ['il', ...MARK_PRONOUNS];

/** Un morceau de phrase, résumé : ses endroits, ses couleurs, et ce qu'on en dit. */
function describe(heads) {
  const has = (key) => heads.some((head) => head[key]);
  const [first, last] = [heads[0], heads.at(-1)];
  const [zones, colours] = ['zone', 'colour'].map((kind) => heads.filter((head) => head.kind === kind));
  const size = heads.map((head) => head.size).filter(Boolean).at(-1);
  // « toute l'oreille » en grand, « le bout de l'oreille » en petit.
  const usualSize = (has('isWhole') && 'l') || (has('isSmallTip') && 's') || 'm';
  const hasMark = has('hasMark') || has('isMarking');
  const isAboutMark = hasMark || colours.length > 0 || (first.kind === 'bare' && (!first.who || MARK_PRONOUNS.includes(first.who)));
  return {
    first,
    zones,
    colours,
    hasMark,
    isNewMark: has('hasMark') && !has('isSame'),
    size: size ?? usualSize,
    shade: !zones.length && !hasMark && first.isCompared && first.tone,
    isLine: has('isLine'),
    isAround: has('isAround') || has('isNear'), // « autour des yeux », « au-dessus des yeux »
    isCoat: !!first.isCoat,
    isNone: !!last.isNone,
    isRemoved: !!last.isRemoved,
    isResized: !!size && !!last.isCompared,
    // « il a de grandes oreilles », « pas noire » : rien à peindre ni à enlever.
    isIgnored: last.isRemoved ? !zones.length && !last.isNone : !!size && !isAboutMark,
  };
}

/** « pas de noir sur sa queue, elle est blanche » : sa queue ; « pas de blanc sur ses pattes, il est noir » : l'animal. */
const isAboutPlace = ({ first }, { zones }) => PLACE_PRONOUNS.includes(first.who) && zones.length === 1 && !zones[0].isMany;

/** « l'oreille n'est pas noire, elle est blanche » : l'endroit est celui qu'on vient de dire, et l'ancienne couleur s'oublie. */
function findPlace(part, before) {
  if (part.zones.length || !part.colours.length) return;
  const { isBut, isIs } = part.first;
  if (isBut) part.isCoat = before.isCoat; // « il n'est pas noir mais brun »
  const isSamePlace = part.isCoat ? before.isRemoved && (!before.isNone || isAboutPlace(part, before)) : isIs || before.isRemoved;
  if (!before.zones.length || !isSamePlace) return;
  part.zones = before.zones;
  before.isIgnored = before.isRemoved || isIs;
}

/** « … et sur le dos », « pas sur la droite » : la couleur est celle qu'on vient de dire, sauf si c'est celle de sa robe. */
function findColour(part, before) {
  const { isAnd, isOn, isToo } = part.first;
  const isGoingOn = isAnd || isOn || isToo || part.isRemoved || before.isRemoved;
  const isMissing = !part.colours.length && !part.isNone && !part.isNewMark;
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
  if (!part.first.isExcept) return;
  if (before.isRemoved) {
    before.isIgnored = true;
    part.isIgnored = true;
  } else {
    part.isRemoved = !part.colours.length && !before.isCoat;
  }
}

/** « la queue est blanche au bout » : la queue annonce seulement l'endroit, elle n'attend pas de couleur. */
const isTopic = ({ colours, hasMark, isRemoved }, { first }) => (
  !colours.length && !hasMark && !isRemoved && first.kind === 'colour' && !first.isAnd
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
  if (isTopic(before, part)) before.isIgnored = true;
  readException(part, before);
  findPlace(part, before);
  findColour(part, before);
  findMark(part, before);
}

/** Ce que veut dire une phrase : les ordres pour le jeu, et ce qui manque pour en faire un de plus. */
export function readWords(text) {
  const parts = splitParts(readHeads(settleIdioms(readTokens(text)))).map(describe);
  parts.forEach(relate);
  const read = parts.map(readPart);
  const orders = read.flatMap((part) => part.orders);
  const missing = read.map((part) => part.missing).find(Boolean);
  return missing ? { orders, ...missing } : { orders, lacks: orders.length ? null : 'all' };
}
