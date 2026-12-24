// La lumière faite aux sommets (src/game/models/vertexLight.js) : sa greffe sur les codes de three.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { lightAtVertices } from '../src/game/models/vertexLight.js';

const SKY_HEIGHT = 256;

/** Le shader de sommets d'une matière éclairée à ses sommets, morceaux de three compris. */
const litVertices = (skyHeight) => {
  const sh = { envMapCubeUVHeight: skyHeight, vertexShader: THREE.ShaderLib.standard.vertexShader };
  lightAtVertices(sh, 'vLit = sun + sky + sheen;');
  return sh.vertexShader;
};
const count = (text, word) => text.split(word).length - 1;

describe('la lumière aux sommets', () => {
  it('trouve sa place dans les codes de three, après la position et ses ombres', () => {
    const code = litVertices(SKY_HEIGHT);
    expect(count(code, 'vLit = sun + sky + sheen;')).toBe(1);
    expect(count(code, 'void lightHere(')).toBe(1);
    expect(code.indexOf('lightHere(sun, sky, sheen)')).toBeGreaterThan(code.indexOf('#include <shadowmap_vertex>'));
    expect(code.indexOf('lightHere(sun, sky, sheen)')).toBeGreaterThan(code.indexOf('#include <fog_vertex>'));
  });

  it('ne déclare pas deux fois ce que three déclare déjà aux sommets', () => {
    const code = litVertices(SKY_HEIGHT);
    const reading = code.slice(code.indexOf('#include <lights_pars_begin>'), code.indexOf('struct Matte'));
    expect(reading).toContain('getShadow(');
    expect(reading).not.toMatch(/varying|struct \w+LightShadow|uniform \w+LightShadow/);
  });

  it('lit le ciel cuit à la taille de sa carte, et s\'en passe quand la scène n\'en a pas', () => {
    expect(litVertices(SKY_HEIGHT)).toContain('#define CUBEUV_MAX_MIP 6.0');
    expect(litVertices(null)).not.toContain('CUBEUV_MAX_MIP');
  });
});
