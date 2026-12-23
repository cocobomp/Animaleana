// Arbres, sapins et arbustes faits par le code (src/game/models/leafyTree.js), tapis d'herbe (nearGrass.js) et qualité
// graphique automatique (src/game/webgl.js).
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { fakeDocument } from './fixtures/careCtx.js';

let leafy;
let bare;
let grass;
let webgl;
beforeAll(async () => {
  fakeDocument();
  leafy = await import('../src/game/models/leafyTree.js');
  bare = await import('../src/game/models/bareTree.js');
  grass = await import('../src/game/models/nearGrass.js');
  webgl = await import('../src/game/webgl.js');
});
afterEach(() => vi.unstubAllGlobals());

const spots = (n, far = 0) => Array.from({ length: n }, (_, i) => ({ x: far + i, y: 0, z: 0, s: 1, r: i }));
const look = { tint: (p, i, c) => c.setHex(0x558f36), capped: true, lodFrom: 62 };
const meshes = (g) => {
  const out = [];
  g.traverse((o) => o.isInstancedMesh && out.push(o));
  return out;
};
const triangles = (g) => meshes(g).reduce((n, m) => n + (m.geometry.index.count / 3) * m.count, 0);

describe('arbres', () => {
  it('un arbre par place ; au loin, au moins moitié moins de triangles et pas d\'ombre portée', () => {
    for (const grow of [leafy.leafyForest, leafy.firForest]) {
      const near = grow(spots(6), look);
      const far = grow(spots(6, 100), look);
      expect(meshes(near).at(-1).count).toBeGreaterThan(0);
      expect(triangles(far)).toBeLessThan(triangles(near) * 0.8);
      expect(meshes(far).every((m) => !m.castShadow)).toBe(true);
    }
    expect(triangles(leafy.leafyForest(spots(6, 100), look))).toBeLessThan(triangles(leafy.leafyForest(spots(6), look)) / 2);
  });

  it('les branches tournent leurs faces vers l\'extérieur (on ne voit pas dedans)', () => {
    const geo = bare.bareTreeGeometry(0, 2);
    const [p, n, idx] = [geo.attributes.position, geo.attributes.normal, geo.index.array];
    const [a, b, c, m] = Array.from({ length: 4 }, () => new THREE.Vector3());
    let outward = 0;
    for (let i = 0; i < idx.length; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, idx[i + k]));
      m.fromBufferAttribute(n, idx[i]);
      if (b.sub(a).cross(c.sub(a)).dot(m) > 0) outward += 1;
    }
    expect(outward / (idx.length / 3)).toBeGreaterThan(0.95);
  });

  it('aucun arbuste : un groupe vide', () => {
    expect(leafy.leafyShrubs([], look).children.length).toBe(0);
  });
});

describe('tapis d\'herbe', () => {
  it('rien sur ce qui est construit ; relu quand la ferme change ; le détail règle le nombre de touffes', () => {
    let built = false;
    const world = { heightAt: () => 0, meadowColor: (x, z, c) => c.setHex(0x62823c), grassShare: () => 1, builtBoxes: () => (built ? [{ x: -149, z: -149, hw: 3, hd: 3 }] : []) };
    const carpet = grass.nearGrass(world, 'low');
    const sh = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    carpet.mesh.material.onBeforeCompile(sh);
    const share = () => sh.uniforms.tMeadow.value.image.data[3];
    expect(share()).toBe(255);
    built = true;
    carpet.refresh();
    expect(share()).toBe(0);
    const all = carpet.mesh.count;
    carpet.setDetail(0.5);
    expect(carpet.mesh.count).toBe(Math.round(all / 2));
  });
});

describe('qualité graphique', () => {
  const stored = (v) => vi.stubGlobal('localStorage', { getItem: (k) => (k === webgl.QUALITY_KEY ? v : null) });

  it('automatique si rien n\'est choisi, ou « Automatique » ; un ancien choix reste un choix', () => {
    for (const [value, auto] of [[null, true], ['auto', true], ['high', false], ['low', false]]) {
      stored(value);
      expect(webgl.isQualityAuto(), String(value)).toBe(auto);
    }
  });

  it('« Automatique » ne sort jamais comme une qualité', () => {
    stored('auto');
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('screen', { width: 390, height: 844 });
    expect(webgl.readQuality()).toBe('low');
  });
});
