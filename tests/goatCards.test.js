// Poil des chèvres en mèches (src/game/models/goatCards.js), dans les gros plans des soins : place et longueur du poil de
// chaque race, budget, poil relevé sous le ventre pour la traite et le parage, repli des appareils trop lents.
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { liftLongHair } from '../src/game/care/locks.js';
import { gfx } from '../src/game/gfx.js';
import { CARD_KIND } from '../src/game/models/furSow.js';
import { goatCardPlan, goatHairAt } from '../src/game/models/goatCards.js';
import { SKIN_UNDER_HAIR } from '../src/game/models/goatCoat.js';
import { buildRealGoatModel } from '../src/game/models/goatReal.js';
import { resolveLook } from '../src/sim/animal.js';
import { goatBuild } from '../src/sim/goatLook.js';
import { SPECIES } from '../src/sim/species.js';
import { loadRealGoatGltf } from './fixtures/realGoatGltf.js';

vi.setConfig({ testTimeout: 180000 });

const BREEDS = SPECIES.goat.breeds.map((b) => b.id);
const PHONE = { quality: 'low', msaa: true };
const before = { quality: gfx.quality, msaa: gfx.msaa };
/** Rend la main entre deux modèles : vitest perd le fil d'un test qui la garde plus d'une minute (machine chargée). */
const breathe = () => new Promise((done) => setImmediate(done));
afterEach(() => Object.assign(gfx, before));

/** Repères d'une chèvre adulte de taille 1 (m). */
const LAND = { bellyY: 0.3, topY: 0.763, hipZ: -0.55, shZ: 0.134, noseZ: 0.663, kneeY: 0.2, hockY: 0.273, midZ: -0.21, eyeX: 0.055, eyeY: 0.691, eyeZ: 0.56, eyeR: 0.015, udderY: 0.36, udderZ: -0.46, udderHalf: 0.07, udderFront: -0.38, udderBack: -0.59, udderTop: 0.44 };
const plan = (breed, options = {}) => goatCardPlan(goatBuild({ breed }, options));
/** Le poil en un point de la peau, ou null ; keep, held : ce qu'il en reste sous le ventre relevé, tenu court partout. */
function hairAt(breed, position, region = {}, options = {}) {
  const hairTrim = [0, 0];
  const hair = goatHairAt(plan(breed, options), LAND)({ position, normal: [1, 0, 0], goatMask: [1, 0, 0, 0], goatPart: [0, 0, 0, 1], goatEar: [0], hairTrim, ...region });
  return hair ? { ...hair, dir: hair.dir.clone().normalize(), keep: hairTrim[0], held: hairTrim[1] } : null;
}
const HEAD = { goatMask: [0, 1, 0, 0] };
const FLANK = [0.16, 0.5, -0.1];
const SPINE = [0, 0.76, -0.1];
const THIGH = [0.12, 0.5, -0.6];

describe('poil de chaque race', () => {
  it('manteau du col noir, guenilles de la poitevine ; ras et couché chez l\'alpine et la saanen, plus long sur le dos', () => {
    const coat = hairAt('col_noir', FLANK);
    expect(coat.len).toBeGreaterThan(0.15);
    expect(coat.len).toBeLessThan(0.25);
    expect(coat.dir.y).toBeLessThan(-0.8);
    expect(coat.kind).toBe(CARD_KIND.long);
    expect(hairAt('poitevine', THIGH).len).toBeGreaterThan(1.4 * hairAt('poitevine', FLANK).len);
    for (const breed of ['alpine', 'saanen']) {
      const short = hairAt(breed, FLANK);
      expect(short.len, breed).toBeLessThan(0.04);
      expect(short.dir.z, breed).toBeLessThan(-0.7);
      expect(short.lift, breed).toBeLessThan(0.2);
      expect(hairAt(breed, SPINE).len, breed).toBeGreaterThan(1.2 * short.len);
    }
  });

  it('barbiche en vrais poils, sauf chez le chevreau ; toupet et encolure du bouc plus longs', () => {
    const beard = { goatMask: [0, 1, 0, 0], goatPart: [0, 0, 1, 0] };
    for (const breed of BREEDS) {
      expect(hairAt(breed, [0, 0.52, 0.53], beard).len, breed).toBeGreaterThan(0.05);
      expect(hairAt(breed, [0, 0.52, 0.53], beard, { stage: 'baby' }), breed).toBeNull();
    }
    expect(plan('col_noir', { sex: 'm' }).neck).toBeGreaterThan(plan('col_noir').neck);
  });

  it('pas de poil sur la mamelle, les cornes, les onglons, les yeux et le nez ; court autour de la mamelle', () => {
    for (const breed of BREEDS) {
      expect(hairAt(breed, [0.05, 0.33, -0.45], { goatPart: [0, 1, 0, 0] }), breed).toBeNull();
      expect(hairAt(breed, [0.04, 0.9, 0.5], { ...HEAD, goatPart: [1, 0, 0, 0] }), breed).toBeNull();
      expect(hairAt(breed, [0.08, 0.02, 0.1], { goatMask: [0, 0, 1, 1] }), breed).toBeNull();
      expect(hairAt(breed, [LAND.eyeX, LAND.eyeY, LAND.eyeZ], HEAD), breed).toBeNull();
      expect(hairAt(breed, [0.01, 0.59, 0.655], HEAD), breed).toBeNull();
      expect(hairAt(breed, [0.03, 0.38, -0.44]).len, breed).toBeLessThan(0.03);
    }
  });

  it('relevé pour un soin sous le ventre, le long poil s\'arrête à la hauteur du ventre', () => {
    const { len, keep } = hairAt('col_noir', [0.16, 0.42, -0.1]);
    expect(0.42 - len * keep).toBeGreaterThanOrEqual(LAND.bellyY);
    expect(0.42 - len * keep).toBeLessThan(LAND.bellyY + 0.031);
    // (celui de la croupe et de la queue s'arrête au-dessus de la mamelle, celui des cuisses pend à côté)
    const rump = hairAt('col_noir', [0.02, 0.6, -0.62]);
    expect(0.6 - rump.len * rump.keep).toBeGreaterThanOrEqual(LAND.udderTop);
    const tail = hairAt('col_noir', [0.02, 0.6, -0.66]);
    expect(tail.len * tail.keep).toBeLessThan(0.05);
    expect(hairAt('col_noir', [0.14, 0.6, -0.62]).keep).toBe(1);
    expect(hairAt('alpine', FLANK).keep).toBe(1);
  });

  it('pied levé pour le parage : le poil qui pend est tenu court partout, le poil ras et la tête restent', () => {
    for (const breed of ['poitevine', 'col_noir']) for (const position of [FLANK, THIGH, SPINE]) {
      const { len, held } = hairAt(breed, position);
      expect(len * held, breed).toBeLessThan(0.015);
    }
    expect(hairAt('alpine', FLANK).held).toBe(1);
    expect(hairAt('col_noir', [0.03, 0.75, 0.53], HEAD).held).toBe(1);
  });
});

