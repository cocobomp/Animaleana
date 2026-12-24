// Poil ras (dogShave.js) et queues de race (dogTail.js) des chiens réalistes.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { deformDog, realDogBase } from '../src/game/models/dogReal.js';
import { neckShave, shaveCoat } from '../src/game/models/dogShave.js';
import { tailLength } from '../src/game/models/dogTail.js';
import { DOG_BUILDS, dogBuild } from '../src/sim/dogLook.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

const SHAVED = Object.keys(DOG_BUILDS).filter((breed) => DOG_BUILDS[breed].fur < -0.0005 && dogBuild({ breed }).model === 'shiba');
/** Rasage : pente la plus forte entre deux sommets voisins (longueur ôtée par mètre de peau ; sans lissage : 0,95 à 1,3). */
const MAX_SLOPE = 0.6;
/** Tranches de la queue, de la base à la pointe (la première, soudée à la croupe, ne se mesure pas). */
const SLICES = 8;

describe('poil ras et queue de race', () => {
  let base;
  beforeAll(async () => { base = realDogBase(await loadRealDogGltf('shiba'), 'shiba'); }, 120000);

  /** Longueur ôtée à chaque sommet de la peau. */
  const shaved = (breed) => {
    const { pos, count } = base.prims.coat;
    const P = Float32Array.from(pos);
    const nr = Float32Array.from({ length: count * 3 }, (_, i) => (i % 3 === 0 ? 1 : 0));
    shaveCoat(base, dogBuild({ breed }), { P, nr, hidden: new Float32Array(count), tailR: null, ownCheek: 0 });
    return Float32Array.from({ length: count }, (_, i) => pos[i * 3] - P[i * 3]);
  };

  it('les races au poil ras sont rasées en dégradé : ni trou au poitrail, ni pli à l\'épaule', () => {
    expect(SHAVED.length).toBeGreaterThan(10);
    const { pos, index } = base.prims.coat;
    const { head, tail } = base.W;
    for (const breed of SHAVED) {
      const cut = shaved(breed);
      const away = (i, j) => Math.hypot(pos[i * 3] - pos[j * 3], pos[i * 3 + 1] - pos[j * 3 + 1], pos[i * 3 + 2] - pos[j * 3 + 2]);
      let steepest = 0;
      for (let t = 0; t < index.length; t++) {
        const [i, j] = [index[t], index[t % 3 === 2 ? t - 2 : t + 1]];
        if (head[i] + head[j] + tail[i] + tail[j] > 0 || away(i, j) < 0.008) continue;
        steepest = Math.max(steepest, Math.abs(cut[i] - cut[j]) / away(i, j));
      }
      expect(steepest, breed).toBeLessThan(MAX_SLOPE);
    }
  });

  it('l\'encolure sans collerette est rasée de plus près ; ni les pieds, ni la pointe de la queue ne le sont', () => {
    const B = dogBuild({ breed: 'labrador' });
    expect(neckShave(B)).toBeGreaterThan(neckShave({ ...B, neckSlim: 0 }));
    const { pos, count } = base.prims.coat;
    const cut = shaved('labrador');
    for (let i = 0; i < count; i++) if (pos[i * 3 + 1] < 0.03 || base.W.tail[i] === 1) expect(cut[i], `${i}`).toBeLessThan(0.001);
  });

  /** Rayon moyen de la queue par tranche de sa longueur, de la base à la pointe. */
  const tailRadii = (breed) => {
    const D = deformDog(base, dogBuild({ breed }));
    const line = base.tailBones.map((b) => D.heads[b].clone());
    line.push(base.tailTip.clone().sub(base.heads[base.tailBones.at(-1)]).add(line.at(-1)));
    const segments = line.slice(1).map((p, k) => new THREE.Line3(line[k], p));
    const total = segments.reduce((sum, seg) => sum + seg.distance(), 0);
    const slices = Array.from({ length: SLICES }, () => []);
    const [p, near] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < base.prims.coat.count; i++) {
      if (base.W.tail[i] < 0.95) continue;
      p.fromArray(D.pos, i * 3);
      let best = { away: Infinity };
      let along = 0;
      for (const seg of segments) {
        const away = seg.closestPointToPoint(p, true, near).distanceTo(p);
        if (away < best.away) best = { away, at: (along + near.distanceTo(seg.start)) / total };
        along += seg.distance();
      }
      slices[Math.min(SLICES - 1, Math.floor(best.at * SLICES))].push(best.away);
    }
    return slices.map((list) => list.reduce((a, b) => a + b, 0) / list.length);
  };

  it('labrador : queue de loutre, épaisse à la base puis effilée ; golden : panache plein, pointe fine', () => {
    const otter = tailRadii('labrador').slice(2);
    expect(otter[0]).toBeGreaterThan(0.028);
    for (let k = 1; k < otter.length; k++) expect(otter[k], `tranche ${k}`).toBeLessThan(otter[k - 1] * 1.03);
    const plume = tailRadii('golden').slice(2);
    expect(Math.max(...plume)).toBeGreaterThan(0.04);
    expect(plume.at(-1)).toBeLessThan(Math.max(...plume) * 0.4);
  });

  it('panache et queue de loutre plus longs, hors de la clé de la race (elle fixe la phase des franges des oreilles)', () => {
    for (const breed of ['labrador', 'golden', 'bouvier_bernois', 'terre_neuve']) {
      const B = dogBuild({ breed });
      expect(B.tailLen, breed).toBe(1);
      expect(tailLength(B, 'shiba'), breed).toBeGreaterThan(1.1);
    }
    for (const breed of ['cavalier', 'dalmatien']) {
      const B = dogBuild({ breed });
      expect(tailLength(B, B.model), breed).toBe(B.tailLen);
    }
  });
});
