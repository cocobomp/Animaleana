// « … au lieu de… », « … instead of… » : de deux couleurs ou de deux endroits, lequel est le bon ? (src/sim/markIdioms.js)

const COLOURS = ['colour', 'tone'];
const PLACES = ['zone', 'side', 'end'];
const DONE = ['mis', 'mi', 'mise'];
/** Ce qui sépare « … au lieu de… » du reste de la phrase. */
const LIMITS = ['stop', 'and', 'put'];
/** « au lieu de ça, mets du noir » : le noir n'est pas ce qu'on remplace. */
const BREAKS = ['stop', 'put'];

const NEW_SENTENCE = { kind: 'stop', isHard: true };

const without = (tokens, kinds) => tokens.filter(({ kind }) => !kinds.includes(kind));

/** Ce que le jeu a mal fait : « tu as mis… », « you made… » (mais pas « can you put… »). */
function isDone({ kind, typed }, i, tokens) {
  const [before, first] = [tokens[i - 1], tokens[i - 2]];
  const isYou = before?.typed === 'you' && first?.kind !== 'unknown';
  return (kind === 'put' || DONE.includes(typed)) && (before?.kind === 'has' || isYou);
}

/** « … au lieu de… » : où ça commence, où ça finit, et le premier mot de ce qu'on remplace. */
function findInstead(tokens) {
  const at = tokens.findIndex(({ kind }, i) => kind === 'instead' && tokens[i + 1]?.kind === 'of');
  const replaced = tokens.findIndex(({ kind }, i) => i > at && ['colour', ...PLACES, ...BREAKS].includes(kind));
  if (at < 0 || replaced < 0 || BREAKS.includes(tokens[replaced].kind)) return undefined;
  const isLimit = (token, i) => LIMITS.includes(token.kind) || isDone(token, i, tokens);
  const start = Math.max(tokens.slice(0, at).map(isLimit).lastIndexOf(true), 0);
  const end = tokens.findIndex((token, i) => i > replaced && LIMITS.includes(token.kind));
  return { at, replaced, start, end: end < 0 ? tokens.length : end };
}

/** « mets du blanc au lieu du gris foncé » : sans le gris, ni son « foncé ». */
function dropColour(tokens) {
  const i = tokens.findIndex(({ kind }) => kind === 'colour');
  return tokens.slice(tokens[i + 1]?.kind === 'tone' ? i + 2 : i + 1);
}

/** Ces mots disent-ils la couleur ou l'endroit d'une tache qu'il a déjà ? (le rappel de markCorrections, en tête de phrase) */
function isWorn(words, [{ isReminder, colours, zone, side } = {}]) {
  return !!isReminder && words.some((word) => (word.kind === 'colour' && colours.includes(word.color))
    || (word.kind === 'side' && word.side === side) || (word.kind === 'zone' && word.zone === zone && !words.some(({ kind }) => kind === 'side')));
}

/** Les mots d'une phrase, sans la couleur ou l'endroit qui n'est pas le bon. */
export function settleInstead(tokens) {
  const found = findInstead(tokens);
  if (!found) return tokens;
  const { at, replaced, start, end } = found;
  const [before, after] = [tokens.slice(start, at), tokens.slice(at + 1, end)];
  const [isBefore, isAfter] = [before, after].map((words) => isWorn(words, tokens));
  const isKnown = isBefore !== isAfter; // « noire au lieu de blanche », et la tache qu'il a est noire : elle est blanche en vrai
  const isMistake = isKnown ? isBefore : isDone(tokens[start], start, tokens);
  const isColour = tokens[replaced].kind === 'colour';
  const isNewSentence = isMistake && start > 0; // « enlève la tache du dos, tu as mis… » : ce n'est plus à enlever
  const settle = () => {
    // « il est noir au lieu de blanc » : le sien, ou celui du jeu ? On ne devine pas, l'écran demandera.
    const isUnsure = !isKnown && !isMistake && (after.some(isDone) || before.some(({ kind }) => kind === 'is' || kind === 'has'));
    if (isUnsure) return without([...before, ...after], isColour ? COLOURS : PLACES);
    // « tu as mis du noir au lieu du blanc », « mets du blanc au lieu du noir » : du blanc
    if (isColour) return isMistake ? [{ kind: 'filler', isFix: true }, ...without(before, [...COLOURS, 'has']), ...after] : [...before, ...dropColour(after)];
    // « tu as mis la gauche au lieu de la droite » : pas la gauche, mais la droite
    return isMistake ? [{ kind: 'not' }, ...before.slice(isKnown ? 0 : 1), { kind: 'but' }, ...after] : [...before, { kind: 'not' }, ...after];
  };
  return settleInstead([...tokens.slice(0, start), ...(isNewSentence ? [NEW_SENTENCE] : []), ...settle(), ...tokens.slice(end)]);
}
