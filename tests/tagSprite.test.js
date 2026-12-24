// L'étiquette au-dessus d'une tête (src/game/tagSprite.js) : lue de près, effacée de loin.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { tagSprite } from '../src/game/tagSprite.js';

const opacityAt = (distance) => {
  const sprite = tagSprite(null);
  const camera = new THREE.PerspectiveCamera();
  sprite.position.set(3, 2, distance);
  camera.position.set(3, 2, 0);
  sprite.updateMatrixWorld();
  sprite.onBeforeRender(null, null, camera);
  return sprite.material.opacity;
};

describe('l\'étiquette au-dessus d\'une tête', () => {
  it('se lit de près, même derrière un arbre', () => {
    expect(tagSprite(null).material.depthTest).toBe(false);
    for (const distance of [1, 8, 20]) expect(opacityAt(distance)).toBe(1);
  });

  it('s\'efface peu à peu en s\'éloignant : de loin, plus de tache sur un tronc', () => {
    expect(opacityAt(24)).toBeGreaterThan(0.2);
    expect(opacityAt(24)).toBeLessThan(0.8);
    for (const distance of [28, 60]) expect(opacityAt(distance)).toBe(0);
  });
});
