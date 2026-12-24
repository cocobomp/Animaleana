// Laine et poil des moutons en mèches (src/game/models/sheepCards.js, sheepFleeceCards.js), dans les gros plans des soins :
// place et longueur de la laine de chaque race, budget, toison qui suit la tonte, repli des appareils trop lents.
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { CARD_KIND } from '../src/game/models/furSow.js';
import { sheepCardPlan, sheepHairAt } from '../src/game/models/sheepCards.js';
import { fleeceShape } from '../src/game/models/sheepFleeceCards.js';
import { buildRealSheepModel, realSheepBase } from '../src/game/models/sheepReal.js';
import { resolveLook } from '../src/sim/animal.js';
import { sheepBuild } from '../src/sim/sheepLook.js';
import { SPECIES } from '../src/sim/species.js';
import { loadRealSheepGltf } from './fixtures/realSheepGltf.js';

vi.setConfig({ testTimeout: 180000 });

const BREEDS = SPECIES.sheep.breeds.map((b) => b.id);
const PHONE = { quality: 'low', msaa: true };
const before = { quality: gfx.quality, msaa: gfx.msaa };
/** Rend la main entre deux modèles : vitest perd le fil d'un test qui la garde plus d'une minute (machine chargée). */
const breathe = () => new Promise((done) => setImmediate(done));
afterEach(() => Object.assign(gfx, before));

/** Repères d'un mouton adulte de taille 1 (m). */
const LAND = { bellyY: 0.29, topY: 0.715, hipZ: -0.35, shZ: 0.24, noseZ: 0.51, kneeY: 0.19, hockY: 0.25, footY: 0.086, midZ: -0.05, eyeX: 0.051, eyeY: 0.75, eyeZ: 0.384, eyeR: 0.015 };
const plan = (breed, stage = 'adult') => sheepCardPlan(sheepBuild({ breed }, { stage }));
/** Longueur de la mèche (m) en un point de la peau, 0 : pas de poil. */
function hairAt(breed, position, region = {}) {
  const at = sheepHairAt(plan(breed), { ...LAND, isBlackKneed: breed === 'nez_noir' });
  const woolMove = [0, 0, 0, 0];
  const hair = at({ position, normal: [1, 0, 0], sheepMask: [0, 0, 0, 0], sheepEar: [0], woolMove, ...region });
  return hair ? { ...hair, waves: woolMove[3] } : null;
}
const HEAD = { sheepMask: [0, 1, 0, 0] };
const LEG = { sheepMask: [0, 0, 1, 0] };
const FLANK = [0.17, 0.5, 0];

