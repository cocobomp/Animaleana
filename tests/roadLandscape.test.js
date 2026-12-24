// Le décor des trajets (src/game/road/) : le sol de la route et du chemin, les tronçons de paysage qui reviennent devant
// et se replantent quand on change de pays, et les pays enneigés (RoadView.landOf). Sans photo : un canvas factice.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { landOf } from '../src/game/RoadView.js';
import { CHUNK, Roadside } from '../src/game/road/roadside.js';
import { ROAD_HALF, roadsideHeight, walkingHeight } from '../src/game/road/roadGround.js';
import { carCurve } from '../src/game/models/vehicleBody.js';
import { PLACES } from '../src/sim/places.js';
import { fakeDocument } from './fixtures/careCtx.js';

beforeAll(() => fakeDocument());
afterAll(() => vi.unstubAllGlobals());

describe('le sol', () => {
  it('reste sous la chaussée, et creuse un fossé de chaque côté', () => {
    for (let x = -ROAD_HALF; x <= ROAD_HALF; x += 0.2) expect(roadsideHeight(x)).toBeLessThan(0);
    expect(roadsideHeight(6.4)).toBeLessThan(-0.3);
    expect(roadsideHeight(-6.4)).toBeLessThan(-0.3);
    expect(roadsideHeight(0, true)).toBeCloseTo(-0.02, 3); // (le chemin : presque plat, les sabots dessus)
  });

  it('qui traverse marche sur l\'enrobé (à 0), pas sur la terre qui passe dessous', () => {
    for (let x = -ROAD_HALF; x <= ROAD_HALF; x += 0.2) expect(walkingHeight(x)).toBeCloseTo(0, 6);
    for (const x of [-6.4, 6.4, 13, -16]) expect(walkingHeight(x)).toBeCloseTo(roadsideHeight(x), 6);
    // (de l'un à l'autre, sans marche)
    for (let x = 3; x < 8; x += 0.05) expect(Math.abs(walkingHeight(x + 0.05) - walkingHeight(x))).toBeLessThan(0.06);
  });
});

describe('le pays traversé', () => {
  it('les Alpes sont blanches l\'hiver, vertes l\'été ; en Normandie la neige peut tenir', () => {
    expect(landOf(PLACES.alpes, 'winter')).toMatchObject({ white: true, snowable: true });
    expect(landOf(PLACES.alpes, 'summer').white).toBe(false);
    expect(landOf(PLACES.maison, 'winter')).toMatchObject({ white: false, snowable: true });
  });
});

describe('les bords de la route', () => {
  const start = () => {
    const scene = new THREE.Scene();
    const state = { land: landOf(PLACES.maison, 'summer') };
    const side = new Roadside(scene, { isTrail: true, season: 'summer', clearSide: -1, landAt: () => state.land, signText: 'Bretagne' });
    return { scene, state, side };
  };

  it('couvrent toujours la route, de derrière nous jusqu\'à l\'horizon', () => {
    const { side } = start();
    for (let i = 0; i < 200; i++) {
      side.move(7.3, null);
      const zs = side.chunks.map((c) => c.root.position.z).sort((a, b) => a - b);
      expect(zs[0]).toBeLessThan(-100);
      expect(zs.at(-1) + CHUNK).toBeGreaterThan(290);
      zs.slice(1).forEach((z, k) => expect(z - zs[k]).toBeCloseTo(CHUNK, 4));
    }
  });

  it('se replantent dans le nouveau pays derrière nous, et se dégagent devant une halte', () => {
    const { side, state, scene } = start();
    state.land = landOf(PLACES.alpes, 'summer');
    for (let i = 0; i < 4 * CHUNK; i += 10) side.move(10, null);
    side.move(10, null);
    expect(side.chunks.every((c) => c.land === state.land)).toBe(true);
    side.move(0, [0, 20]);
    const hidden = side.chunks.filter((c) => !c.stopSide.visible);
    expect(hidden.length).toBeGreaterThan(0);
    side.dispose();
    expect(scene.children.length).toBe(0);
  });
});

it('le galbe d\'une voiture resserre le haut des vitres et arrondit le nez', () => {
  const curve = carCurve({ half: 0.96, belt: 1.19, roof: 1.93, front: 2.36, rear: -2.36, lean: 0.12 });
  const at = (x, y, z) => { const p = new THREE.Vector3(x, y, z); curve(p); return p; };
  expect(at(0.96, 1.9, 0).x).toBeLessThan(at(0.96, 0.9, 0).x - 0.08);
  expect(at(0.96, 0.8, 2.3).z).toBeLessThan(at(0, 0.8, 2.3).z - 0.1);
});
