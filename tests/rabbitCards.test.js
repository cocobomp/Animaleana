// Mèches des lapins vus de près (src/game/models/rabbitCards.js) : longueur, sens et genre du poil de chaque race,
// mèches posées dans les soins à la place des couches et des anciennes cartes, coupe et robe suivies ; paupières rondes.
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { CARD_KIND } from '../src/game/models/furSow.js';
import { rabbitCardPlan, rabbitHairAt } from '../src/game/models/rabbitCards.js';
import { PLAIN, rabbitLockCoat } from '../src/game/models/rabbitCoat.js';
import { buildRealRabbitModel } from '../src/game/models/rabbitReal.js';
import { resolveLook } from '../src/sim/animal.js';
import { rabbitBuild, rabbitLookWithBreed } from '../src/sim/rabbitLook.js';
import { loadRealRabbitGltf } from './fixtures/realRabbitGltf.js';

vi.setConfig({ testTimeout: 180000 });

const BREEDS = ['nain', 'belier', 'angora', 'rex', 'geant_flandres', 'tete_de_lion'];
const lookOf = (breed, color = 0) => rabbitLookWithBreed({ ...resolveLook('rabbit', breed, color), seed: 4242 }, breed);
const planOf = (breed, stage = 'adult') => rabbitCardPlan(rabbitBuild(lookOf(breed), stage));

/** Repères d'un lapin accroupi (m), et une oreille droite. */
const LAND = {
  hipZ: -0.145, shZ: 0.067, bellyY: 0.02, topY: 0.175, eyeX: 0.0132, eyeY: 0.1068, eyeZ: 0.1294, elbowY: 0.0862, midX: 0,
  eyeR: 0.0115, nose: { x: 0, y: 0.0768, z: 0.1695 }, headLen: 0.0259, isLop: false, earIn: { x: 0.8, y: 0, z: 0.6 },
  earAxisL: new THREE.Vector3(0.2, 0.9, -0.4), earAxisR: new THREE.Vector3(-0.2, 0.9, -0.4), earAt: () => 0.5,
};
const BACK = { cmpRest: [0, 0.17, -0.05], normal: [0, 1, 0] };
const FLANK = { cmpRest: [0.06, 0.06, -0.05], normal: [1, 0, 0] };
const HEAD = { cmpPart: [0, 0, 1, 0] };
const EAR = { cmpPart: [1, 0, 1, 0], cmpRest: [0.03, 0.16, 0.08] };

/** Le poil d'une race en un point de la peau : longueur, sens (normé), genre, relevé ; null, peau nue. */
function hairOf(breed, point, opts) {
  const hair = rabbitHairAt(planOf(breed), LAND, opts)({ cmpRest: [0.05, 0.1, -0.05], cmpPart: [0, 0, 0, 0], normal: [1, 0, 0], ...point });
  return hair && { ...hair, dir: hair.dir.clone().normalize() };
}

