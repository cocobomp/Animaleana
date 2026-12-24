// 🌥️ L'ombre du décor sur le sol du téléphone : cuite une fois, douce loin des murs, bleutée comme l'ombre d'un beau jour.
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { StillShadows } from '../src/game/farmShadows.js';
import { GroundShade } from '../src/game/groundShade.js';

/** Un moteur de rendu qui note ce qu'on lui fait dessiner, et où. */
function fakeRenderer() {
  let target = 'écran';
  const drawn = [];
  return {
    drawn,
    shadowMap: { render() {} },
    getRenderTarget: () => target,
    setRenderTarget: (t) => { target = t; },
    render: (scene, camera) => { drawn.push({ scene, camera, target }); },
  };
}

function sunAt(x, y, z) {
  const sun = new THREE.DirectionalLight();
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 18, bottom: -18, near: 1, far: 220 });
  sun.target.position.set(4, 2.3, 0);
  sun.position.copy(sun.target.position).addScaledVector(new THREE.Vector3(x, y, z).normalize(), 100);
  return sun;
}

describe('la cuisson de l\'ombre du sol', () => {
  let renderer;
  let shade;
  beforeEach(() => {
    renderer = fakeRenderer();
    shade = new GroundShade(renderer, { coarse: new THREE.Texture(), depth: new THREE.DepthTexture(4, 4) });
  });

  it('dessine le terrain une fois, vu du soleil, puis rend l\'écran', () => {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(10, 10));
    const sun = sunAt(1, 1, 0);
    shade.cook(ground, sun, { group: null, key: 'a' });
    expect(renderer.drawn).toHaveLength(1);
    expect(renderer.drawn[0].camera).toBe(sun.shadow.camera);
    expect(renderer.drawn[0].scene.children[0].geometry).toBe(ground.geometry);
    expect(renderer.drawn[0].target).toBe(shade.target);
    expect(renderer.getRenderTarget()).toBe('écran');
  });

  it('un mètre au sol vaut autant dans les deux sens, même quand la carte se resserre', () => {
    shade.cook(new THREE.Mesh(new THREE.PlaneGeometry(10, 10)), sunAt(1, 0.2, 0), { group: null, key: 'a' });
    const { uMetre } = shade.material.uniforms;
    expect(uMetre.value.x).toBeCloseTo(1 / 60);
    expect(uMetre.value.y).toBeCloseTo(1 / 36);
  });

  it('sans terrain (un lieu qui se charge), rien', () => {
    shade.cook(undefined, sunAt(1, 1, 0), { group: null, key: 'a' });
    expect(renderer.drawn).toHaveLength(0);
  });

  it('toutes les matières éclairées la trouvent, et la même', () => {
    const { standard, lambert } = THREE.ShaderLib;
    expect(standard.uniforms.groundShade.value[0]).toBe(shade.target.texture);
    expect(THREE.UniformsUtils.clone(lambert.uniforms).groundShade.value[0]).toBe(shade.target.texture);
  });
});

describe('la ferme et l\'ombre du sol', () => {
  it('le sol n\'est recuit que si la carte vient d\'être dessinée : sur la route, le soleil n\'a pas d\'ombre', () => {
    const renderer = fakeRenderer();
    let hasShadow = false;
    renderer.shadowMap.render = function render() {
      if (hasShadow) this.needsUpdate = false;
    };
    const { ground } = new StillShadows(renderer, { group: new THREE.Group(), colliders: [], sun: sunAt(1, 1, 0) });
    const cook = vi.spyOn(ground, 'cook').mockImplementation(() => {});
    const frame = () => renderer.shadowMap.render([], new THREE.Scene(), null);
    renderer.shadowMap.needsUpdate = true;
    frame();
    frame();
    expect(cook).not.toHaveBeenCalled();
    hasShadow = true;
    frame();
    frame();
    expect(cook).toHaveBeenCalledTimes(1);
  });
});

describe('l\'ombre dans les matières', () => {
  it('au ras du sol, l\'image cuite ; plus haut et sur les murs, la carte ; et le sol y bleuit', () => {
    const world = { group: new THREE.Group(), colliders: [], sun: new THREE.DirectionalLight() };
    new StillShadows(fakeRenderer(), world);
    const read = THREE.ShaderChunk.shadowmap_pars_fragment;
    expect(read).toContain('textureLod( groundShade[ 0 ]');
    expect(read.indexOf('gsMap > 0.0')).toBeLessThan(read.indexOf('HS_TAP( -1.0'));
    const lights = THREE.ShaderChunk.lights_fragment_begin;
    expect(lights).toContain('skyShade');
    const [, r, , b] = lights.match(/shadeTint = mix\( vec3\( 1\.0 \), vec3\( ([\d.]+), ([\d.]+), ([\d.]+)/).map(Number);
    expect(b).toBeGreaterThan(r);
  });
});
