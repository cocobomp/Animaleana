// Les hautes herbes en nappes (tallGrass.js) : dans les friches et au pied des clôtures, jamais là où l'on marche ni où
// l'on fauche ; légères sur téléphone.
import { beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { gfx } from '../src/game/gfx.js';
import { isMown, meadowPlace } from '../src/game/meadowPatches.js';
import { tallGrass, tallGrassSpots } from '../src/game/models/tallGrass.js';

const FENCE = { x: 20, z: 30, hw: 10, hd: 0.15, fence: true };
/** Un monde plat : une cour tassée de 14 m, une clôture, un bâtiment, une vue à garder libre. */
const world = {
  fences: [FENCE], colliders: [FENCE, { x: 30, z: 62, hw: 5, hd: 4 }], interactables: [{ x: 16, z: 31 }], clearZones: [{ x: -20, z: -45, r: 9 }],
  heightAt: () => 0, grassShare: (x, z) => (Math.hypot(x, z) < 14 ? 0 : 1),
};
const spotsOf = () => tallGrassSpots(world, { count: 900, isGreen: () => true });
const isByFence = (p) => Math.abs(p.z - FENCE.z) < 0.7 && Math.abs(p.x - FENCE.x) < FENCE.hw + 1.4;

describe('les hautes herbes', () => {
  beforeEach(() => { gfx.quality = 'low'; });

  it('montent dans les friches et au pied des clôtures, pas dans la cour, les murs ni les prés de fauche', () => {
    const spots = spotsOf();
    expect(spots.length).toBeGreaterThan(400);
    expect(spots.filter(isByFence).length).toBeGreaterThan(5);
    for (const p of spots) {
      expect(Math.hypot(p.x, p.z)).toBeGreaterThan(14);
      expect(Math.hypot(p.x - 16, p.z - 31)).toBeGreaterThan(2.5);
      expect(Math.abs(p.x - 30) < 5 && Math.abs(p.z - 62) < 4).toBe(false);
      if (isByFence(p)) continue;
      expect(meadowPlace(p.x, p.z).height).toBeGreaterThan(0.75);
      expect(isMown(p.x, p.z)).toBe(false);
    }
  });

  it('poussent toujours aux mêmes places, et laissent libres les vues et les passages', () => {
    expect(spotsOf()).toEqual(spotsOf());
    const [view] = world.clearZones;
    const isInView = (p) => Math.hypot(p.x - view.x, p.z - view.z) < view.r;
    expect(spotsOf().some(isInView)).toBe(false);
    const open = tallGrassSpots({ ...world, clearZones: [] }, { count: 900, isGreen: () => true });
    expect(open.some(isInView)).toBe(true); // (sans elle, il en pousserait là)
  });

  it('tiennent en quelques appels de dessin', () => {
    const group = tallGrass(world, { dry: 0.4, colorAt: (x, z, c) => c.setHex(0x88aa44), isGreen: () => true });
    const triangles = group.children.reduce((sum, m) => sum + (m.geometry.index.count / 3) * m.count, 0);
    expect(group.children.length).toBeLessThan(17);
    expect(triangles).toBeLessThan(70000);
    expect(group.children.every((m) => !m.castShadow && m.boundingSphere.radius < 60)).toBe(true);
    const box = new THREE.Box3().setFromBufferAttribute(group.children[0].geometry.attributes.position);
    expect(box.max.y).toBeGreaterThan(0.7);
    expect(box.max.y).toBeLessThan(1.1);
  });
});
