// Les mots importants d'une phrase : les endroits et les couleurs, chacun avec ce qui s'y rapporte (sa taille, son côté,
// « enlève », « pas »…) et ce qui le relie au précédent (« et », « sur », « mais »…). (src/sim/markWords.js)

import { PLACE_READERS } from './markPlaces.js';
import { forgetArticle, hasSides, isStatement, lastHead, lastZone, push, pushAgain, pushBare, separate, startReading, upcoming } from './markReading.js';

const OTHER_SIZE = { s: 'l', m: 'm', l: 's' };
/** « trop noir » : à éclaircir ; « trop blanc » : à foncer. */
const TONES = { black: -1, darkGrey: -1, chocolate: -1, white: 1, cream: 1, lightGrey: 1 };

function readArticle(state, { isMany, count, isNew, isSome }) {
  const { next, scope } = state;
  // « pas de tache sur le dos et une tache noire… » : la nouvelle tache, elle, est à mettre.
  if (isNew && (next.isAnd || next.isStop) && scope?.isUsed) state.scope = null;
  if (next.isMany === undefined) Object.assign(next, { isMany, isNew: isNew || isSome });
  next.count ??= count;
}

function readOf(state, token) {
  state.next.isOf = true;
  readArticle(state, token);
}

function readOn(state, token) {
  const { next } = state;
  // « … et une petite sur l'oreille » : une tache de la même couleur.
  if (next.isNew) Object.assign(next, { hasMark: true, isSame: true });
  Object.assign(next, { isOn: true, who: undefined });
  readArticle(state, token);
}

/** « il a », « he has » : ce qui suit n'est pas la couleur de toute sa robe. (En anglais, « a » est aussi un article.) */
function readHas(state, token) {
  state.next.who = undefined;
  if (!['article', 'on'].includes(upcoming(state)?.kind)) readArticle(state, token);
}

/** « c'est pas noir, c'est marron » : « pas » ne va pas plus loin. */
function readIs(state, token) {
  const { scope, tokens, at } = state;
  if (scope?.isShort && scope.isUsed && isStatement(token, at, tokens)) state.scope = null;
  state.next.isIs = true;
}

function readStop(state, { isHard }) {
  separate(state, { isStop: true });
  if (state.scope?.isUsed && (isHard || state.scope.isShort)) state.scope = null;
}

/** « mais », « sauf » : et « enlève » ou « pas » ne portent plus. */
function turn(state, link) {
  separate(state, { isCut: true, ...link });
  state.scope = null;
}

function readRemove(state) {
  separate(state, {});
  state.scope = { isNone: true };
}

/** « mets », « fait » : ce n'est plus enlever (sauf « don't put »), et ce n'est pas lui (« il fait noir » : la nuit). */
function readPut(state) {
  if (state.scope?.isUsed || !state.scope?.isShort) state.scope = null;
  state.next.who = undefined;
}

function readUnknown(state) {
  const isItsName = state.tokens[state.at - 1]?.kind === 'subject' && upcoming(state)?.kind === 'is'; // « mon chien Rex est noir »
  if (!isItsName) state.next.who = undefined;
  forgetArticle(state.next);
}

/** « une tache », « une petite ligne » : ce qui suit la décrit, ce n'est plus l'animal. */
function readMark(state, { isLine, size, isMany }) {
  const { next, tokens, at } = state;
  const isAfterColour = tokens[at - 1]?.kind === 'colour' && tokens[at - 1].isEnglish; // « a black spot »
  const described = isAfterColour ? state.heads.at(-1) : next;
  Object.assign(described, { hasMark: true, isLine, size: described.size ?? size });
  Object.assign(next, { hasMarks: next.isMany ?? (isMany || next.isWhole), who: undefined, isWhole: undefined });
  forgetArticle(next);
  state.isApart = true;
}

/** « a black and white dog » : la première des couleurs qui finissent la liste. */
const firstOfColours = (heads) => heads[heads.map(({ kind }) => kind === 'colour').lastIndexOf(false) + 1];

/** L'animal ou son poil : la couleur qui suit (ou l'adjectif anglais qui précède) est celle de sa robe. (« elles » : ses oreilles.) */
function readSubject(state, token) {
  const before = state.tokens[state.at - 1];
  if (before?.typed === 'des') {
    readMark(state, {}); // « des poils blancs »
    return;
  }
  pushBare(state);
  if (token.isPronoun && !['qu', 'que', 'that'].includes(before?.typed)) state.scope = null;
  if (before?.kind === 'colour' && before.isEnglish && !token.isPronoun) firstOfColours(state.heads).isCoat = true;
  if (!token.isMany) state.next.who = token.isPronoun ? token.typed : 'animal';
  forgetArticle(state.next);
  state.isApart = true;
}

