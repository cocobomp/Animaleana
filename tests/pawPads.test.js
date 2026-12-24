// Les coussinets vus de tout près (src/ui/minigames/pawPads.js).
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';

import { padGeometry } from '../src/ui/minigames/pawPads.js';

const KINDS = [['toe', 'cat'], ['toe', 'dog'], ['cat', 'cat'], ['dog', 'dog']];
const TRIANGLES_MAX = 2100;

const points = (geometry) => Array.from({ length: geometry.attributes.position.count }, (_, i) => new Vector3().fromBufferAttribute(geometry.attributes.position, i));

describe('les coussinets', () => {
  it.each(KINDS)('%s (%s) : un dôme tourné vers nous, au bord fondu, léger', (kind, species) => {
    const geometry = padGeometry(kind, species);
    const { normal, color } = geometry.attributes;
    const all = points(geometry);
    expect(all.every((p) => [p.x, p.y, p.z].every(Number.isFinite))).toBe(true);
    expect(Math.max(...all.map((p) => Math.hypot(p.x, p.y)))).toBeLessThanOrEqual(1.001);
    expect(all[0].z).toBeGreaterThan(0.9);
    expect(all.at(-1).z).toBeCloseTo(0, 5);
    expect([...Array(normal.count).keys()].every((i) => normal.getZ(i) > -0.01)).toBe(true);
    expect(color.getW(0)).toBe(1);
    expect(color.getW(color.count - 1)).toBe(0);
    expect(geometry.index.count / 3).toBeLessThan(TRIANGLES_MAX);
  });

  it('un doigt est en goutte, la pointe vers la griffe', () => {
    const width = (from, to) => { const xs = points(padGeometry('toe', 'cat')).filter((p) => p.y > from && p.y < to).map((p) => p.x); return Math.max(...xs) - Math.min(...xs); };
    expect(width(0.5, 0.7)).toBeLessThan(width(-0.7, -0.5) * 0.9);
  });
});