describe('poil des lapins', () => {
  it('ras chez le rex, dense et mi-long chez le nain, laine longue chez l\'angora, crinière à la tête de lion seule', () => {
    const back = Object.fromEntries(BREEDS.map((b) => [b, hairOf(b, BACK)]));
    expect(back.rex.len).toBeLessThan(0.011);
    expect(back.nain.len).toBeGreaterThan(1.5 * back.rex.len);
    expect(back.angora.len).toBeGreaterThan(1.8 * back.nain.len);
    expect(back.angora.kind).toBe(CARD_KIND.long);
    for (const b of ['nain', 'belier', 'geant_flandres', 'rex']) expect(back[b].kind, b).toBe(CARD_KIND.short);
    for (const b of BREEDS) expect(planOf(b).mane > 0.04, b).toBe(b === 'tete_de_lion');
    expect(planOf('nain', 'baby').body).toBeLessThan(planOf('nain').body);
  });

  it('ni poil sur les yeux, ni sur la truffe, ni sous les pieds', () => {
    for (const b of BREEDS) {
      expect(hairOf(b, { ...HEAD, cmpRest: [LAND.eyeX, LAND.eyeY, LAND.eyeZ + 0.008] }), b).toBeNull();
      expect(hairOf(b, { ...HEAD, cmpRest: [0, LAND.nose.y, LAND.nose.z], normal: [0, 0, 1] }), b).toBeNull();
      expect(hairOf(b, { cmpPart: [0, 0, 0, 1], cmpRest: [0.03, 0.004, 0.08], normal: [0, -1, 0] }), b).toBeNull();
      expect(hairOf(b, BACK), b).not.toBeNull();
    }
  });

  it('du nez vers la croupe sur le dos, vers le sol sur les flancs et les pattes', () => {
    for (const b of BREEDS) {
      expect(hairOf(b, BACK).dir.z, b).toBeLessThan(-0.75);
      expect(hairOf(b, FLANK).dir.y, b).toBeLessThan(-0.35);
      expect(hairOf(b, { cmpPart: [0, 0, 0, 1], cmpRest: [0.03, 0.05, 0.06] }).dir.y, b).toBeLessThan(-0.7);
    }
  });

  it('ras sur la face, gonflé aux joues ; le ventre pend jusqu\'au sol', () => {
    const face = hairOf('nain', { ...HEAD, cmpRest: [0.012, 0.095, 0.155] });
    const cheek = hairOf('nain', { ...HEAD, cmpRest: [0.026, 0.08, 0.1] });
    expect(cheek.len).toBeGreaterThan(1.6 * face.len);
    const belly = hairOf('geant_flandres', { cmpRest: [0.01, 0.022, -0.04], normal: [0, -1, 0] });
    expect(belly.lift).toBeGreaterThan(0.9);
    expect(belly.len).toBeGreaterThan(hairOf('geant_flandres', BACK).len);
  });

  it('oreilles : un velours de la base vers le bout, plus long au bord que dedans ; pinceaux de l\'angora', () => {
    const out = hairOf('nain', { ...EAR, normal: [-0.8, 0, -0.6] });
    const rim = hairOf('nain', { ...EAR, normal: [0.6, 0, -0.8] });
    const inside = hairOf('nain', { ...EAR, normal: [0.8, 0, 0.6] });
    expect(out.dir.dot(LAND.earAxisL)).toBeGreaterThan(0.85);
    expect(rim.len).toBeGreaterThan(out.len);
    expect(inside.len).toBeLessThan(out.len);
    const tip = { ...LAND, earAt: () => 1 };
    const tuft = rabbitHairAt(planOf('angora'), tip)({ ...EAR, normal: [-0.8, 0, -0.6] });
    expect(tuft.len).toBeGreaterThan(0.02);
  });

  it('crinière : de longs poils qui rayonnent autour de la face rase', () => {
    const above = hairOf('tete_de_lion', { ...HEAD, cmpRest: [0, 0.125, 0.085], normal: [0, 0.8, -0.6] });
    const beside = hairOf('tete_de_lion', { ...HEAD, cmpRest: [0.035, 0.1, 0.085], normal: [0.8, 0, -0.6] });
    const face = hairOf('tete_de_lion', { ...HEAD, cmpRest: [0.012, 0.095, 0.155] });
    expect(above.kind).toBe(CARD_KIND.long);
    expect(Math.min(above.len, beside.len)).toBeGreaterThan(4 * face.len);
    expect(above.dir.y).toBeGreaterThan(0.3);
    expect(beside.dir.x).toBeGreaterThan(0.3);
  });

  it('coupe du salon : plus court partout', () => {
    for (const b of BREEDS) expect(hairOf(b, FLANK, { trim: 0.5 }).len, b).toBeCloseTo(hairOf(b, FLANK).len / 2, 6);
  });
});

describe('robe des mèches', () => {
  const compile = (coat) => {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
    const sh = { uniforms: {}, vertexShader, fragmentShader };
    coat.onBeforeCompile(sh, {});
    return sh;
  };

  it('mêmes sommets que le pelage, éclairés même à revers, sans jamais passer sous le sol ; le pelage reste intact', async () => {
    const model = buildRealRabbitModel(lookOf('nain'), 'adult', await loadRealRabbitGltf('up'));
    const coat = model.coatMesh.material;
    const lock = rabbitLockCoat(coat);
    const [own, lit] = [compile(coat), compile(lock)];
    expect(lit.vertexShader).not.toBe(own.vertexShader);
    expect(lit.vertexShader).toContain('vNormal = normalize(vNormal + lockV');
    expect(lit.fragmentShader).toBe(own.fragmentShader);
    expect(lock.customProgramCacheKey()).not.toBe(coat.customProgramCacheKey());
    expect(own.uniforms.cPlain.value).toBe(PLAIN.none);
    model.dispose();
  });
});

