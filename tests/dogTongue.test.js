// La langue des chiens (src/game/models/dogTongue.js) : elle sort par-dessus les dents du bas et pend devant la lèvre.
// Avant, celle des grands chiens traversait leur menton dès qu'ils étaient contents.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { resolveLook } from '../src/sim/animal.js';
import { dogModelOf } from '../src/sim/dogLook.js';
import { buildRealDogModel } from '../src/game/models/dogReal.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

const TONGUE = [1, 2, 3, 4, 5, 6].map((i) => `tongue${i}`);
const CALM = { v: 0, moving: false, posture: 'stand', action: null, sleeping: false, happy: 0.25, sad: false, pull: 0, size: 1 };
const HAPPY = { ...CALM, happy: 1 };
const PANTING = { ...HAPPY, hot: true };
const STEPS = 360; // (6 s : le temps de haleter)
const MIDDLE = 0.012; // (m) : le milieu de la gueule
const SLICE = 0.01; // (m)
const LIP = 0.005; // (m) : gueule fermée, son bout peut affleurer la lèvre
const BIG = ['golden', 'labrador', 'husky', 'boxer', 'akita', 'berger_allemand', 'border_collie', 'saint_bernard'];
let G;

beforeAll(async () => {
  G = { shiba: await loadRealDogGltf('shiba'), jack: await loadRealDogGltf('jack') };
}, 120000);

const dog = (breed, isPuppy = false) => {
  const look = { ...resolveLook('dog', breed, 0), seed: 4242, ...(isPuppy ? { puppy: true } : {}) };
  return buildRealDogModel(look, breed, G[dogModelOf(look)]);
};

/** Poids de ces os sur un point de la peau. */
const weightOf = (coat, i, bones) => [0, 1, 2, 3].reduce((sum, k) => sum + (bones.has(coat.si[i * 4 + k]) ? coat.sw[i * 4 + k] : 0), 0);

/** Les points de la langue et de la mâchoire du bas, vus de la mâchoire (m), après un moment de cette humeur. */
function mouthOf(model, mood) {
  const { base, jaw } = model.anim;
  const { coat } = base.prims;
  const { skeleton } = model.coatMesh;
  for (let i = 0; i < STEPS; i++) model.anim.update(1 / 60, mood);
  model.root.updateMatrixWorld(true);
  const fromWorld = new THREE.Matrix4().multiplyMatrices(jaw.matrixWorld, skeleton.boneInverses[skeleton.bones.indexOf(jaw)]).invert();
  const at = (i) => model.coatMesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(model.coatMesh.matrixWorld).applyMatrix4(fromWorld);
  const [tongue, jawBone] = [new Set(TONGUE.map((name) => base.index.get(name))), new Set([base.index.get('jaw')])];
  const parts = { tongue: [], chin: [] };
  for (let i = 0; i < coat.count; i++) {
    const onTongue = weightOf(coat, i, tongue);
    if (onTongue > 0.5) parts.tongue.push(at(i));
    else if (onTongue < 0.05 && weightOf(coat, i, jawBone) > 0.6) parts.chin.push(at(i));
  }
  return parts;
}

/** Ce qui pend devant la lèvre (m), et de combien la langue s'enfonce dans la mâchoire, au pire (m). */
function hanging({ tongue, chin }) {
  const lip = Math.max(...chin.map((p) => p.z));
  const middle = chin.filter((p) => Math.abs(p.x) < MIDDLE);
  const top = Math.max(...middle.filter((p) => p.z > lip - 0.03).map((p) => p.y));
  const floor = (z) => Math.min(top, ...middle.filter((p) => Math.abs(p.z - z) < SLICE).map((p) => p.y));
  const inside = tongue.filter((p) => p.z < lip - SLICE);
  return {
    out: top - Math.min(...tongue.filter((p) => p.z > lip - SLICE).map((p) => p.y), top),
    sunk: Math.max(0, ...inside.map((p) => floor(p.z) - p.y)),
  };
}

describe('la langue des chiens', () => {
  it.each([...BIG.map((breed) => [breed, false]), ['golden', true], ['border_collie', true]])('%s (chiot : %s) : par-dessus les dents, sans traverser le menton', (breed, isPuppy) => {
    const model = dog(breed, isPuppy);
    const happy = hanging(mouthOf(model, HAPPY));
    const panting = hanging(mouthOf(model, PANTING));
    expect(happy.sunk, 'content').toBeLessThan(0.002);
    expect(panting.sunk, 'essoufflé').toBeLessThan(0.002);
    expect(panting.out).toBeGreaterThan(0.025);
    expect(panting.out).toBeGreaterThan(happy.out);
    model.dispose();
  });

  it('au calme, elle est rentrée et reprend sa largeur', () => {
    const model = dog('golden');
    mouthOf(model, PANTING);
    const { tongue, chin } = mouthOf(model, CALM);
    expect(Math.max(...tongue.map((p) => p.z))).toBeLessThan(Math.max(...chin.map((p) => p.z)) + LIP);
    expect(model.anim.tongue.every((b) => Math.abs(b.scale.x - 1) < 1e-6)).toBe(true);
    model.dispose();
  });

  it('petits chiens (langue du jack) : elle pend toujours', () => {
    for (const breed of ['jack_russell', 'chihuahua']) {
      const model = dog(breed);
      expect(hanging(mouthOf(model, PANTING)).out, breed).toBeGreaterThan(0.004);
      model.dispose();
    }
  });
});
