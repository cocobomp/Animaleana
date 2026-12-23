// Pelage de près des chevaux : mèches des races à poil long (horseCards.js), grain du poil ras (horseGrain.js), reliefs de
// la tête (horseHeadRelief.js), peau détendue autour de l'œil (horseNormals.js). GLB chargé dans node, sans textures.
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { horseCardPlan, horseHairAt } from '../src/game/models/horseCards.js';
import { PART } from '../src/game/models/horseCoat.js';
import { grainPixels } from '../src/game/models/horseGrain.js';
import { headVeins } from '../src/game/models/horseHeadRelief.js';
import { relaxSkin, surfaceNormals } from '../src/game/models/horseNormals.js';
import { buildRealHorseModel, realHorseBase } from '../src/game/models/horseReal.js';
import { CARD_KIND } from '../src/game/models/furSow.js';
import { createAnimal, stageLook } from '../src/sim/animal.js';
import { foalBuild, horseBreedOf, horseBuild } from '../src/sim/horseLook.js';
import { loadRealHorseGltf } from './fixtures/realHorseGltf.js';

vi.setConfig({ testTimeout: 180000 });

const { quality, msaa } = gfx;
let gltf;
beforeAll(async () => {
  gltf = await loadRealHorseGltf();
  realHorseBase(gltf);
}, 60000);
afterEach(() => {
  Object.assign(gfx, { quality, msaa });
  gfx.winterCoat.value = winterCoat;
});

const planOf = (breed, { foal = false, winter = 1 } = {}) => {
  const build = horseBuild(horseBreedOf({}, breed), {});
  return horseCardPlan({ breed, build: foal ? foalBuild(build) : build, scale: 1, winter });
};
const horse = (breed, ageDays = 900) => {
  const a = createAnimal({ species: 'horse', breed, colorIndex: 0, ageDays, seed: 77 });
  return buildRealHorseModel(stageLook(a), a.breed, gltf);
};
const winterCoat = gfx.winterCoat.value;

describe('où un cheval a des mèches', () => {
  it('poil ras : aucune ; poneys du Nord et poulains : partout ; fanons : seulement aux membres', () => {
    for (const breed of ['selle_francais', 'arabe', 'pur_sang', 'quarter']) expect(planOf(breed)).toBeNull();
    for (const breed of ['shetland', 'mini_shetland', 'islandais', 'fjord', 'falabella']) expect(planOf(breed).body).toBeGreaterThan(0.02);
    expect(planOf('selle_francais', { foal: true }).body).toBeGreaterThan(0.015);
    const cob = planOf('irish_cob');
    expect(cob.body).toBe(0);
    expect(cob.feather).toBeGreaterThan(planOf('trait_breton').feather);
  });

  it('poil ras l’été : plus de mèches sur le corps ; au plus 14 000 mèches', () => {
    for (const breed of ['shetland', 'islandais', 'fjord']) expect(planOf(breed, { winter: 0 })?.body ?? 0).toBe(0);
    expect(planOf('selle_francais', { foal: true, winter: 0 })).toBeNull();
    for (const breed of ['shetland', 'irish_cob', 'frison', 'fjord']) expect(planOf(breed).count).toBeLessThanOrEqual(14000);
  });
});

describe('le poil en un point de la peau', () => {
  const land = { eye: [0.12, 0.09, 0.22, 0.07], hoofY: 0.06, withersZ: 0.35, middleZ: 0 };
  const point = (over) => ({ position: [0.2, 1.2, 0], normal: [1, 0, 0], hPart: [PART.body], hInfo: [1.2, 0, 0], hHead: [0], hLeg: [0], hHL: [0, 0, -1, 1.2], ...over });
  const head = (x, y, z) => point({ hPart: [PART.head], hHead: [1], hHL: [x, y, z, 1.8] });

  it('couché vers l’arrière et vers le bas sur le tronc, vers le bas aux membres', () => {
    const at = horseHairAt(planOf('shetland'), land);
    const flank = at(point());
    expect(flank.dir.z).toBeLessThan(0);
    expect(flank.dir.y).toBeLessThan(0);
    expect(flank.kind).toBe(CARD_KIND.long);
    const leg = at(point({ position: [0.15, 0.3, 0.3], hPart: [PART.leg0], hLeg: [1], hHL: [0, 0, -1, 0.35] }));
    expect(leg.dir.y / leg.dir.length()).toBeLessThan(-0.9);
  });

  it('rien autour de l’œil, au bout du nez ni sur les sabots ; barbe aux ganaches plus longue que la face', () => {
    const at = horseHairAt(planOf('shetland'), land);
    expect(at(head(0.12, 0.1, 0.23))).toBeNull();
    expect(at(head(0.05, 0.05, 0.95))).toBeNull();
    expect(at(point({ position: [0.15, 0.03, 0.3], hLeg: [1], hPart: [PART.leg0], hHL: [0, 0, -1, 0.03] }))).toBeNull();
    const face = at(head(0.1, 0.05, 0.5)).len;
    expect(at(head(0.06, -0.2, 0.3)).len).toBeGreaterThan(face * 2);
  });

  it('même pelage couvrant quelle que soit la taille ; face et oreilles au poil ras, sauf chez les shetlands', () => {
    const pony = { ...planOf('islandais'), size: 0.8 };
    expect(pony.body).toBe(planOf('shetland').body);
    const at = horseHairAt(pony, land);
    const ear = () => point({ hPart: [PART.ear], hInfo: [0.5, 0.4, 1] });
    expect(at(head(0.1, 0.05, 0.5))).toBeNull();
    expect(at(ear())).toBeNull();
    expect(at(head(0.06, -0.2, 0.3)).len).toBeGreaterThan(0.05);
    expect(horseHairAt(planOf('shetland'), land)(ear()).len).toBeGreaterThan(0);
  });

  it('entre deux parties du corps, la robe garde un vrai numéro de partie', () => {
    const at = horseHairAt(planOf('shetland'), land);
    const mixed = point({ hPart: [4.5], hInfo: [0.4, 0.2, 0.3] });
    at(mixed);
    expect(mixed.hPart[0]).toBe(PART.body);
    expect(mixed.hInfo[0]).toBeCloseTo(1.2);
  });

  it('race à fanons seulement : tronc et tête sans mèches', () => {
    const at = horseHairAt(planOf('irish_cob'), land);
    expect(at(point())).toBeNull();
    expect(at(head(0.1, 0.05, 0.5))).toBeNull();
    expect(at(point({ position: [0.15, 0.2, 0.3], normal: [0, 0, -1], hPart: [PART.leg0], hLeg: [1], hHL: [0, 0, -1, 0.2] })).len).toBeGreaterThan(0.05);
  });
});

