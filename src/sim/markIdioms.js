// Les tournures : ce que des mots veulent dire ensemble (« pas mis », « patte de derrière », « il s'appelle Blanche »).
// Chaque règle regarde un mot et ses voisins, et rend le mot, un autre à sa place, ou rien. (src/sim/markWords.js)

const SMALL = ['article', 'of', 'filler'];

/** Le premier voisin (step : 1 après, -1 avant) qui n'est pas d'un de ces genres. */
function neighbour(tokens, i, step, skipped = SMALL) {
  let at = i + step;
  while (skipped.includes(tokens[at]?.kind)) at += step;
  return tokens[at];
}

const isLeg = (token) => token?.zone === 'leg' || token?.zone === 'paw';
/** « arrière », « devant », « front », « back » : à côté d'une patte, ils disent laquelle. */
const isEndWord = (token) => token.kind === 'zone' && !!token.end && !isLeg(token);
const isPart = (token) => token?.kind === 'zone' || token?.kind === 'mark';

/** « il s'appelle Blanche et… » : jusqu'à la suite de la phrase, un nom n'est pas une couleur. */
function skipName(token, i, tokens) {
  const before = tokens.slice(0, i + 1).reverse();
  const name = before.findIndex(({ kind }) => kind === 'name');
  const end = before.findIndex(({ kind, isPronoun }) => ['stop', 'and', 'but'].includes(kind) || isPronoun);
  return name >= 0 && (end < 0 || name < end) ? [] : token;
}

/** « Caramel a le dos noir » : une couleur en tête de phrase, qui « a » ou « est » d'une autre, c'est l'animal. */
function readPetName(token, i, tokens) {
  const isName = i === 0 && token.kind === 'colour' && ['a', 'has', 'est', 'is'].includes(tokens[1]?.typed)
    && tokens.slice(2).some(({ kind }) => kind === 'colour');
  return isName ? { kind: 'subject' } : token;
}

/** « une tache noire a l'oreille » : « à », sans son accent. (« Il a l'oreille noire » : la couleur vient après.) */
function fixAt(token, i, tokens) {
  const isAfterMark = tokens[i - 1]?.kind !== 'subject' && tokens.slice(0, i).some(({ kind }) => kind === 'mark' || kind === 'colour');
  if (token.typed !== 'a' || !isAfterMark) return token;
  const place = neighbour(tokens, i, 1);
  const rest = tokens.slice(tokens.indexOf(place) + 1);
  const next = rest.find(({ kind }) => ['colour', 'zone', 'mark', 'stop', 'and', 'but', 'tone'].includes(kind));
  return place?.kind === 'zone' && !['colour', 'tone'].includes(next?.kind) ? { kind: 'on' } : token;
}

/** « son né », « le do » : un petit mot qui, après « le » ou « son », en cache un autre. */
const SHORT_WORDS = { ne: 'muzzle', do: 'back', coup: 'neck' };
const fixShortWord = (token, i, tokens) => (
  SHORT_WORDS[token.typed] && tokens[i - 1]?.kind === 'article' ? { kind: 'zone', zone: SHORT_WORDS[token.typed], typed: token.typed } : token
);

/** « il et noir » : une faute courante pour « il est noir ». */
const fixIs = (token, i, tokens) => (token.kind === 'and' && tokens[i - 1]?.isPronoun ? { kind: 'is' } : token);

/** « n'oublie pas », « tu n'as pas mis », « y a pas la tache » : c'est demander la tache, pas l'enlever. */
function skipForgotten(token, i, tokens) {
  if (token.kind !== 'not') return token;
  const [before, after] = [tokens[i - 1], tokens[i + 1]];
  const isForgotten = before?.kind === 'forgot' || after?.kind === 'forgot' || (after?.kind === 'put' && before?.typed !== 'do');
  const isAbsent = [tokens[i - 2]?.typed, before?.typed].some((typed) => typed === 'y' || typed === 'ya') && after?.kind === 'article';
  return isForgotten || isAbsent ? [] : token;
}

