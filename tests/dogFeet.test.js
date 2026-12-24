// Pieds des chiens réalistes (dogFeet.js) : les griffes modelées du shiba gardent leur taille quelle que soit la race.
import { beforeAll, describe, expect, it } from 'vitest';

import { deformDog, realDogBase } from '../src/game/models/dogReal.js';
import { dogBuild } from '../src/sim/dogLook.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

/** Quatre griffes par patte, et un ergot à chaque patte avant. */
const CLAWS = 18;
/** Longueur d'une griffe, d'un chien de taille 1 (m) : au plus celle-ci (étirées en serres, elles en faisaient jusqu'à 30 mm). */
const MAX_LENGTH = 0.017;

describe('griffes des chiens', () => {
  let bases;
  beforeAll(async () => {
    bases = { jack: realDogBase(await loadRealDogGltf('jack'), 'jack'), shiba: realDogBase(await loadRealDogGltf('shiba'), 'shiba') };
  }, 120000);

  const span = (P, list, c) => {
    const at = list.map((i) => P[i * 3 + c]);
    return Math.max(...at) - Math.min(...at);
  };

  it('le shiba a ses griffes modelées, le jack des pieds lisses', () => {
    expect(bases.shiba.claws).toHaveLength(CLAWS);
    expect(bases.jack.claws).toHaveLength(0);
  });

  it('griffes courtes chez toutes les races, même aux pattes épaisses et chez le chiot ; leur racine reste dans le doigt', () => {
    const { shiba } = bases;
    for (const [breed, puppy] of [['labrador', false], ['terre_neuve', false], ['boxer', false], ['galgo', false], ['labrador', true]]) {
      const P = deformDog(shiba, dogBuild({ breed }, puppy)).pos;
      for (const { all, root } of shiba.claws) {
        const length = Math.hypot(...[0, 1, 2].map((c) => span(P, all, c)));
        expect(length, `${breed} ${puppy}`).toBeLessThan(MAX_LENGTH);
        expect(length, `${breed} ${puppy}`).toBeGreaterThan(MAX_LENGTH * 0.6);
        expect(root.length).toBeGreaterThan(3);
      }
    }
  });
});
