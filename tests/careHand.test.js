// Notre main pendant les soins : la vraie main (hand.glb), celle que dessine le code tant que le fichier manque, la manche.
import fs from 'node:fs';

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it } from 'vitest';

import { MODELS } from '../src/game/assets.js';
import { petHand } from '../src/game/care/petHand.js';
import { HAND_KEY, HELD, realHand } from '../src/game/care/realHand.js';
import { MODEL_CREDITS } from '../src/ui/credits.js';
import { withoutTextures } from './fixtures/realRabbitGltf.js';

const FILE = new URL('../public/models/hand.glb', import.meta.url);
const LOOK = { skin: 0xf0c29a, sleeve: 0x3f7fd0, size: 1, forearm: 0.05 };
const keep = (x) => x;
let gltf;

beforeAll(async () => {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  gltf = await new Promise((resolve, reject) => loader.parse(withoutTextures(fs.readFileSync(FILE)), '', resolve, reject));
});

/** Les sommets de la main posée (repère de la main), sauf le pouce si withThumb est faux. */
function posed(hand, { withThumb = true } = {}) {
  hand.updateMatrixWorld(true);
  let mesh = null;
  hand.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  mesh.skeleton.update();
  const thumbs = mesh.skeleton.bones.map((b) => b.name.startsWith('thumb'));
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const points = [];
  for (let i = 0; i < position.count; i++) {
    let share = 0;
    for (let k = 0; k < 4; k++) if (thumbs[skinIndex.getComponent(i, k)]) share += skinWeight.getComponent(i, k);
    if (withThumb || share < 0.3) points.push(mesh.localToWorld(mesh.getVertexPosition(i, new THREE.Vector3())));
  }
  return points;
}
const box = (points) => new THREE.Box3().setFromPoints(points);

describe('la vraie main', () => {
  it('à plat : les doigts vers +x, le pouce vers +z, une main d’enfant à la taille 1', () => {
    const hand = realHand(keep, LOOK, gltf);
    hand.userData.pose({ curl: 0, thumb: 0 });
    const fingers = box(posed(hand).filter((p) => p.x > -0.046));
    expect(fingers.max.x).toBeGreaterThan(0.08);
    expect(fingers.max.x).toBeLessThan(0.1);
    // (le pouce dépasse d'un côté, et la main reste plate)
    expect(fingers.max.z).toBeGreaterThan(-fingers.min.z);
    expect(fingers.max.y - fingers.min.y).toBeLessThan(0.05);
  });

  it('fermée, un manche passe toujours au même endroit, sans toucher les doigts', () => {
    const hand = realHand(keep, LOOK, gltf);
    for (const curl of [0.6, 0.7, 0.8, 0.87]) {
      hand.userData.pose({ curl, thumb: 1 });
      const near = posed(hand, { withThumb: false }).filter((p) => Math.abs(p.z) < 0.012);
      const free = Math.min(...near.map((p) => Math.hypot(p.x - HELD.x, p.y - HELD.y)));
      expect(free, `poing ${curl}`).toBeGreaterThan(0.008);
      expect(free, `poing ${curl}`).toBeLessThan(0.02);
    }
  });

  it('l’avant-bras tourne au poignet : la manche suit, les doigts ne bougent pas', () => {
    const hand = realHand(keep, LOOK, gltf);
    const sleeve = hand.getObjectByName('sleeve').children.at(-1);
    const end = () => sleeve.localToWorld(new THREE.Vector3(-0.6, 0, 0));
    const tip = () => box(posed(hand)).max.x;
    const before = { tip: tip(), end: end() };
    hand.userData.forearm.rotation.z = 0.6;
    expect(tip()).toBeCloseTo(before.tip, 4);
    expect(end().distanceTo(before.end)).toBeGreaterThan(0.2);
  });

  it('prend la peau de l’avatar : le détail du fichier ne change pas la teinte', () => {
    const skin = 0x8d5a3a;
    const hand = realHand(keep, { ...LOOK, skin }, gltf);
    let mesh = null;
    hand.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
    const { gain } = gltf.scene.userData;
    expect(gain).toBeGreaterThan(0.5);
    expect(mesh.material.color.clone().multiplyScalar(gain).getHex()).toBe(skin);
  });
});

describe('notre main, avec ou sans le fichier', () => {
  it('sans le fichier, la main dessinée se plie et se tourne pareil', () => {
    const hand = petHand(keep, { grip: 0.8, size: 1.3 });
    expect(hand.getObjectByName('sleeve')).toBeTruthy();
    expect(typeof hand.userData.pose).toBe('function');
    expect(hand.userData.forearm.isObject3D).toBe(true);
  });

  it('loin de nous, la manche s’efface et ne fait plus d’ombre', () => {
    const near = petHand(keep, {}).getObjectByName('sleeve').children;
    const far = petHand(keep, { fade: { from: 0.1, to: 0.2 } }).getObjectByName('sleeve').children;
    expect(near.every((m) => m.castShadow && !m.material.transparent)).toBe(true);
    expect(far.every((m) => !m.castShadow && m.material.transparent)).toBe(true);
  });

  it('le fichier est léger et crédité (MIT, Microsoft)', () => {
    expect(MODELS[HAND_KEY]).toBe('hand.glb');
    expect(fs.statSync(FILE).size).toBeLessThan(120 * 1024);
    expect(MODEL_CREDITS.find((c) => c.id === 'humans').file).toContain('hand.glb');
    expect(fs.readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8')).toContain('hand.glb');
    expect(fs.readFileSync(new URL('../public/models/LICENSES/microsoft-rocketbox-humains.txt', import.meta.url), 'utf8')).toContain('hand.glb');
  });
});