/** « pas de » enlève ; « pas très grande » veut dire petite ; « pas assez grande », « pas assez de blanc » : il en faut plus. */
function readNot(token, i, tokens) {
  const after = tokens[i + 1];
  const isNoMore = token.typed === 'plus' && after?.kind === 'of' && tokens.slice(0, i).some(({ kind }) => kind === 'ne');
  if (isNoMore) return { kind: 'not', isNone: true };
  if (token.kind !== 'not' || token.isNone) return token;
  const measured = neighbour(tokens, i, 1, ['filler', 'degree']);
  if ([after, tokens[tokens.indexOf(measured) + 1]].some((word) => word?.kind === 'enough')) return { kind: 'degree', degree: 1 };
  if (measured?.kind === 'size' || measured?.kind === 'tone') return { kind: 'degree', degree: -1 };
  return { ...token, isNone: after?.kind === 'of' || after?.typed === 'have' };
}

/** « derrière l'oreille », « l'arrière de la tête » : une partie d'un autre endroit, et pas son derrière. */
function readBehind(token, i, tokens) {
  if (!isEndWord(token) || neighbour(tokens, i, 1)?.kind !== 'zone') return token;
  if (tokens[i + 1].kind === 'of') return { kind: 'unknown' };
  return token.isBehind && !SMALL.includes(tokens[i - 1]?.kind) ? { kind: 'on' } : token;
}

/** « le côté gauche de la tête » : une partie de la tête, et non le flanc. */
function skipSideOf(token, i, tokens) {
  const after = tokens.slice(i + 1).filter(({ kind }) => !['side', 'article'].includes(kind));
  return token.isSideWord && after[0]?.kind === 'of' && after[1]?.kind === 'zone' ? [] : token;
}

/** « patte de derrière », « celles de devant », « front (and back) legs », « l'arrière droite » : quelle patte, et non le derrière. */
function readLegEnd(token, i, tokens) {
  if (!isEndWord(token)) return token;
  const words = tokens.map((word) => (isEndWord(word) ? { ...word, kind: 'end' } : word));
  const [next, second, third] = words.slice(i + 1);
  const end = { kind: 'end', end: token.end };
  if (next?.kind === 'and' && second?.kind === 'end' && isLeg(third) && third.isEnglish && third.isMany) return [end, third];
  const near = token.isEnglish
    ? neighbour(words, i, 1, ['side', 'size', 'colour', 'article'])
    : neighbour(words, i, -1, ['side', 'colour', 'tone', 'is', 'of', 'end', 'and']);
  if (near?.kind === 'same' || (isLeg(near) && near.isEnglish === token.isEnglish)) return end;
  return next?.kind === 'side' && second?.kind !== 'end' ? { ...token, zone: 'leg' } : token;
}

/** « on joue », « come back », « il reste » : ni la joue, ni le dos, ni le reste, si rien autour ne le montre. */
function skipShaky(token, i, tokens) {
  if (!token.isShaky) return token;
  const [before, after] = [tokens[i - 1], tokens[i + 1]];
  const isShown = (['article', 'of', 'on', 'other', 'side', 'colour', 'size'].includes(before?.kind) && before.isEnglish === token.isEnglish)
    || ['side', 'colour', 'tone', 'is'].includes(after?.kind);
  return isShown ? token : { kind: 'unknown' };
}

/** « le ciel est bleu », « a red ball » : la couleur d'autre chose. (Mais « un machin noir sur l'oreille » est une tache.) */
function skipOtherThings(token, i, tokens) {
  if (token.kind !== 'colour') return token;
  const rest = tokens.slice(i + 1);
  const end = rest.findIndex(({ kind }) => ['stop', 'and', 'but', 'subject', 'is'].includes(kind));
  if (rest.slice(0, end < 0 ? rest.length : end).some(isPart)) return token;
  const thing = neighbour(tokens, i, -1, ['is', 'filler', 'whole', 'degree', 'not']);
  const at = tokens.indexOf(thing);
  const isFrenchThing = thing?.kind === 'unknown' && tokens[at - 1]?.kind === 'article' && tokens[at - 2]?.kind !== 'of';
  const isEnglishThing = token.isEnglish && tokens[i + 1]?.kind === 'unknown' && ['article', 'has', 'on'].includes(tokens[i - 1]?.kind);
  return isFrenchThing || isEnglishThing ? [] : token;
}

const RULES = [skipName, readPetName, fixAt, fixShortWord, fixIs, skipForgotten, readNot, readBehind, skipSideOf, readLegEnd, skipShaky, skipOtherThings];

/** Les mots d'une phrase, une fois les tournures comprises. */
export const settleIdioms = (tokens) => RULES.reduce((list, rule) => list.flatMap(rule), tokens);