describe('sur le modèle', () => {
  it('mèches dans les gros plans seulement, retirées avec le cheval ; fond du pelage à l’ombre sous elles', () => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    gfx.winterCoat.value = 1;
    const pony = horse('shetland');
    const { hUnder } = pony.coatMesh.material.userData.horseUniforms;
    expect(pony.cards).toBeFalsy();
    pony.setFurCloseUp(true);
    expect(pony.cards.shape.geo.index.count / 3).toBeLessThan(60000);
    expect(hUnder.value).toBe(1);
    expect(pony.bounds.meshes).toContain(pony.cards.mesh);
    pony.setLod(1);
    expect(pony.cards.mesh.visible).toBe(false);
    pony.setFurCloseUp(false);
    expect(pony.cards).toBeNull();
    expect(hUnder.value).toBe(0);
    pony.dispose();
  });

  it('robe d’hiver de chaque sorte : moins de 60 000 triangles', () => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    gfx.winterCoat.value = 1;
    for (const [breed, age] of [['mini_shetland', 900], ['islandais', 900], ['falabella', 900], ['selle_francais', 4]]) {
      const shaggy = horse(breed, age);
      shaggy.setFurCloseUp(true);
      expect(shaggy.cards.shape.geo.index.count / 3, breed).toBeLessThan(60000);
      shaggy.dispose();
    }
  });

  it('ni sur un cheval à poil ras, ni sur un appareil lent', () => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    gfx.winterCoat.value = 1;
    const saddle = horse('selle_francais');
    saddle.setFurCloseUp(true);
    expect(saddle.cards).toBeNull();
    saddle.dispose();
    gfx.msaa = false;
    const pony = horse('shetland');
    pony.setFurCloseUp(true);
    expect(pony.cards).toBeNull();
    pony.dispose();
  });
});

describe('poil ras et tête', () => {
  it('grain du poil : centré (la robe garde sa clarté), plus serré en travers que le long', () => {
    const px = grainPixels();
    const size = Math.sqrt(px.length / 2);
    let sum = 0;
    let along = 0;
    let across = 0;
    for (let v = 0; v < size; v++) for (let u = 0; u < size; u++) {
      const at = (a, b) => px[(((b % size) * size) + (a % size)) * 2];
      sum += at(u, v);
      along += Math.abs(at(u + 1, v) - at(u, v));
      across += Math.abs(at(u, v + 1) - at(u, v));
    }
    expect(sum / (size * size)).toBeGreaterThan(125);
    expect(sum / (size * size)).toBeLessThan(131);
    expect(across).toBeGreaterThan(along * 3);
  });

  it('veines de la tête : saillantes chez un cheval fin, aucune chez un poulain', () => {
    expect(headVeins({ type: 'hotblood' })).toBeGreaterThan(headVeins({ type: 'draft' }));
    expect(headVeins({ type: 'hotblood', foal: 1 })).toBe(0);
  });

  it('peau détendue : un pli s’aplatit là où le poids le dit, le reste ne bouge pas', () => {
    const geo = new THREE.PlaneGeometry(1, 1, 8, 8);
    const pos = geo.attributes.position.array;
    const nrm = geo.attributes.normal.array;
    const middle = 40;
    pos[middle * 3 + 2] = 0.2;
    const before = pos.slice();
    const w = relaxSkin({ pos, index: geo.index.array, weight: (i) => (i === middle ? 1 : 0), passes: 12 });
    expect(Math.abs(pos[middle * 3 + 2])).toBeLessThan(0.01);
    for (let i = 0; i < pos.length; i++) if (Math.floor(i / 3) !== middle) expect(pos[i]).toBe(before[i]);
    surfaceNormals({ pos, nrm, index: geo.index.array, w });
    expect(nrm[middle * 3 + 2]).toBeGreaterThan(0.99);
  });
});
