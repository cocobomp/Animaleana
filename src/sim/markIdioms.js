// Les tournures : ce que des mots veulent dire ensemble (« pas mis », « patte de derrière », « il s'appelle Blanche »).
// Chaque règle regarde un mot et ses voisins, et rend le mot, un autre à sa place, ou rien. (src/sim/markWords.js)

import { settleInstead } from './markInstead.js';

const SMALL = ['article', 'of', 'filler', 'only'];
const GOOD = ['bon', 'bonne', 'bons', 'bonnes'];
const SAME = ['aussi', 'egalement', 'pareil', 'too', 'also'];
/** « à côté de », « au-dessus de » : comme « près de ». */
const NEAR = { kind: 'on', isNear: true };

/** Le premier voisin (step : 1 après, -1 avant) qui n'est pas d'un de ces genres. */
function neighbour(tokens, i, step, skipped = SMALL) {
  let at = i + step;
  while (skipped.includes(tokens[at]?.kind)) at += step;
  return tokens[at];
}

const isLeg = (token) => token?.zone === 'leg' || token?.zone === 'paw';
/** « arrière », « devant », « front », « back » : à côté d'une patte, ils disent laquelle. */
const isEndWord = (token) => !!token.end;

/** « ma sœur a les yeux bleus » : ce n'est pas l'animal ; mais « le chat de ma sœur a… », « my sister's cat has… ». */
function skipPerson(token, i, tokens) {
  const after = tokens[i + 1];
  const isSaid = ['is', 'has'].includes(after?.kind) && after.typed !== 's';
  return token.isPerson && isSaid && neighbour(tokens, i, -1)?.kind !== 'subject' ? { ...token, isAside: true } : token;
}

/** « il s'appelle Blanche », « un harnais rouge » : jusqu'à la suite de la phrase, ce n'est pas la couleur de son poil. */
function skipAside(token, i, tokens) {
  const isEnd = ({ kind, isPronoun }) => ['stop', 'and', 'but'].includes(kind) || isPronoun;
  const start = tokens.slice(0, i + 1).map(isEnd).lastIndexOf(true) + 1;
  return tokens.slice(start, i).some(({ isAside }) => isAside) ? [] : token;
}

/** « mon chien Rex est noir » : le mot après l'animal, juste avant « est » ou « a », c'est son nom. */
function skipItsName(token, i, tokens) {
  const isItsName = token.kind === 'unknown' && tokens[i - 1]?.kind === 'subject' && ['is', 'has'].includes(tokens[i + 1]?.kind);
  return isItsName ? [] : token;
}

/** « Caramel a le dos noir » : une couleur en tête de phrase, qui « a » ou « est » d'une autre, c'est l'animal. */
function readPetName(token, i, tokens) {
  const isName = i === 0 && token.kind === 'colour' && ['a', 'has', 'est', 'is'].includes(tokens[1]?.typed)
    && tokens.slice(2).some(({ kind }) => kind === 'colour');
  return isName ? { kind: 'subject' } : token;
}

/** « une tache noire a l'oreille » : « à », sans son accent (mais « il a l'oreille noire »). */
function fixAt(token, i, tokens) {
  const place = neighbour(tokens, i, 1);
  const isPlace = place?.kind === 'zone' && !place.isMarking; // mais « sa patte a une chaussette »
  return token.typed === 'a' && tokens[i - 1]?.kind !== 'subject' && isPlace ? { kind: 'on', isAt: true } : token;
}

/** « son né », « le do » : un petit mot qui, après « le » ou « son », en cache un autre. */
const SHORT_WORDS = new Map([['ne', 'muzzle'], ['do', 'back'], ['coup', 'neck']]);
function fixShortWord(token, i, tokens) {
  const zone = SHORT_WORDS.get(token.typed);
  const before = tokens[i - 1];
  const isNoun = before?.kind === 'article' || (before?.typed === 'du' && token.typed !== 'coup'); // mais « du coup, … »
  return zone && isNoun ? { kind: 'zone', zone } : token;
}

