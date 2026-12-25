// Les mots importants d'une phrase : les endroits et les couleurs, chacun avec ce qui s'y rapporte (sa taille, son côté,
// « enlève », « pas »…) et ce qui le relie au précédent (« et », « sur », « mais »…). (src/sim/markWords.js)

import { PLACE_READERS } from './markPlaces.js';
import {
  NOWHERE, endNot, endRemove, forgetArticle, isStatement, lastHead, lastZone, push, pushBare, pushOther, readNewSentence, separate, startClause,
  startReading, upcoming,
} from './markReading.js';
import { neighbour } from './markRules.js';

const OTHER_SIZE = { s: 'l', m: 'm', l: 's' };
/** « trop noir » : à éclaircir ; « trop blanc » : à foncer. */
const TONES = { black: -1, darkGrey: -1, chocolate: -1, white: 1, cream: 1, lightGrey: 1 };

function readArticle(state, { kind, isMany, count, isNew }) {
  const { next } = state;
  next.hasArticle = true;
  if (kind === 'article') next.degree = undefined; // « encore une tache » : une de plus, et non une plus grande
  // « pas de tache sur le dos et une tache noire… » : la nouvelle tache, elle, est à mettre.
  if (isNew && !next.isOn && !next.isOf && (state.scope?.isPassed || state.scope?.isUsed)) state.scope = null;
  if (next.isMany === undefined) Object.assign(next, { isMany, isNew });
  next.count ??= count;
}

/** « both of his paws », « le tour de l'œil », « right side of his face » : le même endroit, et non « … de ses pattes ». */
function isPartOf({ tokens, at }) {
  const before = tokens[at - 1];
  if (before?.isEnglish && (before.kind === 'whole' || before.count || before.typed === 'one' || before.isMany)) return true;
  const isNoun = ['article', 'side', undefined].includes(tokens[at - 2]?.kind); // mais « noir autour de l'œil »
  return before?.kind === 'side' || (['around', 'coat'].includes(before?.kind) && isNoun);
}

function readOf(state, token) {
  const before = state.tokens[state.at - 1];
  if (token.typed === 'en' && before?.kind === 'article' && !before.isNew) { // « mets-la en marron »
    forgetArticle(state.next);
    return;
  }
  state.next.isSome = ['has', 'put', 'forgot'].includes(before?.kind); // « il a des chaussettes »
  if (!state.isTip && !isPartOf(state)) state.next.isOf = true; // « le bout de la queue » : le « de » est celui du bout
  readArticle(state, token);
}

function readOn({ next, tokens, at }, { isAt, isNear = next.isNear, isUpTo = next.isUpTo }) {
  // « … et une petite sur l'oreille » : une tache de la même couleur.
  if (next.isNew || next.count) {
    Object.assign(next, { hasMark: true, isSame: true });
    forgetArticle(next);
  }
  const before = tokens[at - 1];
  const isIt = before?.typed === 'it' || (before?.kind === 'article' && !before.isNew); // « mets-la sur le dos », « put it on… »
  Object.assign(next, { isOn: true, isAt, isNear, isUpTo, isIt, who: undefined });
}

/** « il a », « he has », « she's got » : ce qui suit n'est pas la couleur de toute sa robe. (En anglais, « a » est aussi un article.) */
function readHas(state, token) {
  const { next } = state;
  if (token.typed === 'a' && next.isIs && !next.who?.startsWith('il')) { // « it's more like a dark grey »
    readArticle(state, token);
    return;
  }
  if (token.typed !== 'a') next.isIs = false;
  const isSaid = next.who || token.typed === 'ya' || tokensBefore(state, 1)?.kind === 'unknown'; // « mon haflinger a… », « il y a… »
  if (isSaid && !next.isOnly) startClause(state);
  Object.assign(next, { isHas: true, isWorn: !!next.who });
  if (!next.isIs) next.who = undefined; // mais « he is a light brown colour »
  readArticle(state, token);
}

function readIs(state, token) {
  const { scope, tokens, at } = state;
  const isDenied = tokens[at - 1]?.kind === 'not'; // « elle ne doit pas être noire »
  // « c'est pas noir, c'est marron », « c'est pas ça, la tache est blanche »
  if (scope?.isShort && !isDenied && isStatement(token, at, tokens)) state.scope = null;
  // « le nez et le ventre sont feu » : les deux
  const [first, last] = state.heads.slice(-2);
  if (['sont', 'are'].includes(token.typed) && last?.isAnd && !last.isMany && last === lastHead(state) && [first, last].every(({ kind }) => kind === 'zone')) last.isJoined = true;
  state.next.isIs = true;
}

