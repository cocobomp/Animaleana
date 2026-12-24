// 🌱 Les brins d'herbe des soins au pré : la même touffe que le tapis de la ferme (nearGrass.js), à leur taille.
import { describe, expect, it } from 'vitest';

import { bladeMeadow } from '../src/game/care/careGrass.js';

const ZONE = { x0: -2, x1: 2, z0: -2, z1: 2, high: false, seed: 4 };

describe('le pré des soins', () => {
  it.each(['summer', 'winter'])('a de vrais brins (%s) : rien d\'égaré, à la hauteur d\'un pré ras', (season) => {
    const { geometry } = bladeMeadow((x) => x, { ...ZONE, season });
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    for (const v of [...min.toArray(), ...max.toArray()]) expect(Number.isFinite(v)).toBe(true);
    expect(max.y).toBeGreaterThan(0.03);
    expect(max.y).toBeLessThan(0.2);
  });
});
