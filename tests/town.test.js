import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAnimal } from '../src/sim/animal.js';
import { REST_MINUTES, WAIT_MINUTES } from '../src/sim/babies.js';
import { PLACES, PLACE_IDS } from '../src/sim/places.js';
import { createProfile, loadProfile, migrate, saveProfile } from '../src/sim/profile.js';
import { memoryStore } from '../src/sim/saveStore.js';
import { seeded } from '../src/sim/rng.js';
import {
  ROAD_EVENTS, TOWN_ID, TOWN_PETS_MAX, arriveInTown, canComeToTown, chosenPets, comeHome, inTown, pickRoadEvent,
  pickTalk, planRoad, togglePet, townHomeCopy, townPets,
} from '../src/sim/town.js';

const pet = (species, id, extra = {}) => ({ ...createAnimal({ species, name: id, rng: seeded(id) }), id, ...extra });

function farm(...animals) {
  const p = createProfile('Test');
  p.animals = animals;
  return p;
}

/** Un stockage d'essai (localStorage). */
function storage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i], get length() { return m.size; } };
}

describe('🏘️ la petite ville : qui vient', () => {
  it('la ville est un lieu à part : ni destination, ni quête', () => {
    expect(PLACES[TOWN_ID].near).toBe(true);
    expect(PLACE_IDS).not.toContain(TOWN_ID);
    expect(PLACE_IDS).toHaveLength(Object.keys(PLACES).length - 1);
  });

  it('seulement ses chiens et ses chats, présents à la ferme', () => {
    const p = farm(pet('dog', 'd1'), pet('cat', 'c1'), pet('horse', 'h1'), pet('dog', 'd2', { location: 'alpes' }), pet('dog', 'd3', { client: { name: 'X' } }));
    expect(townPets(p).map((a) => a.id)).toEqual(['d1', 'c1']);
    expect(canComeToTown(p, p.animals[2])).toBe(false);
  });

  it('une maman au nid et ses nouveau-nés restent à la ferme ; une grossesse qui commence peut venir', () => {
    const clock = 5000;
    const p = farm(
      pet('dog', 'début', { pregnant: { at: clock + WAIT_MINUTES * 0.9 } }), pet('dog', 'bientôt', { pregnant: { at: clock + 60 } }), pet('dog', 'prête', { pregnant: { at: clock } }),
      pet('cat', 'maman', { restUntil: clock + REST_MINUTES }), pet('cat', 'chaton', { parents: ['maman', 'papa'] }), pet('cat', 'grand', { parents: ['autre', 'papa'] }),
    );
    p.clock = clock;
    expect(townPets(p).map((a) => a.id)).toEqual(['début', 'grand']);
    p.clock += REST_MINUTES;
    expect(townPets(p).map((a) => a.id)).toContain('chaton');
  });

  it('garde le dernier choix, même « personne » ; la première fois, le plus proche', () => {
    const p = farm(pet('dog', 'd1', { bond: 10 }), pet('cat', 'c1', { bond: 60 }));
    expect(chosenPets(p)).toEqual(['c1']);
    planRoad(p, ['d1', 'c1'], () => 0);
    expect(chosenPets(p)).toEqual(['d1', 'c1']);
    planRoad(p, [], () => 0);
    expect(chosenPets(p)).toEqual([]);
    p.town.pets = ['parti'];
    expect(chosenPets(p)).toEqual(['c1']);
  });

  it('une ferme sans chien ni chat peut y aller aussi', () => {
    const p = farm(pet('horse', 'h1'));
    expect(chosenPets(p)).toEqual([]);
    arriveInTown(p, chosenPets(p));
    expect(inTown(p)).toBe(true);
    expect(p.animals[0].location).toBe('maison');
  });

  it(`pas plus de ${TOWN_PETS_MAX} animaux`, () => {
    let ids = [];
    for (const id of ['a', 'b', 'c', 'd', 'e']) ids = togglePet(ids, id);
    expect(ids).toEqual(['a', 'b', 'c', 'd']);
    expect(togglePet(ids, 'b')).toEqual(['a', 'c', 'd']);
  });

  it('jamais deux fois de suite la même rencontre sur la route', () => {
    const rng = seeded('route');
    let last = null;
    const seen = new Set();
    for (let i = 0; i < 60; i++) {
      const next = pickRoadEvent(last, rng);
      expect(next).not.toBe(last);
      seen.add(next);
      last = next;
    }
    expect([...seen].sort()).toEqual([...ROAD_EVENTS].sort());
  });
});

