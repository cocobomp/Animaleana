// Les couleurs de son vrai animal, pour les montrer et les nommer (« Mon vrai animal », src/ui/petMaker.js).

import { channels, colourGap, isWhiteCoat } from './coatColors.js';
import { MARK_COLOURS } from './ownMarks.js';

/** Les plus courantes d'abord. */
const USUAL = ['black', 'white', 'brown', 'red', 'cream', 'grey', 'tan', 'chocolate'].map((key) => MARK_COLOURS[key]);
/** Deux pastilles plus proches que cela : on n'en montre qu'une (named : quand elles portent le même nom). */
const TOO_ALIKE = { any: 20, named: 55 };
/** Une tache se voit sur son poil à partir de cet écart. */
const STANDS_OUT = 110;
/** Avec la gomme, une seule rangée sur le plus petit téléphone. */
export const PALETTE_SIZE = 6;

function isAlike(a, b) {
  if (isWhiteCoat(a) !== isWhiteCoat(b)) return false;
  return colourGap(a, b) < (colourKey(a) === colourKey(b) ? TOO_ALIKE.named : TOO_ALIKE.any);
}

/**
 * Les couleurs à proposer pour une tache : les siennes, puis les plus courantes, jamais deux presque pareilles. brush : celle
 * du moment, toujours là.
 */
export function paletteFor(look, brush = null) {
  const own = [look.coat, look.secondary, look.third].filter(Number.isInteger);
  const list = [...own, ...USUAL].reduce((all, c) => (all.length < PALETTE_SIZE && !all.some((d) => isAlike(c, d)) ? [...all, c] : all), []);
  return brush === null || list.includes(brush) ? list : [...list.slice(0, PALETTE_SIZE - 1), brush];
}

/** Cette couleur, dans sa nuance à lui s'il la porte déjà (le même nom : « noire » ne devient pas « chocolat »). */
export const ownShade = (look, color) => paletteFor(look).find((c) => isAlike(c, color)) ?? color;

/** Celle déjà choisie quand l'écran s'ouvre : elle se voit sur son poil. */
export function firstBrush(look) {
  const palette = paletteFor(look);
  return palette.find((c) => colourGap(c, look.coat) > STANDS_OUT) ?? palette[0];
}

/** Ce que l'œil retient d'une couleur pour la nommer : sa clarté, sa chaleur, sa teinte (un presque noir gris est noir, pas chocolat). */
function feel(color) {
  const [r, g, b] = channels(color);
  return [(r + g + b) / 3, r - b, 2 * g - r - b];
}

/** Le nom (clé de MARK_COLOURS) de la couleur la plus proche. */
export function colourKey(color) {
  const seen = feel(color);
  const gapTo = (key) => Math.hypot(...feel(MARK_COLOURS[key]).map((x, i) => x - seen[i]));
  return Object.keys(MARK_COLOURS).reduce((best, key) => (gapTo(key) < gapTo(best) ? key : best));
}
