// Le collier du chien suit la peau de son cou (src/game/models/collarSkin.js) : aussi serré couché, assis ou endormi que
// debout, et la médaille gravée reste avec lui.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { resolveLook } from '../src/sim/animal.js';
import { dogModelOf } from '../src/sim/dogLook.js';
import { buildGear, removeGear } from '../src/game/gearModels.js';
import { buildRealDogModel } from '../src/game/models/dogReal.js';
import { buildAccessories, removeAccessories } from '../src/game/models/salon.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

const DOGS = [['golden', true], ['saint_bernard'], ['chihuahua'], ['teckel'], ['border_collie'], ['yorkshire']];
const RESTS = ['sit', 'lie', 'sleep'];
const SAME = 0.003; // (m)
let G;

beforeAll(async () => {
  G = { shiba: await loadRealDogGltf('shiba'), jack: await loadRealDogGltf('jack') };
}, 120000);

const dog = (breed, isPuppy = false) => {
  const look = { ...resolveLook('dog', breed, 0), seed: 4242, ...(isPuppy ? { puppy: true } : {}) };
  return { look, md: buildRealDogModel(look, breed, G[dogModelOf(look)]) };
};

/** Tous les points d'un maillage lié au squelette, dans la pose du moment. */
const posed = (mesh, step = 1) => {
  const list = [];
  for (let i = 0; i < mesh.geometry.attributes.position.count; i += step) {
    list.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
  }
  return list;
};
const middle = (points) => points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);

/** De la bande à la peau, en moyenne (m). */
function gapOf(md, band) {
  md.root.updateMatrixWorld(true);
  const skin = posed(md.coatMesh);
  const ring = posed(band, 7);
  const nearest = (p) => Math.sqrt(skin.reduce((best, s) => Math.min(best, s.distanceToSquared(p)), Infinity));
  return ring.reduce((sum, p) => sum + nearest(p), 0) / ring.length;
}

describe('le collier du chien suit la peau de son cou', () => {
  it('assis, couché, endormi : aussi serré que debout, la médaille à sa place sur la bande', () => {
    for (const [breed, isPuppy] of DOGS) {
      const { look, md } = dog(breed, isPuppy);
      const gear = buildGear(md, look, { neck: { item: 'collar', color: 'red' } });
      const band = gear.userData.meshes.find((o) => o.userData.collarBand);
      const medal = gear.userData.meshes.find((o) => o.userData.collarMedal);
      const farFrom = () => Math.min(...posed(band).map((p) => p.distanceTo(middle(posed(medal)))));
      md.staticPose('stand');
      const standing = gapOf(md, band);
      const hung = farFrom();
      for (const pose of RESTS) {
        md.staticPose(pose);
        expect(gapOf(md, band), `${breed} ${pose}`).toBeLessThan(standing + SAME);
        expect(Math.abs(farFrom() - hung), `${breed} ${pose}`).toBeLessThan(0.02);
      }
      removeGear(gear);
      expect([band.parent, medal.parent]).toEqual([null, null]);
      md.dispose();
    }
  }, 120000);

  it('le collier d’un foulard ou d’un grelot du salon aussi ; tout se retire', () => {
    for (const id of ['bandana', 'bell']) {
      const { look, md } = dog('border_collie');
      const worn = buildAccessories(md, look, { neck: { id, color: 'pink' } });
      const band = worn.find((o) => o.userData.collarBand);
      expect(band.isSkinnedMesh, id).toBe(true);
      md.staticPose('stand');
      const standing = gapOf(md, band);
      md.staticPose('sleep');
      expect(gapOf(md, band), id).toBeLessThan(standing + SAME);
      removeAccessories(worn);
      expect(band.parent).toBe(null);
      md.dispose();
    }
  }, 60000);
});
