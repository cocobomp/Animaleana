// Paupières des petits chiens (dogLids.js) : leur modèle n'en a pas, ils dormaient l'œil ouvert.
import { beforeAll, describe, expect, it } from 'vitest';

import { buildRealDogModel } from '../src/game/models/dogReal.js';
import { resolveLook } from '../src/sim/animal.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

let jack;
beforeAll(async () => {
  jack = await loadRealDogGltf('jack');
}, 120000);

const dog = (breed) => buildRealDogModel({ ...resolveLook('dog', breed, 0), seed: 4242 }, breed, jack);

describe('petits chiens endormis', () => {
  it('leurs yeux se ferment, dans la matière du pelage, et se rouvrent', () => {
    const model = dog('jack_russell');
    const open = model.eyeMesh.geometry;
    model.anim.staticPose('sleep');
    expect(model.eyeMesh.geometry).not.toBe(open);
    expect(model.eyeMesh.material).toBe(model.coatMesh.material);
    model.anim.staticPose('stand');
    expect(model.eyeMesh.geometry).toBe(open);
    expect(model.eyeMesh.material).not.toBe(model.coatMesh.material);
    model.dispose();
  });

  it('la paupière couvre le globe', () => {
    const model = dog('chihuahua');
    const globe = model.eyeMesh.geometry;
    globe.computeBoundingBox();
    model.shutEyes(true);
    const lid = model.eyeMesh.geometry;
    lid.computeBoundingBox();
    expect(lid.boundingBox.max.z).toBeGreaterThanOrEqual(globe.boundingBox.max.z - 1e-4);
    expect(lid.boundingBox.max.y).toBeGreaterThan(globe.boundingBox.max.y - 0.002);
    model.dispose();
  });
});
