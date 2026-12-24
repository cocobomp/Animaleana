// Le plancher des bâtiments (src/game/interiorFloor.js) : on marche dessus, pas dedans. Avant, les chaussures, les
// pattes et l'ombre au sol étaient sous les lames, de 8 à 16 cm.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { fakeDocument } from './fixtures/careCtx.js';
import { floorRise, walkHeight } from '../src/game/interiorFloor.js';

const BUILDINGS = { stable: 0.08, house: 0.14, tackroom: 0.12, petshop: 0.14, refuge: 0.14, vet: 0.14, pethouse: 0.14 };
const toWorld = (b, lx, lz) => ({ x: b.x + lx * b.c + lz * b.s, z: b.z - lx * b.s + lz * b.c });
let world;

beforeAll(async () => {
  fakeDocument();
  const { buildInteriors, setStableExt } = await import('../src/game/Interiors.js');
  setStableExt(0);
  world = { group: new THREE.Group(), heightAt: () => 0, colliders: [], interactables: [], camVolumes: [], clearZones: [] };
  buildInteriors(world, world.group, true);
  world.floorRise = (x, z, ground) => floorRise(world.interiors, x, z, ground);
});

/** Un point où l'on marche dans le bâtiment : l'allée ou le milieu de sa grande pièce. */
const inside = (b) => (b.id === 'stable' ? toWorld(b, 0, 0) : toWorld(b, (b.hall.x0 + b.hall.x1) / 2, (b.hall.z0 + b.hall.z1) / 2));

describe('le plancher des bâtiments', () => {
  it('chaque bâtiment porte celui qui y marche à la hauteur de son sol', () => {
    for (const [id, floor] of Object.entries(BUILDINGS)) {
      const at = inside(world.interiors[id]);
      expect(walkHeight({}, world, at, 0.016), id).toBeCloseTo(floor, 3);
    }
  });

  it('dehors, on reste au niveau du terrain', () => {
    const b = world.interiors.house;
    const at = toWorld(b, 0, b.d / 2 + 3);
    expect(walkHeight({}, world, at, 0.016)).toBe(0);
    expect(walkHeight({}, { heightAt: () => 1.5 }, at, 0.016)).toBe(1.5); // (un lieu sans bâtiment où entrer)
  });

  it('un bâtiment posé plus bas que la rue ne soulève que de ce qui dépasse', () => {
    const b = world.interiors.house;
    b.model.group.position.y = -0.13;
    const { x, z } = inside(b);
    expect(floorRise(world.interiors, x, z, 0)).toBeCloseTo(0.01, 3);
    b.model.group.position.y = 0;
  });

  it('au box, les sabots sont dans la paille, un peu plus bas que les pavés', () => {
    const b = world.interiors.stable;
    const box = b.rooms.find((r) => r.id !== 'passage');
    const { x, z } = toWorld(b, (box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2);
    const straw = floorRise(world.interiors, x, z, 0);
    expect(straw).toBeGreaterThan(0.05);
    expect(straw).toBeLessThan(BUILDINGS.stable);
  });

  it('à la porte, on monte la marche en un pas, sans saut', () => {
    const b = world.interiors.house;
    const walker = {};
    walkHeight(walker, world, toWorld(b, 0, b.d / 2 + 3), 0.016);
    const heights = Array.from({ length: 40 }, () => walkHeight(walker, world, inside(b), 0.016));
    const steps = heights.map((h, i) => h - (heights[i - 1] ?? 0));
    expect(Math.max(...steps)).toBeLessThan(0.03);
    expect(heights.at(-1)).toBeCloseTo(BUILDINGS.house, 2);
  });
});
