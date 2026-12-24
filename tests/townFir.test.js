// 🎄 Le grand sapin de la place : boules et ampoules tiennent aux branches de l'épicéa que dessine conifers.js.
import { describe, expect, it } from 'vitest';

import { firBranches, firStar, FIR_SPOT } from '../src/game/town/townFir.js';

describe('le grand sapin', () => {
  it('a une branche pour chaque boule et chaque ampoule, du bas à la cime', () => {
    const branches = firBranches();
    expect(branches.length).toBeGreaterThanOrEqual(102);
    expect(Math.min(...branches.map((b) => b.t))).toBe(0);
    expect(Math.max(...branches.map((b) => b.t))).toBeGreaterThan(0.85);
  });
  it('porte ses branches au-dessus du bac, plus courtes vers la cime', () => {
    const reach = (from, to) => {
      const list = firBranches().filter((b) => b.t >= from && b.t < to).map((b) => Math.hypot(b.at.x, b.at.z));
      return list.reduce((sum, r) => sum + r, 0) / list.length;
    };
    expect(reach(0, 0.3)).toBeGreaterThan(reach(0.7, 1) * 1.8);
    for (const { at } of firBranches()) expect(at.y).toBeGreaterThan(FIR_SPOT.y * 0.5);
  });
  it('a son étoile au bout de la cime', () => {
    const star = firStar();
    expect(star.y).toBeGreaterThan(Math.max(...firBranches().map((b) => b.at.y)));
    expect(Math.hypot(star.x - FIR_SPOT.x, star.z - FIR_SPOT.z)).toBeLessThan(0.3);
  });
});