/** « il et noir », « une noire é une blanche » : « et » et « est » s'entendent pareil. */
function fixIs(token, i, tokens) {
  const [before, after] = [tokens[i - 1], tokens[i + 1]];
  if (token.kind === 'and' && before?.isPronoun) return { kind: 'is' };
  return token.typed === 'e' && after?.kind === 'article' && before?.typed !== 'c' ? { kind: 'and' } : token;
}

/** « il n'a plus de blanc », « je veux plus la tache » : ce « plus » veut dire « pas ». */
function readNoMore(token, i, tokens) {
  if (token.typed !== 'plus') return token;
  const [before, after] = [tokens[i - 1], tokens[i + 1]];
  const isNegated = neighbour(tokens, i, -1, ['is', 'has', 'put', 'unknown'])?.kind === 'ne';
  const isGone = ['has', 'put'].includes(before?.kind) && after?.kind === 'article' && !after.isNew;
  return isNegated || isGone ? { kind: 'not' } : token;
}

/** « tu n'as pas mis », « on voit pas », « y a pas la tache », « il n'a pas sa tache » : c'est la demander, pas l'enlever. */
function skipForgotten(token, i, tokens) {
  const [before, after] = [tokens[i - 1], tokens[i + 1]];
  const isForgotten = before?.kind === 'forgot' || after?.kind === 'forgot' || (after?.kind === 'put' && before?.typed !== 'do');
  const isThere = before?.typed === 'ya' || tokens[i - 2]?.typed === 'y';
  const thing = [before, after].some((word) => word?.kind === 'has') ? neighbour(tokens, i, 1, ['has']) : undefined;
  const isAbsent = thing?.isOwn || (isThere && thing?.kind === 'article');
  return token.kind === 'not' && (isForgotten || isAbsent) ? [] : token;
}

/** « il y a une tache en trop » : à enlever. */
const readSpare = (token, i, tokens) => (token.typed === 'trop' && tokens[i - 1]?.typed === 'en' ? { kind: 'remove' } : token);

/** « pas du tout », « not at all » : ce n'est pas « tout ». */
const skipAtAll = (token, i, tokens) => (token.kind === 'whole' && ['du', 'at'].includes(tokens[i - 1]?.typed) ? [] : token);

/** « pas de » enlève ; « pas très grande » veut dire petite ; « pas assez grande », « pas assez de blanc » : il en faut plus. */
function readNot(token, i, tokens) {
  if (token.kind !== 'not' || token.isNone) return token;
  const after = tokens[i + 1];
  const measured = neighbour(tokens, i, 1, ['filler', 'degree']);
  if ([after, tokens[tokens.indexOf(measured) + 1]].some((word) => word?.kind === 'enough')) return { kind: 'degree', degree: 1 };
  const isShade = measured?.kind === 'tone' && tokens[tokens.indexOf(measured) + 1]?.kind !== 'colour'; // mais « not light grey »
  if (measured?.kind === 'size' || isShade) return { kind: 'degree', degree: -1 };
  // « c'est pas du noir », « pas du noir mais du blanc » : une autre couleur
  const isOther = after?.typed === 'du' && (tokens[i - 1]?.kind === 'is' || tokens.slice(i).some(({ kind }) => kind === 'but'));
  return { ...token, isNone: (after?.kind === 'of' && !isOther) || after?.typed === 'have' };
}

/** « plus noir que blanc », « brown rather than black » : la première couleur, et pas la deuxième. */
function readThan(token, i, tokens) {
  const isThan = (at) => ['que', 'than'].includes(tokens[at]?.typed)
    && [1, -1].every((step) => ['colour', 'tone'].includes(neighbour(tokens, at, step)?.kind));
  if (isThan(i)) return { kind: 'not' };
  return token.kind === 'degree' && isThan(i + 2) ? [] : token;
}

