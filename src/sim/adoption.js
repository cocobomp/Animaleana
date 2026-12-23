// Animaux proposés à l'adoption : ils changent chaque jour de jeu et selon le lieu.

import { SPECIES, SPECIES_IDS, isOffered, offeredSpeciesIds } from './species.js';
import { createAnimal } from './animal.js';
import { crossPrice, isCross } from './crossBreed.js';
import { newCrossLook } from './crossLook.js';
import { DAYS_PER_YEAR } from './time.js';
import { seeded, pick, hashString } from './rng.js';

/**
 * Races proposées : à la maison, les races courantes + celles de la région ; en voyage, les races locales.
 * Seulement les espèces proposées (OFFERED_SPECIES, src/sim/species.js). all : tout le catalogue, même
 * les espèces pas encore proposées (pour vérifier les races d'une espèce).
 */
export function breedsFor(placeId, isHome = false, { all = false } = {}) {
  const list = [];
  for (const sid of SPECIES_IDS) {
    if (!all && !isOffered(sid)) continue; // espèce pas encore proposée : pas de nouvel animal
    for (const b of SPECIES[sid].breeds) {
      // homeShop : race d'ailleurs, mais si courante en France qu'on la trouve aussi à la maison.
      if (b.origin === placeId || (isHome && (b.origin === null || b.homeShop))) list.push({ species: sid, breed: b });
    }
  }
  if (!list.length) return isHome ? list : breedsFor(placeId, true, { all });
  return list;
}

/** Au refuge, on recueille les animaux gratuitement. */
export function adoptionPrice() {
  return 0;
}

export const AGE_STAGES = ['baby', 'young', 'adult'];
const SEED_RANGE = 1e6; // (les graines de robe vont de 0 à un million : src/sim/animal.js)

/** Âge (en jours de jeu) pour chaque choix d'âge à l'animalerie. */
export function stageAgeDays(speciesId, stage) {
  const sp = SPECIES[speciesId];
  const adult = sp.adultYears * DAYS_PER_YEAR;
  if (stage === 'baby') return adult * 0.15;
  if (stage === 'young') return adult * 0.6;
  return adult * 1.6;
}

/**
 * Prix à l'animalerie / à l'élevage : prix de base de l'espèce, plus cher pour une race
 * rare et prisée. Un cheval adulte (déjà débourré) coûte plus cher qu'un poulain ;
 * pour les petits animaux, c'est le bébé qui est le plus demandé.
 */
export function shopPrice(speciesId, breedId, stage = 'young') {
  const sp = SPECIES[speciesId];
  const breed = sp.breeds.find((b) => b.id === breedId);
  const rarity = breed?.rarity ?? 1;
  const breedFactor = (0.7 + 0.45 * rarity ** 1.4) * (breed?.priceMul ?? 1); // priceMul : race très recherchée
  const big = ['horse', 'cow'].includes(speciesId);
  const ageFactor = { baby: big ? 0.75 : 1.2, young: 1, adult: big ? 1.3 : 0.85 }[stage];
  // Une race peut avoir son propre prix de base (chats : catBreeds.js).
  return Math.round(((breed?.price ?? sp.price * breedFactor) * ageFactor) / 5) * 5;
}

/** Prix d'un animal de cet âge : celui de sa race, ou de ses deux races (croisé). */
export function animalPrice({ species, breed, look }, stage = 'young') {
  if (!isCross(look)) return shopPrice(species, breed, stage);
  return crossPrice(...look.mix.map((id) => shopPrice(species, id, stage)));
}

/** Races vendues : à l'animalerie de la maison, les races courantes et locales ; en voyage, celles de l'élevage local. */
export function shopBreeds(placeId, isHome) {
  return breedsFor(placeId, isHome);
}

/** Au refuge de la maison, un chien, un chat ou un lapin sur trois est un croisé de deux races courantes. */
const SHELTER_CROSS = { species: ['dog', 'cat', 'rabbit'], chance: 1 / 3 };

/** L'apparence d'un croisé du refuge (la même chaque fois qu'on relit la liste), ou null : une race pure. */
function shelterCross(key, { species, breed }, pool) {
  if (!SHELTER_CROSS.species.includes(species)) return null;
  const rng = seeded(`cross-${key}`); // (à part : le reste de la liste ne change pas)
  const others = pool.filter((p) => p.species === species && p.breed.id !== breed.id);
  if (!others.length || rng() > SHELTER_CROSS.chance) return null;
  return newCrossLook(species, [breed.id, pick(others, rng).breed.id], { rng });
}

/**
 * Liste du jour, identique tant que le jour ne change pas (graine fixe). À la maison, le premier cheval de la
 * liste est toujours adulte : on peut le monter (l'histoire, c'est celle de ton premier cheval : src/sim/quests.js).
 */
export function adoptionCandidates(placeId, day, adoptedKeys = [], isHome = false) {
  const rng = seeded(`adopt-${placeId}-${day}`);
  const pool = breedsFor(placeId, isHome);
  const count = isHome ? 9 : 5;
  const ids = offeredSpeciesIds();
  const out = [];
  if (!ids.length) return out; // (une ferme qui n'élève que des poules : personne à adopter, src/sim/farmKinds.js)
  let horse = false;
  for (let i = 0; i < count; i++) {
    const key = `${placeId}-${day}-${i}`;
    // Les espèces (proposées) sont tirées à tour de rôle pour qu'il y ait toujours de tout.
    const sid = ids[i % ids.length];
    const choices = pool.filter((p) => p.species === sid);
    let { breed } = choices.length ? pick(choices, rng) : pick(pool, rng);
    const species = choices.length ? sid : pool.find((p) => p.breed === breed).species;
    const sp = SPECIES[species];
    const firstHorse = isHome && species === 'horse' && !horse;
    // (le premier cheval de la maison se monte : pas un poney miniature)
    const rideable = pool.filter((p) => p.species === 'horse' && !p.breed.noRide);
    if (firstHorse && breed.noRide && rideable.length) breed = pick(rideable, rng).breed;
    if (species === 'horse') horse = true;
    const young = rng() < 0.35 && !firstHorse;
    const ageDays = young
      ? sp.adultYears * DAYS_PER_YEAR * (0.2 + rng() * 0.6)
      : sp.adultYears * DAYS_PER_YEAR + rng() * sp.lifespanYears * 0.45 * DAYS_PER_YEAR;
    // (seed : les marques de sa robe, les mêmes chaque fois qu'on relit la liste : l'animal vu dans son box du refuge,
    // sa vignette et l'animal adopté sont le même)
    const cross = isHome ? shelterCross(key, { species, breed }, pool) : null;
    const animal = createAnimal({ species, breed: breed.id, cross, ageDays, rng, location: placeId, day, seed: hashString(key) % SEED_RANGE });
    animal.adoptKey = key;
    if (!adoptedKeys.includes(key)) out.push(animal);
  }
  return out;
}