function readStop(state, { isHard }) {
  separate(state, {});
  if (isHard) state.isSentence = true;
  if (isHard || state.scope?.isShort) state.scope = null;
}

/** « noir avec les pattes blanches » : la couleur seule avant « avec » n'est pas pour les pattes. */
function readAnd(state, { isWith, isCopy }) {
  const isCut = isWith && state.heads.every(({ kind, hasMark, isReminder }) => isReminder || (kind === 'colour' && !hasMark));
  separate(state, { isAnd: true, isWith, isCut, isSame: isCopy, ...(isWith ? { isIs: false, who: undefined } : {}) }); // « … qui descend sur le nez » : la même
}

/** « mais », « sauf » : et « enlève » ou « pas » ne portent plus. */
function turn(state, link) {
  separate(state, { isCut: true, ...link });
  state.scope = null;
}

/** « mets », « fait » : ce n'est plus enlever (sauf « don't put »), et ce n'est pas lui (« il fait noir » : la nuit). */
function readPut(state) {
  if (state.scope?.isUsed) state.scope = null;
  const isRelative = state.next.isOnly || tokensBefore(state, 1)?.typed === 'qui'; // « l'oreille que t'as faite en noir », « … qui fait le tour du cou »
  if (!isRelative) startClause(state);
  state.next.who = undefined;
}

/** « il a le front brun enlève la tache… » (mais « take the white off his paws ») ; « … faut la virer » : ce qui précède. */
function readRemove(state, { isAfter, isBackward, isMany }) {
  const { heads } = state;
  if (isBackward) {
    const isListed = ({ isAnd, kind }, i) => isMany && isAnd && kind === heads[i - 1]?.kind; // « les taches du dos et du ventre, enlève-les »
    const first = heads.findLastIndex((head, i) => !isListed(head, i));
    heads.slice(first).forEach((head) => Object.assign(head, { isRemoved: true, isNone: true }));
    state.next = {};
    separate(state, {});
    return;
  }
  if (!isAfter) separate(state, {});
  state.scope = { isNone: true };
}

/** « pas noire » ; mais « l'œil droit, rien », « right eye nothing » : ce qui précède. */
function readNot(state, { isNone, typed }) {
  const last = lastHead(state);
  const isAfter = isNone && typed !== 'sans' && last?.kind === 'zone' && ['stop', 'and', 'but', undefined].includes(upcoming(state)?.kind);
  if (isAfter) Object.assign(last, { isRemoved: true, isNone });
  else state.scope = { isNone, isShort: true };
}

/** Un mot inconnu : on ne parle plus de l'animal, sauf dans « il est beau et noir » (mais pas « afraid of the black cat »). */
function readUnknown(state, { isKeep, typed }) {
  const { next, tokens, at } = state;
  const before = tokens[at - 1];
  const after = upcoming(state)?.kind;
  if (isKeep && state.scope?.isUsed) state.scope = null; // « enlève celle de l'oreille et garde celle du dos »
  const isBreed = before?.kind === 'subject' && !before.isPronoun && after === 'colour'; // « un chat européen gris »
  if (next.who && next.isOf) next.isOf = false; // « le chat de mamie est noir »
  else if (!isBreed && (before?.kind !== 'is' || after === 'of')) next.who = undefined;
  if (before?.kind === 'size' && !next.isCompared && after !== 'colour') next.size = undefined; // « mon petit garçon », « petite précision »
  if (typed === 'there' && ['is', 'has'].includes(upcoming(state, ['filler'])?.kind)) startClause(state); // « there should be a black spot… »
  const isAfterAll = !['zone', 'side', 'end', 'tip', 'size', 'colour', 'tone', 'mark', 'unknown'].includes(after); // « jusqu'au milieu » ; mais « sur sa jolie oreille »
  Object.assign(next, { degree: undefined, isWorn: false, isKept: next.isKept || isKeep }, isAfterAll ? NOWHERE : {});
  forgetArticle(next);
}

