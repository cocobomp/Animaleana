// Les tournures : ce que des mots veulent dire ensemble. D'abord ce qui ne parle pas de son poil, ce qui s'entend pareil et ce
// qu'il nie ; puis ici les endroits (« patte de derrière », « le côté gauche de la tête »). (src/sim/markWords.js)

import { settleAside } from './markAside.js';
import { settleHomophones } from './markHomophones.js';
import { settleInstead } from './markInstead.js';
import { settleNegations } from './markNegations.js';
import { SMALL, applyRules, isEndWord, isPlace, neighbour } from './markRules.js';

const SAME = ['aussi', 'egalement', 'pareil', 'too', 'also'];
/** « à côté de », « au-dessus de » : comme « près de ». */
const NEAR = { kind: 'on', isNear: true };

/** Au plus, entre « la moitié » et « visage » : « de », « son ». */
const ARTICLES = 3;

const isLeg = (token) => token?.zone === 'leg' || token?.zone === 'paw';

/** « la tache qu'il a sur le dos », « celle qui est derrière », « the spot he has on… » : la tache sur le dos. */
function skipRelative(token, i, tokens) {
  const isLink = (at) => ['qu', 'que', 'qui', 'that', 'which'].includes(tokens[at]?.typed);
  const verb = tokens.findIndex(({ kind }, at) => at >= i && !['subject', 'unknown', 'filler', 'only'].includes(kind));
  const start = tokens.slice(0, verb).findLastIndex(({ kind }) => ['mark', 'zone', 'colour', 'same', 'side'].includes(kind)) + 1;
  const isSaid = verb - start === 1 ? tokens[start].isPronoun || isLink(start) : verb - start === 2 && isLink(start) && tokens[start + 1].isPronoun;
  const isPlaced = ['is', 'has'].includes(tokens[verb]?.kind) && ['on', 'end', 'zone'].includes(tokens[verb + 1]?.kind) && (tokens[verb + 1].kind !== 'zone' || isEndWord(tokens[verb + 1]));
  return start > 0 && i >= start && isSaid && isPlaced ? [] : token;
}

