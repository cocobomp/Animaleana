// Ce qui est faux, en trop, ou comparé à autre chose : « pas mis », « plus de blanc », « pas la bonne oreille », « remplace… par… »,
// « plus noir que blanc ». (src/sim/markIdioms.js)

import { SMALL, applyRules, isEndWord, isPlace, neighbour } from './markRules.js';

const GOOD = ['bon', 'bonne', 'bone', 'bons', 'bonnes'];
const BAD = ['mauvais', 'mauvaise', 'mauve', 'wrong']; // (« mauve oreille » : « mauvaise », mal écrit)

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

/** « … faut la virer », « … à enlever », « …, enlève-la », « get rid of it » : ce qui vient d'être dit (mais « faut l'enlever la tache du dos »). */
const BREAKS = ['stop', 'and', 'but', 'put', 'subject', undefined];
const isThat = (word) => (word?.kind === 'article' && !word.isNew && !word.isOwn) || ['it', 'them'].includes(word?.typed);
function readRemoveIt(token, i, tokens) {
  if (token.kind !== 'remove') return token;
  const [before, next] = [tokens[i - 1], tokens[i + 1]];
  const at = next?.kind === 'of' ? i + 2 : i + 1;
  const isAfter = isThat(tokens[at]) && BREAKS.includes(tokens[at + 1]?.kind);
  const start = tokens.slice(0, i).map(({ kind }) => BREAKS.includes(kind)).lastIndexOf(true) + 1;
  const isSaid = tokens.slice(start, i).some((word) => isPlace(word) || ['mark', 'colour', 'same'].includes(word.kind));
  const isBefore = (isThat(before) || (['a', 'au'].includes(before?.typed) && /er$/.test(token.typed)))
    && (BREAKS.includes(next?.kind) || (isSaid && !['on', 'of'].includes(next.kind)));
  if (!isAfter && !isBefore) return token;
  return { ...token, isBackward: true, isMany: ['les', 'them'].includes((isAfter ? tokens[at] : before).typed) };
}

/** « il y a une tache en trop » : à enlever. */
const readSpare = (token, i, tokens) => (token.typed === 'trop' && tokens[i - 1]?.typed === 'en' ? { kind: 'remove' } : token);

/** « pas du tout », « not at all » : ce n'est pas « tout ». « Pas entièrement noire », « not all black » : noire quand même. */
function skipAtAll(token, i, tokens) {
  const isAtAll = (at) => tokens[at]?.kind === 'whole' && ['du', 'at'].includes(tokens[at - 1]?.typed);
  const isNotAll = (at) => tokens[at]?.kind === 'not' && tokens[at + 1]?.kind === 'whole' && tokens[at + 2]?.kind === 'colour'
    && !tokens.slice(at).some(({ kind }) => kind === 'only'); // mais « pas toute noire, juste le bout »
  return isAtAll(i) || isAtAll(i + 1) || isNotAll(i) || isNotAll(i - 1) ? [] : token;
}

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
  const isOut = /^(?:should|devrait|doit|exist)/.test([tokens[i - 1], tokens[i + 1]].map((word) => word?.typed).find((typed) => typed && typed !== 'n') ?? '')
    && !tokens.slice(i).some(({ kind }) => ['colour', 'zone', 'side'].includes(kind)); // « it should not be there », « … ne devrait pas être là »
  return isFrench || isEnglish || isOut ? { kind: 'remove' } : token;
}

/** « plus foncées que le reste », « darker than his body » : ce à quoi on la compare n'est pas à peindre. */
function skipComparison(token, i, tokens) {
  const at = tokens.slice(0, i + 1).map(({ typed }) => ['que', 'than'].includes(typed)).lastIndexOf(true);
  const measured = neighbour(tokens, at, -1);
  const isCompared = at > 0 && ['size', 'tone', 'colour'].includes(measured?.kind)
    && (measured.isCompared || neighbour(tokens, tokens.indexOf(measured), -1, ['filler'])?.kind === 'degree');
  const isOther = (word) => ['article', 'of', 'other', 'same', 'coat', 'subject', 'zone', 'mark', 'side', 'end'].includes(word?.kind);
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
  const isNo = token.typed === 'no' && !['colour', 'mark', 'zone', 'size', 'tone', 'coat', 'degree', 'filler'].includes(after?.kind); // « no I said the ear »
  return isThat || isNo ? { kind: 'filler', isFix: true } : token;
}

