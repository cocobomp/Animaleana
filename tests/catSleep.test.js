// Le chat endormi (catSleep.js, catLids.js) : on reconnaît un chat, la tête dehors et les yeux clos, sur chaque race.

import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { animateRealCat, buildRealCatModel } from '../src/game/models/catReal.js';
import { resolveLook } from '../src/sim/animal.js';
import { catLookWithBreed } from '../src/sim/catLook.js';
import { loadRealCatGltf } from './fixtures/realCatGltf.js';

const BREEDS = ['europeen', 'persan', 'maine_coon', 'sphynx', 'siamois'];
const BALL = ['pelvis', 'neck1', 'toesL', 'toesR'];
let gltf;
const _v = new THREE.Vector3();
beforeAll(async () => {
  gltf = await loadRealCatGltf('adult');
}, 120000);

const cat = (breed, stage) => buildRealCatModel(catLookWithBreed({ ...resolveLook('cat', breed, 0), seed: 4242 }, breed), stage, gltf);
const local = (md, bone) => md.root.worldToLocal((typeof bone === 'string' ? md.bone(bone) : bone).getWorldPosition(new THREE.Vector3()));

/** Le dessus de la tête (os head), dans le repère du chat. */
function headUp(md) {
  md.root.updateMatrixWorld(true);
  const rest = md.anim.base.rotW[md.anim.base.index.get('head')];
  return new THREE.Vector3(0, 1, 0).applyQuaternion(md.head.getWorldQuaternion(new THREE.Quaternion()).multiply(rest.clone().invert()));
}

/** Sommet le plus haut du tronc (os du dos) et des oreilles, dans le repère du chat. */
function tops(md) {
  const m = md.coatMesh;
  const { skinIndex: si, skinWeight: sw, position } = m.geometry.attributes;
  const names = m.skeleton.bones.map((b) => b.name);
  const out = { trunk: -Infinity, ears: [-Infinity, -Infinity] };
  for (let i = 0; i < position.count; i++) {
    let k = 0;
    for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, k)) k = j;
    const name = names[si.getComponent(i, k)];
    const ear = /^ear/.test(name) ? Number(/R/.test(name)) : -1;
    if (ear < 0 && !/^(spine|chest|pelvis)/.test(name)) continue;
    const y = md.root.worldToLocal(m.getVertexPosition(i, _v).applyMatrix4(m.matrixWorld)).y;
    if (ear < 0) out.trunk = Math.max(out.trunk, y);
    else out.ears[ear] = Math.max(out.ears[ear], y);
  }
  return out;
}

const entity = (md, id) => ({
  model: md, data: { id, personality: 'calme', needs: { hunger: 80, energy: 5 }, weight: 50 }, speed: 0, scale: 1, state: 'idle', sleeping: true,
});

describe('chat endormi', () => {
  it.each(BREEDS)('%s roulé en rond : la tête droite, les deux oreilles plus hautes que le flanc', (breed) => {
    for (const stage of ['adult', 'baby']) {
      const md = cat(breed, stage);
      md.staticPose('curl');
      expect(headUp(md).y, `${stage} : tête droite`).toBeGreaterThan(0.8);
      const { trunk, ears } = tops(md);
      for (const ear of ears) expect(ear, `${stage} : oreille au-dessus du flanc`).toBeGreaterThan(trunk);
      md.dispose();
    }
  });

  it.each(BREEDS)('%s en miche : la tête descend vers les pattes, sans toucher le sol ni se renverser', (breed) => {
    const md = cat(breed, 'adult');
    const settle = (sleeping) => {
      for (let f = 0; f < 150; f++) md.anim.update(1 / 30, { v: 0, moving: false, posture: 'lie', sleeping });
      md.root.updateMatrixWorld(true);
      return local(md, 'head').y;
    };
    const awake = settle(false);
    const asleep = settle(true);
    expect(asleep).toBeLessThan(awake - 0.01);
    expect(asleep).toBeGreaterThan(0.03);
    expect(headUp(md).y).toBeGreaterThan(0.75);
    expect(settle(false)).toBeCloseTo(awake, 2);
    md.dispose();
  });

  it.each(BREEDS)('%s roulé en rond : la tache d\'ombre est sous la boule, et revient sous le ventre au réveil', (breed) => {
    const md = cat(breed, 'adult');
    const settle = (posture, sleeping) => {
      for (let f = 0; f < 150; f++) md.anim.update(1 / 30, { v: 0, moving: false, posture, sleeping });
      md.root.updateMatrixWorld(true);
    };
    const { contact } = md;
    const standing = contact.scale.clone();
    settle('curl', true);
    const middle = BALL.reduce((sum, name) => sum.add(local(md, name)), new THREE.Vector3()).divideScalar(BALL.length);
    expect(Math.hypot(contact.position.x - middle.x, contact.position.z - middle.z)).toBeLessThan(0.02);
    expect(contact.scale.x).toBeCloseTo(contact.scale.z, 3);
    settle('stand', false);
    expect(Math.hypot(contact.position.x, contact.position.z)).toBeLessThan(0.002);
    expect(contact.scale.distanceTo(standing)).toBeLessThan(0.002);
    md.dispose();
  });

  it('les yeux clos : la ligne de la paupière se dessine et le globe ne traverse plus ; ouverts, tout revient', () => {
    const md = cat('persan', 'adult');
    const step = (sleeping) => {
      for (let f = 0; f < 30; f++) md.anim.update(1 / 30, { v: 0, moving: false, posture: 'lie', sleeping });
    };
    step(true);
    expect(md.uniforms.cShut.value).toBe(1);
    expect(md.eyeMesh.visible).toBe(false);
    step(false);
    expect(md.uniforms.cShut.value).toBeLessThan(1);
    expect(md.eyeMesh.visible).toBe(true);
    md.dispose();
  });

  it('la pose est choisie en s\'endormant et tenue jusqu\'au réveil', () => {
    const md = cat('europeen', 'adult');
    const e = entity(md, 'minou');
    const draw = vi.spyOn(Math, 'random');
    for (const [chance, posture] of [[0.9, 'lie'], [0.01, 'curl']]) {
      draw.mockReturnValue(chance);
      e.sleeping = true;
      animateRealCat(e, 1 / 30);
      draw.mockReturnValue(1 - chance);
      for (let f = 0; f < 20; f++) animateRealCat(e, 1 / 30);
      expect(e.catSt.posture).toBe(posture);
      e.sleeping = false;
      animateRealCat(e, 1 / 30);
    }
    draw.mockRestore();
    md.dispose();
  });
});
