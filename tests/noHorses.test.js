// Ferme sans chevaux : les menus du cheval sont cachés (pas grisés), et reviennent dès qu'on ajoute l'élevage ou qu'un
// cheval est là. Une seule question partout : hasHorses (src/sim/species.js).

import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { startFarm, addFarmKind, farmSpeciesOf } from '../src/sim/farmKinds.js';
import { createProfile } from '../src/sim/profile.js';
import { createAnimal } from '../src/sim/animal.js';
import { hasHorses, setFarmSpecies } from '../src/sim/species.js';
import { buildingActions } from '../src/sim/buildings.js';
import { HORSE_TYPES, typeShown } from '../src/sim/activities.js';
import { CAREER_IDS, careerShown, startCareer, shouldPropose } from '../src/sim/careers.js';

let help;
let G;
beforeAll(async () => {
  globalThis.document = globalThis.document ?? { documentElement: {} };
  help = await import('../src/ui/help.js');
  G = await import('../src/game/Game.js');
}, 40_000); // (tout le jeu est chargé : long sur un ordinateur occupé)

function farm(kinds) {
  const p = startFarm({ ...createProfile('Lou', 'manage'), money: 5000 }, kinds);
  setFarmSpecies(farmSpeciesOf(p));
  return p;
}
/** Les actions du terrain de concours en plein jour, comme le jeu les demande (Game.buildingContext). */
const showground = (p) => buildingActions('showground', {
  hour: 10, season: 'summer', home: true, count: { horse: p.animals.filter((a) => a.species === 'horse').length, rabbit: 0 }, shown: { horse: hasHorses(p) },
}).map((a) => a.id);
const HORSE_ACTIONS = ['actvLesson', 'galops', 'actvJumping', 'actvWestern'];
const HORSE_TOPICS = ['tack', 'ride', 'lead', 'sidesaddle', 'dressage', 'vaulting', 'trailGuide', 'ridingSchool', 'rideViews', 'western', 'crossCountry'];
const topics = (p) => help.searchHelp('', p).map((x) => x.id);
const jobs = (p) => G.availableJobs(p).map((j) => j.id);

afterEach(() => setFarmSpecies(null));

describe('cette ferme a-t-elle des chevaux ?', () => {
  it('oui avec l\'élevage, avec un cheval déjà là, et dans une ancienne partie ; non sinon', () => {
    expect(hasHorses(farm(['horses']))).toBe(true);
    expect(hasHorses(farm(['cows']))).toBe(false);
    expect(hasHorses(farm(['hens', 'rabbits']))).toBe(false);
    const p = farm(['pets']);
    p.animals.push(createAnimal({ species: 'horse', name: 'Ténor', location: p.home, seed: 4 }));
    expect(hasHorses(p)).toBe(true);
    setFarmSpecies(null);
    expect(hasHorses(createProfile('Ancienne', 'manage'))).toBe(true);
  });
});

describe('sans chevaux, les menus du cheval sont cachés', () => {
  it('terrain de concours : ni leçon de saut, ni Galops, ni saut d\'obstacles ; il garde agility, spectacle, beauté, balade', () => {
    const ids = showground(farm(['pets']));
    for (const id of HORSE_ACTIONS) expect(ids, id).not.toContain(id);
    for (const id of ['actvAgility', 'actvShow', 'actvBeauty', 'actvTrail', 'actvCalendar', 'actvTrophies']) expect(ids, id).toContain(id);
  });

  it('activités : aucune activité montée ; la balade (à pied), l\'agility, le spectacle et la beauté restent', () => {
    const p = farm(['cows', 'pets']);
    for (const type of HORSE_TYPES) expect(typeShown(p, type), type).toBe(false);
    for (const type of ['trail', 'agility', 'show', 'beauty']) expect(typeShown(p, type), type).toBe(true);
    expect(typeShown(p, 'hop')).toBe(false); // (pas de lapins non plus)
  });

  it('métiers : ni cavalier de concours ni guide de randonnée, jamais proposés ; les autres restent', () => {
    const p = farm(['cows']);
    const shown = CAREER_IDS.filter((id) => careerShown(p, id));
    expect(shown).not.toContain('rider');
    expect(shown).not.toContain('trailGuide');
    for (const id of ['vet', 'pension', 'handler', 'groomer']) expect(shown).toContain(id);
    expect(shouldPropose(p, 'trailGuide', { level: 10, day: 5, building: 'stable' })).toBe(false);
    expect(shouldPropose(p, 'rider', { level: 10, day: 5, building: 'showground' })).toBe(false);
  });

  it('petits boulots : pas « l\'écurie » ; aide : pas les fiches du cheval', () => {
    const p = farm(['hens', 'rabbits']);
    expect(jobs(p)).not.toContain('stable');
    expect(jobs(p)).toEqual(expect.arrayContaining(['walk', 'hay']));
    for (const id of HORSE_TOPICS) expect(topics(p), id).not.toContain(id);
    expect(topics(p)).toEqual(expect.arrayContaining(['adopt', 'hens', 'vet', 'money']));
  });
});

describe('tout revient avec les chevaux', () => {
  it('on ajoute l\'élevage : actions, activités, métiers, boulot et aide sont de retour', () => {
    const p = farm(['cows']);
    expect(addFarmKind(p, 'horses').ok).toBe(true);
    setFarmSpecies(farmSpeciesOf(p));
    expect(showground(p)).toEqual(expect.arrayContaining(HORSE_ACTIONS));
    for (const type of HORSE_TYPES) expect(typeShown(p, type), type).toBe(true);
    expect(CAREER_IDS.every((id) => careerShown(p, id))).toBe(true);
    expect(jobs(p)).toContain('stable');
    expect(topics(p)).toEqual(expect.arrayContaining(HORSE_TOPICS));
  });

  it('un cheval déjà là suffit ; un métier du cheval commencé reste ; une ancienne partie ne change pas', () => {
    const p = farm(['pets']);
    p.animals.push(createAnimal({ species: 'horse', name: 'Ténor', location: p.home, seed: 4 }));
    expect(showground(p)).toEqual(expect.arrayContaining(HORSE_ACTIONS));
    expect(jobs(p)).toContain('stable');
    const q = farm(['horses']);
    startCareer(q, 'rider');
    q.farmKinds = ['cows'];
    setFarmSpecies(farmSpeciesOf(q));
    expect(careerShown(q, 'rider')).toBe(true);
    expect(careerShown(q, 'trailGuide')).toBe(false);
    setFarmSpecies(null);
    const old = createProfile('Ancienne', 'manage');
    expect(showground(old)).toEqual(expect.arrayContaining(HORSE_ACTIONS));
    expect(CAREER_IDS.every((id) => careerShown(old, id))).toBe(true);
    expect(topics(old)).toEqual(expect.arrayContaining(HORSE_TOPICS));
  });
});
