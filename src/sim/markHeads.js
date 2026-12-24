// Les mots importants d'une phrase : les endroits et les couleurs, chacun avec ce qui s'y rapporte (sa taille, son côté,
// « enlève », « pas »…) et ce qui le relie au précédent (« et », « sur », « mais »…). (src/sim/markWords.js)

import { PLACE_READERS } from './markPlaces.js';
import {
  endNot, forgetArticle, isStatement, lastHead, lastZone, push, pushBare, pushOther, readNewSentence, separate, startReading,
  upcoming,
} from './markReading.js';

const OTHER_SIZE = { s: 'l', m: 'm', l: 's' };
/** « trop noir » : à éclaircir ; « trop blanc » : à foncer. */
const TONES = { black: -1, darkGrey: -1, chocolate: -1, white: 1, cream: 1, lightGrey: 1 };

function readArticle(state, { kind, isMany, count, isNew }) {
  const { next } = state;
  next.hasArticle = true;
  if (kind === 'article') next.degree = undefined; // « encore une tache » : une de plus, et non une plus grande
  // « pas de tache sur le dos et une tache noire… » : la nouvelle tache, elle, est à mettre.
  if (isNew && !next.isOn && !next.isOf && (next.isAnd || next.isStop || state.scope?.isUsed)) state.scope = null;
  if (next.isMany === undefined) Object.assign(next, { isMany, isNew });
  next.count ??= count;
}

function readOf(state, token) {
  if (!state.isTip) state.next.isOf = true; // « le bout de la queue » : le « de » est celui du bout
  readArticle(state, token);
}

function readOn({ next }, { isAt, isNear = next.isNear, isUpTo = next.isUpTo }) {
  // « … et une petite sur l'oreille » : une tache de la même couleur.
  if (next.isNew || next.count) {
    Object.assign(next, { hasMark: true, isSame: true });
    forgetArticle(next);
  }
  Object.assign(next, { isOn: true, isAt, isNear, isUpTo, who: undefined });
}

/** « il a », « he has » : ce qui suit n'est pas la couleur de toute sa robe. (En anglais, « a » est aussi un article.) */
function readHas(state, token) {
  const { next } = state;
  Object.assign(next, { isHas: true, isClause: next.isClause || !!next.who });
  if (!next.isIs) next.who = undefined; // mais « he is a light brown colour »
  readArticle(state, token);
}

function readIs(state, token) {
  const { scope, tokens, at } = state;
  const isDenied = tokens[at - 1]?.kind === 'not'; // « elle ne doit pas être noire »
  // « c'est pas noir, c'est marron », « c'est pas ça, la tache est blanche »
  if (scope?.isShort && !isDenied && isStatement(token, at, tokens)) state.scope = null;
  state.next.isIs = true;
}

function readStop(state, { isHard }) {
  separate(state, { isStop: true });
  if (isHard || state.scope?.isShort) state.scope = null;
}

/** « noir avec les pattes blanches » : la couleur seule avant « avec » n'est pas pour les pattes. */
function readAnd(state, { isWith }) {
  const isCut = isWith && state.heads.every(({ kind, hasMark }) => kind === 'colour' && !hasMark);
  separate(state, { isAnd: true, isWith, isCut });
}

/** « mais », « sauf » : et « enlève » ou « pas » ne portent plus. */
function turn(state, link) {
  separate(state, { isCut: true, ...link });
  state.scope = null;
}

/** « mets », « fait » : ce n'est plus enlever (sauf « don't put »), et ce n'est pas lui (« il fait noir » : la nuit). */
function readPut(state) {
  if (state.scope?.isUsed) state.scope = null;
  state.next.who = undefined;
}

/** Un mot inconnu : on ne parle plus de l'animal, sauf dans « il est beau et noir » (mais pas « afraid of the black cat »). */
function readUnknown(state) {
  const { next, tokens, at } = state;
  if (next.who && next.isOf) next.isOf = false; // « le chat de mamie est noir »
  else if (tokens[at - 1]?.kind !== 'is' || upcoming(state)?.kind === 'of') next.who = undefined;
  next.degree = undefined;
  forgetArticle(next);
}

