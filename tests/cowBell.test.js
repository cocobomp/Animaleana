// 🔔 La cloche des vaches de la route (src/game/models/cowBell.js) : le collier fait le tour de l'encolure, contre la robe,
// la cloche pend dessous, et tout suit la bête quand elle marche.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { bellLine, wearBell } from '../src/game/models/cowBell.js';
import { buildRealCowModel } from '../src/game/models/cowReal.js';
import { resolveLook } from '../src/sim/animal.js';
import { loadRealCowGltf } from './fixtures/realCowGltf.js';

const HERD = ['normande', 'herens', 'holstein', 'highland'];
const NEAR = 0.13; // (m) : jamais plus loin de la robe (la cloche elle-même fait 14 cm)

let G;
beforeAll(async () => {
  G = await loadRealCowGltf();
}, 120000);
const cow = (breed) => buildRealCowModel({ ...resolveLook('cow', breed, 0), seed: 4242, sex: 'f' }, breed, G);

const _p = new THREE.Vector3();
/** Tous les points d'un maillage dans la pose du moment (repère du monde). */
function placed(mesh, step = 1) {
  mesh.updateWorldMatrix(true, false);
  const list = [];
  for (let i = 0; i < mesh.geometry.attributes.position.count; i += step) list.push(mesh.getVertexPosition(i, _p).applyMatrix4(mesh.matrixWorld).clone());
  return list;
}
const gapTo = (coat, p) => Math.min(...coat.map((c) => c.distanceTo(p)));

describe('🔔 la cloche au cou', () => {
  for (const breed of HERD) {
    it(`${breed} : le collier tient sur l'encolure, au repos comme au pas`, () => {
      const model = cow(breed);
      const [strap, bell] = wearBell(model);
      const check = () => {
        model.root.updateMatrixWorld(true);
        const coat = placed(model.coatMesh);
        for (const p of placed(strap, 9)) expect(gapTo(coat, p)).toBeLessThan(NEAR);
        const top = placed(bell).sort((a, b) => b.y - a.y)[0];
        expect(gapTo(coat, top)).toBeLessThan(NEAR);
        const low = placed(bell).sort((a, b) => a.y - b.y)[0];
        expect(low.y).toBeGreaterThan(0.45); // (elle pend sous la gorge, loin de l'herbe)
      };
      check();
      for (const bone of ['neck1', 'neck2', 'neck3', 'head']) model.bone(bone)?.rotateX(0.18);
      check();
    });
  }

  it('le collier fait tout le tour : au-dessus, dessous et de chaque côté de l\'encolure', () => {
    const { points, low } = bellLine(cow('holstein'));
    const xs = points.map((p) => p.x);
    expect(Math.min(...xs)).toBeLessThan(-0.08);
    expect(Math.max(...xs)).toBeGreaterThan(0.08);
    expect(points[low].y).toBe(Math.min(...points.map((p) => p.y)));
    expect(points[0].distanceTo(points.at(-1))).toBeLessThan(1e-6);
  });

  it('une vache de repli (sans squelette) n\'en porte pas, sans erreur', () => {
    expect(wearBell({ root: new THREE.Group() })).toEqual([]);
  });
});