describe('laine de chaque race', () => {
  it('longues mèches chez l\'islandais, puis nez noir et ouessant ; laine courte et dressée des autres', () => {
    const length = (breed) => hairAt(breed, FLANK).len;
    expect(length('islandais_mouton')).toBeGreaterThan(0.12);
    expect(length('nez_noir')).toBeGreaterThan(0.07);
    expect(length('ouessant')).toBeGreaterThan(0.06);
    for (const breed of ['merinos', 'merinos_australien', 'suffolk', 'cheviot']) {
      expect(length(breed), breed).toBeLessThan(0.045);
      expect(plan(breed).lift, breed).toBeGreaterThan(plan('islandais_mouton').lift);
    }
    // (l'agneau a une laine courte)
    for (const breed of BREEDS) expect(plan(breed, 'baby').body, breed).toBeLessThan(0.03);
  });

  it('elle tombe de part et d\'autre du dos, en boucles', () => {
    const left = hairAt('islandais_mouton', [0.05, 0.7, 0]);
    const right = hairAt('islandais_mouton', [-0.05, 0.7, 0]);
    expect(left.waves).toBeGreaterThan(2);
    expect(hairAt('merinos', FLANK).waves).toBeGreaterThan(1.5);
    expect(right.waves).toBeGreaterThan(2);
    const at = sheepHairAt(plan('islandais_mouton'), LAND);
    for (const side of [1, -1]) {
      const { dir } = at({ position: [side * 0.05, 0.7, 0], normal: [0, 1, 0], sheepMask: [1, 0, 0, 0], sheepEar: [0], woolMove: [0, 0, 0, 0] });
      expect(Math.sign(dir.x)).toBe(side);
      expect(dir.y).toBeLessThan(0);
    }
  });

  it('nez noir : laine du front et des joues, museau, tour des yeux, genoux et pieds presque ras ; face rase du suffolk', () => {
    const forehead = [0.01, 0.8, 0.39];
    const cheek = [0.06, 0.69, 0.36];
    const muzzle = [0.03, 0.7, 0.46];
    expect(hairAt('nez_noir', forehead, HEAD).len).toBeGreaterThan(0.04);
    expect(hairAt('nez_noir', cheek, HEAD).len).toBeGreaterThan(0.04);
    expect(hairAt('nez_noir', muzzle, HEAD)).toMatchObject({ kind: CARD_KIND.short, waves: 0 });
    for (const place of [forehead, cheek, muzzle]) expect(hairAt('suffolk', place, HEAD).len).toBeLessThan(0.02);
    expect(hairAt('merinos', forehead, HEAD).len).toBeGreaterThan(0.025);
    // (la laine de l'encolure commence derrière les oreilles, dans toutes les races)
    for (const breed of BREEDS) expect(hairAt(breed, [0.02, 0.76, 0.28], HEAD).len, breed).toBeGreaterThan(0.03);
    const shin = [0.08, 0.14, 0.1];
    expect(hairAt('nez_noir', shin, LEG).len).toBeGreaterThan(2 * hairAt('nez_noir', [0.08, 0.19, 0.1], LEG).len);
    expect(hairAt('suffolk', shin, LEG).len).toBeLessThan(0.02);
  });

  it('pas de poil sur les yeux, le bout du nez et les onglons', () => {
    for (const breed of BREEDS) {
      expect(hairAt(breed, [LAND.eyeX, LAND.eyeY, LAND.eyeZ], HEAD), breed).toBeNull();
      expect(hairAt(breed, [0.01, 0.68, 0.505], HEAD), breed).toBeNull();
      expect(hairAt(breed, [0.08, 0.02, 0.1], { sheepMask: [0, 0, 1, 1] }), breed).toBeNull();
    }
  });
});

