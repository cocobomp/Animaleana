// Contre-jour : le soleil bas traverse les oreilles et ourle le poil, le personnage et ses habits (furLight.js, avatarCloth.js,
// avatarHairCards.js). Un seul interrupteur (gfx.fine), aucun programme de plus, et le soleil déjà éteint par les ombres.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { tintMaterial } from '../src/game/models/avatarTint.js';
import { cowMaterial, makeCowUniforms } from '../src/game/models/cowCoat.js';
import { coatMaterial as dogMaterial, makeCoatUniforms } from '../src/game/models/dogCoat.js';
import { goatMaterial, makeGoatUniforms } from '../src/game/models/goatCoat.js';
import { coatMaterial as horseMaterial } from '../src/game/models/horseCoat.js';
import { makeSheepUniforms, sheepMaterial } from '../src/game/models/sheepCoat.js';
import { createAnimal } from '../src/sim/animal.js';
import { horseBuild } from '../src/sim/horseLook.js';

const compile = (mat) => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
  const sh = { uniforms: {}, vertexShader, fragmentShader };
  mat.onBeforeCompile(sh, {});
  return sh;
};
const horse = () => {
  const { look } = createAnimal({ species: 'horse', breed: 'haflinger', colorIndex: 0, ageDays: 900, seed: 77 });
  return horseMaterial(look, horseBuild(null, look), null, { detail: null, normalMap: null, normalSign: 1, hoofY: 0.05 });
};
const COATS = {
  chien: () => dogMaterial(null, makeCoatUniforms(), {}),
  vache: () => cowMaterial(null, makeCowUniforms()).mat,
  chèvre: () => goatMaterial(null, makeGoatUniforms()).mat,
  mouton: () => sheepMaterial(null, makeSheepUniforms()).mat,
  cheval: horse,
};
const teen = (part) => tintMaterial(new THREE.MeshStandardMaterial(), part, { gain: 1 });

describe('contre-jour', () => {
  it.each(Object.entries(COATS))('%s : l\'oreille laisse passer le soleil, sauf quand l\'appareil peine', (_, make) => {
    const sh = compile(make());
    expect(sh.uniforms.uFine).toBe(gfx.fine);
    expect(sh.fragmentShader.match(/uniform float uFine;/g)).toHaveLength(1);
    const after = sh.fragmentShader.split('#include <lights_fragment_end>')[1];
    expect(after).toMatch(/if \(uFine > 0\.0\) \{[\s\S]*directLight\.color \* \(blBack \* blBack \* uFine\)/);
  });

  it('chien : ourlet du poil, pas sur ses couches de poil', () => {
    const { fragmentShader } = compile(COATS.chien());
    expect(fragmentShader).toContain('blEdge * blEdge * blEdge');
    expect(fragmentShader).toContain('! defined( DOG_SHELL )');
  });

  it('personnage : ourlet de l\'étoffe, de la peau et du crâne ; plus de bande de plastique sur les cheveux', () => {
    const sh = compile(teen('head'));
    expect(sh.uniforms.uFine).toBe(gfx.fine);
    expect(sh.fragmentShader).toContain('if (uFine * clothK > 0.0)');
    expect(sh.fragmentShader).toContain('if (uFine * skinHead > 0.0)');
    expect(sh.fragmentShader).toContain('float f90 = ( material.specularF90 * ( 1.0 - max( 0.92 * skinHairK, 0.6 * clothK ) ) );');
  });

  it('le corps, la tête et les mèches gardent un seul programme', () => {
    expect(new Set(['body', 'head', 'hair'].map((part) => teen(part).customProgramCacheKey())).size).toBe(1);
  });
});