/** « pas la bonne oreille », « pas que noir » : c'est faux, ou ce n'est pas tout, mais il n'y a rien à enlever. */
function skipWrong(token, i, tokens) {
  const isEmpty = tokens[i + 1]?.kind === 'only' || GOOD.includes(neighbour(tokens, i, 1)?.typed);
  return token.kind === 'not' && isEmpty ? [] : token;
}

/** « mais que derrière », « but only the front ones » : comme « que derrière ». */
const skipButOnly = (token, i, tokens) => (token.kind === 'but' && tokens[i + 1]?.kind === 'only' ? [] : token);

/** « that's not right » : c'est faux, ce n'est pas le côté droit. */
function skipRight(token, i, tokens) {
  const isPlace = (word) => ['zone', 'end', 'side'].includes(word?.kind);
  const isSide = tokens.slice(0, i).some(isPlace) || isPlace(tokens[i + 1]);
  return token.typed === 'right' && ['is', 'not'].includes(tokens[i - 1]?.kind) && !isSide ? [] : token;
}

/** « that's fine », « black is fine » : c'est bien comme ça ; mais « sa liste est fine ». */
function skipFine(token, i, tokens) {
  const isEnglish = tokens.slice(0, i).some((word) => word.isEnglish);
  return token.typed === 'fine' && tokens[i - 1]?.kind === 'is' && isEnglish ? [] : token;
}

/** « derrière l'oreille », « l'arrière de la tête » : une partie d'un autre endroit, et pas son derrière. */
function readPart(token, i, tokens) {
  if (!token.isPart || neighbour(tokens, i, 1, [...SMALL, 'side'])?.kind !== 'zone') return token;
  const isPlaced = ['on', 'of'].includes(neighbour(tokens, i, -1, ['article'])?.kind); // « à l'arrière de », « en dessous de »
  if (tokens[i + 1].kind === 'of') return isPlaced ? NEAR : { kind: 'unknown' };
  return token.isBehind && !SMALL.includes(tokens[i - 1]?.kind) ? { kind: 'on' } : token;
}

/** « le côté gauche de la tête », « à côté de l'œil », « du mauvais côté » : ce n'est pas son flanc. */
function skipSideWord(token, i, tokens) {
  if (!token.isSideWord) return token;
  const before = tokens[i - 1]?.kind;
  const after = tokens.slice(i + 1).filter(({ kind }) => !['side', 'article'].includes(kind));
  if (after[0]?.kind === 'of') return before === 'on' ? NEAR : [];
  return before === 'on' || before === 'unknown' ? [] : token;
}

/** « one white and one black ear » : « one white ear and one black ear ». */
function repeatPlace(token, i, tokens) {
  const isCounted = (word) => word?.kind === 'article' && !!(word.isNew || word.count);
  const isShared = isCounted(tokens[i - 2]) && isCounted(tokens[i + 1]) && [i - 1, i + 2].every((at) => tokens[at]?.kind === 'colour');
  const place = tokens[i + 3];
  return token.kind === 'and' && isShared && place?.kind === 'zone' ? [place, token] : token;
}

/** « patte de derrière », « celles de devant », « front (and back) legs », « l'arrière droite » : quelle patte, et non le derrière. */
function readLegEnd(token, i, tokens) {
  if (!isEndWord(token)) return token;
  const words = tokens.map((word) => (isEndWord(word) ? { ...word, kind: 'end' } : word));
  const [next, second, third] = words.slice(i + 1);
  const end = { kind: 'end', end: token.end };
  if (next?.kind === 'and' && second?.kind === 'end' && isLeg(third) && third.isMany) return [end, third];
  const near = token.isEnglish
    ? neighbour(words, i, 1, ['side', 'size', 'colour', 'article'])
    : neighbour(words, i, -1, ['side', 'colour', 'tone', 'is', 'of', 'end', 'and', 'but', 'except', 'not', 'only', 'filler']);
  const isSided = next?.kind === 'side' && !['end', 'zone'].includes(second?.kind); // mais pas « grey back, left ear »
  // « … et les deux arrière », « … sauf la droite derrière »
  const isCounted = near?.kind === 'article' && (near.isMany || tokens[i - 1].kind === 'side');
  const legAt = tokens.slice(0, i).map(isLeg).lastIndexOf(true);
  // « noires à l'avant et blanches à l'arrière », mais « … et une tache à l'arrière »
  const isAt = tokens[i - 2]?.isAt && !tokens[i - 1].isOwn && !tokens.slice(legAt, i).some(({ kind }) => kind === 'mark');
  const isLeftOut = legAt >= 0 && (isSided || isCounted || isAt);
  if (near?.kind === 'same' || isLeftOut || (isLeg(near) && near.isEnglish === token.isEnglish)) return end;
  return isSided ? { ...token, zone: 'leg' } : token;
}

