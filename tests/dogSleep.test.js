// Sommeil des chiens (dogSleep.js) : en rond sur le flanc, avec du volume, posé au sol, le ventre vers la caméra.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { buildRealDogModel } from '../src/game/models/dogReal.js';
import { skinCount } from '../src/game/models/furLocks.js';
import { horseView } from '../src/game/models/horseReal.js';
import { resolveLook } from '../src/sim/animal.js';
import { dogBuild } from '../src/sim/dogLook.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

const BREEDS = ['jack_russell', 'teckel', 'chihuahua', 'carlin', 'spitz_nain', 'basset', 'labrador', 'galgo', 'terre_neuve'];
/** Celles dont les pattes couchées sont réglées de près (dogFinish.test.js) : petites races du jack, lévriers. */
const FINE_PAWS = [
  'teckel', 'corgi', 'carlin', 'bouledogue', 'yorkshire', 'spitz_nain', 'cavalier', 'cocker', 'chihuahua', 'jack_russell', 'galgo', 'whippet', 'labrador',
];
const FRAME = 1 / 30;

describe('sommeil des chiens', () => {
  const gltf = {};
  beforeAll(async () => { for (const kind of ['shiba', 'jack']) gltf[kind] = await loadRealDogGltf(kind); }, 120000);

  const makeDog = (breed, extra = {}) => {
    const look = { ...resolveLook('dog', breed, 0), seed: 4242, ...extra };
    return buildRealDogModel(look, breed, gltf[dogBuild(look).model]);
  };
  /** Boîte de la peau (m, chien de taille 1) ; only : celle que portent les os de ce nom. */
  const skinOf = (dog, only = /./) => {
    dog.root.updateMatrixWorld(true);
    const mesh = dog.coatMesh;
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    const points = [];
    for (let i = 0; i < skinCount(mesh.geometry); i += 2) {
      const main = [0, 1, 2, 3].reduce((a, k) => (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, a) ? k : a), 0);
      if (only.test(dog.bones[skinIndex.getComponent(i, main)].name)) points.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
    }
    return new THREE.Box3().setFromPoints(points);
  };
  const placeOf = (dog, name) => new THREE.Vector3().setFromMatrixPosition(dog.bone(name).matrixWorld);
  const live = (dog, seconds, posture, each = () => {}) => {
    const state = { moving: false, v: 0, size: 1, happy: 0, sad: false, sleeping: posture === 'sleep', posture };
    for (let t = 0; t < seconds; t += FRAME) {
      dog.anim.update(FRAME, state);
      each();
    }
  };

  it.each(BREEDS)('%s : roulé en boule, ni aplati ni flottant', (breed) => {
    const dog = makeDog(breed);
    const standing = skinOf(dog).getSize(new THREE.Vector3());
    dog.anim.staticPose('sleep');
    const box = skinOf(dog);
    const size = box.getSize(new THREE.Vector3());
    // (ramassé : plus court que debout, presque aussi large que long, le flanc bombé)
    expect(size.z).toBeLessThan(standing.z * 0.88);
    expect(size.x).toBeGreaterThan(size.z * 0.6);
    expect(box.max.y).toBeGreaterThan(0.17);
    // (posé : le flanc et les pattes au sol, le menton tout près, rien d'enfoui)
    expect(box.min.y).toBeGreaterThan(-0.015);
    expect(skinOf(dog, /pelvis|spine|chest|scap|femur|humerus/).min.y).toBeLessThan(0.02);
    expect(skinOf(dog, /toe/).min.y).toBeLessThan(0.02);
    expect(skinOf(dog, /head|jaw/).min.y).toBeLessThan(0.06);
    // (le museau revient vers les pattes de derrière)
    const [nose, hips, chest] = ['jaw', 'pelvis', 'chest'].map((name) => placeOf(dog, name));
    expect(nose.distanceTo(hips)).toBeLessThan(0.85 * standing.z);
    expect(nose.y).toBeGreaterThan(0);
    expect(nose.x).toBeLessThan(chest.x);
    dog.dispose();
  });

  it.each(FINE_PAWS)('%s : une patte de chaque paire au sol, l\'autre posée dessus, rien d\'enfoui', (breed) => {
    const dog = makeDog(breed);
    dog.anim.staticPose('sleep');
    for (const pair of [['toesL', 'toesR'], ['htoesL', 'htoesR']]) {
      const [under, over] = pair.map((name) => skinOf(dog, new RegExp(`^${name}$`))).sort((a, b) => a.min.y - b.min.y);
      expect(Math.abs(under.min.y), pair[0]).toBeLessThan(0.015);
      expect(over.min.y - under.max.y, pair[0]).toBeLessThan(0.015);
    }
    expect(skinOf(dog).min.y).toBeGreaterThan(-0.015);
    dog.dispose();
  });

  it('un chiot dort en rond lui aussi', () => {
    const dog = makeDog('teckel', { puppy: true });
    dog.anim.staticPose('sleep');
    const size = skinOf(dog).getSize(new THREE.Vector3());
    expect(size.x).toBeGreaterThan(size.z * 0.6);
    dog.dispose();
  });

  it('il se met en rond sans à-coup, puis se relève sur ses pattes', () => {
    const dog = makeDog('jack_russell');
    live(dog, 0.5, 'stand');
    const up = placeOf(dog, 'head').y;
    let last = placeOf(dog, 'head');
    let jump = 0;
    const follow = () => {
      const now = placeOf(dog, 'head');
      jump = Math.max(jump, now.distanceTo(last));
      last = now;
    };
    live(dog, 8, 'sleep', follow);
    const asleep = skinOf(dog).getSize(new THREE.Vector3());
    expect(asleep.x).toBeGreaterThan(asleep.z * 0.6);
    live(dog, 4, 'stand', follow);
    expect(jump).toBeLessThan(0.06);
    expect(placeOf(dog, 'head').y).toBeCloseTo(up, 1);
    expect(skinOf(dog).min.y).toBeGreaterThan(-0.02);
    dog.dispose();
  });

  it('son ventre et sa frimousse sont du côté de la caméra', () => {
    const eye = horseView.eye.clone();
    const sides = [3, -3].map((x) => {
      const dog = makeDog('cavalier');
      horseView.eye.set(x, 1.5, 0);
      live(dog, 8, 'sleep');
      const [head, hips] = ['head', 'pelvis'].map((name) => placeOf(dog, name));
      dog.dispose();
      return Math.sign(head.x - hips.x);
    });
    horseView.eye.copy(eye);
    expect(sides).toEqual([1, -1]);
  });
});
