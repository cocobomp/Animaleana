// Chiens plus réalistes : robe aux couleurs naturelles et proportions d'adulte (src/game/models/dogCoat.js,
// src/sim/dogLook.js).
import { describe, it, expect } from 'vitest';
import { COAT_CHROMA, COUNTER_SHADE, coatPlan } from '../src/game/models/dogCoat.js';
import { dogBuild } from '../src/sim/dogLook.js';
import { resolveLook } from '../src/sim/animal.js';

describe('robe des chiens : couleurs naturelles', () => {
  it('la saturation de la robe est rabattue, davantage sur les robes foncées que sur les claires', () => {
    expect(COAT_CHROMA.dark).toBeGreaterThan(0.5);
    expect(COAT_CHROMA.dark).toBeLessThan(COAT_CHROMA.light);
    expect(COAT_CHROMA.light).toBeLessThanOrEqual(1);
  });

  it('le dos est un peu plus foncé que le dessous, sans tout assombrir', () => {
    expect(COUNTER_SHADE).toBeGreaterThan(0);
    expect(COUNTER_SHADE).toBeLessThanOrEqual(0.15);
  });

  it('berger allemand noir et feu : la selle noire descend sur les flancs', () => {
    const look = { ...resolveLook('dog', 'berger_allemand', 0), breed: 'berger_allemand' };
    const P = coatPlan(look, 'berger_allemand');
    expect(P.saddle).toBe(1);
    expect(P.saddleLevel).toBeLessThanOrEqual(0.25);
  });
});

describe('proportions d\'adulte (pas une tête de chiot)', () => {
  it.each(['berger_allemand', 'labrador', 'beagle'])('%s : tête pas plus grosse que le modèle, museau allongé', (breed) => {
    const B = dogBuild({ ...resolveLook('dog', breed, 0), breed });
    expect(B.head).toBeLessThanOrEqual(1);
    expect(B.snout).toBeGreaterThanOrEqual(1.2);
  });

  it.each(['berger_allemand', 'labrador', 'beagle'])('%s : le chiot garde une plus grosse tête et un museau plus court', (breed) => {
    const look = { ...resolveLook('dog', breed, 0), breed };
    const adult = dogBuild(look);
    const puppy = dogBuild(look, true);
    expect(puppy.head).toBeGreaterThan(adult.head);
    expect(puppy.snout).toBeLessThan(adult.snout);
  });
});
