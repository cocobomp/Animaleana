// Corps de race des chiens (dogCorps.js) : masses mélangées par gabarit, posées sur la peau au repos.
import { beforeAll, describe, expect, it } from 'vitest';

import { applyCorps, CORPS } from '../src/game/models/dogCorps.js';
import { parseForme } from '../src/game/models/dogForme.js';
import { realDogBase } from '../src/game/models/dogReal.js';
import { DOG_BUILDS, dogBuild } from '../src/sim/dogLook.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

const STILL = 0.005; // moins d'un millimètre
const MAX_MOVE = 0.4; // part de la hauteur du tronc

describe('corps de race des chiens', () => {
  const bases = {};
  beforeAll(async () => {
    for (const kind of ['shiba', 'jack']) bases[kind] = realDogBase(await loadRealDogGltf(kind), kind);
  }, 120000);

  const shaped = (breed, puppy = false) => {
    const B = dogBuild({ breed }, puppy);
    const base = bases[B.model];
    const P = Float32Array.from(base.prims.coat.pos);
    applyCorps(base, B, P);
    return { B, base, P, R: base.prims.coat.pos };
  };

  it('chaque race demande des corps connus, et le corps entre dans la clé de sa géométrie', () => {
    for (const breed of Object.keys(DOG_BUILDS)) {
      const B = dogBuild({ breed });
      for (const [name] of parseForme(B.corps)) expect(CORPS[name], `${breed} ${name}`).toBeTruthy();
      if (B.corps) expect(B.key, breed).toContain(B.corps);
    }
  });

  it('ni la tête, ni la queue, ni les pieds ne bougent ; ailleurs, jamais plus de 40 % de la hauteur du tronc', () => {
    for (const breed of Object.keys(DOG_BUILDS)) {
      const { base, P, R } = shaped(breed);
      const { W, land } = base;
      const depth = land.topY - land.bellyY;
      for (let i = 0; i < P.length / 3; i++) {
        const move = Math.hypot(P[i * 3] - R[i * 3], P[i * 3 + 1] - R[i * 3 + 1], P[i * 3 + 2] - R[i * 3 + 2]) / depth;
        if (W.head[i] === 1 || W.tail[i] === 1 || R[i * 3 + 1] < 0.04) expect(move, `${breed} ${i}`).toBeLessThan(STILL);
        else expect(move, `${breed} ${i}`).toBeLessThan(MAX_MOVE);
      }
    }
  });

  it('un chiot garde un corps plus rond que l\'adulte', () => {
    const total = ({ P, R }) => P.reduce((sum, v, i) => sum + Math.abs(v - R[i]), 0);
    expect(total(shaped('boxer', true))).toBeLessThan(0.5 * total(shaped('boxer')));
  });
});
