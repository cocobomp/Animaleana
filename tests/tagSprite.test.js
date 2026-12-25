// L'étiquette au-dessus d'une tête (src/game/tagSprite.js) : lue de près, effacée de loin.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { tagOpacity, tagSprite, tagZoom } from '../src/game/tagSprite.js';

/** Hauteur d'une étiquette de nom (m, src/game/Clients.js). */
const NAME_HIGH = 0.45;

beforeAll(() => {
  globalThis.window ??= {};
  window.innerHeight = 844;
});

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
    const { depthFunc, depthWrite } = tagSprite(null).material;
    expect(depthFunc).toBe(THREE.AlwaysDepth);
    // (et la brume de l'ordinateur, posée sur l'image finie, ne la voile pas comme le fond)
    expect(depthWrite).toBe(true);
    for (const distance of [3, 8, 20]) expect(opacityAt(distance)).toBe(1);
  });

  it('s\'efface peu à peu en s\'éloignant : de loin, plus de tache sur un tronc', () => {
    expect(opacityAt(24)).toBeGreaterThan(0.2);
    expect(opacityAt(24)).toBeLessThan(0.8);
    for (const distance of [28, 60]) expect(opacityAt(distance)).toBe(0);
  });

  it('s\'efface en douceur quand on passe au travers', () => {
    expect(tagOpacity(1)).toBe(0);
    expect(tagOpacity(1.7)).toBeGreaterThan(0.2);
    expect(tagOpacity(1.7)).toBeLessThan(0.8);
    expect(tagOpacity(2.3)).toBe(1);
  });

  it.each([['debout', 844], ['couché', 390], ['ordinateur', 720]])('ne grandit plus à l\'écran quand on s\'approche, et se lit : %s', (_, height) => {
    const screen = { fov: 60, height };
    const pixels = (distance) => (NAME_HIGH * tagZoom(distance, screen) * height) / (2 * distance * Math.tan(Math.PI / 6));
    for (const distance of [4, 3, 1.5]) expect(pixels(distance)).toBeCloseTo(33, 0);
    expect(tagZoom(14, screen)).toBe(1);
  });

  it('réduite, elle reste posée au-dessus de la tête, sans rapetisser d\'un dessin à l\'autre', () => {
    const visitor = new THREE.Group();
    const tag = tagSprite(null);
    visitor.position.set(0, 1, 4);
    tag.position.y = 2;
    tag.scale.set(1.8, 0.45, 1);
    visitor.add(tag);
    visitor.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(60);
    camera.position.set(0, 3, 0);
    const zoom = tagZoom(4, { fov: 60, height: 844 });
    const [at, size] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let drawn = 0; drawn < 3; drawn++) {
      tag.onBeforeRender(null, null, camera);
      tag.matrixWorld.decompose(at, new THREE.Quaternion(), size);
      expect(size.x).toBeCloseTo(1.8 * zoom, 5);
      expect(at.y - size.y / 2).toBeCloseTo(3 - 0.45 / 2, 5);
    }
  });
});
