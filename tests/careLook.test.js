// 🪞 Le cheval a la même apparence et la même place avant, pendant et après un soin (src/sim/careLook.js,
// src/game/careLook.js) : la ferme et le double de la scène de soin lisent un seul état.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { fakeDocument } from './fixtures/careCtx.js';
import { createAnimal } from '../src/sim/animal.js';
import { coatStateOf, appearanceKey, poseOf } from '../src/sim/careLook.js';

let stage;
let careLook;
let AnimalEntity;
beforeAll(async () => {
  fakeDocument();
  stage = await import('../src/game/care/stage.js');
  careLook = await import('../src/game/careLook.js');
  ({ AnimalEntity } = await import('../src/game/AnimalEntity.js'));
});

const horse = (over = {}) => {
  const a = createAnimal({ species: 'horse', breed: 'selle_francais', ageDays: 80, rng: () => 0.5 });
  a.needs.grooming = 20;
  a.muddy = true;
  a.sweat = 0.4;
  a.legMud = 0.7;
  a.legMudWet = 0.3;
  a.gear = { blanket: { item: 'blanket', color: 'navy' } };
  a.accessories = {};
  return Object.assign(a, over);
};

/** Un modèle minimal du cheval réaliste : la robe et ses uniformes (src/game/models/horseCoat.js). */
function fakeModel() {
  const u = { hDirt: { value: 0 }, hSweat: { value: 0 }, hRim: { value: 0.5 }, hLegMud: { value: 0 }, hLegWet: { value: 0 } };
  const root = new THREE.Group();
  return { root, coatMesh: { material: { userData: { horseUniforms: u, rimBase: 0.5 } } }, uniforms: u };
}

const read = (m) => Object.fromEntries(Object.entries(m.uniforms).map(([k, v]) => [k, v.value]));

describe('un seul état de la robe', () => {
  it('sale, en sueur, des chaussettes de boue : tout se lit au même endroit', () => {
    const s = coatStateOf(horse());
    expect(s.dirt).toBeGreaterThan(0.8);
    expect(s.sweat).toBeCloseTo(0.4);
    expect(s.legMud).toBeCloseTo(0.7);
    expect(s.rim).toBeLessThan(1);
    const clean = coatStateOf(horse({ needs: { ...horse().needs, grooming: 95 }, muddy: false }));
    expect(clean.dirt).toBe(0);
    expect(clean.rim).toBeGreaterThan(1);
  });

  it('la pluie mouille la robe comme la sueur', () => {
    expect(coatStateOf(horse({ sweat: 0 }), 0.6).sweat).toBeCloseTo(0.6);
  });
});

describe('la ferme et la scène de soin montrent le même cheval', () => {
  it('le double du soin a exactement la même robe que le cheval de la ferme', () => {
    const a = horse();
    const farm = fakeModel();
    const entity = { data: a, model: farm, rainWet: 0.1 };
    AnimalEntity.prototype.coatCare.call(entity);
    const care = fakeModel();
    const d = stage.buildDouble(a, entity, care);
    expect(read(care)).toEqual(read(farm));
    d.dispose();
  });

  it('le pansage nettoie la robe du double peu à peu, jusqu\'à propre', () => {
    const a = horse();
    const care = fakeModel();
    const d = stage.buildDouble(a, null, care);
    const before = care.uniforms.hDirt.value;
    d.dress.clean(0.5);
    expect(care.uniforms.hDirt.value).toBeCloseTo(before / 2);
    d.dress.clean(1);
    expect(care.uniforms.hDirt.value).toBe(0);
    expect(care.uniforms.hLegMud.value).toBe(0);
    d.dispose();
  });

  it('pendant le soin, le cheval de la ferme ne bouge pas ; après, il est exactement à sa place', () => {
    const root = new THREE.Group();
    root.position.set(4, 0, -7);
    const e = { root, get position() { return root.position; }, heading: 1.2, speed: 0.8, coatCare() {} };
    const a = horse();
    const key = appearanceKey(a);
    const hold = careLook.holdEntity(e);
    expect(e.careHold).toBe(true);
    // (pendant ce temps, quelque chose a voulu le promener)
    root.position.set(9, 0, 2);
    e.heading = -2;
    hold.release();
    expect(poseOf(e)).toEqual({ x: 4, y: 0, z: -7, heading: 1.2 });
    expect(root.rotation.y).toBeCloseTo(1.2);
    expect(e.careHold).toBe(false);
    expect(appearanceKey(a)).toBe(key);
  });

  it('un cheval qu\'on monte n\'est pas retenu (la cavalière le mène)', () => {
    const root = new THREE.Group();
    const e = { root, get position() { return root.position; }, heading: 0, ridden: true };
    careLook.holdEntity(e).release();
    expect(e.careHold).toBeUndefined();
  });

  it('l\'apparence change quand on change quelque chose de visible, pas autrement', () => {
    const a = horse();
    const k1 = appearanceKey(a);
    expect(appearanceKey(a)).toBe(k1);
    a.gear = {};
    expect(appearanceKey(a)).not.toBe(k1);
  });
});
