// La roche rouge d'Australie est de la vraie pierre (boulders.js), avec ses propres réglages.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { stoneMaterial } from '../src/game/models/boulders.js';
import { addPlaceDecor } from '../src/game/models/placeDecor.js';
import { PLACES } from '../src/sim/places.js';
import { fakeDocument } from './fixtures/careCtx.js';

const MOSS = new THREE.Color(0x222222);
const FAR_ROCK = 150; // (m : le grand rocher est au-delà)

/** Les codes et les uniformes d'une matière après ses greffes, sur ceux de three. */
const compiled = (material) => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(sh);
  return sh;
};

/** Les matières du décor d'Australie dont un sommet au moins est au-delà de far mètres. */
function farMaterials(far) {
  const world = { place: PLACES.australie, heightAt: () => 0, colliders: [], clearZones: [], decorTrees: [], interactables: [] };
  const group = new THREE.Group();
  addPlaceDecor(world, group);
  group.updateMatrixWorld(true);
  const found = new Set();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const { x, z } = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
    if (Math.hypot(x, z) > far) found.add(o.material);
  });
  return [...found];
}

beforeAll(() => {
  gfx.quality = 'low';
  fakeDocument();
});

describe('la pierre des rochers', () => {
  it('un rocher des champs garde ses fentes et son pied sombre ; un autre choisit les siens, avec le même programme', () => {
    const boulder = stoneMaterial({ color: 0x888888, moss: MOSS });
    const other = stoneMaterial({ color: 0xa9553a, moss: MOSS, cracks: 0.35, foot: [2, 13] });
    expect(compiled(boulder).uniforms.uCracks.value).toBe(1);
    expect(compiled(other).uniforms.uCracks.value).toBe(0.35);
    expect(compiled(other).uniforms.uFoot.value.toArray()).toEqual([2, 13]);
    expect(other.customProgramCacheKey()).toBe(boulder.customProgramCacheKey());
  });

  it("le grand rocher d'Australie en est, au dessin large, et s'éclaircit en montant", () => {
    const rocks = farMaterials(FAR_ROCK).map(compiled).filter(({ uniforms }) => uniforms.uGrain);
    expect(rocks).toHaveLength(1);
    const { uGrain, uFoot } = rocks[0].uniforms;
    expect(uGrain.value).toBeLessThan(0.5);
    expect(uFoot.value.y - uFoot.value.x).toBeGreaterThan(5);
  });
});
