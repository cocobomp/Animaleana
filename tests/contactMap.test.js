// 👣 Ce qui est posé au sol, vu d'en haut : redessiné seulement quand il le faut, sans rien laisser changé derrière lui.
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';

import { ContactMap } from '../src/game/contactMap.js';

const CLEAR = 0x336699;

/** Un moteur de rendu qui note chaque dessin : ce qu'il montre, où, et sur quel fond. */
function fakeRenderer() {
  const state = { target: null, color: new THREE.Color(CLEAR), alpha: 1 };
  const passes = [];
  return {
    passes,
    state,
    autoClear: true,
    getRenderTarget: () => state.target,
    setRenderTarget: (t) => { state.target = t; },
    getClearColor: (c) => c.copy(state.color),
    getClearAlpha: () => state.alpha,
    setClearColor: (c, a) => { state.color.set(c); state.alpha = a; },
    render(scene, camera) {
      const seen = [];
      scene.traverse((o) => { if (o.isMesh && o.layers.test(camera.layers)) seen.push(o.name); });
      passes.push({ seen, target: state.target, background: state.color.getHex() });
    },
  };
}

const thing = (name, { castShadow = true, ...material } = {}) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial(material));
  return Object.assign(mesh, { name, castShadow });
};

describe('le pied des choses', () => {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(10, 10));
  const at = (x) => new THREE.Vector3(x, 0, 0);
  let renderer;
  let map;
  let decor;
  beforeEach(() => {
    renderer = fakeRenderer();
    map = new ContactMap(renderer);
    decor = new THREE.Group().add(
      thing('mur'),
      thing('feuillage', { alphaTest: 0.5 }),
      thing('vitre', { transparent: true }),
      thing('allée', { castShadow: false }),
    );
  });

  it('dessine ce qui se dresse, sans les feuillages, les vitres ni le sol', () => {
    map.follow(decor, ground, at(0), 'ferme');
    expect(renderer.passes).toHaveLength(3);
    expect(renderer.passes[1].seen).toEqual(['mur']);
    expect(renderer.passes[2].target).toBe(map.target);
    // (un fond de couleur compterait pour des faces : tout le pré serait sombre)
    expect(renderer.passes.every((p) => p.background === 0)).toBe(true);
  });

  it('rend le moteur et le décor comme il les a trouvés', () => {
    map.follow(decor, ground, at(0), 'ferme');
    expect(renderer.state.color.getHex()).toBe(CLEAR);
    expect(renderer.state.alpha).toBe(1);
    expect(renderer.state.target).toBeNull();
    expect(renderer.autoClear).toBe(true);
    expect(decor.children.map((o) => o.layers.mask)).toEqual([1, 1, 1, 1]);
  });

  it('ne se refait que si l\'on s\'éloigne ou si le décor change', () => {
    const count = () => renderer.passes.length;
    map.follow(decor, ground, at(0), 'ferme');
    map.follow(decor, ground, at(8), 'ferme');
    expect(count()).toBe(3);
    map.follow(decor, ground, at(14), 'ferme');
    expect(count()).toBe(6);
    expect(map.place.x).toBe(14);
    map.follow(decor, ground, at(14), 'ville');
    expect(count()).toBe(9);
    decor.add(thing('botte de foin'));
    map.follow(decor, ground, at(14), 'ville');
    expect(count()).toBe(12);
  });

  it('attend que le terrain soit là', () => {
    map.follow(decor, undefined, at(0), 'ferme');
    expect(renderer.passes).toHaveLength(0);
  });
});
