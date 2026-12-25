// Ce qui s'écrit autrement que cela ne veut dire : « à » et « a », « et » et « est », « son » et « sont », « né » et « nez ».
// (src/sim/markIdioms.js)

import { SMALL, applyRules, isPlace, neighbour } from './markRules.js';

/** « near fore », « off hind » : les cavaliers anglais disent ainsi la gauche et la droite. */
const RIDER_SIDES = { near: 'left', off: 'right' };
function readRiderSide(token, i, tokens) {
  const isLegEnd = (word) => word?.isEnglish && /^(?:fore|hind)/.test(word.typed);
  const isLegNext = isLegEnd(tokens[i + 1]);
  const isFirstLeg = tokens[i + 1]?.kind !== 'zone' && !tokens.slice(0, i).some(({ zone }) => ['leg', 'paw'].includes(zone)); // « near fore white »
  if (token.kind === 'end' && isLegEnd(token) && Object.hasOwn(RIDER_SIDES, tokens[i - 1]?.typed ?? '') && isFirstLeg) return { ...token, kind: 'zone', zone: 'leg' };
  return Object.hasOwn(RIDER_SIDES, token.typed ?? '') && isLegNext ? { kind: 'side', side: RIDER_SIDES[token.typed], isEnglish: true } : token;
}

/** « une tache noire a l'oreille » : « à », sans son accent (mais « il a l'oreille noire »). */
function fixAt(token, i, tokens) {
  const place = neighbour(tokens, i, 1, [...SMALL, 'whole']); // « a toutes ses pattes »
  const isThere = (place?.kind === 'zone' && !place.isMarking) || tokens[i + 1]?.kind === 'side'; // mais « sa patte a une chaussette »
  const isOwner = tokens[i - 1]?.kind === 'subject' || (tokens[i - 1]?.kind === 'unknown' && tokens[i - 2]?.isOwn); // « mon haflinger a la queue noire »
  return token.typed === 'a' && !isOwner && isThere ? { kind: 'on', isAt: true } : token;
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
  // « blanches é pas beiges », « plus petit é plus clair » ; mais « la noire é trop grande »
  const isDescribed = ['colour', 'tone'].includes(before?.kind) || (before?.kind === 'size' && tokens[i - 2]?.kind === 'degree');
  const isAnd = after?.kind === 'article' || (isDescribed && tokens[i - 2]?.kind !== 'article');
  return token.typed === 'e' && isAnd && before?.typed !== 'c' ? { kind: 'and' } : token;
}

/** « on is back », « ears n tail » : « his », « and ». */
function fixEnglish(token, i, tokens) {
  const before = tokens[i - 1];
  if (token.typed === 'is' && (before?.kind === 'on' || before?.kind === 'of' || before?.typed === 'down')) return { kind: 'article', isOwn: true, isEnglish: true };
  return token.typed === 'n' && before?.isEnglish ? { kind: 'and', isEnglish: true } : token;
}

/** « it is to big », « way two dark » : « too » (mais « there are two big spots »). */
function fixToo(token, i, tokens) {
  const isTooBig = ['is', 'filler'].includes(tokens[i - 1]?.kind) && ['size', 'tone'].includes(tokens[i + 1]?.kind);
  const isLast = ['stop', 'and', 'but', undefined].includes(tokens[i + 2]?.kind);
  return ['to', 'two', 'tooo'].includes(token.typed) && isTooBig && isLast ? { kind: 'degree', degree: -1, isEnglish: true } : token;
}

/** « le oreilles », « le deux pattes » : « les ». */
const fixThe = (token, i, tokens) => (token.typed === 'le' && ['zone', 'article'].includes(tokens[i + 1]?.kind) && tokens[i + 1].isMany ? { ...token, isMany: true } : token);

/** « ces pas la bonne », « ce la droite », « ses gris », « its not black », « its dark brown » : « c'est », « it's » (mais « ses deux oreilles », « its black ear »). */
function fixItIs(token, i, tokens) {
  const after = tokens[i + 1]?.kind;
  if (['ce', 'ces', 'ses'].includes(token.typed)) {
    const isAllThat = after === 'whole' && tokens[i + 2]?.kind === 'article'; // « ses tout le dos »
    const isThis = ['not', 'article'].includes(after) ? !tokens[i + 1].count : isAllThat || (['colour', 'tone', 'degree'].includes(after) && tokens[i + 2]?.kind !== 'zone');
    return isThis ? [{ kind: 'unknown', typed: 'c' }, { kind: 'is' }] : token;
  }
  if (token.typed !== 'its') return token;
  const end = tokens.findIndex(({ kind }, at) => at > i && ['stop', 'and', 'but', 'is'].includes(kind));
  const isOwner = tokens.slice(i, end < 0 ? undefined : end).some(({ kind }) => ['zone', 'mark', 'coat'].includes(kind));
  return isOwner && !['not', 'article', 'has'].includes(after) ? token : [{ kind: 'subject', isPronoun: true, typed: 'it', isEnglish: true }, { kind: 'is', isEnglish: true }];
}

/** « décale la tache vers l'épaule », « une tache noire qui descend sur le nez » : jusque-là, elle y est aussi. */
const TOWARD = ['vers', 'toward', 'towards'];
function readMove(token, i, tokens) {
  const before = tokens.slice(0, i);
  if (TOWARD.includes(token.typed) && before.some(({ isFix }) => isFix)) return { kind: 'on' };
  const isGoingDown = token.isCopy && tokens[i + 1]?.kind === 'on' && before.some(({ kind }) => kind === 'colour');
  return isGoingDown && tokens[i - 1]?.kind === 'filler' ? { ...token, kind: 'and' } : token;
}

/** « le noir déborde trop sur la joue », « it goes too far down » : la tache est trop grande. */
function readTooFar(token, i, tokens) {
  const verb = tokens.findIndex(({ isCopy, kind }, at) => isCopy && kind === 'unknown' && tokens[at + 1]?.degree === -1);
  const isEnd = tokens.slice(verb, i + 1).some(({ kind }) => ['stop', 'and', 'but'].includes(kind));
  if (verb < 0 || i < verb || isEnd) return token;
  return i === verb ? { kind: 'size', size: 's', isCompared: true } : [];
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

/** « … l'oreille gauche point la queue est noire » : la fin d'une phrase dictée, et non un petit rond. */
function readFullStop(token, i, tokens) {
  const isAfterAll = ['zone', 'side', 'end', 'tip', 'colour', 'tone'].includes(tokens[i - 1]?.kind);
  const isDescribed = ['colour', 'on', 'of'].includes(tokens[i + 1]?.kind);
  return token.typed === 'point' && isAfterAll && !isDescribed ? { kind: 'stop', isHard: true } : token;
}

const RULES = [readFullStop, readRiderSide, fixAt, fixShortWord, fixToo, fixThe, fixIs, fixEnglish, fixItIs, readTooFar, readMove, readCleft, readThere];

/** Les mots d'une phrase, avec les petits mots qu'on a voulu dire. */
export const settleHomophones = (tokens) => applyRules(tokens, RULES);