describe('lapin vu de près', () => {
  let gltf;
  beforeAll(async () => {
    gltf = await loadRealRabbitGltf('up');
  }, 180000);
  const before = { quality: gfx.quality, msaa: gfx.msaa };
  afterEach(() => Object.assign(gfx, before));
  const rabbit = (breed, stage = 'adult') => buildRealRabbitModel(lookOf(breed), stage, gltf);

  it.each(BREEDS)('%s : des mèches à la place des couches et des cartes, dans les gros plans seulement', (breed) => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    for (const stage of ['adult', 'baby']) {
      const model = rabbit(breed, stage);
      expect(model.cards ?? null).toBeNull();
      model.setFurCloseUp(true);
      const { shape: { geo, count }, mesh } = model.cards;
      expect(count, stage).toBeGreaterThan(12000);
      expect(geo.index.count / 3, stage).toBeLessThan(60000);
      const bytes = Object.values(geo.attributes).reduce((t, a) => t + a.array.byteLength, geo.index.array.byteLength);
      expect(bytes, stage).toBeLessThan(6 * 1024 * 1024);
      expect(mesh.skeleton).toBe(model.skeleton);
      expect(model.uniforms.cPlain.value).toBe(PLAIN.under);
      const others = [];
      model.root.traverse((o) => {
        if (o.isMesh && o !== mesh && o.visible && /rabbit_fur/.test(o.material?.name ?? '')) others.push(o);
      });
      expect(others).toHaveLength(0);
      model.setFurCloseUp(false);
      expect(model.cards).toBeNull();
      expect(model.uniforms.cPlain.value).toBe(PLAIN.none);
      model.dispose();
    }
  });

  it('appareil trop lent : ni mèches ni couches', () => {
    Object.assign(gfx, { quality: 'low', msaa: false });
    const model = rabbit('angora');
    model.setFurCloseUp(true);
    expect(model.cards).toBeNull();
    expect(model.uniforms.cPlain.value).toBe(PLAIN.none);
    model.dispose();
  });

  it('coupe : mèches plus courtes ; robe mouillée ou changée : repeinte', () => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    const model = rabbit('angora');
    model.setFurCloseUp(true);
    const size = () => {
      const { geo } = model.cards.shape;
      geo.computeBoundingBox();
      return geo.boundingBox.max.x - geo.boundingBox.min.x;
    };
    const full = size();
    model.setCut('tonte');
    expect(size()).toBeLessThan(full - 0.01);
    model.setCut(null);
    expect(size()).toBeCloseTo(full, 4);
    model.cards.painted = model.cards.stamp();
    model.uniforms.cWet.value = 1;
    expect(model.cards.painted).not.toBe(model.cards.stamp());
    model.cards.painted = model.cards.stamp();
    model.setCoat(lookOf('angora', 1));
    expect(model.cards.painted).toBeNull();
    model.dispose();
  });
});

describe('paupières', () => {
  // Sur le modèle, la fente est penchée vers le nez : un regard fâché.
  const GAZE = new THREE.Vector3(0.9, 0.16, 0.42).normalize();
  const SECTORS = 8;

  it.each(BREEDS)('%s : l\'œil est rond, la peau l\'entoure à la même ouverture de tous les côtés', async (breed) => {
    const model = buildRealRabbitModel(lookOf(breed), 'adult', await loadRealRabbitGltf('up'));
    const { pos, eyeCenters, eyePos } = model.anim.S.D;
    const { midX } = model.anim.base.land;
    const eye = eyeCenters.find((c) => c.x > midX);
    let radius = 0;
    for (let i = 0; i < eyePos.length; i += 3) if (eyePos[i] > midX) radius = Math.max(radius, Math.hypot(eyePos[i] - eye.x, eyePos[i + 1] - eye.y, eyePos[i + 2] - eye.z));
    const right = new THREE.Vector3(0, 1, 0).cross(GAZE).normalize();
    const up = GAZE.clone().cross(right);
    const edge = new Array(SECTORS).fill(Math.PI);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.length; i += 3) {
      v.fromArray(pos, i).sub(eye);
      if (v.length() > 1.6 * radius || v.length() < 0.95 * radius) continue;
      const turn = (Math.atan2(v.dot(up), v.dot(right)) / (2 * Math.PI) + 1) % 1;
      const k = Math.floor(turn * SECTORS);
      edge[k] = Math.min(edge[k], v.angleTo(GAZE));
    }
    const seen = edge.filter((x) => x < Math.PI);
    expect(seen.length).toBeGreaterThan(SECTORS / 2);
    expect(Math.min(...seen), breed).toBeGreaterThan(0.6);
    expect(Math.max(...seen) - Math.min(...seen), breed).toBeLessThan(0.5);
    model.dispose();
  });
});
