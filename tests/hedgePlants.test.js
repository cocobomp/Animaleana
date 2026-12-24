// 🌿 Les arbustes des haies (src/game/models/hedgePlants.js) : des tiges qu'on voit en bas, des feuilles plus haut, nus
// l'hiver sur les mêmes tiges, et la même taille de près et de loin.
import { describe, expect, it } from 'vitest';

import { hedgePlant } from '../src/game/models/hedgePlants.js';

const [HAZEL, HOLLY, TALL_HAZEL, BRAMBLE] = [0, 1, 2, 3];
const ALL = [HAZEL, HOLLY, TALL_HAZEL, BRAMBLE];
const MAX_TRIANGLES = { near: 320, mid: 120 };

const sizeOf = ({ boundingBox: { min, max } }) => ({ wide: Math.max(max.x - min.x, max.z - min.z), high: max.y });

/** La part de feuille des sommets entre deux hauteurs (m). */
function leavesBetween({ attributes: { position, color } }, low, high) {
  let [leafy, all] = [0, 0];
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < low || position.getY(i) > high) continue;
    all += 1;
    leafy += color.getZ(i);
  }
  return leafy / all;
}

describe('🌿 les arbustes des haies', () => {
  it('le noisetier montre ses tiges au pied et porte ses feuilles plus haut', () => {
    for (const shape of [HAZEL, TALL_HAZEL]) {
      const plant = hedgePlant(shape, 'near', 'ovalBough');
      expect(leavesBetween(plant, -1, 0.15)).toBeLessThan(0.35);
      expect(leavesBetween(plant, 0.8, 3)).toBeGreaterThan(0.7); // (ses tiges y montent aussi)
    }
  });

  it('la ronce est basse et large, les autres plus hauts qu\'elle', () => {
    const bramble = sizeOf(hedgePlant(BRAMBLE, 'near', 'ovalBough'));
    expect(bramble.wide).toBeGreaterThan(bramble.high * 1.8);
    for (const shape of [HAZEL, HOLLY, TALL_HAZEL]) expect(sizeOf(hedgePlant(shape, 'near', 'ovalBough')).high).toBeGreaterThan(bramble.high);
  });

  it('nus l\'hiver : du bois seulement, à la même hauteur qu\'en feuilles', () => {
    for (const shape of ALL) {
      const bare = hedgePlant(shape, 'near', null);
      expect(leavesBetween(bare, -1, 9)).toBe(0);
      expect(sizeOf(bare).high).toBeCloseTo(sizeOf(hedgePlant(shape, 'near', 'ovalBough')).high, 1);
    }
  });

  it('de loin : bien moins de triangles, à peu près la même taille', () => {
    for (const shape of ALL) {
      const [near, mid] = ['near', 'mid'].map((detail) => hedgePlant(shape, detail, 'ovalBough'));
      expect(near.index.count / 3).toBeLessThan(MAX_TRIANGLES.near);
      expect(mid.index.count / 3).toBeLessThan(MAX_TRIANGLES.mid);
      expect(Math.abs(sizeOf(mid).high / sizeOf(near).high - 1)).toBeLessThan(0.3);
    }
  });
});
