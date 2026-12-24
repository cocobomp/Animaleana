// La couronne des feuillus (crownShape.js) : une enveloppe, ses bouts de branche et la lumière qui y entre.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { mulberry32 } from '../src/sim/rng.js';
import { bareTreeGeometry } from '../src/game/models/bareTree.js';
import { broadGeometry } from '../src/game/models/broadTrees.js';
import { crownOf, crownPlaces } from '../src/game/models/crownShape.js';

const SHAPES = [0, 1, 2];
const STRAIGHT = { x: 0, z: 0 };
const boxOf = (geometry) => new THREE.Box3().setFromBufferAttribute(geometry.attributes.position);

describe('la couronne des feuillus', () => {
  it('claire dessus, sombre au cœur et dessous', () => {
    for (const shape of SHAPES) {
      const crown = crownOf(shape, shape + 1, STRAIGHT);
      const edge = (y) => crown.middle.clone().add(new THREE.Vector3(0, y * crown.reach(new THREE.Vector3(0, y, 0)), 0));
      const [top, heart, foot] = [edge(1), crown.middle, edge(-1)].map(crown.lightAt);
      expect(top).toBeGreaterThan(0.7);
      expect(heart).toBeLessThan(0.3);
      expect(foot).toBeLessThan(top * 0.6);
    }
  });

  it('des masses qui dépassent : jamais une boule', () => {
    for (const shape of SHAPES) {
      const crown = crownOf(shape, shape + 1, STRAIGHT);
      const around = Array.from({ length: 48 }, (_, i) => crown.reach(new THREE.Vector3(Math.cos(i * 0.131), 0, Math.sin(i * 0.131))));
      expect(Math.max(...around) / Math.min(...around)).toBeGreaterThan(1.2);
    }
  });

  it("les bouts de branche restent dans l'enveloppe, du dehors vers le dedans ; toujours les mêmes", () => {
    const crown = crownOf(0, 1, STRAIGHT);
    const draw = () => crownPlaces(crown, mulberry32(4), { count: 80, inner: 0.2, holes: 0.1 });
    const places = draw();
    expect(places.length).toBeGreaterThan(60);
    for (const { at, out } of places) expect(at.distanceTo(crown.middle)).toBeLessThanOrEqual(crown.reach(out) + 1e-6);
    places.slice(1).forEach(({ far }, i) => expect(far).toBeLessThanOrEqual(places[i].far));
    expect(draw()).toEqual(places);
  });

  it("le même arbre l'été et l'hiver, de près et de loin : à peu près la même hauteur et la même largeur", () => {
    for (const shape of SHAPES) {
      const [near, mid, bare] = [['near', 'oakBough'], ['mid', 'oakBough'], ['near', null]].map(([detail, leaves]) => boxOf(broadGeometry(shape, detail, { leaves, bark: 'bark' })));
      for (const box of [mid, bare]) {
        expect(Math.abs(box.max.y - near.max.y)).toBeLessThan(1.1);
        expect(Math.abs(box.max.x - box.min.x - near.max.x + near.min.x)).toBeLessThan(1.8);
      }
    }
  });

  it('les racines évasent le pied du tronc, sans décrochement plus haut', () => {
    for (const shape of SHAPES) {
      const p = bareTreeGeometry(shape, 1).attributes.position;
      const wideAt = (low, high) => {
        const box = new THREE.Box3();
        for (let i = 0; i < p.count; i++) if (p.getY(i) >= low && p.getY(i) < high) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
        return box.max.x - box.min.x;
      };
      const [ground, knee, chest] = [wideAt(-0.3, 0.02), wideAt(0.35, 0.6), wideAt(1, 1.5)];
      expect(ground).toBeGreaterThan(chest * 1.5);
      expect(knee).toBeGreaterThan(chest);
    }
  });
});
