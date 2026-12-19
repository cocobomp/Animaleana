// « Ta ferme » : les élevages choisis à la création (src/sim/farmKinds.js). Le profil rangé à la lecture, les espèces
// proposées, les bâtiments présents ou absents, les quêtes cachées, l'ajout d'un élevage et les anciennes parties.

import { describe, it, expect, afterEach } from 'vitest';
import {
  FARM_KINDS, FARM_KIND_IDS, DEFAULT_FARM_KINDS, COOP_SPOTS, normalizeFarmKinds, farmKindsOf, hasFarmKind, missingFarmKinds,
  farmSpeciesOf, startFarm, canAddFarmKind, addFarmKind,
} from '../src/sim/farmKinds.js';
import { createProfile, migrate } from '../src/sim/profile.js';
import { SPECIES_IDS, OFFERED_SPECIES, CORE_SPECIES, isOffered, offeredSpeciesIds, allOffered, coreShown, setFarmSpecies } from '../src/sim/species.js';
import { adoptionCandidates, shopBreeds } from '../src/sim/adoption.js';
import { createAnimal } from '../src/sim/animal.js';
import { OBJECTIVES, objectiveShown } from '../src/sim/objectives.js';
import { STORY, mainQuest, storyView, otherQuests, joinedQuests, canJoin, trackerQuest } from '../src/sim/quests.js';
import { TUTORIAL_STEPS } from '../src/sim/tutorial.js';
import { structureShown, validatePlacement, coreRects } from '../src/sim/construction.js';
import { PLACE_IDS } from '../src/sim/places.js';
import { defaultFacilities, tickFacilities } from '../src/sim/facilities.js';

const CORES = Object.keys(CORE_SPECIES);
/** Une partie neuve avec ces élevages, « en cours » (les espèces proposées suivent, comme dans le jeu). */
function farm(kinds, mode = 'manage') {
  const p = startFarm(createProfile('Lou', mode), kinds);
  setFarmSpecies(farmSpeciesOf(p));
  return p;
}
const shownCores = (p) => CORES.filter((id) => coreShown(p, id));
const quest = (id) => OBJECTIVES.find((o) => o.id === id);
const own = (p, species, breed) => {
  const a = createAnimal({ species, breed, name: 'Test', location: p.home, seed: 7 });
  p.animals.push(a);
  return a;
};

afterEach(() => setFarmSpecies(null));

describe('le profil : farmKinds rangé à la lecture', () => {
  it('absent, abîmé, vide ou complet : tous les élevages (null)', () => {
    for (const raw of [undefined, null, 'horses', 12, {}, [], ['licornes'], [...FARM_KIND_IDS], [...FARM_KIND_IDS, 'horses']]) {
      expect(normalizeFarmKinds(raw), JSON.stringify(raw)).toBeNull();
    }
  });

  it('une liste : élevages connus, sans doublon, dans l\'ordre du catalogue', () => {
    expect(normalizeFarmKinds(['hens', 'cows', 'cows', 'dragons', 3])).toEqual(['cows', 'hens']);
    expect(normalizeFarmKinds(['horses'])).toEqual(['horses']);
  });

  it('migrate garde une liste valable et retire un champ abîmé', () => {
    const p = startFarm(createProfile('Lou'), ['rabbits', 'horses']);
    expect(migrate(JSON.parse(JSON.stringify(p))).farmKinds).toEqual(['horses', 'rabbits']);
    expect('farmKinds' in migrate({ ...JSON.parse(JSON.stringify(p)), farmKinds: 'tout' })).toBe(false);
    expect(migrate({ ...JSON.parse(JSON.stringify(p)), farmKinds: ['hens', 'zèbres', 'hens'] }).farmKinds).toEqual(['hens']);
  });

  it('chaque élevage a ses espèces, toutes au catalogue, et une espèce n\'est que dans un élevage', () => {
    const all = FARM_KIND_IDS.flatMap((id) => FARM_KINDS[id].species);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual([...OFFERED_SPECIES].sort());
    expect(DEFAULT_FARM_KINDS).toEqual(['horses']);
  });
});

