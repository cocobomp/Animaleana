// ✋ La main qui caresse (src/game/care/strokeHand.js) et la serviette qu'elle tient : jamais vues par le bout ou la tranche.
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { keepFacing } from '../src/game/care/facing.js';
import { fakeDocument } from './fixtures/careCtx.js';

let StrokeHand;
let Towel;

beforeAll(async () => {
  fakeDocument();
  ({ StrokeHand } = await import('../src/game/care/strokeHand.js'));
  ({ Towel } = await import('../src/game/care/towel.js'));
});

function careStage() {
  const camera = new PerspectiveCamera(38, 1, 0.1, 10);
  camera.position.set(0, 1.1, 1.8);
  camera.lookAt(0, 0.3, 0);
  camera.updateMatrixWorld();
  return { scene: new Scene(), camera, game: { profile: {} } };
}

/** Des peaux tournées de tous les côtés que la caméra voit : le dos, les flancs, de trois quarts. */
function seenNormals(toUs) {
  const list = [];
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j <= 6; j++) {
      const [a, b] = [(i / 16) * Math.PI * 2, (j / 6) * (Math.PI / 2)];
      const n = new Vector3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
      if (n.dot(toUs) > -0.05) list.push(n);
    }
  }
  return list;
}

describe('ce qui se tourne vers nous', () => {
  it('un vecteur dans les bornes ne bouge pas ; hors des bornes, il y revient et reste unitaire', () => {
    const us = new Vector3(0, 0, 1);
    expect(keepFacing(new Vector3(0.6, 0, 0.8), us, { min: 0.5, max: 0.9 }).toArray()).toEqual([0.6, 0, 0.8]);
    const arm = keepFacing(new Vector3(0.1, 0, 1).normalize(), us, { max: 0.78 });
    expect(arm.z).toBeCloseTo(0.78, 5);
    expect(arm.length()).toBeCloseTo(1, 5);
    expect(keepFacing(new Vector3(-1, 0, 0), us, { min: 0.6 }).z).toBeCloseTo(0.6, 5);
  });
});

describe('la main qui caresse', () => {
  it('le bras ne pointe jamais droit vers la caméra, sur aucune peau visible', () => {
    const stage = careStage();
    const hand = new StrokeHand(stage, 1);
    const at = new Vector3(0, 0.4, 0);
    const toUs = stage.camera.position.clone().sub(at).normalize();
    for (const n of seenNormals(toUs)) {
      hand.put(at, n, 1, true);
      const seen = stage.camera.position.clone().sub(hand.pos).normalize();
      expect(hand.arm.length()).toBeCloseTo(1, 4);
      expect(hand.arm.dot(seen)).toBeLessThan(0.79);
    }
    hand.dispose();
    expect(stage.scene.children).toHaveLength(0);
  });

  it('la serviette, sur un flanc de profil, se tourne un peu vers nous', () => {
    const stage = careStage();
    const hand = new StrokeHand(stage, 1);
    const towel = new Towel(stage, 0.6);
    hand.put(new Vector3(-0.2, 0.3, 0), new Vector3(-1, 0, 0), 1, true);
    towel.follow(hand, 1 / 30);
    const face = new Vector3(0, 0, 1).applyQuaternion(towel.quat);
    expect(face.dot(stage.camera.position.clone().sub(hand.pos).normalize())).toBeGreaterThan(0.55);
    towel.dispose();
    hand.dispose();
  });
});