/** « noir autour des yeux comme un masque », « … like a star » : une ressemblance, pas un endroit de plus (mais « il a comme une étoile »). */
function skipLikeness(token, i, tokens) {
  const at = tokens.slice(0, i + 1).map(({ typed }) => ['comme', 'come', 'like'].includes(typed)).lastIndexOf(true);
  const isThing = ['zone', 'subject', 'unknown'].includes(tokens[at + 2]?.kind); // mais « more like a dark grey »
  const isLikeness = at > 0 && !['is', 'has', 'put', 'forgot'].includes(tokens[at - 1].kind) && tokens[at + 1]?.isNew && isThing;
  return isLikeness && i <= at + 2 ? [] : token;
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

/** « de l'autre côté du visage », « the other side of his body » : de l'autre côté, tout court. */
function skipWhole(token, i, tokens) {
  const side = tokens.findIndex(({ isSideWord }, at) => isSideWord && tokens[at - 1]?.kind === 'other');
  const isAfter = side >= 0 && i > side && tokens[side + 1].kind === 'of';
  const whole = tokens.find(({ kind }, at) => at > side && !['of', 'article'].includes(kind));
  const isBody = whole?.zone === 'head' || ['coat', 'subject'].includes(whole?.kind);
  return isAfter && isBody && i <= tokens.indexOf(whole) ? [] : token;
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

/** « un côté noir, l'autre blanc », « noire d'un côté, blanche de l'autre » : la gauche puis la droite de cet endroit, ou de l'animal. */
function readHalves(token, i, tokens) {
  const isHalf = (word, at) => word?.isHalf || (word?.isSideWord && !!tokens[at - 1]?.isNew);
  const isOther = ({ kind }, at) => kind === 'other' && (tokens[at + 1]?.isSideWord || (!isPlace(tokens[at + 1]) && tokens[at + 1]?.kind !== 'mark'));
  const first = tokens.findIndex(isHalf);
  const second = tokens.findIndex((word, at) => at > first && (isHalf(word, at) || isOther(word, at)));
  const place = tokens.findIndex(({ kind, isSideWord }) => kind === 'zone' && !isSideWord);
  const isPair = first >= 0 && second >= 0 && tokens[first + 1].kind !== 'side' && place <= first + ARTICLES; // « la moitié de son visage »
  if (!isPair || (place < 0 && tokens[first].isHalf)) return token; // « half black half white » : où ?
  if (token.isSideWord && i === second + 1) return [];
  if (![first, second].includes(i)) return token;
  const side = i === first ? 'left' : 'right';
  return place < 0 ? { kind: 'zone', zone: 'side', side } : { kind: 'side', side, isHalf: true };
}

/** « le dos noir, le ventre blanc et entre les deux marron » : un endroit que le jeu ne peint pas. */
function readMiddle(token, i, tokens) {
  const isMiddle = (at) => tokens[at]?.kind === 'between' && tokens[at + 1]?.isMany && tokens[at + 2]?.count === 2 && neighbour(tokens, at + 2, 1)?.kind !== 'zone';
  if (isMiddle(i)) return { kind: 'zone', zone: null };
  return isMiddle(i - 1) || isMiddle(i - 2) ? [] : token;
}

/** « … and a black one on her tail » : une tache noire ; « the black one » : la tache noire. */
function readOne(token, i, tokens) {
  if (token.typed !== 'one' || tokens[i - 1]?.kind !== 'colour') return token;
  const isMark = ['on', 'around', 'between'].includes(tokens[i + 1]?.kind) || tokens[i - 2]?.typed === 'the';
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
  // « white socks on the front », « no socks on the back, just the front »
  const isSock = token.isEnglish && tokens[legAt]?.isMarking && tokens[i - 1]?.kind === 'article' && ['on', 'only'].includes(tokens[i - 2]?.kind)
    && !tokens.slice(legAt, i).some(({ kind }) => kind === 'mark');
  // « les pattes avant c'est bon mais derrière… »
  const isBare = !token.isEnglish && ['but', 'and', 'stop'].includes(tokens[i - 1]?.kind) && !['of', 'article', 'zone'].includes(next?.kind);
  // « derrière, pas devant », quand la dernière tache est à une patte
  const isAlone = tokens[legAt]?.isReminder && !tokens.some(({ kind }) => ['colour', 'mark', 'size'].includes(kind));
  const isLeftOut = legAt >= 0 && (isSided || isCounted || isAt || isAlone || isSock || isBare);
  const isThatOne = legAt >= 0 && (next?.typed === 'one' || (tokens[i - 1]?.kind === 'is' && !isPlace(next))); // « wrong leg, it's the back one », « les chaussettes, c'est derrière »
  const isOneMore = legAt >= 0 && near?.isNew && isEndWord(tokens[legAt + 1]); // « une balzane devant et une derrière »
  if (near?.kind === 'same' || isThatOne || isOneMore || isLeftOut || (isLeg(near) && near.isEnglish === token.isEnglish)) return end;
  return isSided ? { ...token, zone: 'leg' } : token;
}

/** « on joue », « come back », « une tache noire dessus » : ni la joue, ni le dos, si rien autour ne le montre. */
function skipShaky(token, i, tokens) {
  if (!token.isShaky) return token;
  const [before, after] = [tokens[i - 1], tokens[i + 1]];
  if (token.isBehind && tokens[i - 2]?.kind === 'mark') return { kind: 'unknown' };
  const isAnnounced = ['article', 'of', 'on', 'other', 'side', 'colour', 'tone', 'size', 'coat'].includes(before?.kind);
  const isDescribed = ['side', 'colour', 'tone', 'is'].includes(after?.kind) || (before?.kind === 'and' && isPlace(tokens[i - 2])); // « les yeux et joues »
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

const RULES = [skipRelative, skipLikeness, readHalves, readMiddle, readPart, skipWhole, skipSideWord, readOne, repeatPlace, readLegEnd, readToo, skipShaky, skipOtherThings];

/** Les mots d'une phrase, une fois les tournures comprises. */
export function settleIdioms(tokens) {
  const said = settleNegations(settleHomophones(settleAside(tokens)));
  return settleInstead(applyRules(said, RULES));
}
