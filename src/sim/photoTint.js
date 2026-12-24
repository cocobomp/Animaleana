// Les vraies teintes d'un animal, lues sur sa photo (fur : la principale et une deuxième), posées sur une robe du jeu. Le
// blanc d'une photo est celui d'une liste, de pattes ou d'un poitrail : jamais la couleur des crins, des rayures ou des feux.

import { colourGap, isWhiteCoat } from './coatColors.js';
import { TONE_ON_TONE, isPlain, plainLook, stripesOf } from './plainLook.js';

/** Écart sous lequel la robe du catalogue est gardée : elle est déjà réglée pour la 3D. */
const SAME_COLOUR = 34;
/** Écart sous lequel les deux teintes d'une robe se ressemblent trop pour dire laquelle va où (laine et tête d'un mouton blanc). */
const CLOSE_PAIR = 100;
/** Les dessins où le jeu pose lui-même des taches sur un fond blanc. */
const SPOTTED = { dog: ['patches', 'tricolor'], rabbit: ['patches', 'dutch', 'butterfly'], cow: ['patches'] };
const WHITE = { fr: 'Blanc', en: 'White' };

const keepIfClose = (own, seen) => (colourGap(own, seen) < SAME_COLOUR ? own : seen);

/**
 * Robe d'un cheval : le corps prend la teinte principale, les crins la leur ou à défaut la deuxième, sauf le blanc de sa
 * liste. Le blanc des balzanes ne change pas.
 */
function tintHorse(look, [main, second], hair) {
  const coat = keepIfClose(look.coat, main);
  const mane = hair ?? (isWhiteCoat(second) ? look.mane : second);
  if (colourGap(main, mane) >= SAME_COLOUR) return { ...look, coat, mane: keepIfClose(look.mane, mane) };
  return { ...look, coat, mane: hair === null && look.mane !== look.coat ? look.mane : coat };
}

/** Robe d'un mouton : la laine prend la sienne, la tête et les pattes l'autre teinte (le blanc d'une liste n'en est pas une). */
function tintSheep(look, [main, second], wool) {
  const other = colourGap(main, wool) >= colourGap(second, wool) ? main : second;
  return { ...look, coat: keepIfClose(look.coat, wool), secondary: keepIfClose(look.secondary, isWhiteCoat(other) ? wool : other) };
}

/** Le clair va-t-il au clair si la teinte principale prend la place de la deuxième ? */
function isSwapped(look, [main, second]) {
  if (colourGap(look.coat, look.secondary) < CLOSE_PAIR) return false;
  const straight = colourGap(main, look.coat) + colourGap(second, look.secondary);
  return colourGap(second, look.coat) + colourGap(main, look.secondary) < straight;
}

/** Les teintes d'une robe à deux couleurs vont chacune à la place qui lui ressemble le plus ; sinon la principale au corps. */
function tintPair(look, [main, second]) {
  const [coat, secondary] = isSwapped(look, [main, second]) ? [second, main] : [main, second];
  const tinted = { ...look, coat: keepIfClose(look.coat, coat), secondary: keepIfClose(look.secondary, secondary) };
  if (look.third === look.secondary) tinted.third = tinted.secondary;
  return tinted;
}

/** Les deux teintes posées sur une robe, quelle que soit l'espèce. */
function tintTwo(look, [main, second]) {
  if (look.secondary === look.coat) {
    const coat = keepIfClose(look.coat, main);
    return { ...look, coat, secondary: coat, third: look.third === look.coat ? coat : look.third };
  }
  // (un poil d'une seule teinte sur une robe à deux couleurs : la deuxième reste celle du catalogue)
  if (colourGap(main, second) < SAME_COLOUR) {
    const isMainFirst = colourGap(main, look.coat) <= colourGap(main, look.secondary);
    return isMainFirst ? { ...look, coat: keepIfClose(look.coat, main) } : { ...look, secondary: keepIfClose(look.secondary, main) };
  }
  return tintPair(look, [main, second]);
}

/** Tout blanc : les taches de sa photo iront dessus. */
function inWhite(look, white) {
  const coat = keepIfClose(look.coat, white);
  return isPlain(look) && coat === look.coat ? look : { ...plainLook(look, coat), colorName: WHITE };
}

/** Une robe de chat dans cette couleur : ses rayures suivent, son blanc reste. */
function catInColour(look, colour) {
  const coat = keepIfClose(look.coat, colour);
  if (coat === look.coat) return look;
  const follow = (c) => (c === look.coat ? coat : c);
  const secondary = TONE_ON_TONE.has(look.pattern) ? stripesOf(coat) : follow(look.secondary);
  return { ...look, coat, secondary, third: look.third === look.secondary ? secondary : follow(look.third) };
}

/**
 * Un chat qui a du blanc : sa couleur va au poil, le blanc à ses plages blanches (surtout blanc : seules la tête et la queue
 * sont colorées), sauf si ses marques les peignent (hasSpots). null : rien de blanc, ou une robe où le blanc a déjà sa place.
 */
function tintWhiteCat(look, [main, second], hasSpots) {
  const [isMostlyWhite, hasSomeWhite] = [main, second].map(isWhiteCoat);
  if (look.pattern === 'points' || !(isMostlyWhite || hasSomeWhite)) return null;
  if (isMostlyWhite && (hasSpots || hasSomeWhite)) return inWhite(look, main);
  if (look.pattern === 'tricolor') return null;
  if (isMostlyWhite) return { ...catInColour(look, second), white: 'van' };
  const isWhitePlaced = hasSpots || !!look.white || look.pattern === 'bicolor';
  return isWhitePlaced ? catInColour(look, main) : { ...catInColour(look, main), white: 'tuxedo' };
}

const isPainted = (look) => ['patches', 'spots'].includes(look.pattern);

/** Un animal surtout blanc que le jeu tacherait à sa façon : ses vraies taches sont sur la photo, les autres seraient de trop. */
const isTooSpotted = (species, look, [main]) => isWhiteCoat(main) && isWhiteCoat(look.coat) && !!SPOTTED[species]?.includes(look.pattern);

function tint(species, look, { fur, hair, hasSpots }) {
  if (hasSpots && isTooSpotted(species, look, fur)) return inWhite(look, fur[0]);
  if (species === 'horse' && !isPainted(look)) return tintHorse(look, fur, hair);
  if (species === 'sheep' && hair !== null) return tintSheep(look, fur, hair);
  // (noir et feu, avec du blanc : les feux restent)
  if (look.pattern === 'tan' && isWhiteCoat(fur[1])) return { ...look, coat: keepIfClose(look.coat, fur[0]) };
  return (species === 'cat' ? tintWhiteCat(look, fur, hasSpots) : null) ?? tintTwo(look, fur);
}

const isSameCoat = (a, b) => ['coat', 'secondary', 'third', 'mane', 'pattern', 'white'].every((key) => a[key] === b[key]);

/**
 * Donne à une robe du jeu les vraies teintes du pelage. fur : [la principale, une deuxième] ; hair : celle des crins d'un
 * cheval ou de la laine d'un mouton, si on la connaît ; hasSpots : ses taches vues sur la photo seront peintes par-dessus
 * (ownMarks.js). isOwnCoat : elle n'est plus celle du catalogue, son nom de robe ne va plus (coatName, src/ui/names.js).
 */
export function tintLook(species, look, { fur, hair = null, hasSpots = false }) {
  if (!fur) return look;
  const tinted = tint(species, look, { fur, hair, hasSpots });
  return isSameCoat(look, tinted) ? look : { ...tinted, isOwnCoat: true };
}
