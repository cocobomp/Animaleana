// Mèches du contour des chèvres et des moutons (ruminantLocks.js) : combien, quelles races, et la tonte qui les emporte.
import { beforeAll, describe, expect, it } from 'vitest';

import { LOCK_TRIANGLES, LOCK_VERTICES, drawLocks, skinCount } from '../src/game/models/furLocks.js';
import { buildRealGoatModel } from '../src/game/models/goatReal.js';
import { RUMINANT_LOCKS } from '../src/game/models/ruminantLocks.js';
import { buildRealSheepModel } from '../src/game/models/sheepReal.js';
import { resolveLook } from '../src/sim/animal.js';
import { loadRealGoatGltf } from './fixtures/realGoatGltf.js';
import { loadRealSheepGltf } from './fixtures/realSheepGltf.js';

const lookOf = (species, breed) => ({ ...resolveLook(species, breed, 0), seed: 4242 });
/** Triangles dessinés pour la part share des mèches. */
const drawn = ({ mesh: { geometry } }, share) => {
  drawLocks(geometry, share);
  return Math.min(geometry.index.count, geometry.drawRange.count) / 3;
};

describe('mèches des chèvres et des moutons', () => {
  let goats;
  let flock;
  beforeAll(async () => {
    [goats, flock] = [await loadRealGoatGltf(), await loadRealSheepGltf()];
  }, 120000);
  const goat = (breed) => buildRealGoatModel(lookOf('goat', breed), breed, goats);
  const sheep = (breed) => buildRealSheepModel(lookOf('sheep', breed), breed, flock);

  it('500 triangles au plus ; les races à longues mèches gardent les leurs, seules', () => {
    for (const model of [goat('alpine'), goat('saanen'), sheep('merinos'), sheep('suffolk')]) {
      const more = drawn(model, 1) - drawn(model, 0);
      expect(more).toBeGreaterThan(200);
      expect(more).toBeLessThanOrEqual(RUMINANT_LOCKS * LOCK_TRIANGLES);
      model.setFurCloseUp(true);
      expect(model.coatMesh.geometry.userData.locks).toBeUndefined();
    }
    for (const model of [goat('poitevine'), sheep('islandais_mouton')]) expect(model.mesh.geometry.userData.locks).toBeUndefined();
  });

  it('tondu, le mouton n\'en a plus : elles rentrent dans la peau', () => {
    const { geometry } = sheep('merinos').coatMesh;
    const { position } = geometry.attributes;
    const [shorn] = geometry.morphAttributes.position;
    const at = (i) => [0, 1, 2].map((c) => position.getComponent(i, c) + shorn.getComponent(i, c));
    for (let i = skinCount(geometry); i < position.count; i += LOCK_VERTICES) {
      const tip = at(i + 2);
      for (const v of [i, i + 1]) at(v).forEach((x, c) => expect(x).toBeCloseTo(tip[c], 5));
    }
  });
});
