// 🐎 Descendre de cheval : à gauche, sinon du côté libre, et jamais de l'autre côté d'un mur (src/sim/dismountSpot.js,
// Player.dismount). Un cheval arrêté le long de l'écurie : elle atterrissait dedans.
import { describe, expect, it } from 'vitest';

import { crossesRect } from '../src/sim/crossRect.js';
import { dismountSpot } from '../src/sim/dismountSpot.js';

const DRY = () => false;
const horse = { x: 10, z: -4, heading: 0, scale: 1 };
const off = (around = {}, who = horse) => dismountSpot(who, { colliders: [], isWater: DRY, beasts: [], ...around });
/** Un mur fin le long du cheval (cap 0 : sa gauche est vers +x), à dx mètres de la selle. */
const wallAt = (dx) => ({ x: horse.x + dx, z: horse.z, hw: 0.12, hd: 8 });
const beastAt = (dx) => ({ x: horse.x + dx, z: horse.z, heading: 0, half: 0.72, r: 0.42 });
const ASIDE = 1.02; // (m) à un petit pas du flanc

describe('descendre de cheval', () => {
  it('rien ne gêne : à sa gauche, à un pas de l’étrier, où qu’il regarde', () => {
    for (const heading of [0, 1.2, 2.5, -2]) {
      const spot = off({}, { ...horse, heading });
      expect(spot.side).toBe(1);
      expect(spot.x).toBeCloseTo(horse.x + Math.cos(heading) * ASIDE);
      expect(spot.z).toBeCloseTo(horse.z - Math.sin(heading) * ASIDE);
    }
  });

  it.each([0.95, 1.1, 1.25])('un mur à %s m à gauche : elle descend à droite', (dx) => {
    const spot = off({ colliders: [wallAt(dx)] });
    expect(spot.side).toBe(-1);
    expect(spot.x).toBeCloseTo(horse.x - ASIDE);
  });

  it('un mur un peu plus loin, où elle a juste la place : encore à gauche', () => {
    expect(off({ colliders: [wallAt(1.55)] }).side).toBe(1);
  });

  it.each([
    ['de l’eau', { isWater: (x) => x > horse.x + 0.5 }],
    ['un autre cheval', { beasts: [beastAt(1.2)] }],
    ['une voiture', { colliders: [{ x: horse.x + 2, z: horse.z, hw: 1.1, hd: 2.4, vehicle: true }] }],
  ])('%s à gauche : elle descend à droite', (what, around) => {
    expect(off(around).side).toBe(-1);
  });

  it('coincé entre deux murs, ou entre deux chevaux qu’on mène : derrière lui, sinon devant', () => {
    const between = [{ colliders: [wallAt(0.95), wallAt(-0.95)] }, { beasts: [beastAt(1.2), beastAt(-1.2)] }];
    for (const around of between) {
      const spot = off(around);
      expect(spot.side).toBe(0);
      expect(spot.z).toBeLessThan(horse.z - 1.5);
    }
    const behind = { x: horse.x, z: horse.z - 1.6, hw: 3, hd: 0.12 };
    expect(off({ colliders: [wallAt(0.95), wallAt(-0.95), behind] }).z).toBeGreaterThan(horse.z + 1.5);
  });

  it('bloquée de partout : jamais de l’autre côté d’un mur, ni dans l’eau', () => {
    const box = [wallAt(0.95), wallAt(-0.95), { x: horse.x, z: horse.z - 1.3, hw: 3, hd: 0.12 }, { x: horse.x, z: horse.z + 1.3, hw: 3, hd: 0.12 }];
    const spot = off({ colliders: box });
    for (const c of box) expect(crossesRect(horse, spot, c)).toBe(false);
    expect(off({ colliders: box, isWater: () => true })).toMatchObject({ x: horse.x, z: horse.z });
  });

  it('au-dessus d’un petit obstacle qu’on saute : elle descend quand même à côté', () => {
    const log = { x: horse.x, z: horse.z, hw: 0.6, hd: 0.2, jump: true };
    expect(off({ colliders: [log] }).side).toBe(1);
  });
});
