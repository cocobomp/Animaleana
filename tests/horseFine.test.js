// Pelage fin du cheval (contour arrondi), tête affinée et robes naturelles : horseFine.js, horseSculpt.js, horseCoatNatural.js.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { naturalCoat, naturalShades } from '../src/game/models/horseCoatNatural.js';
import { buildRealHorseModel } from '../src/game/models/horseReal.js';
import { sculptHeadPoint } from '../src/game/models/horseSculpt.js';
import { loadRealHorseGltf } from './fixtures/realHorseGltf.js';

const LOOK = { coat: 0x7a4528, mane: 0x1b1410, seed: 31 };
let gltf;
beforeAll(async () => {
  gltf = await loadRealHorseGltf();
});

describe('pelage fin', () => {
  for (const breed of ['selle_francais', 'shetland', 'trait_breton', 'arabe']) {
    it(`${breed} : sommets d'origine gardés, peau liée, aucun trou, budget tenu`, () => {
      const md = buildRealHorseModel(LOOK, breed, gltf);
      const coarse = md.coatMesh.geometry;
      md.setFine(true);
      const fine = md.coatMesh.geometry;
      const { fineCount, coarseCount } = fine.userData;
      const n = coarse.attributes.position.count;
      expect(fine).not.toBe(coarse);
      expect(Array.from(fine.attributes.position.array.slice(0, n * 3))).toEqual(Array.from(coarse.attributes.position.array));
      expect(coarseCount).toBe(coarse.index.count);
      expect(fineCount / 3).toBeGreaterThan(20000);
      expect(fineCount / 3).toBeLessThan(36000);
      const sw = fine.attributes.skinWeight;
      for (let i = n; i < sw.count; i++) expect(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)).toBeCloseTo(1, 4);
      expect(openEdges(fine, fineCount)).toBeLessThanOrEqual(openEdges(coarse, coarse.index.count) * 4);
      md.dispose();
    });
  }

  it('la version réduite passe avant, et le pelage fin revient de près', () => {
    const md = buildRealHorseModel(LOOK, 'selle_francais', gltf);
    const coarse = md.coatMesh.geometry;
    md.setFine(true);
    const fine = md.coatMesh.geometry;
    md.setLod(1);
    expect(md.coatMesh.geometry.index.count).toBeLessThan(coarse.index.count);
    md.setLod(0);
    expect(md.coatMesh.geometry).toBe(fine);
    md.setFine(false);
    expect(md.coatMesh.geometry).toBe(coarse);
    md.dispose();
  });

  it('ombre portée : seulement les triangles d\'origine', () => {
    const md = buildRealHorseModel(LOOK, 'selle_francais', gltf);
    md.setFine(true);
    const g = md.coatMesh.geometry;
    md.coatMesh.onBeforeShadow();
    expect(g.drawRange).toEqual({ start: g.userData.fineCount, count: g.userData.coarseCount });
    md.coatMesh.onBeforeRender();
    expect(g.drawRange).toEqual({ start: 0, count: g.userData.fineCount });
    md.dispose();
  });
});

/** Arêtes (par position) qui n'appartiennent qu'à un triangle. */
function openEdges(geo, count) {
  const p = geo.attributes.position;
  const ids = new Map();
  const id = (i) => {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(x * 2e4)).join();
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key);
  };
  const edges = new Map();
  for (let t = 0; t < count; t += 3) {
    const v = [0, 1, 2].map((k) => id(geo.index.getX(t + k)));
    for (let k = 0; k < 3; k++) {
      const [a, b] = [v[k], v[(k + 1) % 3]].sort((x, y) => x - y);
      if (a !== b) edges.set(a * 1e6 + b, (edges.get(a * 1e6 + b) ?? 0) + 1);
    }
  }
  return [...edges.values()].filter((c) => c === 1).length;
}

describe('tête affinée', () => {
  it('plus étroite, symétrique, milieu du chanfrein en place', () => {
    const left = sculptHeadPoint(new THREE.Vector3(0.14, 0.1, 0.6));
    const right = sculptHeadPoint(new THREE.Vector3(-0.14, 0.1, 0.6));
    expect(left.x).toBeLessThan(0.14 * 0.85);
    expect(right.x).toBeCloseTo(-left.x, 10);
    const ridge = sculptHeadPoint(new THREE.Vector3(0, 0.2, 0.6));
    expect(ridge.x).toBeCloseTo(0, 10);
    expect(ridge.y).toBeCloseTo(0.2, 10);
  });
});

describe('robes naturelles', () => {
  const hsl = (c) => c.getHSL({}, THREE.SRGBColorSpace);
  it('robes rousses moins saturées ; gris, noir et blanc inchangés', () => {
    for (const hex of [0xa0522d, 0x7a4528, 0xb06a33]) {
      const c = new THREE.Color(hex);
      expect(hsl(naturalCoat(c, 3)).s).toBeLessThan(hsl(c).s * 0.85);
    }
    for (const hex of [0xdedbd5, 0x151313, 0xf1ece2]) expect(naturalCoat(new THREE.Color(hex), 3).getHex()).toBe(hex);
  });

  it('même cheval, mêmes nuances ; deux chevaux, des nuances différentes', () => {
    const traits = { grey: 0, leopard: 0, pinto: 0, mealy: 0, points: 1 };
    expect(naturalShades(traits, 0.3, 5)).toEqual(naturalShades(traits, 0.3, 5));
    expect(naturalShades(traits, 0.3, 5).x).not.toBe(naturalShades(traits, 0.3, 6).x);
  });
});