describe('chèvre vue de près', () => {
  let gltf;
  beforeAll(async () => {
    gltf = await loadRealGoatGltf();
  }, 180000);
  const goat = (breed, look = {}) => buildRealGoatModel({ ...resolveLook('goat', breed, 0), seed: 4242, sex: 'f', ...look }, breed, gltf);

  it('téléphone : toutes les races, chevreaux et boucs en mèches, dans le budget', async () => {
    Object.assign(gfx, PHONE);
    for (const breed of BREEDS) for (const look of [{}, { kid: true }, { sex: 'm' }]) {
      const model = goat(breed, look);
      model.setFurCloseUp(true);
      const { count, geo } = model.cards.shape;
      const bytes = [geo.index, ...Object.values(geo.attributes)].reduce((sum, a) => sum + a.array.byteLength, 0);
      expect(count, breed).toBeGreaterThan(9000);
      expect(count, breed).toBeLessThan(14000);
      expect(geo.index.count / 3, breed).toBeLessThan(60000);
      expect(bytes / 1048576, breed).toBeLessThan(6);
      expect(model.shells.count, breed).toBe(0);
      model.dispose();
      await breathe();
    }
  });

  it('le poil de loin et la barbiche peinte s\'effacent sous les mèches, et reviennent', () => {
    Object.assign(gfx, PHONE);
    const model = goat('col_noir');
    const { gStyle } = model.uniforms;
    const painted = gStyle.value.y;
    model.setFurCloseUp(true);
    expect(model.hair.visible).toBe(false);
    expect(gStyle.value.y).toBe(SKIN_UNDER_HAIR.skin);
    model.setFurCloseUp(false);
    expect(model.cards).toBeNull();
    expect(model.hair.visible).toBe(true);
    expect(gStyle.value.y).toBe(painted);
    model.dispose();
  });

  it('traite et parage : le poil se relève, puis retombe', () => {
    Object.assign(gfx, PHONE);
    const model = goat('col_noir');
    model.setFurCloseUp(true);
    const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
    const sh = { uniforms: {}, vertexShader, fragmentShader };
    model.cards.material.onBeforeCompile(sh, {});
    expect(sh.vertexShader).toContain('mix(vec2(1.0), hairTrim, hairLifted)');
    for (const part of ['vCardOwn.x > vHairKeep * hairEnd', 'ruWrap += directLight.color']) expect(sh.fragmentShader).toContain(part);
    const drop = liftLongHair(model);
    expect(sh.uniforms.hairLifted.value.toArray()).toEqual([1, 0]);
    model.cards.shorten(1);
    expect(sh.uniforms.hairLifted.value.toArray()).toEqual([1, 1]);
    model.cards.shorten(0);
    drop();
    expect(sh.uniforms.hairLifted.value.toArray()).toEqual([0, 0]);
    // (le poil de loin reste caché : ce sont les mèches qui le remplacent)
    expect(model.hair.visible).toBe(false);
    model.dispose();
  });

  it('appareil trop lent : ni mèches ni couches, le poil de loin reste', () => {
    Object.assign(gfx, { quality: 'low', msaa: false });
    const model = goat('poitevine');
    model.setFurCloseUp(true);
    expect(model.cards).toBeNull();
    expect(model.shells.count).toBe(0);
    expect(model.hair.visible).toBe(true);
    model.dispose();
  });
});
