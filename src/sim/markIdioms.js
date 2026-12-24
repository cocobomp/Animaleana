// Les tournures : ce que des mots veulent dire ensemble (« pas mis », « patte de derrière », « il s'appelle Blanche »).
// Chaque règle regarde un mot et ses voisins, et rend le mot, un autre à sa place, ou rien. (src/sim/markWords.js)

import { settleAside } from './markAside.js';
import { settleInstead } from './markInstead.js';
import { SMALL, neighbour } from './markNeighbour.js';

const GOOD = ['bon', 'bonne', 'bons', 'bonnes'];
const BAD = ['mauvais', 'mauvaise', 'mauve', 'wrong']; // (« mauve oreille » : « mauvaise », mal écrit)
const isPlace = (token) => ['zone', 'end', 'side'].includes(token?.kind);
const SAME = ['aussi', 'egalement', 'pareil', 'too', 'also'];
/** « à côté de », « au-dessus de » : comme « près de ». */
const NEAR = { kind: 'on', isNear: true };

const isLeg = (token) => token?.zone === 'leg' || token?.zone === 'paw';
/** « arrière », « devant », « front », « back » : à côté d'une patte, ils disent laquelle. */
const isEndWord = (token) => !!token.end && !token.isJoint && !token.side; // (« AG » dit tout : l'antérieur gauche)

/** « near fore », « off hind » : les cavaliers anglais disent ainsi la gauche et la droite. */
const RIDER_SIDES = { near: 'left', off: 'right' };
function readRiderSide(token, i, tokens) {
  const isLegNext = tokens[i + 1]?.isEnglish && /^(?:fore|hind)/.test(tokens[i + 1].typed);
  return Object.hasOwn(RIDER_SIDES, token.typed ?? '') && isLegNext ? { kind: 'side', side: RIDER_SIDES[token.typed], isEnglish: true } : token;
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

/** « il et noir », « une noire é une blanche », « ses pattes son noires », « c la gauche » : ce qui s'entend pareil. */
function fixIs(token, i, tokens) {
  const [before, after] = [tokens[i - 1], tokens[i + 1]];
  if (token.kind === 'and' && before?.isPronoun) return { kind: 'is' };
  if (token.typed === 'c' && after && after.kind !== 'is') return [token, { kind: 'is' }];
  const isThey = token.typed === 'son' && (before?.isPronoun || ['zone', 'mark'].includes(before?.kind)) && ['colour', 'tone', 'size', 'degree', 'filler', 'whole'].includes(after?.kind);
  if (isThey) return { kind: 'is', typed: 'sont' };
  return token.typed === 'e' && after?.kind === 'article' && before?.typed !== 'c' ? { kind: 'and' } : token;
}

/** « ces pas la bonne », « its not black », « its dark brown » : « c'est », « it's » (mais « its black ear »). */
function fixItIs(token, i, tokens) {
  const after = tokens[i + 1]?.kind;
  if (['ces', 'ses'].includes(token.typed)) return ['not', 'article'].includes(after) && !tokens[i + 1].count ? [{ kind: 'unknown', typed: 'c' }, { kind: 'is' }] : token;
  if (token.typed !== 'its') return token;
  const end = tokens.findIndex(({ kind }, at) => at > i && ['stop', 'and', 'but', 'is'].includes(kind));
  const isOwner = tokens.slice(i, end < 0 ? undefined : end).some(({ kind }) => ['zone', 'mark', 'coat'].includes(kind));
  return isOwner && !['not', 'article', 'has'].includes(after) ? token : [{ kind: 'subject', isPronoun: true, typed: 'it', isEnglish: true }, { kind: 'is', isEnglish: true }];
}

/** « c'est la droite », « it's the left ear that is black » : c'est là, et non où le jeu l'a mise. */
function readCleft(token, i, tokens) {
  const after = tokens[i + 1];
  const isThis = token.kind === 'is' && ['c', 'it'].includes(tokens[i - 1]?.typed);
  const isThere = after?.kind === 'article' && !after.isNew && isPlace(neighbour(tokens, i, 1, [...SMALL, 'size', 'other']));
  return isThis && isThere ? { ...token, isFix: true } : token;
}

/** « pas de tache là », « no spot there » : à l'endroit de la dernière. */
const THERE = ['ici', 'la', 'there', 'here'];
const readThere = (token, i, tokens) => (THERE.includes(token.typed) && ['stop', undefined].includes(tokens[i + 1]?.kind) ? { kind: 'there' } : token);

/** « à gauche et non à droite » : « et pas ». */
const readAndNot = (token, i, tokens) => (token.typed === 'non' && tokens[i - 1]?.kind === 'and' ? { kind: 'not' } : token);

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
  const isPlaced = isPlace(tokens[i + 2]) && isEndWord(tokens[i + 2]); // « pas de devant »
  const isOther = isPlaced || (after?.typed === 'du' && (tokens[i - 1]?.kind === 'is' || tokens.slice(i).some(({ kind }) => kind === 'but')));
  return { ...token, isNone: (after?.kind === 'of' && !isOther) || after?.typed === 'have' };
}

