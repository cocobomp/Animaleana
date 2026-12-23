// Les animaux visibles au refuge : ceux de la liste d'adoption du jour, pas d'autres (src/sim/shelter.js). Les petits
// dans les box du chenil, les grands dehors ; un animal adopté laisse sa place vide.

import { describe, it, expect, afterEach } from 'vitest';
import { shelterResidents, shopResidents, KENNEL_SPECIES, KENNEL_BOXES, SHOP_PLACES, SLOTS_PER_BOX } from '../src/sim/shelter.js';
import { adoptionCandidates, shopBreeds } from '../src/sim/adoption.js';
import { setFarmSpecies } from '../src/sim/species.js';

const HOME = 'maison';
const at = (day, adoptedKeys = []) => shelterResidents({ placeId: HOME, day, adoptedKeys, isHome: true });
const keys = (list) => list.map((a) => a.adoptKey).sort();
/** Sans l'identifiant (tiré au hasard à chaque lecture de la liste ; le reste de l'animal ne change pas). */
const plain = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'id' ? undefined : v)));

afterEach(() => setFarmSpecies(null));

describe('les pensionnaires du refuge', () => {
  it('ce sont les animaux de la liste d\'adoption du jour : mêmes individus, même espèce, race, robe et âge', () => {
    for (const day of [1, 2, 13, 40]) {
      const list = adoptionCandidates(HOME, day, [], true);
      const { pets, outside } = at(day);
      const seen = [...pets.map((p) => p.animal), ...outside];
      for (const a of seen) expect(plain(list.find((x) => x.adoptKey === a.adoptKey))).toEqual(plain(a));
      expect(keys(seen)).toEqual(keys(list)); // (ancienne partie : au plus 8 petits sur les 9 du jour, tous logés)
    }
  });

  it('les petits dans les box (deux par box au plus, jamais deux à la même place), les grands dehors', () => {
    const { pets, outside } = at(13);
    expect(pets.length).toBeGreaterThan(0);
    for (const p of pets) {
      expect(KENNEL_SPECIES).toContain(p.animal.species);
      expect(p.box).toBeGreaterThanOrEqual(0);
      expect(p.box).toBeLessThan(KENNEL_BOXES);
      expect(p.slot).toBeLessThan(SLOTS_PER_BOX);
      expect(typeof p.pose).toBe('string');
    }
    expect(new Set(pets.map((p) => `${p.box}-${p.slot}`)).size).toBe(pets.length);
    expect(outside.length).toBeGreaterThan(0);
    for (const a of outside) expect(KENNEL_SPECIES).not.toContain(a.species);
  });

  it('ils suivent les élevages de la ferme : que des chiens et des chats, ou personne', () => {
    setFarmSpecies(['dog', 'cat']);
    const pets = at(13);
    expect(pets.outside).toEqual([]);
    expect(pets.pets).toHaveLength(KENNEL_BOXES * SLOTS_PER_BOX); // (9 à adopter : le neuvième reste sur la liste du bureau)
    expect(new Set(pets.pets.map((p) => p.animal.species))).toEqual(new Set(['dog', 'cat']));
    setFarmSpecies(['cow']);
    expect(at(13).pets).toEqual([]);
    expect(at(13).outside.every((a) => a.species === 'cow')).toBe(true);
    setFarmSpecies([]); // (que des poules : personne à adopter)
    expect(at(13)).toEqual({ pets: [], outside: [] });
  });

  it('adopté, il quitte son box ; les autres gardent leur place et leur position', () => {
    setFarmSpecies(['dog', 'cat', 'rabbit']);
    const before = at(13).pets;
    const gone = before[2];
    const after = at(13, [gone.animal.adoptKey]).pets;
    expect(after).toHaveLength(before.length - 1);
    expect(after.find((p) => p.animal.adoptKey === gone.animal.adoptKey)).toBeUndefined();
    expect(after.some((p) => p.box === gone.box && p.slot === gone.slot)).toBe(false); // (sa place reste vide)
    for (const p of after) expect(plain(before.find((x) => x.animal.adoptKey === p.animal.adoptKey))).toEqual(plain(p));
    const allGone = at(13, adoptionCandidates(HOME, 13, [], true).map((a) => a.adoptKey));
    expect(allGone).toEqual({ pets: [], outside: [] });
  });

  it('le lendemain, d\'autres animaux ; le même jour, toujours les mêmes', () => {
    expect(plain(at(13))).toEqual(plain(at(13)));
    expect(keys(at(14).pets.map((p) => p.animal))).not.toEqual(keys(at(13).pets.map((p) => p.animal)));
  });
});

describe('les petits à vendre, visibles à l\'animalerie', () => {
  const shop = (day, owned = []) => shopResidents({ placeId: HOME, day, owned, isHome: true });

  it('des races vraiment vendues, une place chacun, les mêmes toute la journée', () => {
    const pool = shopBreeds(HOME, true);
    for (const day of [1, 13, 40]) {
      const list = shop(day);
      expect(list).toHaveLength(SHOP_PLACES);
      expect(new Set(list.map((p) => p.place)).size).toBe(SHOP_PLACES);
      for (const { animal, choice } of list) {
        expect(KENNEL_SPECIES).toContain(choice.species);
        const sold = pool.find((p) => p.species === choice.species && p.breed.id === choice.breed);
        expect(sold.breed.colors[choice.colorIndex]).toBeTruthy();
        expect(animal.look.seed).toBe(choice.seed);
      }
      expect(plain(shop(day))).toEqual(plain(list));
    }
  });

  it('acheté, il n\'est plus dans l\'enclos ; une ferme sans petits animaux : l\'enclos est vide', () => {
    const [first, ...others] = shop(13);
    expect(plain(shop(13, [first.animal]))).toEqual(plain(others));
    setFarmSpecies(['cow']);
    expect(shop(13)).toEqual([]);
  });
});
