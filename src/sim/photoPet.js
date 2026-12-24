// 📷 « D'après une photo » : de la réponse du relais (src/cloud/photoPet.js) à un animal du jeu. Règles pures, sans 3D.
//
// Le relais dit l'espèce, la race du jeu la plus proche, sa robe, une deuxième race si c'est un croisé, et les deux
// vraies teintes du pelage. L'animal prend la forme et le dessin de la robe de sa race, avec ses teintes à lui.

import { resolveLook } from './baseLook.js';
import { colourGap, toFurColour } from './coatColors.js';
import { newCrossLook } from './crossLook.js';
import { cleanMarks } from './ownMarks.js';
import { SPECIES, getBreed } from './species.js';

/** Écart sous lequel la robe du catalogue est gardée : elle est déjà réglée pour la 3D. */
const SAME_COLOUR = 34;
/** Écart sous lequel les deux teintes d'une robe se ressemblent trop pour dire laquelle va où (laine et tête d'un mouton blanc). */
const CLOSE_PAIR = 100;
const MAX_COLOUR = 0xffffff;

/** Les couleurs d'yeux que le relais sait dire. */
const EYES = ['blue', 'green', 'yellow', 'brown', 'orange'];

const isColour = (c) => Number.isInteger(c) && c >= 0 && c <= MAX_COLOUR;

/**
 * La réponse du relais, vérifiée : { species, mix, colorIndex, fur, stage, marks, eyes }, ou null (pas un animal du jeu).
 * mix : une race, ou deux pour un croisé. isBreedKnown : false si la race n'est qu'un point de départ, à choisir.
 * marks : ses taches vues sur la photo (ownMarks.js), une liste peut-être vide. eyes : null, ou { left, right } (EYES).
 */
export function readFinding(found) {
  const species = Object.keys(SPECIES).find((id) => id === found?.species);
  if (!species) return null;
  const { breeds } = SPECIES[species];
  const breed = getBreed(species, found.breed);
  const other = getBreed(species, found.breed2);
  const first = breed ?? breeds[0];
  const robe = Number.isInteger(found.colour) && first.colors[found.colour] ? found.colour : 0;
  const fur = Array.isArray(found.fur) && found.fur.length === 2 && found.fur.every(isColour) ? found.fur.map(toFurColour) : null;
  const { left, right } = found.eyes ?? {};
  return {
    species,
    mix: breed && other && other !== breed ? [breed.id, other.id] : [first.id],
    isBreedKnown: !!breed,
    colorIndex: robe,
    fur,
    stage: found.young === true ? 'baby' : 'adult',
    marks: cleanMarks(found.marks),
    eyes: EYES.includes(left) && EYES.includes(right) ? { left, right } : null,
  };
}

const keepIfClose = (own, seen) => (colourGap(own, seen) < SAME_COLOUR ? own : seen);

/** Robe d'un cheval : le corps prend la teinte principale, les crins la deuxième (le blanc des balzanes ne change pas). */
function tintHorse(look, [main, second]) {
  const coat = keepIfClose(look.coat, main);
  if (colourGap(main, second) >= SAME_COLOUR) return { ...look, coat, mane: keepIfClose(look.mane, second) };
  return { ...look, coat, mane: look.mane === look.coat ? coat : look.mane };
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

const isPainted = (look) => ['patches', 'spots'].includes(look.pattern);

/** Les deux teintes [principale, deuxième] posées sur une robe du jeu. */
function tint(species, look, fur) {
  if (species === 'horse' && !isPainted(look)) return tintHorse(look, fur);
  const [main, second] = fur;
  if (look.secondary === look.coat) {
    const coat = keepIfClose(look.coat, main);
    return { ...look, coat, secondary: coat, third: look.third === look.coat ? coat : look.third };
  }
  // (un poil d'une seule teinte sur une robe à deux couleurs : la deuxième reste celle du catalogue)
  if (colourGap(main, second) < SAME_COLOUR) {
    const isMainFirst = colourGap(main, look.coat) <= colourGap(main, look.secondary);
    return isMainFirst ? { ...look, coat: keepIfClose(look.coat, main) } : { ...look, secondary: keepIfClose(look.secondary, main) };
  }
  return tintPair(look, fur);
}

const isSameCoat = (a, b) => ['coat', 'secondary', 'third', 'mane'].every((key) => a[key] === b[key]);

/**
 * Donne à une robe du jeu les deux vraies teintes du pelage, sans changer son dessin. isOwnCoat : elle n'est plus celle
 * du catalogue, son nom de robe ne va plus (coatName, src/ui/names.js).
 */
export function tintLook(species, look, fur) {
  if (!fur) return look;
  const tinted = tint(species, look, fur);
  return isSameCoat(look, tinted) ? look : { ...tinted, isOwnCoat: true };
}

/**
 * L'apparence de l'animal. pet : { species, mix, colorIndex, fur, seed } ; fur null : la robe du catalogue telle quelle.
 * Un croisé est tiré avec rng (une autre allure à chaque appel) ; seed : ses marques blanches et ses taches.
 */
export function photoLook({ species, mix, colorIndex = 0, fur = null, seed }, rng = Math.random) {
  const look = mix.length === 2
    ? newCrossLook(species, mix, { rng, colors: [colorIndex] })
    : resolveLook(species, mix[0], colorIndex);
  return tintLook(species, Number.isFinite(seed) ? { ...look, seed } : look, fur);
}
