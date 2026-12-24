// Les vraies teintes d'un animal, lues sur sa photo (fur : la principale et une deuxième), posées sur une robe du jeu. Le
// blanc d'une photo est celui d'une liste, de pattes ou d'un poitrail : jamais la couleur des crins, des rayures ou des feux.

import { colourGap, isWhiteCoat } from './coatColors.js';
import { TONE_ON_TONE, isPlain, plainLook, stripesOf } from './plainLook.js';

/** Écart sous lequel la robe du catalogue est gardée : elle est déjà réglée pour la 3D. */
const SAME_COLOUR = 34;
/** Écart sous lequel les deux teintes d'une robe se ressemblent trop pour dire laquelle va où (laine et tête d'un mouton blanc). */
const CLOSE_PAIR = 100;
/** Les dessins où le jeu pose lui-même des taches. */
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

/**
 * Chien tricolore (noir, blanc et feu) sans blanc dans ses deux grandes couleurs : elles vont au manteau et aux feux, chacune
 * à la place qui lui ressemble. Son peu de blanc est peint par ses marques (hasSpots) ; sinon la race garde le sien.
 */
function tintTricolor(look, [main, second], hasSpots) {
  const straight = colourGap(main, look.coat) + colourGap(second, look.third);
  const isTurned = colourGap(second, look.coat) + colourGap(main, look.third) < straight;
  const [coat, third] = isTurned ? [second, main] : [main, second];
  const own = keepIfClose(look.coat, coat);
  return { ...look, coat: own, third: keepIfClose(look.third, third), secondary: hasSpots ? own : look.secondary };
}

const isPainted = (look) => ['patches', 'spots'].includes(look.pattern);

/** Une robe où le jeu tache lui-même un fond blanc. */
const isSpottedWhite = (species, look) => isWhiteCoat(look.coat) && !!SPOTTED[species]?.includes(look.pattern);

/** Surtout colorée, sur une robe tachée à fond blanc : le fond prend sa couleur (les vaches et les lapins hollandais l'ont déjà bien). */
const isInsideOut = (species, look, [main]) => !isWhiteCoat(main) && species !== 'cow' && look.pattern !== 'dutch' && isSpottedWhite(species, look);

/** Les robes que la race dessine trop : ses vraies taches sont sur la photo, celles du jeu seraient de trop. null : elle va bien. */
function tintBare(species, look, fur) {
  if (isInsideOut(species, look, fur)) return plainLook(look, fur[0]);
  return isWhiteCoat(fur[0]) && isSpottedWhite(species, look) ? inWhite(look, fur[0]) : null;
}

function tintDog(look, fur, hasSpots) {
  // (noir et feu, avec du blanc : les feux restent)
  if (look.pattern === 'tan' && isWhiteCoat(fur[1])) return { ...look, coat: keepIfClose(look.coat, fur[0]) };
  const isTricolor = look.pattern === 'tricolor' && !isWhiteCoat(look.coat) && !fur.some(isWhiteCoat);
  return isTricolor ? tintTricolor(look, fur, hasSpots) : null;
}

/** Ce que chaque espèce a de particulier ; null : les deux teintes vont à leur place (tintTwo). */
const OWN_WAY = {
  horse: (look, { fur, hair }) => (isPainted(look) ? null : tintHorse(look, fur, hair)),
  sheep: (look, { fur, hair }) => (hair === null ? null : tintSheep(look, fur, hair)),
  dog: (look, { fur, hasSpots }) => tintDog(look, fur, hasSpots),
  cat: (look, { fur, hasSpots }) => tintWhiteCat(look, fur, hasSpots),
};

function tint(species, look, seen) {
  const bare = seen.hasSpots ? tintBare(species, look, seen.fur) : null;
  return bare ?? OWN_WAY[species]?.(look, seen) ?? tintTwo(look, seen.fur);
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
