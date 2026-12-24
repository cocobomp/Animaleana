// Ce dont se servent les règles qui lisent une phrase mot par mot : chacune regarde un mot et ses voisins, et rend le mot, un autre
// à sa place, ou rien. (src/sim/markIdioms.js, markAside.js, markHomophones.js, markNegations.js)

/** Les petits mots qui ne disent rien tout seuls. */
export const SMALL = ['article', 'of', 'filler', 'only'];

export const isPlace = (token) => ['zone', 'end', 'side'].includes(token?.kind);
/** « arrière », « devant », « front », « back » : à côté d'une patte, ils disent laquelle. (« AG » dit tout : l'antérieur gauche.) */
export const isEndWord = (token) => !!token.end && !token.isJoint && !token.side;

/** Le premier voisin (step : 1 après, -1 avant) qui n'est pas d'un de ces genres. */
export function neighbour(tokens, i, step, skipped = SMALL) {
  let at = i + step;
  while (skipped.includes(tokens[at]?.kind)) at += step;
  return tokens[at];
}

/** Les phrases, coupées aux points ; le rappel de la dernière tache (markCorrections) reste avec la première. */
function sentencesOf(tokens) {
  const ends = tokens.map((token, i) => (token.isHard && !tokens[i - 1]?.isReminder ? i + 1 : 0)).filter(Boolean);
  return [0, ...ends].map((start, n) => tokens.slice(start, ends[n]));
}

/** Les mots, une fois passées toutes ces règles, dans l'ordre : une phrase à la fois. */
export const applyRules = (tokens, rules) => (
  sentencesOf(tokens).flatMap((sentence) => rules.reduce((list, rule) => list.flatMap(rule), sentence))
);
