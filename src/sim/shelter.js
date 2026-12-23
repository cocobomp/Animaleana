// Qui attend dans les box du refuge : les animaux proposés à l'adoption ce jour-là (adoptionCandidates), pas d'autres.
// Les petits (chiens, chats, lapins) ont une place dans un box du chenil, deux par box au plus ; les grands (chevaux,
// vaches, moutons, chèvres) ne tiennent pas dans un box : ils attendent dehors, au pré, et restent sur la liste du
// bureau. Un animal garde sa place toute la journée : adopté, il la laisse vide. Logique pure (tests/shelter.test.js) ;
// les modèles : src/game/ShelterPets.js.

import { adoptionCandidates, shopBreeds, stageAgeDays } from './adoption.js';
import { createAnimal } from './animal.js';
import { pick, seeded } from './rng.js';

/** Les espèces qui tiennent dans un box du chenil. */
export const KENNEL_SPECIES = ['dog', 'cat', 'rabbit'];
export const KENNEL_BOXES = 4;
export const SLOTS_PER_BOX = 2;
// Place 0 : couché dans le panier ; place 1 : assis ou debout près de la gamelle. Postures des modèles réalistes.
const POSES = {
  dog: [['lie'], ['sit', 'stand']],
  cat: [['lie', 'curl'], ['sit', 'stand']],
  rabbit: [['lie', 'sleep'], ['crouch', 'sit']],
};

/**
 * Le chenil du jour. Renvoie { pets: [{ animal, box, slot, pose, turn }], outside: [animal] } : pets, ceux des box
 * encore à adopter (box 0 à 3, slot 0 ou 1, turn : de combien il se tourne, en radians) ; outside : les grands encore
 * à adopter. ctx : { placeId, day, adoptedKeys, isHome }.
 */
export function shelterResidents({ placeId, day, adoptedKeys = [], isHome = true }) {
  const all = adoptionCandidates(placeId, day, [], isHome);
  const isWaiting = (a) => !adoptedKeys.includes(a.adoptKey);
  const small = all.filter((a) => KENNEL_SPECIES.includes(a.species)).slice(0, KENNEL_BOXES * SLOTS_PER_BOX);
  const pets = small.map((animal, i) => {
    const rng = seeded(`shelter-${animal.adoptKey}`);
    const slot = Math.floor(i / KENNEL_BOXES);
    const poses = POSES[animal.species][slot];
    return { animal, box: i % KENNEL_BOXES, slot, pose: poses[Math.floor(rng() * poses.length)], turn: (rng() - 0.5) * 1.1 };
  }).filter((p) => isWaiting(p.animal));
  return { pets, outside: all.filter((a) => !KENNEL_SPECIES.includes(a.species) && isWaiting(a)) };
}

/** Places de l'enclos de l'animalerie : deux dans un panier (0 et 1), deux dans la paille (2 et 3). */
export const SHOP_PLACES = 4;
const SHOP_STAGES = ['baby', 'young'];

/**
 * Les petits à vendre, visibles à l'animalerie ce jour-là. Renvoie [{ animal, choice, place, pose, turn }] ; choice :
 * les réglages de l'animalerie (espèce, race, robe, sexe, âge, graine) qui donnent cet animal, avec sa robe et ses marques. Celui qu'on
 * a acheté (même graine de robe, dans owned) n'est plus là. ctx : { placeId, day, owned: animaux du joueur, isHome }.
 */
export function shopResidents({ placeId, day, owned = [], isHome = true }) {
  const pool = shopBreeds(placeId, isHome).filter((p) => KENNEL_SPECIES.includes(p.species));
  const species = KENNEL_SPECIES.filter((id) => pool.some((p) => p.species === id));
  if (!species.length) return [];
  const rng = seeded(`shop-${placeId}-${day}`);
  const out = [];
  for (let place = 0; place < SHOP_PLACES; place++) {
    const sid = species[(place + day) % species.length];
    const { breed } = pick(pool.filter((p) => p.species === sid), rng);
    const choice = {
      species: sid, breed: breed.id, colorIndex: Math.floor(rng() * breed.colors.length), sex: rng() < 0.5 ? 'f' : 'm',
      stage: pick(SHOP_STAGES, rng), seed: Math.floor(rng() * 1e6),
    };
    const poses = POSES[sid][place < 2 ? 0 : 1];
    const pose = poses[Math.floor(rng() * poses.length)];
    const turn = (rng() - 0.5) * 1.2;
    // (créé même s'il est déjà acheté : le tirage des suivants ne change pas)
    const animal = createAnimal({ ...choice, ageDays: stageAgeDays(sid, choice.stage), name: '', rng, location: placeId, day });
    if (owned.some((a) => a.species === sid && a.look?.seed === choice.seed)) continue;
    out.push({ animal: { ...animal, adoptKey: `shop-${placeId}-${day}-${place}` }, choice, place, pose, turn });
  }
  return out;
}
