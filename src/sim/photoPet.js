// 📷 « D'après une photo » : de la réponse du relais (src/cloud/photoPet.js) à un animal du jeu. Règles pures, sans 3D.
//
// Le relais dit l'espèce, la race du jeu la plus proche, sa robe, une deuxième race si c'est un croisé, et les vraies
// teintes du pelage. L'animal prend la forme et le dessin de la robe de sa race, avec ses teintes à lui (photoTint.js).

import { resolveLook } from './baseLook.js';
import { toFurColour } from './coatColors.js';
import { newCrossLook } from './crossLook.js';
import { cleanMarks } from './ownMarks.js';
import { tintLook } from './photoTint.js';
import { SPECIES, getBreed } from './species.js';

const MAX_COLOUR = 0xffffff;

/** Les couleurs d'yeux que le relais sait dire. */
const EYES = ['blue', 'green', 'yellow', 'brown', 'orange'];

const isColour = (c) => Number.isInteger(c) && c >= 0 && c <= MAX_COLOUR;

/**
 * La réponse du relais, vérifiée : { species, mix, colorIndex, fur, hair, stage, marks, eyes }, ou null (pas un animal du
 * jeu). mix : une race, ou deux pour un croisé. isBreedKnown : false si la race n'est qu'un point de départ, à choisir.
 * hair : la teinte des crins d'un cheval ou de la laine d'un mouton, ou null.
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
    hair: isColour(found.hair) ? toFurColour(found.hair) : null,
    stage: found.young === true ? 'baby' : 'adult',
    marks: cleanMarks(found.marks),
    eyes: EYES.includes(left) && EYES.includes(right) ? { left, right } : null,
  };
}

/**
 * L'apparence de l'animal. pet : { species, mix, colorIndex, fur, hair, seed, hasSpots } ; fur null : la robe du catalogue
 * telle quelle ; hasSpots : ses taches vues sur la photo seront peintes par-dessus. Un croisé est tiré avec rng (une autre
 * allure à chaque appel) ; seed : ses marques blanches et ses taches.
 */
export function photoLook({ species, mix, colorIndex = 0, fur = null, hair = null, seed, hasSpots = false }, rng = Math.random) {
  const look = mix.length === 2
    ? newCrossLook(species, mix, { rng, colors: [colorIndex] })
    : resolveLook(species, mix[0], colorIndex);
  return tintLook(species, Number.isFinite(seed) ? { ...look, seed } : look, { fur, hair, hasSpots });
}
