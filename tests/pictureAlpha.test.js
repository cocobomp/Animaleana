// Les photos des animaux (vignettes, fiches) sont prises sur un fond transparent. Le poil aux bords adoucis des
// ordinateurs n'écrit pas son alpha (keepFrameAlpha) : le chien, le chat, le lapin et le mouton y étaient invisibles.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { keepFrameAlpha, writeAlpha } from '../src/game/gfx.js';
import { Thumbs } from '../src/game/thumbs.js';

const softFur = () => keepFrameAlpha(new THREE.MeshStandardMaterial({ alphaToCoverage: true }));
const isVisibleOnPage = (m) => m.blending === THREE.NormalBlending && !m.alphaToCoverage;
const isSoft = (m) => m.blending === THREE.CustomBlending && m.blendSrcAlpha === THREE.ZeroFactor && m.alphaToCoverage;

const furryAnimal = () => {
  const root = new THREE.Group();
  const [fur, hair, eye] = [softFur(), softFur(), new THREE.MeshStandardMaterial()];
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), [fur, hair]), new THREE.Mesh(new THREE.BoxGeometry(), eye));
  return { root, fur, hair, eye };
};

describe('photo d\'un animal sur fond transparent', () => {
  it('le poil aux bords adoucis écrit son alpha le temps de la photo, puis redevient comme avant', () => {
    const { root, fur, hair, eye } = furryAnimal();
    const eyeVersion = eye.version;
    const restore = writeAlpha(root);
    expect([fur, hair].every(isVisibleOnPage)).toBe(true);
    restore();
    expect([fur, hair].every(isSoft)).toBe(true);
    expect(eye.version).toBe(eyeVersion); // (les autres matières ne sont pas touchées)
  });

  it('le studio des vignettes le fait avant de préparer les shaders et de prendre la photo', async () => {
    const { root, fur } = furryAnimal();
    const seen = {};
    const renderer = {
      autoClear: true, getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 1,
      setClearColor() {}, setRenderTarget() {}, clear() {}, readRenderTargetPixels() {},
      render(scene) { if (scene.children.includes(root)) seen.photo = isVisibleOnPage(fur); },
    };
    const studio = {
      renderer, enabled: true, scene: new THREE.Scene(), quadScene: new THREE.Scene(), pacer: { done() {} },
      frame() {}, targets() {}, slot: async () => {}, cleanup() {}, encode: async () => null,
      prepareGPU: async () => { seen.shaders = isVisibleOnPage(fur); return 0; },
    };
    await Thumbs.prototype.shoot.call(studio, { object: root, restore: true }, 32, 24);
    expect(seen).toEqual({ shaders: true, photo: true });
    expect(isSoft(fur)).toBe(true);
  });
});
