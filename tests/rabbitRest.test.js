// Pose de repos des lapins : ramassée (pattes avant sous l'encolure, pas étirées devant comme un lièvre), et oreilles du
// bélier à plomb contre la joue.
import { describe, it, expect, beforeAll, vi } from 'vitest';
import * as THREE from 'three';
import { buildRealRabbitModel } from '../src/game/models/rabbitReal.js';
import { resolveLook } from '../src/sim/animal.js';
import { rabbitLookWithBreed } from '../src/sim/rabbitLook.js';
import { SPECIES } from '../src/sim/species.js';
import { loadRealRabbitGltf } from './fixtures/realRabbitGltf.js';

vi.setConfig({ testTimeout: 180000 });

/** Avancée du pied avant devant l'épaule, en part du tronc (épaule à hanche) : 0,15 à 0,24 avec l'ancienne pose, au plus 0,05 ici. */
const REACH_MAX = 0.1;

let gltf;
beforeAll(async () => {
  gltf = await loadRealRabbitGltf('up');
}, 180000);

const resting = (breed, stage) => {
  const look = rabbitLookWithBreed({ ...resolveLook('rabbit', breed, 0), seed: 4242 }, breed);
  const md = buildRealRabbitModel(look, stage, gltf);
  md.staticPose('crouch');
  md.root.updateMatrixWorld(true);
  return md;
};
const at = (o) => o.getWorldPosition(new THREE.Vector3());

describe('pose de repos des lapins', () => {
  for (const { id } of SPECIES.rabbit.breeds) {
    for (const stage of ['adult', 'baby']) {
      it(`${id} (${stage}) : pattes avant ramassées`, () => {
        const md = resting(id, stage);
        const trunk = at(md.legs[0].pivot).z - at(md.legs[2].pivot).z;
        for (const leg of md.legs.filter((l) => l.front)) {
          const reach = (at(leg.paw).z - at(leg.pivot).z) / trunk;
          expect(reach).toBeLessThan(REACH_MAX);
        }
      });
    }
  }

  it('bélier : oreilles à plomb', () => {
    const { anim } = resting('belier', 'adult');
    for (const i of [0, 1]) expect(Math.abs(anim.earPitch(i) - anim.earHang[i])).toBeLessThan(0.05);
  });
});
