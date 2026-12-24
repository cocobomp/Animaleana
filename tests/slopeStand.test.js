// Les bêtes posées sur la pente (slopeStand.js) : elles penchent avec le terrain, sabots au sol devant comme derrière.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { restFeet, standOnSlope } from '../src/game/models/slopeStand.js';

const SLOPED = ['cow', 'sheep', 'goat', 'dog', 'cat', 'rabbit'];

/** Bête d'essai sur un terrain qui monte vers +z (pente) et vers +x (travers). */
function stand(species, { slope = 0, across = 0, heading = 0, isHorse = false } = {}) {
  const root = new THREE.Group();
  root.rotation.y = heading;
  const e = {
    data: { species }, root, heading, scale: 1, speed: 0,
    model: { root, size: 1, real: isHorse },
    world: { heightAt: (x, z) => slope * z + across * x },
  };
  Object.defineProperty(e, 'position', { get: () => root.position });
  for (let i = 0; i < 120; i++) standOnSlope(e, 1 / 30);
  root.updateMatrixWorld(true);
  return e;
}

/** Écart au sol des quatre pieds au repos (m). */
const gaps = (e) => e.model.feet.map(([x, z]) => {
  const p = new THREE.Vector3(x, 0, z).applyMatrix4(e.root.matrixWorld);
  return p.y - e.world.heightAt(p.x, p.z);
});

describe('slopeStand', () => {
  it('connaît les pieds de chaque bête, à sa taille', () => {
    for (const species of SLOPED) {
      const feet = restFeet(species);
      expect(feet).toHaveLength(4);
      expect(feet[0][1]).toBeGreaterThan(0); // (avant devant)
      expect(feet[2][1]).toBeLessThan(0);
      expect(restFeet(species, 0.5)[0][1]).toBeCloseTo(feet[0][1] / 2, 6);
    }
    expect(restFeet('hen')).toBeNull();
  });

  it('pose les quatre pieds sur une pente, de face, de travers et de biais', () => {
    for (const species of SLOPED) {
      for (const heading of [0, 0.8, Math.PI / 2, 2.5]) {
        const e = stand(species, { slope: 0.12, across: 0.06, heading });
        for (const gap of gaps(e)) expect(Math.abs(gap), `${species} cap ${heading}`).toBeLessThan(0.012);
      }
    }
  });

  it('reste droite sur le plat, et laisse le cheval à son propre réglage', () => {
    const flat = stand('cow');
    expect(Math.abs(flat.root.rotation.x)).toBeLessThan(1e-6);
    expect(Math.abs(flat.root.rotation.z)).toBeLessThan(1e-6);
    const horse = stand('horse', { slope: 0.12, isHorse: true });
    expect(horse.model.feet).toBeUndefined();
    expect(horse.root.rotation.x).toBe(0);
  });
});
