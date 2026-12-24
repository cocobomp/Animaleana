// Ramure des feuillus (src/game/models/bareTree.js), tapis d'herbe (nearGrass.js) et qualité graphique automatique
// (src/game/webgl.js). Les bois : tests/grove.test.js.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { fakeDocument } from './fixtures/careCtx.js';

let bare;
let grass;
let webgl;
beforeAll(async () => {
  fakeDocument();
  bare = await import('../src/game/models/bareTree.js');
  grass = await import('../src/game/models/nearGrass.js');
  webgl = await import('../src/game/webgl.js');
});
afterEach(() => vi.unstubAllGlobals());

describe('ramure', () => {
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
});

describe('tapis d\'herbe', () => {
  it('une touffe a des brins entiers, même décrite en trois mesures (les scènes de soin)', () => {
    for (const shape of [{ blades: 5, wide: 0.9, tall: 0.62 }, { blades: 4, wide: 1, tall: 1, spread: 0.2, isPlain: true }]) {
      const { array } = grass.bladeTuft(shape).attributes.position;
      expect(array.length).toBeGreaterThan(0);
      expect(array.every(Number.isFinite)).toBe(true);
    }
  });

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
