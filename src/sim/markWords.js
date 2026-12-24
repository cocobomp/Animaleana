// Comprend ce qu'un enfant écrit ou dicte sur les marques de son animal (« tu as oublié une tâche noir sur l'oreil »), en
// français ou en anglais, sans Internet. Règle pure : une phrase entre, des ordres sortent.
//
// readWords(texte) → { orders, lacks, heard } :
// - orders : ajouter une tache (add), l'enlever (remove), la retailler (resize), changer la robe (coat, shade) ou les yeux (eyes) ;
// - lacks : ce qui manque pour en faire un, 'place', 'colour' ou 'all' (rien compris), sinon null ;
// - heard (s'il manque l'endroit ou la couleur) : ce qui a été compris quand même.
//
// Le chemin d'une phrase : ses mots (markTokens), les tournures (markIdioms), les endroits et les couleurs (markHeads), qui
// va avec qui (markParts), les ordres (markOrders). Les mots eux-mêmes sont dans markVocabulary, les fautes dans markSpelling.

import { readHeads } from './markHeads.js';
import { settleIdioms } from './markIdioms.js';
import { readPart } from './markOrders.js';
import { splitParts } from './markParts.js';
import { readTokens } from './markTokens.js';

/** Les mots qui parlent peut-être de la tache et non de l'animal (« elle est trop grande », « it's too big »). */
const MARK_PRONOUNS = ['elle', 'it'];

/** Un morceau de phrase, résumé : ses endroits, ses couleurs, et ce qu'on en dit. */
function describe(heads) {
  const has = (key) => heads.some((head) => head[key]);
  const [first, last] = [heads[0], heads.at(-1)];
  const [zones, colours] = ['zone', 'colour'].map((kind) => heads.filter((head) => head.kind === kind));
  const size = heads.map((head) => head.size).filter(Boolean).at(-1);
  const hasMark = has('hasMark') || has('isMarking');
  const isAboutMark = hasMark || colours.length > 0 || (first.kind === 'bare' && (!first.who || MARK_PRONOUNS.includes(first.who)));
  return {
    first,
    zones,
    colours,
    hasMark,
    isNewMark: has('hasMark') && !has('isSame'),
    size: size ?? (has('isWhole') ? 'l' : 'm'),
    shade: !zones.length && !hasMark && first.isCompared && first.tone,
    isLine: has('isLine'),
    isAround: has('isAround'),
    isCoat: !!first.isCoat,
    isNone: !!last.isNone,
    isRemoved: !!last.isRemoved,
    isResized: !!size && !!last.isCompared && isAboutMark,
    // « il a de grandes oreilles », « pas noire » : rien à peindre ni à enlever.
    isIgnored: last.isRemoved ? !zones.length && !last.isNone : !!size && !isAboutMark && !first.isOn,
  };
}

const isLinked = ({ isAnd, isStop }) => isAnd || isStop;

/** « l'oreille n'est pas noire, elle est blanche » : l'endroit est celui qu'on vient de dire, et l'ancienne couleur s'oublie. */
function findPlace(part, before) {
  if (part.zones.length || part.isRemoved || !part.colours.length) return;
  const isCorrected = before.isRemoved && !before.isNone;
  const { who, isBut, isIs } = part.first;
  if (isBut && isCorrected) part.isCoat = before.isCoat; // « il n'est pas noir mais brun »
  if (!before.zones.length || (part.isCoat ? !isCorrected || who === 'animal' : !isBut && !isIs && !before.isRemoved)) return;
  part.zones = before.zones;
  before.isIgnored = before.isRemoved || isIs;
}

/** « … et sur le dos », « pas sur la droite » : la couleur est celle qu'on vient de dire. */
function findColour(part, before) {
  const { isAnd, isOn, isBut } = part.first;
  const isGoingOn = isAnd || isOn || isBut || part.isRemoved;
  if (!part.zones.length || part.colours.length || part.isNone || part.isResized || part.isNewMark || !isGoingOn) return;
  part.colours = before.colours;
}

/** « sauf la gauche » : à enlever, si on vient d'en mettre. « Enlève tout sauf… » ne peut pas se dire au jeu : on ne touche à rien. */
function readException(part, before) {
  if (!part.first.isExcept) return;
  if (before.isRemoved) {
    before.isIgnored = true;
    part.isIgnored = true;
  } else if (!part.colours.length && !before.isCoat) {
    part.isRemoved = true;
    part.colours = before.colours;
  }
}

/** « la queue est blanche au bout » : la queue annonce seulement l'endroit, elle n'attend pas de couleur. */
function isTopic(part, after) {
  return !part.colours.length && !part.hasMark && !part.isRemoved && after.first.kind === 'colour' && !isLinked(after.first) && after.zones.length > 0;
}

/** Ce qu'un morceau doit à celui d'avant : son endroit, sa couleur, ou plus rien à dire. */
function relate(part, i, parts) {
  if (i === 0) return;
  const before = parts[i - 1];
  if (isTopic(before, part)) before.isIgnored = true;
  readException(part, before);
  findPlace(part, before);
  findColour(part, before);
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