/** « une tache », « une petite ligne » : ce qui suit la décrit, ce n'est plus l'animal. */
function readMark(state, { isLine, size, isMany }) {
  const { next, tokens, at } = state;
  readNewSentence(state);
  if (next.hasArticle && !next.isNew && !next.isOn && !next.isOf) endNot(state); // « marron, pas noir, la tache du dos »
  const before = tokens[at - 1];
  const isAfterColour = before?.kind === 'colour' && before.isEnglish; // « a black spot »
  const isAfterPlace = before?.kind === 'zone' && before.isEnglish; // « the ear patch »
  const described = ((isAfterColour || isAfterPlace) && lastHead(state)) || next;
  const isShort = (!before || before.isHard) && ['is', 'not', 'degree'].includes(upcoming(state)?.kind); // « tache trop foncée » : celle qui est là
  const isKnownMark = (isShort || [described, next].some(({ hasArticle }) => hasArticle)) && ![described, next].some((word) => word.isNew || word.isMany);
  Object.assign(described, { hasMark: true, isKnownMark, isCoat: false, isLine, isNamed: isAfterColour, size: described.size ?? size });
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

/** « mon chat noir », « j'ai un chat noir », mais pas « il a peur du chat noir », ni « j'ai vu un chat noir », ni « I have brown hair ». */
function isThePet({ tokens, at }, { kind: thing }) {
  const isCompared = tokens.slice(0, at).some(({ kind }) => kind === 'degree'); // « il court plus vite que le chat noir »
  // « elle dit que… », « … et le reste blanc »
  const isEnd = ({ kind, typed }) => kind === 'stop' || (typed === 'que' && !isCompared) || (thing === 'coat' && ['and', 'but'].includes(kind));
  const start = tokens.slice(0, at).map(isEnd).lastIndexOf(true) + 1;
  const isPresenting = ({ kind, typed }, i) => kind === 'unknown' && (PRESENTING.includes(typed) || i === 0); // « voici un chat noir »
  const isPresented = tokens.slice(start, at).every((word, i) => (thing !== 'coat' && isPresenting(word, i)) || !['unknown', 'forgot'].includes(word.kind));
  return isPresented || !!neighbour(tokens, at, -1, ['size', 'colour', 'tone', 'filler', 'subject'])?.isOwn; // mais « ma sœur veut un chat noir »
}

/** « la tache elle est trop grande », « la noire elle est… » : elle, c'est la tache. */
function isAboutMark({ tokens, at }, { typed }) {
  const start = tokens.slice(0, at).map(({ kind }) => kind === 'stop').lastIndexOf(true) + 1;
  const mark = tokens.slice(start, at).map(({ kind }) => kind).lastIndexOf('mark');
  const article = tokens[start + mark - 1];
  return typed === 'elle' && mark > 0 && article.kind === 'article' && !article.isNew;
}

/** L'animal ou son poil : la couleur qui suit (ou l'adjectif anglais qui précède) est celle de sa robe. (« elles » : ses oreilles.) */
function readSubject(state, token) {
  const before = state.tokens[state.at - 1];
  if (isAboutMark(state, token)) {
    endRemove(state); // « efface cette tache, elle… »
    return;
  }
  if (state.next.isOf && lastHead(state)?.kind === 'zone') { // « les pattes de mon chat » : on parle toujours des pattes
    state.next = {};
    return;
  }
  pushBare(state);
  if (before?.kind === 'unknown' && state.tokens[state.at - 2]?.isOwn) return; // « son bidule il est blanc » : pas tout l'animal
  if (before?.typed === 'des') state.next.hasMark = true; // « des poils blancs » : une tache
  if (token.kind === 'subject') state.next.size = undefined; // « ma petite chatte a une tache » : une tache moyenne
  if (token.isPronoun && !['qu', 'que', 'that'].includes(before?.typed)) endRemove(state);
  const isMany = !!token.isMany || state.tokens[state.at + 1]?.typed === 'sont'; // « ses pattes elle sont noires »
  state.next.isThey = !!token.isPronoun && isMany;
  const isIt = token.isPronoun ? !isMany : isThePet(state, token);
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

const tokensBefore = ({ tokens, at }, steps) => tokens[at - steps];

/** Une taille se dit avant (« une petite tache ») ou après (« la tache est petite »). */
function readSize(state, { size, isCompared, isHeight }) {
  const { next } = state;
  if (isHeight && lastZone(state)?.zone !== 'paw') return;
  const degree = takeDegree(next);
  const after = upcoming(state)?.kind;
  const isAhead = ['zone', 'colour', 'tone', 'mark'].includes(after);
  if (isCompared && next.isWorn && !isAhead) return; // « il a grossi »
  const isAlone = !isCompared && !degree && tokensBefore(state, 1)?.kind === 'stop' && ['stop', undefined].includes(after); // « une tache noire (petite) »
  const target = (isAhead ? undefined : lastHead(state)) ?? (isAlone ? state.heads.at(-1) : undefined) ?? next;
  // « elle est petite » : l'animal, pas sa tache ; mais « la liste est trop large, elle est fine »
  const isIt = !next.who || (next.who === 'elle' && state.heads.some((head) => head.isCompared));
  const isMade = next.who === 'it' && tokensBefore(state, 2)?.kind === 'put'; // « make it tiny »
  const isMeasured = !!(isCompared || degree || (next.isIs && isIt) || isMade);
  Object.assign(target, { size: degree === -1 ? OTHER_SIZE[size] : size, isCompared: isMeasured, isStep: !!(isCompared || degree) });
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
  const last = lastHead(state);
  const before = last?.kind === 'zone' && last.isEnglish ? state.heads.at(-2) : last; // « one black ear one brown »
  const isPair = isNew && before?.kind === 'colour' && before.isNew && !before.hasMark; // « deux oreilles, une noire une blanche »
  const isPlacedAfter = ['zone', 'tip', 'mark', 'on', 'around', 'between'].includes(upcoming(state, ['tone', 'side', 'end'])?.kind);
  return (isNew || count) && (isPair || isAnd || isBut || isExcept) && lastZone(state) && !isPlacedAfter;
}

/** « une étoile blanche sur son front noir », « black spots on her white belly » : on ne demande que la tache. */
function isBackground(state, { isEnglish }) {
  const { heads, next, tokens, at } = state;
  const last = lastHead(state);
  const after = upcoming(state, ['tone', 'side', 'end'])?.kind;
  const isOnMark = last?.hasMark || last?.isMarking;
  if (isEnglish) return (next.isOn || next.isAround) && isOnMark && after === 'zone';
  if (next.isOn && isOnMark && after === 'of') return true; // « une tache noire dans le blanc de son ventre »
  const isAfterPlace = ['zone', 'side', 'end'].includes(tokens[at - 1]?.kind);
  return isAfterPlace && last?.isOn && heads.at(-2)?.hasMark && after !== 'on'; // mais « … sur le front, blanche sur le dos »
}

function pushColour(state, { color, eye, eyes, isEnglish }) {
  const { who, hasMark, isWhole, isMany, count, isNew } = state.next;
  if (state.tokens[state.at - 1]?.color === color) return; // « bai brun »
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
  remove: readRemove,
  not: readNot,
  only: (state) => { // « pas noire, seulement le bout », « pas toutes, juste une »
    endNot(state);
    state.next.isOnly = true;
  },
  forgot: (state) => { // « il a mis ses bottes », « il manque… »
    Object.assign(state.next, { isWorn: false, who: undefined });
    startClause(state);
  },
  there: (state) => { state.isZoneApart = false; }, // « pas de tache là » : à l'endroit de la dernière
  too: (state) => { Object.assign(lastHead(state) ?? state.next, { isToo: true }); },
  degree: ({ next }, { degree }) => { next.degree = degree; },
  filler: (state, { isNoun, isFix }) => {
    if (isNoun) forgetArticle(state.next); // « la couleur de ses yeux » : deux yeux
    if (isFix) endNot(state); // « pas noir plutôt gris »
  },
  shape: (state, { isEnglish }) => { Object.assign((isEnglish ? undefined : lastHead(state)) ?? state.next, { isShaped: true }); },
  between: ({ next }) => { Object.assign(next, { isBetween: true, isOn: true }); },
  around: (state) => {
    if (tokensBefore(state, 1)?.kind === 'article') state.isZoneApart = true; // « … le tour de ses yeux est noir »
    state.next.isAround = true;
    forgetArticle(state.next);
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
  state.at = tokens.length;
  endRemove(state);
  return state.heads;
}
