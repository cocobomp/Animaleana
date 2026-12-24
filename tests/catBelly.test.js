// Ventre du chat (catBelly.js) : les cuisses qui se replient ne l'emportent plus — assis, un triangle déchiré pendait
// derrière les coudes.
import { beforeAll, describe, expect, it } from 'vitest';

import { realCatBase } from '../src/game/models/catReal.js';
import { loadRealCatGltf } from './fixtures/realCatGltf.js';

let gltf;
beforeAll(async () => {
  gltf = await loadRealCatGltf('adult');
}, 120000);

/** Sommets du milieu du ventre, des hanches au poitrail (au repos). */
function bellyOf({ prims: { coat }, land }) {
  const ids = [];
  for (let i = 0; i < coat.count; i++) {
    const [x, y, z] = coat.pos.subarray(i * 3, i * 3 + 3);
    if (Math.abs(x - land.midX) < 0.009 && z > 0.005 && z < 0.1 && y < 0.13) ids.push(i);
  }
  return ids;
}

describe('ventre du chat', () => {
  it('le milieu du ventre suit le tronc, pas les cuisses', () => {
    const base = realCatBase(gltf, 'adult');
    const belly = bellyOf(base);
    expect(belly.length).toBeGreaterThan(20);
    for (const i of belly) {
      const [, , left, right] = base.W.leg.subarray(i * 4, i * 4 + 4);
      expect(left + right).toBeLessThan(0.1);
      expect([0, 1, 2, 3].reduce((sum, c) => sum + base.prims.coat.sw[i * 4 + c], 0)).toBeCloseTo(1, 5);
    }
  });

  it('les cuisses gardent leur peau : sous l\'entrejambe, rien n\'est rendu au tronc', () => {
    const { prims: { coat }, W, heads, index } = realCatBase(gltf, 'adult');
    const knee = heads[index.get('tibiaL')];
    const inner = [];
    for (let i = 0; i < coat.count; i++) {
      const [x, y, z] = coat.pos.subarray(i * 3, i * 3 + 3);
      if (Math.abs(x - knee.x) < 0.015 && Math.abs(z - knee.z) < 0.05 && y > 0.07 && y < 0.1) inner.push(W.leg[i * 4 + 2] + W.leg[i * 4 + 3]);
    }
    expect(inner.length).toBeGreaterThan(10);
    expect(Math.min(...inner)).toBeGreaterThan(0.99);
  });
});
