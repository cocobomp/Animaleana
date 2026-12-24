// 👢 Pas de talons aiguilles à la ferme : le talon du modèle ado_fille2 s'élargit, la semelle et la hauteur ne bougent pas.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { CHARACTERS } from '../src/game/models/avatarCharacters.js';
import { widenHeel } from '../src/game/models/avatarHeel.js';
import { outfitGeometry, restPositions } from '../src/game/models/avatarOutfit.js';
import { loadHumanGltf } from './fixtures/humanGltf.js';

/** Largeur du talon gauche (m) : les points sous la semelle, derrière. */
function heelWidth(positions) {
  let [min, max] = [Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    if (x < 0.02 || y > -0.01 || z > -0.05) continue;
    min = Math.min(min, x);
    max = Math.max(max, x);
  }
  return max - min;
}

/** Sommets d'une variante, remis au repos du personnage. */
function variantPositions(mesh, options) {
  const geometry = outfitGeometry(mesh, options);
  const back = mesh.geometry.userData.restInverse.clone().invert();
  const v = new THREE.Vector3();
  const { position } = geometry.attributes;
  return Array.from({ length: position.count }, (_, i) => v.fromBufferAttribute(position, i).applyMatrix4(back).toArray()).flat();
}

describe('le talon des bottines', () => {
  it('écarte un point du talon jusqu\'à son bord, sans changer sa hauteur ; la pointe du pied reste', () => {
    const heel = new THREE.Vector3(0.095, -0.03, -0.078);
    widenHeel(heel);
    expect(heel.y).toBe(-0.03);
    expect(Math.hypot(heel.x - 0.091, heel.z + 0.08)).toBeGreaterThan(0.02);
    const toe = new THREE.Vector3(0.12, -0.03, 0.1);
    widenHeel(toe);
    expect(toe.toArray()).toEqual([0.12, -0.03, 0.1]);
  });

  it('le vrai modèle : une aiguille de 1,5 cm devient un talon de plus de 4 cm, à la même hauteur', async () => {
    expect(CHARACTERS.ado_fille2.isSpiked).toBe(true);
    const gltf = await loadHumanGltf('ado_fille2');
    const bodies = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isSkinnedMesh && o.material.name.startsWith('body')) bodies.push(o); });
    expect(bodies.length).toBeGreaterThan(0);
    for (const mesh of bodies) {
      const before = restPositions(mesh);
      const after = variantPositions(mesh, { isSpiked: true, zones: true });
      expect(heelWidth(before)).toBeLessThan(0.02);
      expect(heelWidth(after)).toBeGreaterThan(0.04);
      const lowest = (p) => p.reduce((low, y, i) => (i % 3 === 1 ? Math.min(low, y) : low), 0);
      expect(lowest(after)).toBeCloseTo(lowest(before), 3);
    }
  });
});
