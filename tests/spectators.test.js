// Le public des tribunes (src/game/models/spectators.js) : une personne par place, tournée vers la piste, légère.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { spectators } from '../src/game/models/spectators.js';

const TRIANGLES_MAX = 420;
const SEATS = [[0, 0.3, 0], [0.62, 0.3, 0], [1.24, 0.7, 0.9]];

describe('le public assis', () => {
  it('trois instances pour tout le monde, une personne par place, sans dépasser le budget de triangles', () => {
    const crowd = spectators(SEATS, () => 0.5);
    expect(crowd.children).toHaveLength(3);
    for (const mesh of crowd.children) expect(mesh.count).toBe(SEATS.length);
    const triangles = crowd.children.reduce((sum, m) => sum + m.geometry.attributes.position.count / 3, 0);
    expect(triangles).toBeLessThan(TRIANGLES_MAX);
  });

  it('regarde la piste (-z) et saute pendant l\'ovation', () => {
    const crowd = spectators(SEATS, () => 0.5);
    const m4 = new THREE.Matrix4();
    crowd.children[0].getMatrixAt(0, m4);
    expect(new THREE.Vector3(0, 0, 1).transformDirection(m4).z).toBeLessThan(-0.9);
    const heights = [0.05, 0.15, 0.25, 0.35].map((time) => {
      crowd.userData.cheer(time, 1);
      crowd.children[0].getMatrixAt(0, m4);
      return m4.elements[13];
    });
    expect(Math.max(...heights)).toBeGreaterThan(SEATS[0][1] + 0.05);
  });
});