/** « on joue », « come back », « une tache noire dessus » : ni la joue, ni le dos, si rien autour ne le montre. */
function skipShaky(token, i, tokens) {
  if (!token.isShaky) return token;
  const [before, after] = [tokens[i - 1], tokens[i + 1]];
  if (token.isBehind && tokens[i - 2]?.kind === 'mark') return { kind: 'unknown' };
  const isAnnounced = ['article', 'of', 'on', 'other', 'side', 'colour', 'tone', 'size'].includes(before?.kind);
  const isDescribed = ['side', 'colour', 'tone', 'is'].includes(after?.kind);
  return (isAnnounced && before.isEnglish === token.isEnglish) || isDescribed ? token : { kind: 'unknown' };
}

/** « … et la queue aussi », « … and his tail too » : de la même couleur. (Mais « too dark », « il a aussi une tache ».) */
function readToo(token, i, tokens) {
  const isAfterPlace = ['zone', 'side', 'end'].includes(tokens[i - 1]?.kind);
  const after = tokens[i + 1];
  const isNextArticle = token.typed === 'too' && after?.typed === 'a'; // « … and his tail too a black spot on… »
  const isLast = isNextArticle || !['is', 'has', 'size', 'colour', 'tone'].includes(after?.kind);
  return SAME.includes(token.typed) && isAfterPlace && isLast ? { kind: 'too' } : token;
}

/** « le ciel est bleu », « a red car » : la couleur d'autre chose. (Mais « un machin noir sur l'oreille » est une tache.) */
function skipOtherThings(token, i, tokens) {
  if (token.kind !== 'colour' && token.kind !== 'tone') return token;
  const rest = tokens.slice(i + 1);
  const end = rest.findIndex(({ kind }) => ['stop', 'and', 'but', 'subject', 'is'].includes(kind));
  if (rest.slice(0, end < 0 ? rest.length : end).some(({ kind }) => kind === 'zone' || kind === 'mark')) return token;
  const thing = neighbour(tokens, i, -1, ['is', 'filler', 'whole', 'degree', 'not']);
  const at = tokens.indexOf(thing);
  const isFrenchThing = thing?.kind === 'unknown' && tokens[at - 1]?.kind === 'article' && tokens[at - 2]?.kind !== 'of';
  const isEnglishThing = token.isEnglish && tokens[i + 1]?.kind === 'unknown' && ['article', 'has', 'on'].includes(tokens[i - 1]?.kind);
  return isFrenchThing || isEnglishThing ? [] : token;
}

const RULES = [
  skipPerson, skipAside, skipItsName, readPetName, fixAt, fixShortWord, fixIs, readSpare, skipAtAll, skipFine, skipWrong,
  skipRight, skipButOnly, readNoMore, skipForgotten, readNot, readThan, readPart, skipSideWord, repeatPlace, readLegEnd,
  readToo, skipShaky, skipOtherThings,
];

/** Les mots d'une phrase, une fois les tournures comprises. */
export const settleIdioms = (tokens) => settleInstead(RULES.reduce((list, rule) => list.flatMap(rule), tokens));
