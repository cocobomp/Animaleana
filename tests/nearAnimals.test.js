// Animaux collés à la caméra (src/game/nearAnimals.js) : cachés le temps de l'image, jamais la monture.
import { describe, it, expect } from 'vitest';

import { drawWithoutNearAnimals, gapToAnimal, nearShare } from '../src/game/nearAnimals.js';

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

  it("se fond quand l'image a l'anticrénelage, et rend ses fonctions de dessin ensuite", () => {
    const calls = [];
    const gl = { SAMPLE_COVERAGE: 1, enable: () => calls.push('on'), disable: () => calls.push('off'), sampleCoverage: (v) => calls.push(v) };
    const before = () => calls.push('avant');
    const mesh = { isMesh: true, onBeforeRender: before, onAfterRender: () => {} };
    const e = horse({ root: { visible: true, traverse: (fn) => fn(mesh) } });
    const camera = { x: 1.1, y: 1.4, z: 0 };
    const share = nearShare(gapToAnimal(camera, { position: e.position, heading: 0, len: 1.65 }));
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(1);
    drawWithoutNearAnimals([e], camera, () => {
      expect(e.root.visible).toBe(true);
      mesh.onBeforeRender();
      mesh.onAfterRender();
    }, gl);
    expect(calls).toEqual(['avant', 'on', expect.closeTo(share), 'off']);
    expect(mesh.onBeforeRender).toBe(before);
  });
});
