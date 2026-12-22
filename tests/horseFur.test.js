// Poil ras du cheval en couches (src/game/models/horseFur.js) : plus long l'hiver et chez les races rustiques.
import { describe, it, expect } from 'vitest';
import { HORSE_FUR, horseFurPlan } from '../src/game/models/horseFur.js';

describe('poil du cheval en couches', () => {
  it('ras l\'été, plus long l\'hiver', () => {
    const summer = horseFurPlan({}, 0).len[0];
    const winter = horseFurPlan({}, 1).len[0];
    expect(summer).toBeCloseTo(HORSE_FUR.summer);
    expect(winter).toBeGreaterThan(summer * 1.8);
  });

  it('plus long chez un cheval à fanons et un poulain, jamais plus d\'un centimètre et demi', () => {
    const plain = horseFurPlan({}, 1).len[0];
    for (const build of [{ feathers: 1 }, { foal: true }, { feathers: 1, foal: true, mane: 2 }]) {
      const { len } = horseFurPlan(build, 1);
      expect(len[0]).toBeGreaterThan(plain);
      expect(len[0]).toBeLessThan(0.015);
    }
  });
});
