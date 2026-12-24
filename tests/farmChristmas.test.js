// 🎄 Noël à la ferme : les dates, un sapin qui laisse la porte libre, des lumières qui ne brillent que le soir.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

import { addFarmChristmas } from '../src/game/farmChristmas.js';
import { isChristmasTime } from '../src/sim/christmas.js';
import { fakeDocument } from './fixtures/careCtx.js';

fakeDocument();
vi.mock('../src/game/models/windowGlass.js', async () => {
  const { MeshStandardMaterial } = await import('three');
  return { windowGlass: () => new MeshStandardMaterial() };
});

const HALF_DOOR = 0.8;
const DOOR_ROOM = 0.4; // (m : de quoi passer, avec un chien à côté)
const HOUSE = { x: 4, z: -16, w: 10, d: 7 };

function farm({ s = 0, c = 1 } = {}) {
  const model = { group: new THREE.Group(), upper: new THREE.Group(), doorHinge: new THREE.Group(), inside: { h: 3 } };
  const world = { interiors: { house: { ...HOUSE, s, c, model } }, heightAt: () => 0.5, colliders: [] };
  const group = new THREE.Group();
  return { world, group, model, christmas: addFarmChristmas(world, group, 'winter') };
}

describe('le temps de Noël', () => {
  it('va du 1er décembre aux Rois', () => {
    const on = (month, day) => isChristmasTime(new Date(2026, month - 1, day));
    expect([on(11, 30), on(12, 1), on(12, 24), on(1, 6), on(1, 7), on(7, 1)]).toEqual([false, true, true, true, false, false]);
  });
});

describe('la ferme décorée', () => {
  it('pose le sapin devant la maison, à côté de la porte, sans la boucher', () => {
    const { world } = farm();
    const [fir] = world.colliders;
    expect(world.colliders).toHaveLength(1);
    expect(fir.x - fir.hw - HOUSE.x).toBeGreaterThan(HALF_DOOR + DOOR_ROOM);
    expect(fir.z - fir.hd).toBeGreaterThan(HOUSE.z + HOUSE.d / 2);
  });

  it('suit la maison quand elle est tournée', () => {
    const { world } = farm({ s: 1, c: 0 });
    const [fir] = world.colliders;
    expect(fir.x - fir.hw).toBeGreaterThan(HOUSE.x + HOUSE.d / 2);
    expect(Math.abs(fir.z - HOUSE.z) - fir.hd).toBeGreaterThan(HALF_DOOR + DOOR_ROOM);
  });

  it('accroche les lumières au toit et la couronne au battant : ils partent avec eux', () => {
    const { model } = farm();
    expect(model.upper.children.length).toBeGreaterThan(0);
    expect(model.doorHinge.children.length).toBeGreaterThan(0);
  });

  it('allume les halos le soir, et cache le sapin quand on est dans un bâtiment', () => {
    const { group, christmas } = farm();
    const [fir, halos] = group.children;
    christmas.update(0, true);
    expect([fir.visible, halos.visible]).toEqual([true, false]);
    christmas.update(1, true);
    expect([fir.visible, halos.visible]).toEqual([true, true]);
    christmas.update(1, false);
    expect([fir.visible, halos.visible]).toEqual([false, false]);
  });

  it('ne fait rien sans maison', () => {
    expect(addFarmChristmas({ interiors: {} }, new THREE.Group(), 'winter')).toBeNull();
  });
});
