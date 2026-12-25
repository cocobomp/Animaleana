// La place de la peau d'un chien dans l'image de sa robe de loin (src/game/models/farBodyPlaces.js) : une case par pièce
// ajoutée, à l'endroit, au-dessus de la photo ; le reste ne bouge pas.
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { PLACES_TALL, farPlaces, sheetsAfter } from '../src/game/models/farBodyPlaces.js';
import { loadBeasts } from './fixtures/beasts.js';

const PHOTO = 1 / PLACES_TALL;
/** Sens (signe de l'aire) d'un triangle dans l'image. */
const turnOf = (at, [a, b, c]) => {
  const [p, q, r] = [a, b, c].map((i) => new THREE.Vector2().fromBufferAttribute(at, i));
  return Math.sign(q.sub(p).cross(r.sub(p)));
};

describe('la place de la peau dans la robe de loin', () => {
  const { quality } = gfx;
  let build;
  beforeAll(async () => {
    gfx.quality = 'low';
    build = await loadBeasts();
  }, 120000);
  afterAll(() => { gfx.quality = quality; });

  // (deux carrés pris au même endroit de la photo, l'un retourné, après un triangle de corps)
  const uv = new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0.4, 0.4, 0.6, 0.4, 0.6, 0.6, 0.4, 0.6, 0.4, 0.4, 0.6, 0.4, 0.6, 0.6, 0.4, 0.6], 2);
  const index = [0, 1, 2, 3, 4, 5, 3, 5, 6, 7, 9, 8, 7, 10, 9];

  it('chaque pièce ajoutée a sa case ; ses triangles y sont à l\'endroit', () => {
    const sheets = sheetsAfter(index, 3);
    expect(sheets).toEqual([{ start: 3, count: 4, cell: 0 }, { start: 7, count: 4, cell: 1 }]);
    const at = farPlaces(uv, index, sheets);
    for (let t = 3; t < index.length; t += 3) expect(turnOf(at, index.slice(t, t + 3))).toBe(1);
    const spans = sheets.map(({ start, count }) => Array.from({ length: count }, (_, i) => at.getX(start + i)));
    expect(Math.max(...spans[0])).toBeLessThan(Math.min(...spans[1]));
    for (let i = 3; i < uv.count; i++) expect(at.getY(i)).toBeGreaterThan(PHOTO);
  });

  it('le reste garde la place de la photo', () => {
    const at = farPlaces(uv, index, sheetsAfter(index, 3));
    for (let i = 0; i < 3; i++) {
      expect(at.getX(i)).toBeCloseTo(uv.getX(i), 4);
      expect(at.getY(i) * PLACES_TALL).toBeCloseTo(uv.getY(i), 4);
    }
  });

  it('rien sur ordinateur : la robe y reste calculée', () => {
    gfx.quality = 'high';
    expect(farPlaces(uv, index, sheetsAfter(index, 3))).toBeNull();
    gfx.quality = 'low';
  });

  it('pompons, oreilles tombantes ou dressées : aucune pièce ne tombe sur la photo ni sur une autre', () => {
    for (const breed of ['caniche', 'golden', 'beagle', 'jack_russell', 'corgi', 'chihuahua', 'shiba', 'husky']) {
      const model = build('dog', breed);
      const cells = new Map();
      for (const { mesh } of model.far.pieces) {
        const { farUv, uv: photo } = mesh.geometry.attributes;
        expect(farUv.count, breed).toBe(photo.count);
        for (let i = 0; i < farUv.count; i++) {
          if (farUv.getY(i) <= PHOTO + 1e-4) continue;
          const cell = Math.floor(farUv.getX(i) * 10);
          cells.set(cell, (cells.get(cell) ?? new Set()).add(mesh));
        }
      }
      for (const [cell, meshes] of cells) expect(meshes.size, `${breed}, case ${cell}`).toBe(1);
      model.dispose();
    }
  });
});