describe('mouton vu de près', () => {
  let gltf;
  beforeAll(async () => {
    gltf = await loadRealSheepGltf();
  }, 180000);
  const sheep = (breed, look = {}) => buildRealSheepModel({ ...resolveLook('sheep', breed, 0), seed: 4242, sex: 'f', ...look }, breed, gltf);
  const lockOf = (model) => model.root.getObjectByName('sheep_locks');

  it('téléphone : toutes les races et leurs agneaux en mèches, dans le budget', async () => {
    Object.assign(gfx, PHONE);
    for (const breed of BREEDS) for (const lamb of [false, true]) {
      const model = sheep(breed, { lamb });
      model.setFurCloseUp(true);
      const { count, geo } = model.cards.shape;
      const bytes = [geo.index, ...Object.values(geo.attributes)].reduce((sum, a) => sum + a.array.byteLength, 0);
      expect(count, breed).toBeGreaterThan(9000);
      expect(count, breed).toBeLessThan(14000);
      expect(geo.index.count / 3, breed).toBeLessThan(60000);
      expect(bytes / 1048576, breed).toBeLessThan(6);
      expect(model.shells.count, breed).toBe(0);
      expect(model.cards.mesh.skeleton).toBe(model.skeleton);
      model.dispose();
      await breathe();
    }
  });

  it('les mèches de loin s\'effacent sous celles de près, et reviennent', () => {
    Object.assign(gfx, PHONE);
    const model = sheep('islandais_mouton');
    const skirt = model.uniforms.sState.value.z;
    expect(skirt).toBeGreaterThan(0);
    model.setFurCloseUp(true);
    expect(lockOf(model).visible).toBe(false);
    expect(model.uniforms.sState.value.z).toBe(0);
    model.setFurCloseUp(false);
    expect(model.cards).toBeNull();
    expect(lockOf(model).visible).toBe(true);
    expect(model.uniforms.sState.value.z).toBe(skirt);
    model.dispose();
  });

  it('appareil trop lent : ni mèches ni couches, celles de loin restent', () => {
    Object.assign(gfx, { quality: 'low', msaa: false });
    const model = sheep('islandais_mouton');
    model.setFurCloseUp(true);
    expect(model.cards).toBeNull();
    expect(model.shells.count).toBe(0);
    expect(lockOf(model).visible).toBe(true);
    model.dispose();
  });

  it('la racine de chaque mèche suit la peau, de la toison pleine à la toison tondue', () => {
    Object.assign(gfx, PHONE);
    const model = sheep('merinos');
    const { prim, shapes } = realSheepBase(gltf);
    model.setFurCloseUp(true); // (le pelage nu du gabarit, sans les mèches du contour)
    const shape = [...shapes.values()].find((S) => S.geo === model.mesh.geometry);
    const { position, woolMove } = fleeceShape(prim, shape, model.build).attributes;
    // (tondu : la cible « shorn » entière, sans volume ; restent les plis du cou, au plus 1 cm)
    for (let i = 0; i < position.count; i += 7) for (let c = 0; c < 3; c++) {
      const shorn = shape.pos[i * 3 + c] + prim.dPos[i * 3 + c];
      expect(Math.abs(position.getComponent(i, c) + woolMove.getComponent(i, c) - shorn)).toBeLessThan(0.01);
    }
    model.setFleece(1);
    expect(model.woolBare.value).toBeCloseTo(0, 5);
    model.setFleece(0);
    expect(model.woolBare.value).toBeCloseTo(1, 5);
    model.dispose();
  });

  it('la tondeuse coupe les mèches de la peau qu\'elle touche, et elles seules', () => {
    Object.assign(gfx, PHONE);
    const model = sheep('merinos');
    model.setFurCloseUp(true);
    const { cards } = model;
    const { count, points } = cards.shape;
    const shears = cards.shears();
    const skin = model.mesh.geometry.attributes.position;
    const cut = Float32Array.from({ length: skin.count }, (_, v) => (skin.getZ(v) < -0.1 ? 0.5 : 0));
    shears.cut(cut);
    const image = cards.woolCut.value.image.data;
    const root = points.attributes.position;
    let shorn = 0;
    for (let i = 0; i < count; i++) {
      if (root.getZ(i) < -0.2) expect(image[i]).toBe(128);
      if (root.getZ(i) > 0) expect(image[i]).toBe(0);
      if (image[i]) shorn++;
    }
    expect(shorn).toBeGreaterThan(count * 0.2);
    expect(cards.woolWorn.value).toBe(1);
    shears.dispose();
    expect(cards.woolCut.value.image.data[0]).toBe(0);
    expect(cards.woolWorn.value).toBe(0);
    model.dispose();
  });

  it('programme des mèches : boucles, tonte et lumière du mouton y sont bien', () => {
    Object.assign(gfx, PHONE);
    const model = sheep('nez_noir');
    model.setFurCloseUp(true);
    const { material } = model.cards;
    const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
    const sh = { uniforms: {}, vertexShader, fragmentShader };
    material.onBeforeCompile(sh, {});
    expect(material.defines).toHaveProperty('WOOL_CARDS');
    for (const part of ['transformed += woolMove.xyz * bare;', 'vWoolKeep = mix(1.0', 'if (vWoolKeep < 1.0) vCardOwn.y = 0.0;']) expect(sh.vertexShader).toContain(part);
    for (const part of ['vCardOwn.x > vWoolKeep', '- vCardT * sin(woolTurn)', 'diffuseColor.rgb *= vWoolTone', 'ruWrap += directLight.color', 'reflectedLight.directDiffuse += ruWrap']) expect(sh.fragmentShader).toContain(part);
    expect(sh.fragmentShader).not.toContain('texture2D(cardAtlas, vCardUv)');
    expect(sh.uniforms.woolBare).toBe(model.woolBare);
    model.dispose();
  });
});
