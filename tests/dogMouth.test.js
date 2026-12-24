// La langue d'un chien vu de près (src/game/dogMouth.js) : dans la gueule de ceux dont elle traversait le menton, au vent
// pour les petits chiens dont elle pend bien.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { resolveLook } from '../src/sim/animal.js';
import { dogModelOf } from '../src/sim/dogLook.js';
import { enjoyRide, keepTongueIn } from '../src/game/dogMouth.js';
import { buildRealDogModel } from '../src/game/models/dogReal.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

const TONGUE = [1, 2, 3, 4, 5, 6].map((i) => `tongue${i}`);
const CALM = { v: 0, moving: false, posture: 'stand', action: null, sleeping: false, happy: 0.25, sad: false, pull: 0, size: 1 };
const STEPS = 360; // (6 s : le temps de haleter)
const LIP = 0.005; // (m) : son bout peut affleurer la lèvre
let G;

beforeAll(async () => {
  G = { shiba: await loadRealDogGltf('shiba'), jack: await loadRealDogGltf('jack') };
}, 120000);

const dog = (breed, isPuppy = false) => {
  const look = { ...resolveLook('dog', breed, 0), seed: 4242, ...(isPuppy ? { puppy: true } : {}) };
  return { data: { species: 'dog' }, model: buildRealDogModel(look, breed, G[dogModelOf(look)]) };
};

/** Poids de ces os sur un point de la peau. */
const weightOf = (coat, i, bones) => [0, 1, 2, 3].reduce((sum, k) => sum + (bones.has(coat.si[i * 4 + k]) ? coat.sw[i * 4 + k] : 0), 0);

/** De combien la langue dépasse le menton, devant et dessous (m). */
function tongueBeyondChin({ model }, mood) {
  const { base } = model.anim;
  const { coat } = base.prims;
  const tongue = new Set(TONGUE.map((name) => base.index.get(name)));
  const jaw = new Set([base.index.get('jaw')]);
  for (let i = 0; i < STEPS; i++) model.anim.update(1 / 60, { ...CALM, ...mood });
  model.root.updateMatrixWorld(true);
  const box = { tongue: new THREE.Box3(), chin: new THREE.Box3() };
  const add = (part, i) => part.expandByPoint(model.coatMesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(model.coatMesh.matrixWorld));
  for (let i = 0; i < coat.count; i++) {
    const onTongue = weightOf(coat, i, tongue);
    if (onTongue > 0.5) add(box.tongue, i);
    else if (onTongue < 0.05 && weightOf(coat, i, jaw) > 0.5) add(box.chin, i);
  }
  return { front: box.tongue.max.z - box.chin.max.z, below: box.chin.min.y - box.tongue.min.y };
}

describe('la langue d’un chien vu de près', () => {
  it('chiens au museau long : elle ne passe plus à travers le menton, content ou essoufflé', () => {
    for (const [breed, isPuppy] of [['golden', true], ['golden'], ['border_collie', true], ['saint_bernard'], ['labrador']]) {
      const e = dog(breed, isPuppy);
      expect(tongueBeyondChin(e, { happy: 1, hot: true }).front, `${breed} avant`).toBeGreaterThan(0.01);
      keepTongueIn(e);
      for (const mood of [{ happy: 1 }, { happy: 1, hot: true }]) {
        const out = tongueBeyondChin(e, mood);
        expect(out.front, breed).toBeLessThan(LIP);
        expect(out.below, breed).toBeLessThan(-0.01);
      }
      e.model.dispose();
    }
  });

  it('petits chiens : rien ne change, elle pend bien', () => {
    for (const breed of ['jack_russell', 'chihuahua']) {
      const e = dog(breed);
      keepTongueIn(e);
      expect(tongueBeyondChin(e, { happy: 1, hot: true }).front, breed).toBeGreaterThan(0.01);
      e.model.dispose();
    }
  });

  it('en voiture : le petit chien tire la langue, le grand sourit ; un chat ou un modèle simple ne gêne personne', () => {
    const ride = (data, model) => {
      const e = { data, model };
      enjoyRide(e, 9);
      return [e.panting, e.happyFor];
    };
    expect(ride({ species: 'dog' }, { build: { model: 'jack' } })).toEqual([9, undefined]);
    expect(ride({ species: 'dog' }, { build: { model: 'shiba' } })).toEqual([undefined, 9]);
    expect(() => keepTongueIn({ data: { species: 'cat' }, model: {} })).not.toThrow();
    expect(() => keepTongueIn({ data: { species: 'dog' } })).not.toThrow();
  });
});
