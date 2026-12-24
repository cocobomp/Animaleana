// La robe d'une bête se dessine après ce qui peut la cacher (src/game/coatOrder.js) et sans l'ombre cuite du sol.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { COAT_ORDER, drawCoatLate } from '../src/game/coatOrder.js';
import { OFF_GROUND, readGroundShade } from '../src/game/groundShade.js';
import { addFarCoat } from '../src/game/models/farCoat.js';

const skin = (material) => new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial(material));

describe('la robe des bêtes', () => {
  it('se dessine après le reste, avant le sol ; ni les crins découpés, ni les accessoires', () => {
    const root = new THREE.Group();
    const coat = skin({});
    const mane = skin({ alphaTest: 0.4 });
    const lashes = skin({ transparent: true });
    const saddle = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial());
    root.add(coat, mane, lashes, saddle);
    drawCoatLate(root);
    expect(coat.renderOrder).toBe(COAT_ORDER);
    for (const other of [mane, lashes, saddle]) expect(other.renderOrder).toBe(0);
    expect(COAT_ORDER).toBeGreaterThan(0);
    expect(COAT_ORDER).toBeLessThan(1);
  });

  it('ne calcule pas l\'ombre cuite du sol : son shader le dit en tête', () => {
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    addFarCoat(sh, { species: 'horse' });
    expect(sh.fragmentShader.startsWith(OFF_GROUND)).toBe(true);
    expect(readGroundShade('')).toContain(`! defined( ${OFF_GROUND.trim().split(' ')[1]} )`);
  });
});
