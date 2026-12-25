// Le bruit des sols et des laines, avec ses cases gardées (src/game/models/noise3.js) : le même qu'en recalculant tout.
import { describe, expect, it } from 'vitest';

import { noise3 } from '../src/game/models/noise3.js';

function plain(x, y, z) {
  const h = (i, j, k) => {
    const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const [xi, yi, zi] = [x, y, z].map(Math.floor);
  const [u, v, w] = [x - xi, y - yi, z - zi].map((f) => f * f * (3 - 2 * f));
  const l = (a, b, t) => a + (b - a) * t;
  const row = (j, k) => l(h(xi, j, k), h(xi + 1, j, k), u);
  const sheet = (k) => l(row(yi, k), row(yi + 1, k), v);
  return l(sheet(zi), sheet(zi + 1), w);
}

describe('noise3', () => {
  it('rend exactement le bruit recalculé, même quand deux cases se disputent une place', () => {
    for (let n = 0; n < 40000; n++) {
      const [x, y, z] = [Math.sin(n) * 300, Math.cos(n * 1.7) * 40, Math.sin(n * 0.31) * 300];
      expect(noise3(x, y, z)).toBe(plain(x, y, z));
    }
  });
});
