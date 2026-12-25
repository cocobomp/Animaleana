// Le tour d'horizon des reflets (src/game/envHorizon.js) : des arbres et des toits dans les flaques, jamais ailleurs.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { PLACES } from '../src/sim/places.js';
import { fakeDocument } from './fixtures/careCtx.js';

let addHorizon;
let landOf;
beforeAll(async () => {
  fakeDocument();
  ({ addHorizon, landOf } = await import('../src/game/envHorizon.js'));
});

function fakeWorld() {
  const envGround = new THREE.Mesh();
  envGround.userData.daylight = 0.62;
  return { envScene: new THREE.Scene(), envDress: [], envGain: 1, envGround, envKey: 'photo', season: 'summer', snowy: false, place: PLACES.maison, scene: { fog: { near: 60, far: 380 } } };
}
const photograph = (world) => {
  for (const dress of world.envDress) dress(world, { day: 1, overcast: 0 });
  return world.envScene.getObjectByName('horizon');
};

describe('tour d\'horizon des reflets', () => {
  it('chaque lieu a son paysage ; la ville a plus de toits que d\'arbres', () => {
    for (const place of Object.values(PLACES)) expect(landOf(place).hill).toBeGreaterThan(0);
    expect(landOf(PLACES.alpes).hill).toBeGreaterThan(landOf(PLACES.pampa).hill);
    expect(landOf(PLACES.ville).roofs).toBeGreaterThan(landOf(PLACES.maison).roofs);
  });

  it('n\'est là que le temps de la photo : les soins gardent leur propre décor', async () => {
    const world = fakeWorld();
    addHorizon(world);
    expect(photograph(world).visible).toBe(true);
    await Promise.resolve();
    expect(world.envScene.getObjectByName('horizon').visible).toBe(false);
  });

  it('suit la clarté du jour et rend au sol la lumière qu\'il lui prend', () => {
    const world = fakeWorld();
    addHorizon(world);
    expect(photograph(world).material.color.r).toBeCloseTo(0.62);
    expect(world.envGain).toBeGreaterThan(1);
    expect(world.envGain).toBeLessThan(1.3);
  });

  it('se repeint quand la saison change, pas à chaque photo', () => {
    const world = fakeWorld();
    addHorizon(world);
    const { map } = photograph(world).material;
    const { version } = map;
    photograph(world);
    expect(map.version).toBe(version);
    world.season = 'winter';
    photograph(world);
    expect(map.version).toBe(version + 1);
  });

  it('pâlit dans le brouillard, et la photo est refaite quand la brume vient d\'arriver', async () => {
    const world = fakeWorld();
    addHorizon(world);
    photograph(world);
    world.scene.fog = { near: 8, far: 80 };
    await Promise.resolve();
    expect(world.envKey).toBe(null);
    expect(photograph(world).material.opacity).toBeLessThan(0.4);
    world.envKey = 'photo';
    await Promise.resolve();
    expect(world.envKey).toBe('photo');
  });
});
