// Relief des robes sombres (src/game/models/darkFur.js) : les reflets du ciel et du soleil sur un poil noir, branchés dans
// la robe de chaque espèce et dans les mèches, sans rien changer aux robes claires.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { catCoatMaterial, makeCatCoatUniforms } from '../src/game/models/catCoat.js';
import { cowMaterial, makeCowUniforms } from '../src/game/models/cowCoat.js';
import { DARK_FUR, DARK_FUR_F, darkGlossF } from '../src/game/models/darkFur.js';
import { coatMaterial as dogCoatMaterial, makeCoatUniforms } from '../src/game/models/dogCoat.js';
import { goatMaterial, makeGoatUniforms } from '../src/game/models/goatCoat.js';
import { coatMaterial as horseCoatMaterial } from '../src/game/models/horseCoat.js';
import { makeRabbitCoatUniforms, rabbitCoatMaterial } from '../src/game/models/rabbitCoat.js';
import { makeSheepUniforms, sheepMaterial } from '../src/game/models/sheepCoat.js';
import { horseBuild } from '../src/sim/horseLook.js';

const src = () => new THREE.MeshStandardMaterial();
const opts = { role: 'body', means: null, contrast: 1, keep: { pink: 0, dark: 0, spheres: [] } };
const look = { coat: 0x151313, mane: 0x151313 };
const MATERIALS = {
  cheval: () => horseCoatMaterial(look, horseBuild(null, look), null, { detail: null, normalMap: null, normalSign: 1, hoofY: 0.05 }),
  chien: () => dogCoatMaterial(src(), makeCoatUniforms(), opts),
  chat: () => catCoatMaterial(src(), makeCatCoatUniforms(), opts),
  lapin: () => rabbitCoatMaterial(src(), makeRabbitCoatUniforms(), opts),
  vache: () => cowMaterial(src(), makeCowUniforms()).mat,
  mouton: () => sheepMaterial(src(), makeSheepUniforms()).mat,
  chèvre: () => goatMaterial(src(), makeGoatUniforms()).mat,
};

/** Le shader de la matière, tel que three.js le lui passe. */
function fragmentOf(material) {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  material.onBeforeCompile(shader, {});
  return shader.fragmentShader;
}
const count = (text, part) => text.split(part).length - 1;

describe('robes sombres : du relief', () => {
  it.each(Object.keys(MATERIALS))('%s : le reflet vient après les lumières, ses fonctions sont déclarées une fois', (name) => {
    const code = fragmentOf(MATERIALS[name]());
    expect(count(code, 'float furDark( vec3 c )')).toBe(1);
    expect(count(code, 'vec3 dkSky = radiance;')).toBe(1);
    expect(code.indexOf('vec3 dkSky = radiance;')).toBeGreaterThan(code.indexOf('#include <lights_fragment_end>'));
  });

  it('une robe claire ne change pas, un brun foncé garde sa couleur', () => {
    expect(DARK_FUR.black).toBeLessThan(DARK_FUR.light);
    expect(DARK_FUR.light).toBeLessThan(0.1); // (un bai, un fauve : au-dessus)
    expect(DARK_FUR_F).toContain('float furNeutral( vec3 c )');
  });

  it('un noir reste noir : il ne renvoie jamais plus du quart de la lumière, et moins encore de loin', () => {
    expect(DARK_FUR.lift + DARK_FUR.sky + DARK_FUR.rim + DARK_FUR.sun).toBeLessThan(0.3);
    expect(DARK_FUR.far).toBeLessThan(0.6);
    expect(DARK_FUR.farFrom).toBeLessThan(DARK_FUR.farTo);
  });

  it('le code tient debout : accolades, parenthèses et conditions fermées, avec ou sans sens du poil et soleil', () => {
    for (const o of [{ dark: 'k' }, { dark: 'k', along: 'T' }, { dark: 'k', along: 'T', hasSun: false }]) {
      const code = darkGlossF(o);
      for (const [open, close] of ['{}', '()']) expect(count(code, open)).toBe(count(code, close));
      expect(count(code, '#if ')).toBe(count(code, '#endif'));
      expect(code.includes('dkSun')).toBe(o.hasSun !== false);
      expect(code).not.toMatch(/undefined|NaN/);
    }
  });
});
