// Volumes de la tête des chiens (dogSculpt.js) : stop, joue en retrait, vibrisses raides retirées.
import { beforeAll, describe, expect, it } from 'vitest';

import { realDogBase } from '../src/game/models/dogReal.js';
import { sculptDogHead, withoutTexels } from '../src/game/models/dogSculpt.js';
import { dogBuild } from '../src/sim/dogLook.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

describe('tête des chiens', () => {
  let base;
  beforeAll(async () => {
    base = realDogBase(await loadRealDogGltf('shiba'), 'shiba');
  });
  const depth = (breed) => {
    const P = base.prims.coat.pos.slice();
    sculptDogHead(base, dogBuild({ breed }), P);
    return Math.max(...P.map((v, i) => Math.abs(v - base.prims.coat.pos[i])));
  };

  // (le labrador a depuis la tête d'un vrai retriever, stop et joues compris — dogForme.js — : retouche adoucie ; le
  // samoyède garde la tête du modèle et la retouche entière)
  it('tête du modèle bien creusée, tête de race et museau court moins', () => {
    expect(depth('samoyede')).toBeGreaterThan(0.006);
    expect(depth('samoyede')).toBeLessThan(0.025);
    expect(depth('labrador')).toBeLessThan(depth('samoyede') * 0.6);
    expect(depth('boxer')).toBeLessThan(depth('samoyede') / 2);
  });

  it('aucun long cil au-dessus des yeux', () => {
    const { index, uv } = base.prims.coat;
    const lashes = [0.404, 0.0195, 0.4075, 0.0595];
    expect(withoutTexels(index, uv, lashes).length).toBe(index.length);
  });
});