/** Une taille se dit avant (« une petite tache ») ou après (« la tache est petite »). */
function readSize(state, { size, isCompared }) {
  const { next } = state;
  const isAhead = ['zone', 'colour', 'tone', 'mark'].includes(upcoming(state)?.kind);
  const target = (isAhead ? undefined : lastHead(state)) ?? next;
  const isMeasured = !!(isCompared || next.degree || (next.isIs && !next.who)); // « elle est petite » : l'animal, pas sa tache
  Object.assign(target, { size: next.degree === -1 ? OTHER_SIZE[size] : size, isCompared: isMeasured });
  next.degree = undefined;
}

/** « clair », « foncé » : la couleur voisine (« gris clair », « light grey »), ou toute la robe (« il est trop foncé »). */
function readTone(state, { tone, isCompared, isEnglish }) {
  const { next } = state;
  const after = upcoming(state)?.kind;
  if (after === 'unknown' && !next.degree && !isCompared) return; // « it is dark outside », « il est clair que… »
  const isAhead = isEnglish && after === 'colour'; // « his tail is light grey »
  const target = (isAhead ? undefined : lastHead(state)) ?? next;
  Object.assign(target, { tone: next.degree === -1 ? -tone : tone, isCompared: !!(isCompared || next.degree || (next.isIs && !isAhead)) });
  next.degree = undefined;
}

/** « une oreille noire et une blanche » : l'autre oreille, pas la même. */
function isSecondOne(state) {
  const { isNew, isAnd, hasMark } = state.next;
  const zone = lastZone(state);
  const isNamedAfter = ['zone', 'tip', 'mark'].includes(upcoming(state, ['tone', 'side', 'end'])?.kind);
  return isNew && isAnd && !hasMark && zone && hasSides(zone) && !isNamedAfter && !state.heads.some((head) => head.hasMark);
}

function pushColour(state, { color, eye, eyes, isEnglish }) {
  const { who, hasMark, isWhole, count } = state.next;
  if (isSecondOne(state)) pushAgain(state, { isOther: true, isMany: false });
  push(state, { kind: 'colour', color, eye, eyes, isEnglish, isCoat: !hasMark && !!(who || isWhole) });
  if (isEnglish) state.next.count = count; // « two white paws »
}

/** Une couleur ; « trop de blanc » en veut moins, « plus de blanc » en veut plus, « trop noir » veut dire trop foncé. */
function readColour(state, token) {
  const { degree, isOf, size } = state.next;
  const isAmount = isOf || upcoming(state)?.kind === 'on';
  const tone = TONES[token.color];
  if (degree && !isAmount && tone) readTone(state, { tone });
  else if (!degree || isAmount || degree === 1) {
    if (degree) state.next.size = size ?? (degree === 1 ? 'l' : 's');
    pushColour(state, token);
  }
}

/** Ce qu'on fait de chaque genre de mot (les autres ne comptent pas). */
const READERS = {
  ...PLACE_READERS,
  article: readArticle, of: readOf, on: readOn, has: readHas, is: readIs, stop: readStop, remove: readRemove, put: readPut, unknown: readUnknown,
  mark: readMark, subject: readSubject, coat: readSubject, size: readSize, tone: readTone, colour: readColour,
  and: (state) => separate(state, { isAnd: true }),
  but: (state) => turn(state, { isBut: true }),
  except: (state) => turn(state, { isExcept: true }),
  same: ({ next }) => forgetArticle(next),
  not: (state, { isNone }) => { state.scope = { isNone, isShort: true }; },
  whole: ({ next }) => { next.isWhole = true; },
  degree: ({ next }, { degree }) => { next.degree = degree; },
  between: ({ next }) => { next.isBetween = true; },
  around: ({ next }) => {
    next.isAround = true;
    forgetArticle(next);
  },
};

/** Les endroits et les couleurs d'une phrase, dans l'ordre où ils sont dits. */
export function readHeads(tokens) {
  const state = startReading(tokens);
  tokens.forEach((token, at) => {
    state.at = at;
    READERS[token.kind]?.(state, token);
  });
  pushBare(state);
  const last = state.heads.at(-1);
  if (last && state.next.side) last.side ??= state.next.side;
  // « la tache de l'oreille, enlève-la » : « enlève » tout à la fin parle de ce qui précède.
  if (last && state.scope && !state.scope.isUsed && !state.scope.isShort) Object.assign(last, { isRemoved: true, isNone: true });
  return state.heads;
}