describe('🏘️ ce que disent les passants', () => {
  const pets = (...species) => species.map((sp, i) => ({ id: `${sp}${i}`, species: sp }));

  it("avec un chien à côté, on ne demande pas la race du chat caché dans le sac ; deux fois de suite, jamais le même mot", () => {
    const rng = seeded(7);
    let last = null;
    for (let i = 0; i < 200; i++) {
      const { id, pet } = pickTalk({ pets: pets('dog', 'cat', 'cat'), last }, rng);
      expect(id).not.toBe(last);
      if (pet.species === 'cat') expect(id).toBe('cat');
      else expect(['breed', 'name', 'soft']).toContain(id);
      last = id;
    }
  });

  it('un chat tout seul : on parle de lui ; personne : bonjour ; première visite : le chemin', () => {
    const rng = seeded(8);
    const said = new Set(Array.from({ length: 60 }, () => pickTalk({ pets: pets('cat') }, rng).id));
    expect([...said].sort()).toEqual(['breed', 'cat', 'name']);
    expect(pickTalk({ pets: [] }, rng).id).toBe('hello');
    expect(pickTalk({ pets: pets('dog'), isLost: true }, rng).id).toBe('market');
  });
});

describe('🏘️ la partie enregistrée ne contient jamais la ville', () => {
  beforeEach(() => vi.stubGlobal('localStorage', storage()));
  afterEach(() => vi.unstubAllGlobals());

  function inTownWith() {
    const p = farm(pet('dog', 'd1'), pet('cat', 'c1'), pet('horse', 'h1'));
    const visited = [...p.visited];
    arriveInTown(p, ['d1', 'c1']);
    p.money = 777;
    p.photos = [{ id: 'x', place: TOWN_ID }];
    return { p, visited };
  }

  it('la copie écrite dit « à la ferme », avec les achats ; la partie en cours ne bouge pas', () => {
    const { p, visited } = inTownWith();
    const copy = townHomeCopy(p);
    expect(JSON.stringify(copy)).not.toContain(`"${TOWN_ID}"`);
    expect(copy.place).toBe('maison');
    expect(copy.animals.map((a) => a.location)).toEqual(['maison', 'maison', 'maison']);
    expect(copy.money).toBe(777);
    expect(p.place).toBe(TOWN_ID);
    expect(p.animals[0].location).toBe(TOWN_ID);
    expect(p.visited).toEqual(visited);
  });

  it('à la ferme, rien n’est copié', () => {
    const p = farm(pet('dog', 'd1'));
    expect(townHomeCopy(p)).toBe(p);
  });

  it('sur l’appareil : quitter en ville, revenir à la ferme', () => {
    const { p } = inTownWith();
    saveProfile(p);
    expect(localStorage.length).toBeGreaterThan(0);
    for (let i = 0; i < localStorage.length; i++) expect(localStorage.getItem(localStorage.key(i))).not.toContain(`"${TOWN_ID}"`);
    const back = loadProfile(p.id);
    expect(back.place).toBe('maison');
    expect(back.money).toBe(777);
    expect(back.animals.every((a) => a.location === 'maison')).toBe(true);
  });

  it('en mémoire aussi, et une partie qui dirait « ville » est ramenée à la ferme', () => {
    const { p } = inTownWith();
    const store = memoryStore();
    store.save(p);
    expect(JSON.stringify(store.load(p.id))).not.toContain(`"${TOWN_ID}"`);
    const old = migrate(JSON.parse(JSON.stringify(p)));
    expect(old.place).toBe('maison');
    expect(old.animals.some((a) => a.location === TOWN_ID)).toBe(false);
  });

  it('le retour ramène ceux qui sont venus, et eux seuls', () => {
    const { p } = inTownWith();
    p.animals[2].location = 'alpes';
    comeHome(p);
    expect(p.animals.map((a) => a.location)).toEqual(['maison', 'maison', 'alpes']);
    expect(p.place).toBe('maison');
  });
});
