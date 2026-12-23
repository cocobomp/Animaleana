// Pelage en mèches des vaches vues de près (src/game/models/cowCards.js, cowReal.js setFurCloseUp) : poil de chaque race et
// de chaque âge, peau laissée nue, sens du poil, coût, et mise en place à la place des couches et des anciennes cartes.
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { cowCardPlan, cowHairAt, cowLand } from '../src/game/models/cowCards.js';
import { buildRealCowModel } from '../src/game/models/cowReal.js';
import { cardGeometry } from '../src/game/models/furLay.js';
import { CARD_KIND, sowCards } from '../src/game/models/furSow.js';
import { resolveLook } from '../src/sim/animal.js';
import { cowBuild } from '../src/sim/cowLook.js';
import { SPECIES } from '../src/sim/species.js';
import { loadRealCowGltf } from './fixtures/realCowGltf.js';

vi.setConfig({ testTimeout: 180000 });

const BREEDS = SPECIES.cow.breeds.map((b) => b.id);
const MAX_TRIANGLES = 60000;
const MAX_BYTES = 6 * 1024 * 1024;

let gltf;
beforeAll(async () => {
  gltf = await loadRealCowGltf();
}, 180000);

const before = { quality: gfx.quality, msaa: gfx.msaa };
afterEach(() => Object.assign(gfx, before));

const cow = (breed, o = {}) => buildRealCowModel({ ...resolveLook('cow', breed, 0), seed: 4242, sex: 'f', ...o }, breed, gltf);
const planOf = (breed, stage = 'adult') => cowCardPlan(cowBuild({}, { breed, stage }));

/** Le poil de cette vache, et ce qu'il faut pour le lire en un point. */
function hairOf(breed, o = {}) {
  const md = cow(breed, o);
  const land = cowLand(md.anim.S, md.kind);
  const at = cowHairAt(cowCardPlan(md.build), land);
  const flank = { position: [-land.earY * 0.2, (land.bellyY + land.topY) / 2, (land.hipZ + land.shZ) / 2], normal: [-1, 0, 0], cowMask: [1, 0, 0, 0], cowPart: [0, 0, 0, 1], cowAux: [0, 0, 0, 0] };
  const read = (p) => {
    const hair = at({ ...flank, ...p });
    return hair && { ...hair, dir: hair.dir.clone().normalize() };
  };
  md.dispose();
  return { land, read };
}

describe('poil de chaque race', () => {
  it('Highland : un manteau de 10 à 30 cm et un toupet qui couvre les yeux ; les autres : poil court', () => {
    const long = planOf('highland');
    expect(long.isShaggy).toBe(true);
    expect(Math.min(long.body, long.neck, long.belly)).toBeGreaterThan(0.1);
    expect(long.poll).toBeGreaterThan(0.25);
    for (const breed of BREEDS.filter((b) => b !== 'highland')) {
      const plan = planOf(breed);
      expect(plan.isShaggy, breed).toBe(false);
      expect(plan.body, breed).toBeGreaterThanOrEqual(0.015);
      expect(plan.body, breed).toBeLessThanOrEqual(0.035);
      expect(plan.ear, breed).toBeGreaterThan(plan.body);
      // (veau : poil d'hiver plus épais)
      expect(planOf(breed, 'baby').body, breed).toBeGreaterThan(1.3 * plan.body);
    }
  });

  it('front bouclé de la Hereford et de la Charolaise, lisse chez la Prim\'Holstein', () => {
    const forehead = (breed) => {
      const { land, read } = hairOf(breed);
      return read({ position: [0, land.eyeY + 0.09, land.eyeZ + 0.03], normal: [0, 0.3, 0.95], cowMask: [0, 1, 0, 0] });
    };
    expect(forehead('hereford').kind).toBe(CARD_KIND.wool);
    expect(forehead('charolaise').kind).toBe(CARD_KIND.wool);
    expect(forehead('holstein').kind).not.toBe(CARD_KIND.wool);
  });
});

