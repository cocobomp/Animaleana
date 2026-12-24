// Mèches du contour des bêtes à poil long (furLocks.js) : qui en a, combien, où, jusqu'à quelle distance, et ce qu'elles ne
// changent pas (peau, dessins, gros plans des soins).
import { beforeAll, describe, expect, it } from 'vitest';

import { DOG_LOCKS, dogLockShare, hasDogLocks } from '../src/game/models/dogLocks.js';
import { buildRealDogModel } from '../src/game/models/dogReal.js';
import { LOCK_TRIANGLES, LOCK_VERTICES, drawLocks, hideFlatLocks, lockShare, skinCount } from '../src/game/models/furLocks.js';
import { resolveLook } from '../src/sim/animal.js';
import { dogModelOf } from '../src/sim/dogLook.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

let dogs;
beforeAll(async () => {
  dogs = { shiba: await loadRealDogGltf('shiba'), jack: await loadRealDogGltf('jack') };
}, 120000);

const dog = (breed, stage = 'adult') => {
  const look = { ...resolveLook('dog', breed, 0), seed: 4242, ...(stage === 'baby' && { puppy: true }) };
  return buildRealDogModel(look, breed, dogs[dogModelOf(look)]);
};
/** Triangles dessinés pour la part share des mèches. */
const drawn = (model, share) => {
  const geo = model.coatMesh.geometry;
  drawLocks(geo, share);
  return Math.min(geo.index.count, geo.drawRange.count) / 3;
};
const TRIANGLES = 900;

describe('mèches du contour', () => {
  it('les chiens à poil long en ont, 900 triangles au plus près, aucun au loin, sans dessin en plus', () => {
    for (const breed of ['golden', 'terre_neuve', 'border_collie', 'bouvier_bernois', 'sheltie', 'samoyede', 'saint_bernard', 'yorkshire']) {
      const model = dog(breed);
      const more = drawn(model, 1) - drawn(model, 0);
      expect(more, breed).toBeGreaterThan(400);
      expect(more, breed).toBeLessThanOrEqual(TRIANGLES);
      expect(Array.isArray(model.coatMesh.material), breed).toBe(false);
      expect(drawn(model, 0), breed).toBe(model.coatMesh.geometry.userData.locks.from / 3);
      model.dispose();
    }
    expect(DOG_LOCKS * LOCK_TRIANGLES).toBeLessThanOrEqual(TRIANGLES);
  });

  it('ni les poils ras, ni les frisés, ni les chiots', () => {
    for (const [breed, stage] of [['labrador'], ['beagle'], ['jack_russell'], ['caniche'], ['golden', 'baby']]) {
      const model = dog(breed, stage);
      expect(hasDogLocks(model.build), breed).toBe(false);
      expect(model.coatMesh.geometry.userData.locks, breed).toBeUndefined();
      model.dispose();
    }
  });

  it('elles ont disparu à 12 m, peu à peu ; aucune sous un manteau ni après une tonte', () => {
    expect(lockShare(3, 'low')).toBe(1);
    expect(lockShare(8, 'low')).toBeGreaterThan(0.2);
    expect(lockShare(8, 'low')).toBeLessThan(0.8);
    expect(lockShare(12, 'low')).toBe(0);
    expect(dogLockShare(3, 'low', { isCovered: false, kept: 1 })).toBe(1);
    expect(dogLockShare(3, 'low', { isCovered: true, kept: 1 })).toBe(0);
    expect(dogLockShare(3, 'low', { isCovered: false, kept: 0.4 })).toBe(0);
  });

  it('les gros plans des soins gardent leur pelage, sans elles', () => {
    for (const model of [dog('golden'), dog('sheltie')]) {
      expect(model.coatMesh.geometry.userData.locks).toBeDefined();
      model.setFurCloseUp(true);
      expect(model.coatMesh.geometry.userData.locks).toBeUndefined();
      model.setFurCloseUp(false);
      expect(model.coatMesh.geometry.userData.locks).toBeDefined();
      model.dispose();
    }
  });

  it('le shader reconnaît celles qui sont couchées sur le corps, pas celles qui pendent dessous ni la peau', () => {
    const model = dog('golden');
    const { geometry } = model.coatMesh;
    const { lockFlat, normal } = geometry.attributes;
    const first = skinCount(geometry);
    const flat = Array.from(lockFlat.array);
    expect(flat.slice(0, first).every((x) => x === 0)).toBe(true);
    const share = flat.slice(first).filter((x) => x > 0).length / (lockFlat.count - first);
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(0.9);
    for (let i = first; i < lockFlat.count; i++) if (!flat[i] && normal.getY(i) < 0) expect(normal.getY(i)).toBeCloseTo(-0.3, 5);
    const sh = { vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}' };
    hideFlatLocks(sh);
    expect(sh.vertexShader).toMatch(/attribute float lockFlat;[\s\S]*project_vertex>[\s\S]*if \(lockFlat > 1\.5\)/);
    model.dispose();
  });

  it('plantées sur la peau, elles partent d\'elle, n\'entrent pas au sol et laissent la face et les pieds ras', () => {
    const model = dog('golden');
    const { position, cmpPart, cmpRest } = model.coatMesh.geometry.attributes;
    const first = skinCount(model.coatMesh.geometry);
    const { eyeZ, elbowY } = { eyeZ: model.uniforms.cEye.value.z, elbowY: model.uniforms.cEye.value.w };
    // (le semis vise DOG_LOCKS racines, à quelques-unes près)
    expect((position.count - first) / LOCK_VERTICES).toBeGreaterThan(DOG_LOCKS * 0.95);
    expect((position.count - first) / LOCK_VERTICES).toBeLessThanOrEqual(DOG_LOCKS);
    for (let i = first; i < position.count; i++) {
      expect(position.getY(i)).toBeGreaterThan(0);
      if (cmpPart.getZ(i) > 0.5 && cmpPart.getX(i) < 0.5) expect(cmpRest.getZ(i)).toBeLessThan(eyeZ);
      if (cmpPart.getW(i) > 0.5) expect(cmpRest.getY(i)).toBeGreaterThan(elbowY * 0.05);
    }
    model.dispose();
  });
});
