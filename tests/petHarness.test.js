// Le harnais du chien (src/game/models/petHarness.js) : taillé sur les mesures de sa race, il passe autour du corps sans
// y rentrer, devant le poitrail et pas dans la tête ; posé, il tient debout sur l'étagère.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { createAnimal } from '../src/sim/animal.js';
import { GEAR } from '../src/sim/gear.js';
import { marketBuy } from '../src/sim/petMarket.js';
import { harnessModel, wearHarness } from '../src/game/models/petHarness.js';

globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => null }) };

const SECT = 24;
const R = { x: 0.11, y: 0.14 };

/** Un chien de forme simple : un tronc en ellipse, bout rond devant ; sa tête au-dessus du collier. */
function dog(k) {
  const body = new THREE.SphereGeometry(1, 60, 40).scale(R.x * k, R.y * k, 0.36 * k).translate(0, 0.4 * k, 0);
  const rings = [];
  for (let z = -0.26 * k; z <= 0.28 * k; z += 0.02) {
    const f = Math.sqrt(1 - (z / (0.36 * k)) ** 2);
    const r = new Float32Array(SECT).map((_, i) => {
      const a = (i / SECT) * Math.PI * 2;
      return (f * k) / Math.hypot(Math.sin(a) / R.x, Math.cos(a) / R.y);
    });
    rings.push([z, r, 0.4 * k]);
  }
  const rest = { center: new THREE.Vector3(0, 0.55 * k, 0.32 * k), axis: new THREE.Vector3(0, 0.8, 0.6) };
  return { root: new THREE.Group(), coatMesh: new THREE.Mesh(body), dogFit: { rings, ycAt: 0.4 * k, midX: 0, hipZ: -0.22 * k, shZ: 0.22 * k, collar: { rest } } };
}

function wear(model, gear) {
  const add = (parent, geo, material) => {
    const m = new THREE.Mesh(geo, material);
    parent.add(m);
    return m;
  };
  add.skin = (m) => m;
  wearHarness(model, gear, add);
  return model.root.children;
}

describe('le harnais', () => {
  it.each([0.35, 1, 1.7])('à la taille du chien (%s) : autour du corps, jamais dedans, en un seul maillage', (k) => {
    const [mesh, ...others] = wear(dog(k), { harness: { item: 'harness', color: 'pink' } });
    expect(others).toHaveLength(0);
    const p = new THREE.Vector3();
    const pos = mesh.geometry.attributes.position;
    let front = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const inside = Math.hypot(p.x / (R.x * k), (p.y - 0.4 * k) / (R.y * k), p.z / (0.36 * k));
      expect(inside, `${p.toArray()}`).toBeGreaterThan(0.96);
      expect(inside).toBeLessThan(1.5); // (la poignée du dos dépasse le plus)
      front = Math.max(front, p.z);
    }
    expect(front).toBeGreaterThan(0.33 * k); // (devant le poitrail)
  });

  it('par-dessus le manteau, plus large ; sans mesures, rien', () => {
    const width = (gear) => new THREE.Box3().setFromObject(wear(dog(1), gear)[0]).getSize(new THREE.Vector3()).x;
    const harness = { item: 'harness', color: 'red' };
    expect(width({ harness, blanket: { item: 'dogCoat' } })).toBeGreaterThan(width({ harness }) + 0.015);
    const cat = dog(1);
    cat.dogFit.rings = [];
    expect(wear(cat, { harness })).toHaveLength(0);
  });

  it('posé, il tient debout ; la même géométrie sert à tous', () => {
    for (const color of GEAR.harness.colors) {
      const a = harnessModel(color);
      const box = new THREE.Box3().setFromObject(a);
      expect(box.min.y).toBeGreaterThan(-0.001);
      expect(box.max.y).toBeGreaterThan(0.2);
      expect(harnessModel(color).children[0].geometry).toBe(a.children[0].geometry);
    }
  });

  it('se met à un chien, avec son collier', () => {
    const a = createAnimal({ species: 'dog', breed: 'golden', ageDays: 900, name: 'Rosie', sex: 'f', location: 'maison', colorIndex: 0, seed: 5 });
    a.gear = { neck: { item: 'collar', color: 'red', own: true } };
    const profile = { money: 100, gear: {}, animals: [a], stats: {} };
    expect(GEAR.harness.species).toEqual(['dog']);
    expect(marketBuy(profile, { kind: 'gear', id: 'harness' }, { a, color: 'navy' }).ok).toBe(true);
    expect(a.gear.harness).toMatchObject({ item: 'harness', color: 'navy' });
    expect(a.gear.neck.item).toBe('collar');
  });
});