/** « … alors qu'elle n'en a pas », « … but he doesn't have any » : ce qu'on vient de dire est à enlever. */
function readAbsent(token, i, tokens) {
  const isSaid = tokens.slice(0, i).some(({ kind }) => kind === 'zone' || kind === 'colour');
  if (token.kind !== 'not' || !isSaid) return token;
  const isFrench = tokens[i - 1]?.kind === 'has' && tokens[i - 2]?.typed === 'en' && neighbour(tokens, i - 2, -1, ['ne'])?.isPronoun;
  const isEnglish = tokens[i + 1]?.typed === 'have' && ['any', 'one', 'it', 'that', undefined].includes(tokens[i + 2]?.typed);
  return isFrench || isEnglish ? { kind: 'remove' } : token;
}

/** « plus foncées que le reste », « darker than his body » : ce à quoi on la compare n'est pas à peindre. */
function skipComparison(token, i, tokens) {
  const at = tokens.slice(0, i + 1).map(({ typed }) => ['que', 'than'].includes(typed)).lastIndexOf(true);
  const measured = neighbour(tokens, at, -1);
  const isCompared = at > 0 && ['size', 'tone', 'colour'].includes(measured?.kind)
    && (measured.isCompared || neighbour(tokens, tokens.indexOf(measured), -1, ['filler'])?.kind === 'degree');
  const isOther = (word) => ['article', 'of', 'other', 'coat', 'subject', 'zone', 'mark', 'side', 'end'].includes(word?.kind);
  return isCompared && tokens.slice(at + 1, Math.max(i, at + 1) + 1).every((word) => isOther(word) && !word.isPronoun) ? [] : token;
}

/** « plus noir que blanc », « brown rather than black » : la première couleur, et pas la deuxième. */
function readThan(token, i, tokens) {
  const isThan = (at) => ['que', 'than'].includes(tokens[at]?.typed)
    && [1, -1].every((step) => ['colour', 'tone'].includes(neighbour(tokens, at, step)?.kind));
  if (isThan(i)) return { kind: 'not' };
  return token.kind === 'degree' && isThan(i + 2) ? [] : token;
}

/** « pas celle-là, l'autre », « pas ça », « no, the other one » : c'est faux, mais il n'y a rien à enlever. */
const THAT = ['ca', 'cela', 'ici', 'that', 'this', 'it', 'here'];
function skipWrong(token, i, tokens) {
  if (token.kind !== 'not') return token;
  const after = tokens[i + 1];
  const thing = neighbour(tokens, i, 1, ['article', 'same', 'filler']);
  const isThat = (['same', 'there'].includes(after?.kind) || THAT.includes(after?.typed)) && !isPlace(thing) && !['of', 'on', 'colour', 'mark', 'tone', 'size'].includes(thing?.kind);
  const isNo = token.typed === 'no' && ['article', 'stop', 'on', 'side', 'subject', 'other', 'not'].includes(after?.kind);
  return isThat || isNo ? { kind: 'filler', isFix: true } : token;
}

/** « pas la bonne oreille », « the wrong side » : l'autre. (Et « pas que noir » : ce n'est pas tout.) */
function readWrong(token, i, tokens) {
  const isBad = BAD.includes(token.typed) || (GOOD.includes(token.typed) && neighbour(tokens, i, -1)?.kind === 'not');
  if (isBad) return isPlace(tokens[i + 1]) ? { kind: 'other', isFix: true } : token;
  const isEmpty = tokens[i + 1]?.kind === 'only' || GOOD.includes(neighbour(tokens, i, 1)?.typed);
  return token.kind === 'not' && isEmpty ? { kind: 'filler', isFix: tokens[i + 1].kind !== 'only' } : token;
}

/** « pas de ce côté », « not on that side », « pas cette oreille » : de l'autre. */
const THIS = ['ce', 'cet', 'cette', 'this', 'that'];
function readOtherSide(token, i, tokens) {
  const skipped = [...SMALL, 'on', 'same'];
  const isPlain = (at) => {
    const isThis = tokens[at]?.kind === 'zone' && THIS.includes(tokens[at - 1]?.typed);
    return (tokens[at]?.isSideWord || isThis) && tokens[at + 1]?.kind !== 'side';
  };
  if (token.kind === 'not' && isPlain(tokens.indexOf(neighbour(tokens, i, 1, skipped)))) return { kind: 'filler', isFix: true };
  if (!isPlain(i) || neighbour(tokens, i, -1, skipped)?.kind !== 'not') return token;
  return tokens.slice(i).some(({ kind }) => kind === 'other') ? [] : [{ kind: 'other' }, token]; // « …, l'autre » : déjà dit
}

