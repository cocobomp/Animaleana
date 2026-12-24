// Les petits mots qui ne disent rien tout seuls, et le voisin d'un mot par-dessus eux. (src/sim/markIdioms.js, markAside.js)

export const SMALL = ['article', 'of', 'filler', 'only'];

/** Le premier voisin (step : 1 après, -1 avant) qui n'est pas d'un de ces genres. */
export function neighbour(tokens, i, step, skipped = SMALL) {
  let at = i + step;
  while (skipped.includes(tokens[at]?.kind)) at += step;
  return tokens[at];
}
