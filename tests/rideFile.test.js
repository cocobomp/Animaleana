// 🐴 La file au départ d'une balade guidée : chacun à une place libre (src/game/rideFile.js).
import { describe, expect, it } from 'vitest';

import { rideFile } from '../src/game/rideFile.js';
import { World } from '../src/game/World.js';

const worldWith = (...colliders) => ({ colliders, resolveCollisions: World.prototype.resolveCollisions });
const isInside = (p, c) => Math.abs(p.x - c.x) < c.hw && Math.abs(p.z - c.z) < c.hd;
const GAPS = [3.6, 3.6, 3.6, 3.6];

describe('la file du départ', () => {
  it('rien ne gêne : une file droite derrière toi, tournée vers toi', () => {
    const file = rideFile(worldWith(), { x: 2, z: 5 }, 0, GAPS);
    file.forEach((p, i) => {
      expect(p.x).toBeCloseTo(2);
      expect(p.z).toBeCloseTo(5 - 3.6 * (i + 1));
      expect(Math.sin(p.heading)).toBeCloseTo(0);
      expect(Math.cos(p.heading)).toBeCloseTo(1);
    });
  });

  it('un abreuvoir et une clôture sur le chemin : personne dedans, et personne l’un dans l’autre', () => {
    const trough = { x: 2, z: 1.2, hw: 1, hd: 0.5 };
    const fence = { x: 0, z: -6, hw: 12, hd: 0.1, fence: true };
    const file = rideFile(worldWith(trough, fence), { x: 2, z: 5 }, 0, GAPS);
    for (const p of file) for (const c of [trough, fence]) expect(isInside(p, c)).toBe(false);
    for (const [i, a] of file.entries()) for (const b of file.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2.3);
  });
});
