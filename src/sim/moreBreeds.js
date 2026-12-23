// Races ajoutées à la demande de la joueuse (« mettre plus de races »), à la suite de celles de species.js et de
// catBreeds.js : même format, avec pour chacune son pays (from), son caractère (temper) et une phrase (desc) lus sur sa
// carte à l'animalerie. Toujours en fin de liste : la race d'une vieille partie se devine à la première robe qui convient.
import { MORE_CATS } from './moreCats.js';
import { MORE_DOGS } from './moreDogs.js';
import { MORE_HORSES } from './moreHorses.js';
import { MORE_RABBITS } from './moreRabbits.js';

/** Races ajoutées, par espèce. */
export const MORE_BREEDS = { horse: MORE_HORSES, dog: MORE_DOGS, cat: MORE_CATS, rabbit: MORE_RABBITS };