/** « remplace le marron par du noir », « change the black to brown » : pas marron, mais noir. */
const INTO = ['par', 'pour', 'en', 'to', 'into', 'with', 'by'];
function readReplace(token, i, tokens) {
  const verb = tokens.findIndex(({ typed }) => /^(?:rempla|repla|chang)/.test(typed ?? ''));
  const into = tokens.findIndex(({ typed }, at) => at > verb && INTO.includes(typed) && (isPlace(neighbour(tokens, at, 1)) || neighbour(tokens, at, 1)?.kind === 'colour'));
  const isAlike = verb >= 0 && tokens.slice(verb, Math.max(into, verb)).some(({ kind }) => kind === neighbour(tokens, into, 1).kind);
  if (!isAlike || ![verb, into].includes(i)) return token;
  return i === verb ? { kind: 'not' } : { kind: 'but' };
}

/** « mais que derrière », « but only the front ones » : comme « que derrière ». */
const skipButOnly = (token, i, tokens) => (token.kind === 'but' && tokens[i + 1]?.kind === 'only' ? [] : token);

/** « that's not right » : c'est faux, ce n'est pas le côté droit. */
function skipRight(token, i, tokens) {
  const isSide = tokens.slice(0, i).some((word) => isPlace(word) && !word.isReminder) || isPlace(tokens[i + 1]);
  return token.typed === 'right' && ['is', 'not'].includes(tokens[i - 1]?.kind) && !isSide ? [] : token;
}

/** « that's fine », « black is fine » : c'est bien comme ça ; mais « sa liste est fine ». */
function skipFine(token, i, tokens) {
  const isEnglish = tokens.slice(0, i).some((word) => word.isEnglish);
  return token.typed === 'fine' && tokens[i - 1]?.kind === 'is' && isEnglish ? [] : token;
}

/** « derrière l'oreille », « l'arrière de la tête » : une partie d'un autre endroit, et pas son derrière. */
function readPart(token, i, tokens) {
  const thing = neighbour(tokens, i, 1, [...SMALL, 'side']);
  if (token.isPart && tokens[i + 1]?.kind === 'article' && ['subject', 'unknown'].includes(thing?.kind)) return { kind: 'unknown' }; // « derrière le chat »
  if (!token.isPart || thing?.kind !== 'zone') return token;
  const isPlaced = ['on', 'of'].includes(neighbour(tokens, i, -1, ['article'])?.kind); // « à l'arrière de », « en dessous de »
  if (tokens[i + 1].kind === 'of') return isPlaced ? NEAR : { kind: 'unknown' };
  return token.isBehind && !SMALL.includes(tokens[i - 1]?.kind) ? { kind: 'on' } : token;
}

/** « le côté gauche de la tête », « à côté de l'œil », « du mauvais côté » : ce n'est pas son flanc. */
function skipSideWord(token, i, tokens) {
  if (!token.isSideWord) return token;
  const before = tokens[i - 1]?.kind;
  const after = tokens.slice(i + 1).filter(({ kind }) => !['side', 'article'].includes(kind));
  if (after[0]?.kind === 'of' && ['coat', 'subject'].includes(after[1]?.kind)) return token; // « les côtés du corps »
  if (after[0]?.kind === 'of') return before === 'on' ? NEAR : [];
  return before === 'on' || before === 'unknown' ? [] : token;
}

/** « … and a black one on her tail » : une tache noire. */
function readOne(token, i, tokens) {
  const isMark = token.typed === 'one' && tokens[i - 1]?.kind === 'colour' && ['on', 'around', 'between'].includes(tokens[i + 1]?.kind);
  return isMark ? { kind: 'mark', isEnglish: true } : token;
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
    : neighbour(words, i, -1, ['side', 'colour', 'tone', 'size', 'is', 'of', 'end', 'and', 'but', 'except', 'not', 'only', 'filler']);
  const isSided = next?.kind === 'side' && !['end', 'zone'].includes(second?.kind); // mais pas « grey back, left ear »
  // « … et les deux arrière », « … sauf la droite derrière »
  const isCounted = near?.kind === 'article' && (near.isMany || tokens[i - 1].kind === 'side');
  const legAt = tokens.slice(0, i).map(isLeg).lastIndexOf(true);
  // « noires à l'avant et blanches à l'arrière », mais « … et une tache à l'arrière »
  const isAt = tokens[i - 2]?.isAt && !tokens[i - 1].isOwn && !tokens.slice(legAt, i).some(({ kind }) => kind === 'mark');
  // « derrière, pas devant », quand la dernière tache est à une patte
  const isAlone = tokens[legAt]?.isReminder && !tokens.some(({ kind }) => ['colour', 'mark', 'size'].includes(kind));
  const isLeftOut = legAt >= 0 && (isSided || isCounted || isAt || isAlone);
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
  readRiderSide, fixAt, fixShortWord, fixIs, fixItIs, readCleft, readThere, readAndNot, readSpare, skipAtAll, skipFine, readReplace, readOtherSide, skipWrong, readWrong, skipRight, skipButOnly, readNoMore,
  readAbsent, skipForgotten, readNot, skipComparison, readThan, readPart, skipSideWord, readOne, repeatPlace, readLegEnd, readToo,
  skipShaky, skipOtherThings,
];

/** Les mots d'une phrase, une fois les tournures comprises. */
export const settleIdioms = (tokens) => settleInstead(RULES.reduce((list, rule) => list.flatMap(rule), settleAside(tokens)));
