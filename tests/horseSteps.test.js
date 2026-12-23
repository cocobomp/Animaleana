// Les sabots du cheval réaliste restent où ils se sont posés : en ligne droite, en virage, au départ, à l'arrêt, et quand
// il se retourne sur place (GLB chargé dans node, sans textures).
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { animateRealHorse, buildRealHorseModel } from '../src/game/models/horseReal.js';
import { leanInTurn } from '../src/game/models/horseSteps.js';
import { createAnimal } from '../src/sim/animal.js';
import { mulberry32 } from '../src/sim/rng.js';
import { loadRealHorseGltf } from './fixtures/realHorseGltf.js';

const DT = 1 / 60;
let gltf;
beforeAll(async () => { gltf = await loadRealHorseGltf(); }, 60000);

function entity(breed) {
  const data = createAnimal({ species: 'horse', breed, colorIndex: 0, ageDays: 900, seed: 77 });
  const model = buildRealHorseModel(data.look, data.breed, gltf);
  const root = new THREE.Group();
  const scaleGroup = new THREE.Group();
  root.add(scaleGroup);
  scaleGroup.add(model.root);
  return { data, model, root, scaleGroup, scale: 1, heading: 0, speed: 0, time: 0, state: 'idle', ridden: true, world: { heightAt: () => 0 } };
}

/** Avance ; renvoie { slide (cm par mètre de chemin de sabot posé), worst (m, d'une image à l'autre), under (m) }. */
function run(e, seconds, { v, turn = 0 }) {
  const last = [];
  let slide = 0;
  let worst = 0;
  let low = Infinity;
  const steps = Math.round(seconds / DT);
  for (let k = 0; k < steps; k++) {
    e.speed += (v - e.speed) * DT * 3;
    if (v === 0 && e.speed < 0.04) e.speed = 0;
    e.heading += turn * DT;
    e.time += DT;
    e.root.position.x += Math.sin(e.heading) * e.speed * DT;
    e.root.position.z += Math.cos(e.heading) * e.speed * DT;
    e.root.position.y = 0;
    e.root.rotation.y = e.heading;
    animateRealHorse(e, DT, false);
    e.root.updateMatrixWorld(true);
    e.model.legs.forEach((l, i) => {
      const s = e.model.steps.legs[i];
      const p = l.solePts[0].clone().applyMatrix4(l.fetlock.matrixWorld);
      low = Math.min(low, p.y);
      const on = s.held && s.step < 0;
      if (on && last[i]) {
        const d = Math.hypot(p.x - last[i].x, p.z - last[i].z);
        slide += d;
        worst = Math.max(worst, d);
      }
      last[i] = on ? p : null;
    });
  }
  return { slide: (100 * slide) / Math.max(1, e.speed * seconds) / 4, worst, low };
}

describe('sabots tenus au sol', () => {
  for (const breed of ['selle_francais', 'shetland', 'percheron']) {
    it(`${breed} : pas, trot et galop, tout droit et en virage`, () => {
      const e = entity(breed);
      for (const [v, turn] of [[1.4, 0], [1.4, 0.9], [2.8, 0], [2.8, 1.2], [4.8, 1]]) {
        run(e, 1.5, { v, turn });
        const r = run(e, 3, { v, turn });
        expect(r.slide, `${v} m/s, ${turn} rad/s`).toBeLessThan(4);
      }
    });
  }

  // (la posture au repos est tirée au hasard : plusieurs tirages fixes, un sabot en arrière était traîné de 7 cm par image)
  it.each([1, 3, 5, 9, 12])('départ et arrêt, tirage %i : les sabots ne patinent pas', (seed) => {
    const random = vi.spyOn(Math, 'random').mockImplementation(mulberry32(seed * 7919));
    const e = entity('selle_francais');
    run(e, 1, { v: 0 });
    expect(run(e, 1.5, { v: 1.5 }).worst).toBeLessThan(0.015);
    expect(run(e, 2, { v: 0 }).slide).toBeLessThan(4);
    random.mockRestore();
  });

  it('demi-tour sur place : il se replace pas à pas, aucun sabot ne reste loin derrière', () => {
    const e = entity('selle_francais');
    run(e, 1, { v: 0 });
    let stepped = 0;
    for (let k = 0; k < 6; k++) {
      expect(run(e, 0.5, { v: 0, turn: 1 }).worst).toBeLessThan(0.05);
      stepped += e.model.steps.legs.filter((s) => s.step >= 0).length;
      for (const s of e.model.steps.legs) expect(Math.hypot(s.cx, s.cz)).toBeLessThan(0.35);
    }
    expect(stepped).toBeGreaterThan(2);
  });

  it('il se couche vers l’intérieur du virage, jamais trop', () => {
    expect(leanInTurn(6, 1)).toBeLessThan(0);
    expect(leanInTurn(6, -1)).toBeGreaterThan(0);
    expect(leanInTurn(1.4, 0)).toBeCloseTo(0);
    expect(Math.abs(leanInTurn(20, 3))).toBeLessThanOrEqual(0.16);
  });
});