/** « pas la bonne oreille », « the wrong side » : l'autre. (Et « pas que noir » : ce n'est pas tout.) */
function readWrong(token, i, tokens) {
  const skipped = [...SMALL, 'on']; // « pas sur la bonne patte »
  const isBad = BAD.includes(token.typed) || (GOOD.includes(token.typed) && neighbour(tokens, i, -1, skipped)?.kind === 'not');
  if (isBad) return isPlace(tokens[i + 1]) ? { kind: 'other', isFix: true } : token;
  const isEmpty = tokens[i + 1]?.kind === 'only' || GOOD.includes(neighbour(tokens, i, 1, skipped)?.typed);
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

/** « ne touche pas aux oreilles », « don't change the ears » : on les garde. */
function readKeep(token, i, tokens) {
  const isVerb = (word) => word?.isTouch || /^(?:chang|move|boug|deplac)/.test(word?.typed ?? '');
  const isLeft = token.kind === 'not' && [tokens[i - 1], tokens[i + 1]].some(isVerb);
  if (isLeft) return { kind: 'unknown', isKeep: true };
  return isVerb(token) && [tokens[i - 1], tokens[i + 1]].some((word) => word?.kind === 'not' || word?.isKeep) ? [] : token;
}

/** « c'était noir mais c'est marron », « il était noir, maintenant il est gris » : pas noir. */
function readPast(token, i, tokens) {
  const isColourNext = (at) => tokens.slice(at).some(({ kind }) => kind === 'colour');
  const but = tokens.findIndex(({ kind, typed }, at) => at > i && (kind === 'but' || ['maintenant', 'now'].includes(typed)));
  return ['etait', 'was'].includes(token.typed) && but > 0 && isColourNext(but) ? [token, { kind: 'not' }] : token;
}

/** « tu as mis une liste alors qu'il a une étoile », « tu as mis du noir mais c'est marron » : c'est faux (mais « … mais il manque… »). */
function readDone(token, i, tokens) {
  const but = tokens.findIndex(({ kind, typed }, at) => at > i && (kind === 'but' || (typed === 'alors' && /^qu/.test(tokens[at + 1]?.typed ?? ''))));
  if (but < 0 || tokens.slice(but).some(({ kind }) => ['forgot', 'not', 'remove', 'put'].includes(kind))) return token;
  const isDone = token.kind === 'forgot' && /^mis?e?$/.test(token.typed) && tokens[i - 1]?.kind === 'has';
  return isDone ? { kind: 'not' } : token;
}

/** « enlève le noir, mets du marron à la place » : pas noir, mais marron. */
function readInPlace(token, i, tokens) {
  const isReplaced = token.kind === 'remove' && neighbour(tokens, i, 1)?.kind === 'colour';
  return isReplaced && tokens.some(({ isInPlace }) => isInPlace) ? { kind: 'not' } : token;
}

/** « c'est la droite, mais tu as mis la gauche », « … alors que vous avez mis la gauche » : et pas la gauche. */
const YOU = ['tu', 't', 'vous', 'you'];
function readYouDid(token, i, tokens) {
  const isLink = (at) => tokens[at]?.kind === 'but' || (tokens[at]?.typed === 'alors' && /^qu/.test(tokens[at + 1]?.typed ?? ''));
  const link = tokens.findIndex((_, at) => at > 0 && isLink(at));
  const you = tokens.findIndex(({ typed }, at) => at > link && YOU.includes(typed));
  const verb = tokens.findIndex(({ typed }, at) => at > you && /^(?:mise?|fait|put|made|did)$/.test(typed ?? ''));
  const isDone = link > 0 && you > 0 && you - link <= 2 && verb > 0 && verb - you <= 3 && tokens[verb + 1];
  if (!isDone || i < link || i > verb) return token;
  return i === link ? { kind: 'not' } : [];
}

/** « pourquoi tu as mis du noir sur sa queue ? », « why is his nose white? » : c'est faux (mais « pourquoi tu n'as pas mis… »). */
const DOING = ['has', 'is', 'put', 'forgot'];
function readWhy(token, i, tokens) {
  const isWho = (word, at) => /^(?:qu?i|ki|who)$/.test(word.typed) && !tokens[at - 1]?.typed && ['has', 'put'].includes(tokens[at + 1]?.kind); // « qui a mis… ? »
  const start = tokens.findIndex((word, at) => ['pourquoi', 'why'].includes(word.typed) || isWho(word, at));
  const end = tokens.findIndex(({ kind }, at) => at > start && kind === 'stop');
  const said = tokens.slice(start, end < 0 ? undefined : end);
  if (!said.includes(token) || start < 0 || said.some(({ kind }) => ['not', 'remove'].includes(kind))) return token;
  const verb = start + said.findIndex(({ kind }, at) => DOING.includes(kind) && !DOING.includes(said[at + 1]?.kind));
  if (i === start) return { kind: 'not' };
  return i <= verb ? [] : token;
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

/** « blanc -> crème » : pas blanc, mais crème. (« oreille gauche -> noire » : elle est noire.) */
function readArrow(token, i, tokens) {
  const isTurned = (at) => !!tokens[at]?.isArrow && tokens[at - 1]?.kind === 'colour' && tokens[at + 1]?.kind === 'colour';
  if (isTurned(i)) return { kind: 'but' };
  return isTurned(i + 1) ? [{ kind: 'not' }, token] : token;
}

/** « je crois que la patte est noire » : ce n'est pas « seulement » (mais « garde que la noire »). */
const skipThat = (token, i, tokens) => (token.typed === 'que' && tokens[i - 1]?.kind === 'unknown' && !tokens[i - 1].isKeep ? { ...token, kind: 'filler' } : token);

/** « il n'en a qu'à l'avant », « seule la gauche est noire » : seulement. */
function readOnly(token, i, tokens) {
  const isExact = token.typed === 'qu' && ['on', 'has', 'article', 'of'].includes(tokens[i + 1]?.kind) && tokens.slice(0, i).some(({ kind }) => kind === 'ne');
  const isAlone = /^seule?s?$/.test(token.typed ?? '') && tokens[i + 1]?.kind === 'article';
  return isExact || isAlone ? { kind: 'only', isFix: true } : token;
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

const RULES = [
  readArrow, readRemoveIt, readOnly, skipThat, readKeep, readPast, readDone, readYouDid, readInPlace, readWhy, readAndNot, readSpare, skipAtAll, skipFine, readReplace, readOtherSide, skipWrong, readWrong, skipRight, skipButOnly, readNoMore,
  readAbsent, skipForgotten, readNot, skipComparison, readThan,
];

/** Les mots d'une phrase, une fois compris ce qu'il nie et ce qu'il corrige. */
export const settleNegations = (tokens) => applyRules(tokens, RULES);
