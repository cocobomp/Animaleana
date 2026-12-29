// 🐴 Le premier cheval : trois chevaux attendent dans la cour, le nouveau joueur en choisit un (les autres repartent).
// Trois adultes déjà montés, bien différents au premier regard : un doré, un bai, un clair. Logique pure
// (tests/starterHorses.test.js) ; les modèles : src/game/StarterHorses.js.

import { stageAgeDays } from './adoption.js';
import { createAnimal, freeName } from './animal.js';
import { pick, seeded } from './rng.js';

/** Un cheval de chaque rangée : [race, robe]. */
const TRIO = [
  [['haflinger', 0], ['quarter', 1]],
  [['franches_montagnes', 0], ['selle_francais', 0], ['pur_sang', 0]],
  [['camargue', 0], ['appaloosa', 0], ['arabe', 0]],
];
const SEED_RANGE = 1e6; // (les graines de robe : src/sim/animal.js)

/** Le joueur a-t-il encore son premier cheval à choisir ? */
export const isChoosingFirst = (profile) => !!profile?.starter && profile.place === profile.home
  && !profile.animals.some((a) => a.species === 'horse');

/** Vers où regarde le joueur en arrivant (rad) : ses trois chevaux, dans la cour ; sinon, sa maison. */
export const arrivalTurn = (profile) => (isChoosingFirst(profile) ? 0 : Math.PI);

/** Les trois chevaux de cette partie, toujours les mêmes ; vide une fois le choix fait. */
export function starterHorses(profile) {
  if (!isChoosingFirst(profile)) return [];
  const rng = seeded(`starter-${profile.id}`);
  const names = profile.animals.map((a) => a.name);
  return TRIO.map((row, i) => {
    const [breed, colorIndex] = pick(row, rng);
    const name = freeName(names, rng);
    names.push(name);
    const seed = Math.floor(rng() * SEED_RANGE);
    const animal = createAnimal({
      species: 'horse', breed, colorIndex, seed, name, rng, ageDays: stageAgeDays('horse', 'adult'), location: profile.home,
    });
    return { ...animal, adoptKey: `starter-${i}` };
  });
}
