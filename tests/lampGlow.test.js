// 💡 Les lueurs des lampes : un seul dessin, un halo par lampe, ses taches à plat, et un alpha laissé tel quel.
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { aimLampAir, lampAir, lampGlow } from '../src/game/lampGlow.js';
import { porchLamps } from '../src/game/porchLamps.js';

const discAt = (mesh, i) => {
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(i, matrix);
  return { at: new THREE.Vector3().setFromMatrixPosition(matrix), out: new THREE.Vector3(0, 0, 1).transformDirection(matrix), r: matrix.getMaxScaleOnAxis() };
};

describe('les lueurs des lampes', () => {
  afterEach(() => aimLampAir('clear'));

  it('dessine le halo, la tache au sol et celle du mur, à leur place', () => {
    const mesh = lampGlow([{ x: 1, y: 2, z: 3, size: 4, pool: { y: 0.5, r: 3, gain: 0.4 }, wall: { x: 1, z: 2.8, nx: 0, nz: 1, r: 1.5, gain: 0.3 } }]);
    expect(mesh.count).toBe(3);
    expect(discAt(mesh, 0).r).toBeCloseTo(2);
    const pool = discAt(mesh, 1);
    expect(pool.at.y).toBeGreaterThan(0.5);
    expect(pool.out.y).toBeCloseTo(1);
    expect(discAt(mesh, 2).out.z).toBeCloseTo(1);
  });

  it('reste éteinte au départ, suit les effets fins et ne touche pas à l’alpha', () => {
    const { visible, material } = lampGlow([{ x: 0, y: 2, z: 0, size: 3 }]);
    expect(visible).toBe(false);
    expect(material.uniforms.uFine).toBe(gfx.fine);
    expect([material.blendSrcAlpha, material.blendDstAlpha]).toEqual([THREE.ZeroFactor, THREE.OneFactor]);
  });

  it('s’étale dans le brouillard, pas par temps clair', () => {
    aimLampAir('fog');
    expect(lampAir.value).toBe(1);
    aimLampAir('clear');
    expect(lampAir.value).toBe(0);
  });

  it('suit la lanterne d’un bâtiment tourné, et ignore ceux qui n’en ont pas', () => {
    const group = new THREE.Group();
    group.position.set(10, 0, 0);
    group.rotation.y = -Math.PI / 2;
    const world = { heightAt: () => 0, interiors: { vet: { model: { group, porch: { x: 1, y: 2, z: 3, wall: 2.8 } } }, stable: { model: { group } } } };
    const lamps = porchLamps(world);
    expect(lamps).toHaveLength(1);
    expect(lamps[0].wall.nx).toBeCloseTo(-1);
    expect(lamps[0].x).toBeCloseTo(7);
  });
});
