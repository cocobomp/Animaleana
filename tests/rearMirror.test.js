// Le rétroviseur (src/game/road/rearMirror.js) : redessiné seulement tant qu'on le voit, avec les programmes de l'écran.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { gfx } from '../src/game/gfx.js';
import { RearMirror } from '../src/game/road/rearMirror.js';

const LONG = 0.1; // (s : plus que le temps entre deux images du miroir)

function fakeRenderer() {
  return {
    drawn: [], target: null, shadowMap: { autoUpdate: true },
    getRenderTarget() { return this.target; },
    setRenderTarget(target) { this.target = target; },
    render() { this.drawn.push({ target: this.target, withShadows: this.shadowMap.autoUpdate }); },
  };
}

describe('rétroviseur', () => {
  let renderer;
  let glass;
  let mirror;
  beforeEach(() => {
    gfx.msaa = true;
    renderer = fakeRenderer();
    glass = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.05), new THREE.MeshBasicMaterial());
    new THREE.Group().add(glass);
    mirror = new RearMirror(renderer, glass);
  });
  afterEach(() => { gfx.msaa = false; });
  const show = () => glass.onBeforeRender();

  it('ne redessine rien tant que la glace est hors champ', () => {
    for (let i = 0; i < 10; i++) mirror.update(LONG, new THREE.Scene());
    expect(renderer.drawn).toHaveLength(0);
  });

  it('redessine quand on vient de la voir, quinze fois par seconde au plus', () => {
    show();
    mirror.update(LONG, new THREE.Scene());
    expect(renderer.drawn).toHaveLength(1);
    show();
    mirror.update(0.01, new THREE.Scene());
    expect(renderer.drawn).toHaveLength(1);
    mirror.update(LONG, new THREE.Scene());
    expect(renderer.drawn).toHaveLength(2);
    mirror.update(LONG, new THREE.Scene());
    expect(renderer.drawn).toHaveLength(2); // (sortie du champ)
  });

  it('se dessine comme l\'écran (aucun programme de plus), sans refaire les ombres, puis remet tout en place', () => {
    show();
    mirror.update(LONG, new THREE.Scene());
    const [{ target, withShadows }] = renderer.drawn;
    expect(target.isXRRenderTarget).toBe(true);
    expect(target.samples).toBe(4);
    expect(target.texture.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(target.texture.internalFormat).toBe('RGBA8');
    expect(withShadows).toBe(false);
    expect(renderer.target).toBe(null);
    expect(renderer.shadowMap.autoUpdate).toBe(true);
    expect(glass.visible).toBe(true);
    expect(glass.material.toneMapped).toBe(false);
  });

  it('suit l\'écran : pas d\'anticrénelage dans le miroir quand le téléphone n\'en a pas', () => {
    gfx.msaa = false;
    expect(new RearMirror(renderer, glass).target.samples).toBe(0);
  });

  it('rend sa glace peinte en partant', () => {
    const { painted } = mirror;
    show();
    mirror.update(LONG, new THREE.Scene());
    mirror.dispose();
    expect(glass.material).toBe(painted);
  });
});