describe('une ancienne partie : tout comme avant', () => {
  it('sans farmKinds : tous les élevages, toutes les espèces, tous les bâtiments, l\'histoire du cheval', () => {
    const old = createProfile('Mamie', 'manage');
    own(old, 'horse', 'selle_francais');
    own(old, 'rabbit', 'nain');
    const p = migrate(JSON.parse(JSON.stringify(old)));
    expect('farmKinds' in p).toBe(false);
    expect(p.animals.map((a) => a.species)).toEqual(['horse', 'rabbit']);
    expect(farmKindsOf(p)).toEqual(FARM_KIND_IDS);
    expect(missingFarmKinds(p)).toEqual([]);
    expect(farmSpeciesOf(p)).toBeNull();
    setFarmSpecies(farmSpeciesOf(p));
    expect(offeredSpeciesIds()).toEqual(SPECIES_IDS.filter((id) => OFFERED_SPECIES.has(id)));
    expect(shownCores(p)).toEqual(CORES);
    expect(mainQuest(p)).toBe(STORY.find((id) => !p.completed.includes(id)));
    expect(storyView(p).hidden).toBe(false);
    expect(structureShown(p, 'coop')).toBe(true);
    expect(canAddFarmKind(p, 'horses')).toEqual({ ok: false, reason: 'owned' });
  });

  it('createProfile seul (tests, outils) : pas de champ, donc tout', () => {
    const p = createProfile('Lou');
    expect('farmKinds' in p).toBe(false);
    expect(p.structures).toEqual([]);
  });
});

describe('la création : la ferme arrive avec les élevages cochés', () => {
  it('rien de coché : les chevaux ; tout coché : pas de champ (tout), avec le poulailler', () => {
    expect(startFarm(createProfile('Lou'), []).farmKinds).toEqual(['horses']);
    expect(startFarm(createProfile('Lou'), null).farmKinds).toEqual(['horses']);
    const all = startFarm(createProfile('Lou'), FARM_KIND_IDS);
    expect('farmKinds' in all).toBe(false);
    expect(all.structures.map((s) => s.type)).toEqual(['coop']);
  });

  it('les poules viennent avec un poulailler, posé à la maison sur une place libre', () => {
    for (const home of PLACE_IDS) {
      const p = startFarm(createProfile('Lou', 'manage', home), ['hens', 'cows']);
      expect(p.structures).toHaveLength(1);
      const [coop] = p.structures;
      expect(coop).toMatchObject({ type: 'coop', place: home, ...COOP_SPOTS[0] });
      // (ni sur la cour, ni sur un enclos de base ou sa porte, même ceux qui arriveront plus tard)
      expect(validatePlacement('coop', coop.x, coop.z, coop.rot, { structures: [], blocked: coreRects(null) })).toEqual({ ok: true });
      expect(validatePlacement('coop', 14, 35, coop.rot, { structures: [], blocked: coreRects(null) }).ok).toBe(false); // (la bergerie)
    }
    expect(startFarm(createProfile('Lou'), ['horses']).structures).toEqual([]);
  });

  it('le poulailler n\'est au catalogue que dans une ferme qui élève des poules', () => {
    expect(structureShown(farm(['horses']), 'coop')).toBe(false);
    const p = farm(['horses']);
    addFarmKind(p, 'hens'); // (sans place libre : il attend au catalogue)
    expect(p.structures).toEqual([]);
    expect(structureShown(p, 'coop')).toBe(true);
  });
});

describe('les espèces proposées suivent les élevages', () => {
  it('chevaux seuls : au refuge et à l\'animalerie, que des chevaux', () => {
    const p = farm(['horses']);
    expect(offeredSpeciesIds()).toEqual(['horse']);
    for (let day = 1; day < 30; day++) {
      const list = adoptionCandidates(p.home, day, [], true);
      expect(list.length).toBeGreaterThan(0);
      expect(new Set(list.map((a) => a.species))).toEqual(new Set(['horse']));
    }
    expect(new Set(shopBreeds(p.home, true).map((b) => b.species))).toEqual(new Set(['horse']));
  });

  it('vaches et poules, sans chevaux : que des vaches', () => {
    const p = farm(['cows', 'hens']);
    expect(offeredSpeciesIds()).toEqual(['cow']);
    expect(isOffered('horse')).toBe(false);
    for (let day = 1; day < 30; day++) expect(new Set(adoptionCandidates(p.home, day, [], true).map((a) => a.species))).toEqual(new Set(['cow']));
    for (const place of PLACE_IDS) for (const b of shopBreeds(place, place === p.home)) expect(b.species).toBe('cow');
  });

  it('que des poules : personne à adopter, et le tutoriel ne va pas au refuge', () => {
    const p = farm(['hens']);
    expect(offeredSpeciesIds()).toEqual([]);
    expect(adoptionCandidates(p.home, 1, [], true)).toEqual([]);
    expect(shopBreeds(p.home, true)).toEqual([]);
    const ctx = { animals: 0, refugeOpen: false, base: {}, profile: p };
    for (const id of ['refuge', 'wait', 'adopt']) expect(TUTORIAL_STEPS.find((s) => s.id === id).skip(ctx), id).toBe(true);
    expect(p.quests.joined).toEqual([]);
  });

  it('avec des chevaux, le tutoriel va au refuge comme avant', () => {
    const p = farm(['horses']);
    const ctx = { animals: 0, refugeOpen: false, base: {}, profile: p };
    for (const id of ['refuge', 'wait', 'adopt']) expect(TUTORIAL_STEPS.find((s) => s.id === id).skip(ctx), id).toBe(false);
  });

  it('« D\'autres animaux arrivent bientôt » ne dépend pas des élevages (tout le catalogue est sorti ou non)', () => {
    const before = allOffered();
    farm(['rabbits']);
    expect(allOffered()).toBe(before);
  });
});

