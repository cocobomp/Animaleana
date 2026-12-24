// Le public des tribunes (src/game/models/spectators.js) : une personne par place, tournée vers la piste, légère.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { mulberry32 } from '../src/sim/rng.js';
import { spectators } from '../src/game/models/spectators.js';
import { ZONES, seatedPeople } from '../src/game/models/seatedPeople.js';

const TRIANGLES_MAX = 700;
const SEATS = Array.from({ length: 30 }, (_, i) => [(i % 10) * 0.62, 0.3 + Math.floor(i / 10) * 0.4, Math.floor(i / 10) * 0.9]);
const matrices = (crowd) => crowd.children.flatMap((mesh) => Array.from({ length: mesh.count }, (_, i) => {
  const m4 = new THREE.Matrix4();
  mesh.getMatrixAt(i, m4);
  return m4;
}));

describe('le public assis', () => {
  it('trois silhouettes, une par appel de dessin ; une personne par place', () => {
    const crowd = spectators(SEATS, mulberry32(4));
    expect(crowd.children).toHaveLength(3);
    expect(crowd.children.reduce((sum, mesh) => sum + mesh.count, 0)).toBe(SEATS.length);
    for (const mesh of crowd.children) expect(mesh.count).toBeGreaterThan(0);
  });

  it('chaque silhouette reste légère, sans point perdu, avec une zone et une ombre par sommet', () => {
    for (const geometry of seatedPeople()) {
      const { position, look } = geometry.attributes;
      expect(position.count / 3).toBeLessThan(TRIANGLES_MAX);
      expect(position.array.every(Number.isFinite)).toBe(true);
      for (let i = 0; i < look.count; i++) {
        expect(ZONES[look.getX(i)]).toBeDefined();
        expect(look.getY(i)).toBeGreaterThan(0.2);
        expect(look.getY(i)).toBeLessThan(1.1);
      }
    }
  });

  it('chacun a ses couleurs : le public n\'est pas en uniforme', () => {
    const { tintTop } = spectators(SEATS, mulberry32(4)).children[0].geometry.attributes;
    const tops = new Set(Array.from({ length: tintTop.count }, (_, i) => tintTop.getX(i).toFixed(3)));
    expect(tops.size).toBeGreaterThan(3);
  });

  it('regarde la piste (-z) et saute pendant l\'ovation', () => {
    const crowd = spectators(SEATS, mulberry32(4));
    for (const m4 of matrices(crowd)) expect(new THREE.Vector3(0, 0, 1).transformDirection(m4).z).toBeLessThan(-0.85);
    const rest = matrices(crowd).map((m4) => m4.elements[13]);
    const highest = rest.map(() => 0);
    for (const time of [0.05, 0.15, 0.25, 0.35, 0.5, 0.7]) {
      crowd.userData.cheer(time, 1);
      matrices(crowd).forEach((m4, i) => { highest[i] = Math.max(highest[i], m4.elements[13] - rest[i]); });
    }
    expect(Math.max(...highest)).toBeGreaterThan(0.1);
  });

  it('aucune place : rien à dessiner, rien ne casse', () => {
    const crowd = spectators([], mulberry32(4));
    expect(crowd.children.every((mesh) => mesh.count === 0)).toBe(true);
    crowd.userData.cheer(1, 1);
  });
});