/** « une tache », « une petite ligne » : ce qui suit la décrit, ce n'est plus l'animal. */
function readMark(state, { isLine, size, isMany }) {
  const { next, tokens, at } = state;
  readNewSentence(state);
  const isAfterColour = tokens[at - 1]?.kind === 'colour' && tokens[at - 1].isEnglish; // « a black spot »
  const described = (isAfterColour && lastHead(state)) || next;
  Object.assign(described, { hasMark: true, isCoat: false, isLine, isNamed: isAfterColour, size: described.size ?? size });
  Object.assign(next, { hasMarks: next.isMany ?? isMany, who: undefined, isWhole: undefined });
  forgetArticle(next);
}

/** « a black and white dog » : la première des couleurs qui viennent d'être dites est celle de sa robe. */
function markCoat({ heads }) {
  const first = heads.map(({ kind }) => kind === 'colour').lastIndexOf(false) + 1;
  if (heads[first]) heads[first].isCoat = true;
}

/** Ce qui peut précéder son animal : « c'est un chat noir », « j'ai un chat noir », « i have a black cat ». */
const PRESENTING = ['c', 'j', 'nous', 'i', 'we'];

/** « mon chat noir », « j'ai un chat noir », mais pas « il a peur du chat noir », ni « j'ai vu un chat noir ». */
function isThePet({ tokens, at }) {
  const start = tokens.slice(0, at).map(({ kind }) => kind).lastIndexOf('stop') + 1;
  const before = tokens.slice(start, at);
  const isPresented = before.every(({ kind, typed }) => PRESENTING.includes(typed) || !['unknown', 'forgot'].includes(kind));
  return isPresented || before.some(({ isOwn }) => isOwn);
}

/** L'animal ou son poil : la couleur qui suit (ou l'adjectif anglais qui précède) est celle de sa robe. (« elles » : ses oreilles.) */
function readSubject(state, token) {
  const before = state.tokens[state.at - 1];
  if (state.next.isOf && lastHead(state)?.kind === 'zone') { // « les pattes de mon chat » : on parle toujours des pattes
    state.next = {};
    return;
  }
  pushBare(state);
  if (before?.typed === 'des') state.next.hasMark = true; // « des poils blancs » : une tache
  if (token.isPronoun && !['qu', 'que', 'that'].includes(before?.typed)) state.scope = null;
  state.next.isThey = !!token.isPronoun && !!token.isMany;
  const isIt = token.isPronoun ? !token.isMany : isThePet(state);
  const who = token.isPronoun ? token.typed : 'animal';
  if (isIt && !token.isPronoun && before?.kind === 'colour') markCoat(state); // « a black cat »
  state.next.who = isIt ? who : undefined;
  forgetArticle(state.next);
  state.isApart = true;
}

/** « toute l'oreille » ; mais « noir partout », c'est toute la robe (« il a du noir partout », non). */
function readWhole(state, { isEverywhere }) {
  const before = lastHead(state);
  if (isEverywhere && before?.kind === 'colour' && !before.hasMark && !before.isHas) before.isCoat = true;
  else state.next.isWhole = true;
}

/** « plus », « trop » : pour le mot qui suit, et lui seul. */
function takeDegree(next) {
  const { degree } = next;
  next.degree = undefined;
  return degree;
}

/** Une taille se dit avant (« une petite tache ») ou après (« la tache est petite »). */
function readSize(state, { size, isCompared }) {
  const { next } = state;
  const degree = takeDegree(next);
  const isAhead = ['zone', 'colour', 'tone', 'mark'].includes(upcoming(state)?.kind);
  const target = (isAhead ? undefined : lastHead(state)) ?? next;
  const isMeasured = !!(isCompared || degree || (next.isIs && !next.who)); // « elle est petite » : l'animal, pas sa tache
  Object.assign(target, { size: degree === -1 ? OTHER_SIZE[size] : size, isCompared: isMeasured });
}

/** « clair », « foncé » : la couleur voisine (« gris clair », « light grey »), ou toute la robe (« il est trop foncé »). */
function readTone(state, { tone, isCompared, isEnglish }) {
  const { next } = state;
  if (state.skippedAt === state.at - 1) return; // « … sur son front gris foncé »
  const degree = takeDegree(next);
  const after = upcoming(state)?.kind;
  // « it is dark outside », « il est clair que… », « a spot on his dark back »
  const isElsewhere = ['unknown', 'only'].includes(after) || (isEnglish && after === 'zone');
  const isAlone = state.tokens[state.at - 1]?.kind !== 'colour';
  if (isElsewhere && isAlone && !degree && !isCompared) return;
  const isAhead = after === 'colour'; // « his tail is light grey »
  const target = (isAhead ? undefined : lastHead(state)) ?? next;
  const isMeasured = !!(isCompared || degree || (next.isIs && !isAhead));
  if (isMeasured) next.size = undefined; // « un petit peu plus clair »
  Object.assign(target, { tone: degree === -1 ? -tone : tone, isCompared: isMeasured });
}