describe('les bâtiments présents et absents', () => {
  it('chaque ferme a les installations de ses élevages, et seulement elles', () => {
    expect(shownCores(farm(['horses']))).toEqual(['stable', 'paddock']);
    expect(shownCores(farm(['cows', 'hens']))).toEqual(['pen']);
    expect(shownCores(farm(['sheep']))).toEqual(['pen']);
    expect(shownCores(farm(['pets']))).toEqual(['kennel', 'pethouse']);
    expect(shownCores(farm(['rabbits']))).toEqual(['pethouse', 'hutch']);
    expect(shownCores(farm(['hens']))).toEqual([]);
    expect(shownCores(farm(FARM_KIND_IDS))).toEqual(CORES);
  });

  it('la maison, la sellerie, le refuge, l\'animalerie et le vétérinaire sont toujours là', () => {
    const p = farm(['hens']);
    for (const kind of ['house', 'tackroom', 'refuge', 'petshop', 'vet', 'showground', 'jobs']) expect(coreShown(p, kind), kind).toBe(true);
  });

it('un bâtiment absent ne se salit pas et ne s\'use pas en attendant son élevage', () => {
    const f = defaultFacilities();
    const before = JSON.stringify({ stable: f.stable, pen: f.pen, boxes: f.boxes });
    tickFacilities(f, 240, { present: { stable: false, pen: false } });
    expect(JSON.stringify({ stable: f.stable, pen: f.pen, boxes: f.boxes })).toBe(before);
    expect(f.house.rooms.kitchen).toBeLessThan(100); // (la maison, elle, vit)
    tickFacilities(f, 240);
    expect(f.stable.rooms.aisle).toBeLessThan(100);
    expect(f.pen.rooms.fold).toBeLessThan(100);
  });

  it('un animal déjà à la ferme garde toujours son bâtiment', () => {
    const p = farm(['cows']);
    own(p, 'horse', 'selle_francais');
    own(p, 'dog', 'border_collie');
    expect(shownCores(p)).toEqual(['stable', 'paddock', 'kennel', 'pethouse', 'pen']);
  });
});

