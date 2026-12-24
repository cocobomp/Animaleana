// Qui joue les visiteurs (src/game/models/avatarCast.js) : toujours la même personne pour une même graine, et des gens
// différents dans un groupe, sans charger trop de modèles à la fois.
import { describe, it, expect } from 'vitest';
import { MAX_FACES, WEAR_COLORS, castGroup, castPerson, freshSeed } from '../src/game/models/avatarCast.js';
import { CHARACTERS, characterOf } from '../src/game/models/avatarCharacters.js';
import { WEARS } from '../src/game/models/avatarWear.js';
import { GROUPS, makeRiders } from '../src/sim/trailGuide.js';
import { hashString, mulberry32 } from '../src/sim/rng.js';

const everyone = (person) => new Set(Array.from({ length: 60 }, (_, seed) => castPerson({ ...person, seed }).character));

describe('une personne', () => {
  it('garde son personnage et son haut', () => {
    for (const seed of [0, 7, 123456, 999999]) expect(castPerson({ sex: 'f', seed })).toEqual(castPerson({ sex: 'f', seed }));
  });

  it('peut être n\'importe lequel des personnages de son âge et de son sexe', () => {
    expect([...everyone({ sex: 'f' })].sort()).toEqual(['femme1', 'femme2', 'femme3']);
    expect([...everyone({ sex: 'm' })].sort()).toEqual(['homme1', 'homme2', 'homme3']);
    expect([...everyone({ sex: 'f', isChild: true })].sort()).toEqual(['fille1', 'fille2']);
    expect([...everyone({ sex: 'm', isChild: true })].sort()).toEqual(['garcon1', 'garcon2']);
  });

  it('ne monte pas à cheval en jupe', () => {
    expect([...everyone({ sex: 'f', rides: true })].sort()).toEqual(['femme1', 'femme3']);
  });

  it('ne prend jamais le personnage de la joueuse', () => {
    for (let seed = 0; seed < 40; seed++) expect(castPerson({ sex: 'f', isChild: true, seed }, 'fille1').character).toBe('fille2');
  });

  it('a un vrai corps, dont on sait reteindre le haut', () => {
    for (const person of [{ sex: 'f' }, { sex: 'm' }, { sex: 'f', isChild: true }, { sex: 'm', isChild: true }]) {
      for (const id of everyone(person)) {
        expect(CHARACTERS[id].teen, id).toBeFalsy();
        expect(WEARS[id], id).toBeTruthy();
      }
    }
  });

  it('les anciennes parties gardent leur personnage', () => {
    expect(characterOf({ skin: 0xeac09f, hairStyle: 'long' })).toBe('fille1');
    expect(characterOf({ skin: 0xeac09f, hairStyle: 'short' })).toBe('garcon1');
  });
});

describe('un groupe', () => {
  const seeds = Array.from({ length: 80 }, (_, i) => i + 1);
  const groups = Object.keys(GROUPS).flatMap((id) => seeds.map((seed) => makeRiders(id, mulberry32(seed))));
  const peopleOf = (riders) => riders.map((r) => ({ sex: r.sex, isChild: r.age === 'child', seed: hashString(`${r.name}:${r.id}`) }));

  it('n\'a jamais deux personnes pareilles : ni même personnage et même haut, ni même haut à côté', () => {
    for (const riders of groups) {
      const cast = castGroup(peopleOf(riders));
      expect(new Set(cast.map((c) => `${c.character} ${c.wear}`)).size).toBe(riders.length);
      expect(new Set(cast.map((c) => c.wear)).size).toBe(riders.length);
    }
  });

  it('montre des visages différents, sans charger plus de quatre modèles quand un déjà là convient', () => {
    for (const riders of groups) {
      const people = peopleOf(riders);
      const kinds = new Set(people.map((p) => `${p.sex} ${p.isChild}`)).size;
      const faces = new Set(castGroup(people).map((c) => c.character)).size;
      expect(faces).toBeLessThanOrEqual(Math.max(MAX_FACES, kinds));
      if (riders.length <= 3) expect(faces).toBe(riders.length);
    }
  });

  it('retrouve les mêmes personnes à pied et à cheval', () => {
    const riders = makeRiders('club', mulberry32(5));
    expect(castGroup(peopleOf(riders))).toEqual(castGroup(peopleOf(structuredClone(riders))));
  });
});

it('trois clientes de suite ont trois visages', () => {
  const rng = mulberry32(3);
  const faces = Array.from({ length: 12 }, () => castPerson({ sex: 'f', seed: freshSeed({ sex: 'f', seed: Math.floor(rng() * 1e6) }) }).character);
  for (let i = 2; i < faces.length; i++) expect(new Set(faces.slice(i - 2, i + 1)).size).toBe(3);
});

it('assez de hauts pour tous les passants de la ville', () => {
  expect(new Set(WEAR_COLORS).size).toBeGreaterThanOrEqual(8);
});
