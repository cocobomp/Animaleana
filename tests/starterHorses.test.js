// 🐴 Les trois chevaux du début (src/sim/starterHorses.js) et le guide qui les montre.
import { describe, expect, it } from 'vitest';

import { startFarm } from '../src/sim/farmKinds.js';
import { createProfile } from '../src/sim/profile.js';
import { SPECIES } from '../src/sim/species.js';
import { ageYears } from '../src/sim/animal.js';
import { isChoosingFirst, starterHorses } from '../src/sim/starterHorses.js';
import { TUTORIAL_STEPS } from '../src/sim/tutorial.js';

const party = (kinds = ['horses']) => startFarm(createProfile('Lou'), kinds);
const step = (id) => TUTORIAL_STEPS.find((s) => s.id === id);

describe('les trois chevaux du début', () => {
  it('trois adultes différents, qu\'on peut monter tout de suite', () => {
    const trio = starterHorses(party());
    expect(trio).toHaveLength(3);
    expect(new Set(trio.map((a) => a.breed)).size).toBe(3);
    expect(new Set(trio.map((a) => a.name)).size).toBe(3);
    for (const a of trio) expect(ageYears(a)).toBeGreaterThan(SPECIES.horse.rideYears);
  });

  it('les mêmes quand on rouvre la partie', () => {
    const p = party();
    const looks = () => starterHorses(p).map((a) => [a.breed, a.name, a.sex, a.look.seed]);
    expect(looks()).toEqual(looks());
  });

  it('plus personne une fois le premier cheval arrivé, ni sans élevage de chevaux, ni en voyage', () => {
    const p = party();
    const [first] = starterHorses(p);
    expect(isChoosingFirst({ ...p, animals: [first] })).toBe(false);
    expect(starterHorses({ ...p, place: 'bretagne' })).toEqual([]);
    expect(starterHorses(party(['cows']))).toEqual([]);
    expect(starterHorses(createProfile('Ancienne'))).toEqual([]);
  });

  it('le guide ne passe plus par le refuge', () => {
    const c = { animals: 0, hasStarters: true, refugeOpen: false, base: {} };
    expect(step('refuge').skip(c)).toBe(true);
    expect(step('wait').skip(c)).toBe(true);
    expect(step('adopt').skip(c)).toBe(false);
    expect(step('refuge').skip({ ...c, hasStarters: false })).toBe(false);
  });
});
