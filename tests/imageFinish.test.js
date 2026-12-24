// La finition de l'image (src/game/imageFinish.js) : la marque de ce qui éclaire ne sort jamais du dessin de la ferme. La
// toile du jeu est transparente : une marque oubliée laisserait voir la page à travers les lampes.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { ImageFinish } from '../src/game/imageFinish.js';

const farm = new THREE.Scene();
const sun = new THREE.DirectionalLight();
const mark = () => THREE.ShaderLib.standard.uniforms.uLightMark.value[0];

/** Un renderer qui note, à chaque dessin, si c'est la ferme et ce que vaut la marque. */
function noting({ isBroken = false } = {}) {
  const seen = [];
  const render = (scene) => {
    seen.push([scene === farm, mark()]);
    if (isBroken) throw new Error('contexte perdu');
  };
  const getDrawingBufferSize = (size) => size.set(1280, 720);
  return { seen, render, getDrawingBufferSize, setRenderTarget() {}, shadowMap: { autoUpdate: true } };
}

const draw = (renderer, moment) => new ImageFinish(renderer).render(farm, new THREE.PerspectiveCamera(), moment);

describe('la marque de ce qui éclaire', () => {
  it('n\'est posée que pendant le dessin de la ferme, pas pendant les passes qui suivent', () => {
    const renderer = noting();
    draw(renderer, { sun });
    const [first, ...passes] = renderer.seen;
    expect(first).toEqual([true, 1]);
    expect(passes.length).toBeGreaterThan(3);
    for (const pass of passes) expect(pass).toEqual([false, 0]);
    expect(mark()).toBe(0);
  });

  it('n\'est pas posée hors de la ferme (la route, sans son soleil)', () => {
    const renderer = noting();
    draw(renderer, {});
    expect(renderer.seen[0]).toEqual([true, 0]);
  });

  it('s\'en va, et l\'écran revient, quand le dessin échoue', () => {
    const renderer = noting({ isBroken: true });
    expect(() => draw(renderer, { sun })).toThrow('contexte perdu');
    expect(mark()).toBe(0);
    expect(renderer.shadowMap.autoUpdate).toBe(true);
  });

  it('n\'est écrite qu\'une fois dans les shaders, même pour deux parties', () => {
    draw(noting(), {});
    draw(noting(), {});
    expect(THREE.ShaderChunk.opaque_fragment.split('uLightMark').length).toBe(2);
    expect(THREE.ShaderChunk.lights_physical_pars_fragment.split('uniform float uLightMark').length).toBe(2);
  });
});
