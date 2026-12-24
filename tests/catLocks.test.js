// Mèches du contour des chats à poil long (catLocks.js) : qui en a, combien, et ce qu'elles laissent en place.
import { beforeAll, describe, expect, it } from 'vitest';

import { CAT_LOCKS, catLockShare, hasCatLocks } from '../src/game/models/catLocks.js';
import { buildRealCatModel } from '../src/game/models/catReal.js';
import { LOCK_TRIANGLES, drawLocks } from '../src/game/models/furLocks.js';
import { resolveLook } from '../src/sim/animal.js';
import { loadRealCatGltf } from './fixtures/realCatGltf.js';

let gltf;
beforeAll(async () => {
  gltf = await loadRealCatGltf('adult');
}, 120000);

const cat = (breed) => buildRealCatModel({ ...resolveLook('cat', breed, 0), seed: 4242 }, 'adult', gltf);

describe('mèches du contour du chat', () => {
  it('le poil long en a, 660 triangles au plus ; ni le siamois, ni le sphynx', () => {
    for (const breed of ['persan', 'maine_coon', 'angora_turc', 'norvegien', 'ragdoll']) {
      const model = cat(breed);
      const { geometry } = model.coatMesh;
      drawLocks(geometry, 1);
      const more = (geometry.drawRange.count - geometry.userData.locks.from) / 3;
      expect(more, breed).toBeGreaterThan(300);
      expect(more, breed).toBeLessThanOrEqual(CAT_LOCKS * LOCK_TRIANGLES);
      model.dispose();
    }
    for (const breed of ['siamois', 'sphynx']) expect(hasCatLocks(cat(breed).build), breed).toBe(false);
  });

  it('aucune au loin ni après une coupe, et les gros plans des soins gardent leur pelage', () => {
    expect(catLockShare(3, 'low', { cut: 0, fur: 0.03 })).toBe(1);
    expect(catLockShare(11, 'low', { cut: 0, fur: 0.03 })).toBe(0);
    expect(catLockShare(3, 'low', { cut: -0.02, fur: 0.03 })).toBe(0);
    const model = cat('persan');
    model.setFurCloseUp(true);
    expect(model.coatMesh.geometry.userData.locks).toBeUndefined();
    model.setFurCloseUp(false);
    expect(model.coatMesh.geometry.userData.locks).toBeDefined();
    model.dispose();
  });
});