describe('où et dans quel sens', () => {
  it('peau nue : cornes, mamelle, onglons, œil', () => {
    const { land, read } = hairOf('normande');
    expect(read({})).not.toBeNull();
    for (const bare of [{ cowPart: [1, 0, 0, 0] }, { cowPart: [0, 1, 0, 0] }, { cowMask: [0, 0, 1, 1] }]) expect(read(bare)).toBeNull();
    expect(read({ position: [-land.eyeX, land.eyeY - 0.01, land.eyeZ], cowMask: [0, 1, 0, 0] })).toBeNull();
  });

  it('jamais une mèche en travers de l\'œil : plus courte que ce qui l\'en sépare, à un centimètre près', () => {
    for (const breed of ['holstein', 'hereford']) {
      const { land, read } = hairOf(breed);
      for (const d of [0.005, 0.02, 0.04]) {
        const { len } = read({ position: [-land.eyeX, land.eyeY + land.eyeR + d, land.eyeZ], cowMask: [0, 1, 0, 0] });
        expect(len, `${breed} ${d}`).toBeLessThanOrEqual(0.0121 + d);
      }
    }
  });

  it('vers l\'arrière sur le dos, vers le bas aux pattes et au fanon ; sur la face, il descend vers le mufle', () => {
    const { land, read } = hairOf('angus');
    expect(read({ position: [-0.05, land.topY, 0], normal: [0, 1, 0] }).dir.z).toBeLessThan(-0.7);
    expect(read({ position: [-0.15, 0.3, land.shZ], cowMask: [0, 0, 1, 0] }).dir.y).toBeLessThan(-0.9);
    expect(read({ position: [0, 0.8, land.shZ + 0.2], normal: [0, 0, 1] }).dir.y).toBeLessThan(-0.8);
    const nose = read({ position: [0, land.eyeY - 0.12, land.eyeZ + 0.12], normal: [0, 0.6, 0.8], cowMask: [0, 1, 0, 0] });
    expect(nose.dir.y).toBeLessThan(0);
    expect(nose.dir.z).toBeGreaterThan(0);
  });

  it('Highland : le toupet part du chignon et tombe plus bas que les yeux ; poil court autour des trayons', () => {
    const { land, read } = hairOf('highland');
    const y = land.eyeY + 0.12;
    const lock = read({ position: [-0.03, y, land.eyeZ], normal: [0, 0.6, 0.8], cowMask: [0, 1, 0, 0] });
    expect(lock.dir.y).toBeLessThan(0);
    expect(lock.len).toBeGreaterThan(y - land.eyeY + 0.05);
    const low = (z) => read({ position: [-0.2, land.teat.y + 0.15, z] }).len;
    expect(low(land.teat.z)).toBeLessThan(0.05);
    expect(low(land.teat.z + 0.6)).toBeGreaterThan(0.12);
  });
});

describe('coût', () => {
  it.each(BREEDS)('%s : 6 000 à 14 000 mèches, 60 000 triangles et 6 Mo au plus, à tout âge', (breed) => {
    for (const o of [{}, { calf: true }, { young: true }, { sex: 'm' }]) {
      const md = cow(breed, o);
      const { S, base } = md.anim;
      const plan = cowCardPlan(md.build);
      const roots = sowCards(S.geo, { at: cowHairAt(plan, cowLand(S, base.kind)), count: plan.count, seed: 23 });
      const { geo, count } = cardGeometry(roots);
      const tag = `${breed} ${JSON.stringify(o)}`;
      expect(count, tag).toBeGreaterThanOrEqual(6000);
      expect(count, tag).toBeLessThanOrEqual(14000);
      expect(geo.index.count / 3, tag).toBeLessThanOrEqual(MAX_TRIANGLES);
      const bytes = [geo.index, ...Object.values(geo.attributes)].reduce((t, a) => t + a.array.byteLength, 0);
      expect(bytes, tag).toBeLessThanOrEqual(MAX_BYTES);
      md.dispose();
    }
  });
});

describe('vache vue de près', () => {
  it('téléphone : des mèches à la place des couches et des anciennes cartes, dans les gros plans seulement', () => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    for (const o of [{}, { calf: true }, { sex: 'm' }]) {
      const md = cow('highland', o);
      const push = md.uniforms.cStyle.value.y;
      expect(md.cards ?? null).toBeNull();
      md.setFurCloseUp(true);
      expect(md.cards.shape.count).toBeGreaterThan(6000);
      expect(md.cards.mesh.skeleton).toBe(md.mesh.skeleton);
      expect(md.bounds.meshes).toContain(md.cards.mesh);
      expect(md.shells.count).toBe(0);
      expect(md.hair.visible).toBe(false);
      // (la peau ne gonfle plus : les mèches font le volume)
      expect(md.uniforms.cStyle.value.y).toBe(0);
      expect(md.uniforms.cCard.value.w).toBe(1);
      md.setLod(1);
      expect(md.cards.mesh.visible).toBe(false);
      md.setLod(0);
      expect(md.hair.visible).toBe(false);
      md.setFurCloseUp(false);
      expect(md.cards).toBeNull();
      expect(md.hair.visible).toBe(true);
      expect(md.uniforms.cStyle.value.y).toBe(push);
      expect(md.uniforms.cCard.value.toArray()).toEqual([1, 0, 1, 0]);
      expect(md.bounds.meshes.some((m) => m.userData.shells)).toBe(false);
      md.dispose();
    }
  });

  it('appareil trop lent : ni mèches ni couches, la Highland garde ses cartes', () => {
    Object.assign(gfx, { quality: 'low', msaa: false });
    const md = cow('highland');
    md.setFurCloseUp(true);
    expect(md.cards).toBeNull();
    expect(md.shells.count).toBe(0);
    expect(md.hair.visible).toBe(true);
    expect(md.uniforms.cStyle.value.y).toBeGreaterThan(0);
    md.dispose();
  });

  it('la robe est prise sans la lumière ajoutée à la peau, et le mufle n\'a pas de poil', () => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    const md = cow('holstein');
    md.setFurCloseUp(true);
    const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
    const sh = { uniforms: {}, vertexShader, fragmentShader };
    md.cards.paint.onBeforeCompile(sh, {});
    expect(sh.uniforms.cCard.value.y).toBe(1);
    expect(md.uniforms.cCard.value.y).toBe(0);
    const coat = sh.fragmentShader.indexOf('vec3 cardCoat');
    // (la retenue des robes claires est comprise ; la robe nulle part après)
    expect(sh.fragmentShader.indexOf('float ruT')).toBeLessThan(coat);
    expect(sh.fragmentShader).toContain('cNoHair = cCard.y');
    md.dispose();
  });
});