describe('les quêtes d\'une ferme sans chevaux', () => {
  it('les quêtes et les succès du cheval sont cachés, les autres non', () => {
    const p = farm(['cows', 'pets']);
    for (const id of STORY.filter((x) => !['vet1', 'actvCompete1'].includes(x))) expect(objectiveShown(p, quest(id)), id).toBe(false);
    for (const id of ['horseTrip', 'actvClear1', 'vaultCanter1', 'tgFirst', 'rider10']) expect(objectiveShown(p, quest(id)), id).toBe(false);
    for (const id of ['adopt1', 'feed5', 'pet3', 'vet1', 'actvCompete1', 'vaultFirst', 'species4', 'travel1']) expect(objectiveShown(p, quest(id)), id).toBe(true);
    expect(objectiveShown(p, quest('actvHop1'))).toBe(false); // (ni lapins)
  });

  it('pas d\'histoire du premier cheval : les premières quêtes sont rejointes, et le suivi les montre', () => {
    const p = farm(['cows']);
    expect(mainQuest(p)).toBeNull();
    expect(storyView(p)).toMatchObject({ hidden: true, current: null });
    expect(joinedQuests(p)).toEqual(['adopt1', 'feed5', 'pet3']);
    expect(trackerQuest(p)).toMatchObject({ id: 'adopt1', kind: 'joined' });
    const listed = otherQuests(p).flatMap((th) => th.quests);
    expect(listed).toContain('vet1'); // (un chapitre pour tous les animaux devient une quête à rejoindre)
    for (const id of listed) expect(objectiveShown(p, quest(id)), id).toBe(true);
    expect(canJoin(p, 'horse1')).toEqual({ ok: false, reason: 'unknown' });
  });

  it('une quête du cheval déjà finie reste dans le journal', () => {
    const p = farm(['cows']);
    p.completed.push('horse1');
    expect(objectiveShown(p, quest('horse1'))).toBe(true);
  });

  it('avec des chevaux : l\'histoire commence par le premier cheval, rien n\'est rejoint d\'office', () => {
    const p = farm(['horses', 'hens']);
    expect(mainQuest(p)).toBe('horse1');
    expect(storyView(p)).toMatchObject({ hidden: false, chapter: 1, total: STORY.length });
    expect(p.quests.joined).toEqual([]);
  });

  it('« adopte des espèces différentes » en demande au moins deux, même dans une ferme à une espèce', () => {
    const p = farm(['cows']);
    own(p, 'cow', 'normande');
    expect(quest('species4').progress(p)).toEqual([1, 2]);
  });
});

describe('ajouter un élevage plus tard', () => {
  it('il coûte son prix en mode gestion, rien en bac à sable, et se refuse sans argent', () => {
    const p = farm(['cows']);
    p.money = FARM_KINDS.horses.price - 1;
    expect(canAddFarmKind(p, 'horses')).toEqual({ ok: false, reason: 'money', price: FARM_KINDS.horses.price });
    expect(addFarmKind(p, 'horses').ok).toBe(false);
    expect(p.farmKinds).toEqual(['cows']);
    p.money = 1000;
    expect(addFarmKind(p, 'horses')).toEqual({ ok: true, price: FARM_KINDS.horses.price });
    expect(p.money).toBe(1000 - FARM_KINDS.horses.price);
    expect(p.farmKinds).toEqual(['horses', 'cows']);
    const sandbox = farm(['cows'], 'sandbox');
    expect(addFarmKind(sandbox, 'pets')).toEqual({ ok: true, price: 0 });
    expect(canAddFarmKind(p, 'licornes')).toEqual({ ok: false, reason: 'unknown' });
    expect(canAddFarmKind(p, 'cows')).toEqual({ ok: false, reason: 'owned' });
  });

  it('les chevaux ajoutés : proposés, avec l\'écurie et le paddock, et l\'histoire commence', () => {
    const p = farm(['cows']);
    p.money = 1000;
    const cow = own(p, 'cow', 'normande');
    addFarmKind(p, 'horses');
    setFarmSpecies(farmSpeciesOf(p));
    expect(isOffered('horse')).toBe(true);
    expect(shownCores(p)).toEqual(['stable', 'paddock', 'pen']);
    expect(mainQuest(p)).toBe('horse1');
    expect(joinedQuests(p)).toEqual(['adopt1', 'feed5', 'pet3']); // (les quêtes rejointes restent)
    expect(p.animals).toEqual([cow]);
  });

  it('on ne perd jamais d\'animaux ni de constructions, et la ferme complète redevient « tout »', () => {
    const p = farm(['hens'], 'sandbox');
    const cow = own(p, 'cow', 'normande');
    const structures = JSON.stringify(p.structures);
    for (const id of FARM_KIND_IDS.filter((k) => k !== 'hens')) expect(addFarmKind(p, id).ok, id).toBe(true);
    expect('farmKinds' in p).toBe(false);
    expect(missingFarmKinds(p)).toEqual([]);
    expect(p.animals).toEqual([cow]);
    expect(JSON.stringify(p.structures)).toBe(structures);
  });

  it('les poules ajoutées : le poulailler est posé à la place libre donnée, une seule fois', () => {
    const p = farm(['horses'], 'sandbox');
    addFarmKind(p, 'hens', { coopSpot: COOP_SPOTS[1] });
    expect(p.structures).toHaveLength(1);
    expect(p.structures[0]).toMatchObject({ type: 'coop', place: p.home, ...COOP_SPOTS[1] });
    expect(hasFarmKind(p, 'hens')).toBe(true);
    expect(structureShown(p, 'coop')).toBe(false); // (un seul poulailler : plus au catalogue)
  });
});