/** « une oreille noire et une blanche », « deux pattes blanches et deux noires », « … sauf une noire » : d'autres, pas les mêmes. */
function isSecondOne(state) {
  const { isNew, isAnd, isBut, isExcept, count } = state.next;
  const isPlacedAfter = ['zone', 'tip', 'mark', 'on'].includes(upcoming(state, ['tone', 'side', 'end'])?.kind);
  return (isNew || count) && (isAnd || isBut || isExcept) && lastZone(state) && !isPlacedAfter;
}

/** « une étoile blanche sur son front noir », « black spots on her white belly » : on ne demande que la tache. */
function isBackground(state, { isEnglish }) {
  const { heads, next, tokens, at } = state;
  const last = lastHead(state);
  const after = upcoming(state, ['tone', 'side', 'end'])?.kind;
  if (isEnglish) return (next.isOn || next.isAround) && (last?.hasMark || last?.isMarking) && after === 'zone';
  const isAfterPlace = ['zone', 'side', 'end'].includes(tokens[at - 1]?.kind);
  return isAfterPlace && last?.isOn && heads.at(-2)?.hasMark && after !== 'on'; // mais « … sur le front, blanche sur le dos »
}

function pushColour(state, { color, eye, eyes, isEnglish }) {
  const { who, hasMark, isWhole, isMany, count, isNew } = state.next;
  if (isSecondOne(state)) pushOther(state, isMany);
  push(state, { kind: 'colour', color, eye, eyes, isEnglish, isCoat: !hasMark && !!(who || isWhole) });
  if (isEnglish) Object.assign(state.next, { count, isNew }); // « two white paws »
}

/** Une couleur ; « trop de blanc » en veut moins, « plus de blanc » en veut plus, « trop noir » veut dire trop foncé. */
function readColour(state, token) {
  if (isBackground(state, token)) {
    state.skippedAt = state.at;
    return;
  }
  const { degree, isOf } = state.next;
  const isAmount = isOf || upcoming(state)?.kind === 'on';
  const tone = TONES[token.color];
  if (degree && !isAmount && tone) readTone(state, { tone });
  else if (!degree || isAmount || degree === 1) {
    if (degree) state.next.size = degree === 1 ? 'l' : 's';
    pushColour(state, token);
  }
}

/** Ce qu'on fait de chaque genre de mot (les autres ne comptent pas). */
const READERS = {
  ...PLACE_READERS,
  article: readArticle, of: readOf, on: readOn, has: readHas, is: readIs, and: readAnd, stop: readStop, put: readPut,
  unknown: readUnknown, mark: readMark, subject: readSubject, coat: readSubject, whole: readWhole, size: readSize, tone: readTone,
  colour: readColour,
  but: (state) => turn(state, { isBut: true }),
  except: (state) => turn(state, { isExcept: true }),
  remove: (state, { isAfter }) => { // « il a le front brun enlève la tache… », mais « take the white off his paws »
    if (!isAfter) separate(state, {});
    state.scope = { isNone: true };
  },
  not: (state, { isNone }) => { state.scope = { isNone, isShort: true }; },
  only: endNot, // « pas noire, seulement le bout »
  too: (state) => { Object.assign(lastHead(state) ?? {}, { isToo: true }); },
  degree: ({ next }, { degree }) => { next.degree = degree; },
  filler: ({ next }, { isNoun }) => { if (isNoun) forgetArticle(next); }, // « la couleur de ses yeux » : deux yeux
  between: ({ next }) => { Object.assign(next, { isBetween: true, isOn: true }); },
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
  if (last) last.side ??= state.next.side;
  // « la tache de l'oreille, enlève-la » : « enlève » tout à la fin parle de ce qui précède.
  if (last && state.scope && !state.scope.isShort) Object.assign(last, { isRemoved: true, isNone: true });
  return state.heads;
}
