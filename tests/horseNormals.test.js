// Normales adoucies autour de l'œil du cheval (horseNormals.js).
import { describe, it, expect } from 'vitest';
import { softenNormals } from '../src/game/models/horseNormals.js';

describe('normales adoucies par endroits', () => {
  // (grille plate de 5 × 5 points, une normale retournée au milieu ; une couture : le dernier point double le premier)
  const grid = () => {
    const pos = [];
    const nrm = [];
    const index = [];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      pos.push(x, y, 0);
      nrm.push(...(x === 2 && y === 2 ? [0, -1, 0] : [0, 0, 1]));
      if (x < 4 && y < 4) {
        const a = y * 5 + x;
        index.push(a, a + 1, a + 5, a + 5, a + 1, a + 6);
      }
    }
    pos.push(2, 2, 0);
    nrm.push(0, -1, 0);
    return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), index };
  };

  it('une normale aberrante rejoint ses voisines, le double de la couture aussi ; le reste ne bouge pas', () => {
    const g = grid();
    softenNormals({ ...g, weight: (i) => (i === 12 ? 1 : 0) });
    expect(g.nrm[12 * 3 + 2]).toBeGreaterThan(0.95);
    expect(Array.from(g.nrm.slice(25 * 3))).toEqual(Array.from(g.nrm.slice(12 * 3, 13 * 3)));
    for (const i of [0, 7, 11, 24]) expect(Array.from(g.nrm.slice(i * 3, i * 3 + 3))).toEqual([0, 0, 1]);
  });
});
