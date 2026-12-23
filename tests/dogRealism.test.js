// Chiens plus réalistes : robe aux couleurs naturelles et proportions d'adulte (src/game/models/dogCoat.js,
// src/sim/dogLook.js).
import { beforeAll, describe, it, expect } from 'vitest';
import { coatPlan } from '../src/game/models/dogCoat.js';
import { COAT_CHROMA, COUNTER_SHADE } from '../src/game/models/dogPigment.js';
import { deformDog, realDogBase } from '../src/game/models/dogReal.js';
import { dogBuild } from '../src/sim/dogLook.js';
import { resolveLook } from '../src/sim/animal.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

describe('robe des chiens : couleurs naturelles', () => {
  it('la saturation de la robe est rabattue, davantage sur les robes foncées que sur les claires', () => {
    expect(COAT_CHROMA.dark).toBeGreaterThan(0.5);
    expect(COAT_CHROMA.dark).toBeLessThan(COAT_CHROMA.light);
    expect(COAT_CHROMA.light).toBeLessThanOrEqual(1);
  });

  it('dos plus foncé, dessous nettement plus clair, sans tout assombrir', () => {
    // (0,1 de part et d'autre avant : invisible en jeu, les robes unies se lisaient en plastique)
    expect(COUNTER_SHADE.dark).toBeGreaterThan(0.15);
    expect(COUNTER_SHADE.dark).toBeLessThan(0.45);
    expect(COUNTER_SHADE.pale).toBeGreaterThan(COUNTER_SHADE.dark);
  });

  it('berger allemand noir et feu : la selle noire descend sur les flancs', () => {
    const look = { ...resolveLook('dog', 'berger_allemand', 0), breed: 'berger_allemand' };
    const P = coatPlan(look, 'berger_allemand');
    expect(P.saddle).toBe(1);
    expect(P.saddleLevel).toBeLessThanOrEqual(0.25);
  });
});

describe('proportions d\'adulte (pas une tête de chiot)', () => {
  let base;
  beforeAll(async () => {
    base = realDogBase(await loadRealDogGltf('shiba'), 'shiba');
  }, 120000);

  it.each(['berger_allemand', 'labrador', 'beagle'])('%s : tête pas plus grosse que le modèle, museau allongé', (breed) => {
    const B = dogBuild({ ...resolveLook('dog', breed, 0), breed });
    expect(B.head).toBeLessThanOrEqual(1);
    // (museau mesuré, de l'œil au bout du nez : la longueur vient de la tête de race, plus du seul paramètre snout)
    const muzzle = (D) => {
      let nose = -Infinity;
      for (let i = 0; i < base.prims.coat.count; i++) if (base.W.nose[i] > 0.9) nose = Math.max(nose, D.pos[i * 3 + 2]);
      return nose - D.heads[base.index.get('eyeL')].z;
    };
    // (berger : un tiers de plus que le shiba ; labrador et beagle, museaux moyens et hauts, un peu plus longs que lui)
    const longer = breed === 'berger_allemand' ? 1.25 : 1.01;
    expect(muzzle(deformDog(base, B)) / muzzle(deformDog(base, dogBuild({ breed: 'shiba' })))).toBeGreaterThan(longer);
  });

  it.each(['berger_allemand', 'labrador', 'beagle'])('%s : le chiot garde une plus grosse tête et un museau plus court', (breed) => {
    const look = { ...resolveLook('dog', breed, 0), breed };
    const adult = dogBuild(look);
    const puppy = dogBuild(look, true);
    expect(puppy.head).toBeGreaterThan(adult.head);
    expect(puppy.snout).toBeLessThan(adult.snout);
  });
});
