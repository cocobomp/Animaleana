// Animaux collés à la caméra (src/game/nearAnimals.js) : cachés le temps de l'image, jamais la monture.
import { describe, it, expect } from 'vitest';

import { drawWithoutNearAnimals, gapToAnimal } from '../src/game/nearAnimals.js';

const horse = (extra = {}) => ({ root: { visible: true }, position: { x: 0, y: 0, z: 0 }, heading: 0, scale: 1.1, data: { look: { bodyLen: 1.5 } }, ...extra });
const seenFrom = (e, camera) => {
  let seen = null;
  drawWithoutNearAnimals([e], camera, () => { seen = e.root.visible; });
  return seen;
};

describe('animaux trop près de la caméra', () => {
  it('caché quand la caméra est dans sa tête ou contre lui, visible à deux mètres, puis remis', () => {
    const e = horse();
    expect(seenFrom(e, { x: 0, y: 1.8, z: 1.4 })).toBe(false);
    expect(e.root.visible).toBe(true);
    expect(seenFrom(e, { x: 2.2, y: 1.5, z: 0 })).toBe(true);
  });

  it('suit son cap, et garde toujours la monture', () => {
    expect(seenFrom(horse({ heading: Math.PI }), { x: 0, y: 1.8, z: -1.4 })).toBe(false);
    expect(seenFrom(horse({ ridden: true }), { x: 0, y: 1.8, z: 1.4 })).toBe(true);
    expect(gapToAnimal({ x: 5, y: 1, z: 0 }, { position: { x: 0, y: 0, z: 0 }, heading: 0, len: 1.8 })).toBeGreaterThan(4);
  });
});
