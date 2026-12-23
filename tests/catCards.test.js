// Pelage en mèches des chats vus de près (src/game/models/catCards.js) : longueurs de chaque race, zones nues, sens du
// poil, coupe du salon, et mèches qui épousent la peau (furTrace.js) et en prennent la couleur (furTint.js).
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { catCardLand, catCardPlan, catHairAt, catTrim } from '../src/game/models/catCards.js';
import { buildRealCatModel } from '../src/game/models/catReal.js';
import { cardGeometry } from '../src/game/models/furLay.js';
import { FurSkin } from '../src/game/models/furSkin.js';
import { CARD_KIND, sowCards } from '../src/game/models/furSow.js';
import { resolveLook } from '../src/sim/animal.js';
import { CAT_BUILDS, catBuild } from '../src/sim/catLook.js';
import { loadRealCatGltf } from './fixtures/realCatGltf.js';

vi.setConfig({ testTimeout: 180000 });

const plan = (breed, stage = 'adult') => catCardPlan(catBuild({ breed }, stage));
const LONG_HAIRED = ['maine_coon', 'norvegien', 'ragdoll', 'sacre_birmanie', 'persan'];
const HAIRED = Object.keys(CAT_BUILDS).filter((breed) => breed !== 'sphynx');

/** Repères de repos relevés sur le chat du jeu (m). */
const LAND = catCardLand({
  hipZ: 0.0012, shZ: 0.1704, bellyY: 0.152, topY: 0.2463, elbowY: 0.115, midX: 0,
  nose: { x: 0, y: 0.2252, z: 0.2932 }, eyeX: 0.0196, eyeY: 0.2403, eyeZ: 0.2559, eyeR: 0.0134,
}, { x: 0.0457, y: 0.2727 }, { x: 0.0488, y: 0.3091 });

const point = (o) => ({ cmpRest: [0.03, 0.22, 0.08], cmpPart: [0, 0, 0, 0], normal: [1, 0, 0], restNormal: [1, 0, 0], ...o });
const HEAD = { cmpPart: [0, 0, 1, 0] };
const EAR_INSIDE = { cmpPart: [1, 0, 1, 0], cmpRest: [0.036, 0.283, 0.213], restNormal: [0.5, 0, 0.85], normal: [0.5, 0, 0.85] };

/** Le poil en un point : longueur, relevé, et sens (unité). */
const reader = (breed, options) => {
  const at = catHairAt(plan(breed), LAND, options);
  return (o) => {
    const hair = at(point(o));
    return hair && { ...hair, dir: hair.dir.clone().normalize() };
  };
};

describe('poil des races de chats', () => {
  it('toutes les races ont des mèches, sauf le sphynx', () => {
    expect(plan('sphynx')).toBeNull();
    for (const breed of HAIRED) expect(plan(breed)?.body, breed).toBeGreaterThan(0.008);
  });

  it('collerette, culottes, panache et touffes entre les doigts : les poils longs seulement', () => {
    const european = plan('europeen');
    for (const breed of LONG_HAIRED) {
      const { chest, body, leg, tail, toe } = plan(breed);
      expect(chest, breed).toBeGreaterThan(body);
      expect(body, breed).toBeGreaterThan(2 * leg);
      expect(tail, breed).toBeGreaterThan(2 * european.tail);
      expect(toe, breed).toBeGreaterThan(0.008);
    }
    expect(european.toe).toBe(0);
    for (const breed of ['maine_coon', 'norvegien']) expect(plan(breed).tuft, breed).toBeGreaterThan(0.015);
    expect(plan('ragdoll').tuft).toBe(0);
  });

  it('peluche dressée du british, poil ras du siamois et de l\'abyssin, laine du devon rex', () => {
    const european = plan('europeen');
    for (const breed of ['british', 'chartreux', 'scottish_fold']) expect(plan(breed).lift, breed).toBeGreaterThan(2 * european.lift);
    for (const breed of ['siamois', 'abyssin']) {
      expect(plan(breed).body, breed).toBeLessThan(0.7 * european.body);
      expect(plan(breed).lift, breed).toBeLessThan(european.lift);
    }
    expect(plan('devon_rex').kind).toBe(CARD_KIND.wool);
    expect(european.kind).toBe(CARD_KIND.short);
  });
});

describe('poil en chaque point du chat', () => {
  it('rien sur l\'œil, la truffe, la bouche, les coussinets et la pointe de la conque', () => {
    const read = reader('europeen');
    expect(read({ ...HEAD, cmpRest: [0.03, 0.262, 0.23] })).not.toBeNull();
    expect(read({ ...HEAD, cmpRest: [LAND.eyeX, LAND.eyeY, LAND.eyeZ + 0.012] })).toBeNull();
    expect(read({ ...HEAD, cmpRest: [0, 0.2252, 0.2932] })).toBeNull();
    expect(read({ ...HEAD, cmpRest: [0.001, 0.2172, 0.288] })).toBeNull();
    expect(read({ cmpPart: [0, 0, 0, 1], cmpRest: [0.03, 0.003, 0.16], normal: [0, -1, 0] })).toBeNull();
    expect(read({ ...EAR_INSIDE, cmpRest: [0.0485, 0.307, 0.211] })).toBeNull();
  });

  it('vers l\'arrière sur le dos, vers le bas au poitrail et le long des pattes, vers le bout de la queue', () => {
    const read = reader('europeen');
    expect(read({ cmpRest: [0, 0.246, 0.08], normal: [0, 1, 0] }).dir.z).toBeLessThan(-0.9);
    expect(read({ cmpRest: [0, 0.18, 0.2], normal: [0, 0, 1] }).dir.y).toBeLessThan(-0.85);
    expect(read({ cmpPart: [0, 0, 0, 1], cmpRest: [0.03, 0.07, 0.15] }).dir.y).toBeLessThan(-0.85);
    expect(read({ cmpPart: [0, 1, 0, 0], cmpRest: [0, 0.2, -0.18] }).dir.z).toBeLessThan(-0.9);
  });

  it('autour de l\'œil, le poil s\'en écarte : aucune mèche en travers du regard', () => {
    const read = reader('europeen');
    for (let a = 0; a < 2 * Math.PI; a += Math.PI / 6) {
      const [x, y] = [Math.cos(a), Math.sin(a)];
      const hair = read({ ...HEAD, cmpRest: [LAND.eyeX + x * 1.2 * LAND.eyeR, LAND.eyeY + y * 1.2 * LAND.eyeR, LAND.eyeZ], normal: [0, 0, 1] });
      expect(hair.dir.x * x + hair.dir.y * y, `angle ${a.toFixed(1)}`).toBeGreaterThan(0);
    }
  });

  it('oreille : ras et vers la pointe au dos, de longs poils sortent du bord intérieur', () => {
    const read = reader('europeen');
    const back = read({ cmpPart: [1, 0, 1, 0], cmpRest: [0.045, 0.29, 0.205], restNormal: [0, 0, -1], normal: [0, 0, -1] });
    const inside = read(EAR_INSIDE);
    expect(back.len).toBeLessThan(0.008);
    expect(back.dir.y).toBeGreaterThan(0.9);
    expect(inside.len).toBeGreaterThan(2 * back.len);
    expect(inside.dir.x).toBeGreaterThan(0.4);
    // (oreille droite : en miroir)
    expect(read({ ...EAR_INSIDE, cmpRest: [-0.036, 0.283, 0.213], restNormal: [-0.5, 0, 0.85] }).dir.x).toBeLessThan(-0.4);
  });

  it('coupe du salon : chaque zone garde la part de poil de la coupe, sans jamais finir nue', () => {
    expect(catTrim([-0.02, 0, -0.005, 0.02], 0.01)).toEqual({ trunk: 0.2, ruff: 1, leg: 0.5, tail: 1.3 });
    const trim = { trunk: 0.5, ruff: 1, leg: 1, tail: 1 };
    const [whole, cut] = [reader('persan'), reader('persan', { trim })];
    expect(cut({}).len).toBeCloseTo(whole({}).len / 2, 6);
    expect(cut({ cmpPart: [0, 1, 0, 0] }).len).toBeCloseTo(whole({ cmpPart: [0, 1, 0, 0] }).len, 6);
  });
});

/** Une rigole de peau de 1 m sur 1 m : plate jusqu'à z = 0, puis en pente montante vers -z ; deux os, un par moitié. */
function bentPlate() {
  const geo = new THREE.PlaneGeometry(1, 1, 48, 48).rotateX(-Math.PI / 2);
  const { position } = geo.attributes;
  const bones = new Uint16Array(position.count * 4);
  const weights = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    if (z < 0) position.setY(i, -0.6 * z);
    bones.set([0, 1, 0, 0], i * 4);
    const share = THREE.MathUtils.clamp(0.5 - z, 0, 1);
    weights.set([1 - share, share, 0, 0], i * 4);
  }
  geo.computeVertexNormals();
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  return geo;
}

describe('mèches semées (furSow.js, furLay.js)', () => {
  const hair = { len: 0.02, width: 0.006, dir: new THREE.Vector3(0, 0, -1), lift: 0.1, kind: CARD_KIND.short };

  it('dense : plus de mèches là où on en demande plus', () => {
    const at = ({ position: [x] }) => ({ ...hair, dense: x > 0 ? 3 : 1 });
    const xs = sowCards(bentPlate(), { at, count: 800 }).map((r) => r.skin.position[0]);
    const right = xs.filter((x) => x > 0).length;
    expect(right / (xs.length - right)).toBeGreaterThan(2.4);
    expect(right / (xs.length - right)).toBeLessThan(3.6);
  });

  it('la mèche épouse la peau qu\'elle longe et en prend la couleur ; droite, elle garde celle de sa racine', () => {
    const plate = bentPlate();
    const roots = sowCards(plate, { at: () => ({ ...hair, len: 0.028 }), count: 20000 });
    const { geo: straight } = cardGeometry(roots);
    const { geo: held } = cardGeometry(roots, { skin: new FurSkin(plate), flow: 1 });
    const tint = (geo, v) => geo.attributes.cardAt.getX(v) + geo.attributes.cardAt.getY(v) * 10;
    const under = (geo) => {
      let low = 0;
      for (let v = 4; v < geo.attributes.position.count; v += 6) {
        const { position } = geo.attributes;
        const z = position.getZ(v);
        if (z < 0 && position.getY(v) < -0.6 * z - 1e-3) low++;
      }
      return low;
    };
    let followed = 0;
    for (let first = 0; first < 600; first += 6) {
      expect(tint(straight, first + 4)).toBe(tint(straight, first));
      if (tint(held, first + 4) !== tint(held, first)) followed++;
    }
    expect(followed).toBeGreaterThan(60);
    // (au pied de la pente, les mèches droites s'enfoncent dans la peau ; celles qui la suivent, presque jamais)
    expect(under(straight)).toBeGreaterThan(50);
    expect(under(held)).toBeLessThan(0.3 * under(straight));
  });
});

describe('chat vu de près', () => {
  let gltf;
  beforeAll(async () => {
    gltf = await loadRealCatGltf('adult');
  }, 180000);
  const before = { quality: gfx.quality, msaa: gfx.msaa };
  afterEach(() => Object.assign(gfx, before));
  const cat = (breed, stage = 'adult') => buildRealCatModel({ ...resolveLook('cat', breed, 0), breed, seed: 4242 }, stage, gltf);

  it('téléphone : des mèches dans les gros plans seulement, liées au squelette, sans ombre portée', () => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    const model = cat('europeen');
    expect(model.cards ?? null).toBeNull();
    model.setFurCloseUp(true);
    const { mesh, shape } = model.cards;
    expect(shape.count).toBeGreaterThan(12000);
    expect(shape.geo.index.count / 3).toBeLessThan(45000);
    expect(mesh.skeleton).toBe(model.skeleton);
    expect(mesh.castShadow).toBe(false);
    expect(model.bounds.meshes).toContain(mesh);
    model.setFurCloseUp(false);
    expect(model.cards).toBeNull();
    expect(model.bounds.meshes).not.toContain(mesh);
    model.dispose();
  });

  it('qualité haute : les mèches remplacent les couches et les pinceaux', () => {
    Object.assign(gfx, { quality: 'high', msaa: true });
    const model = cat('maine_coon');
    const layers = () => model.bounds.meshes.filter((m) => m !== model.cards?.mesh && m.renderOrder > 0 && m.visible).length;
    const far = layers();
    expect(far).toBeGreaterThan(0);
    model.setFurCloseUp(true);
    expect(layers()).toBe(0);
    model.setLod(1);
    expect(model.cards.isHidden).toBe(true);
    model.setLod(0);
    expect(model.cards.isHidden).toBe(false);
    model.setFurCloseUp(false);
    expect(layers()).toBe(far);
    model.dispose();
  });

  it('appareil trop lent, ou sphynx : aucune mèche', () => {
    Object.assign(gfx, { quality: 'low', msaa: false });
    const slow = cat('europeen');
    slow.setFurCloseUp(true);
    expect(slow.cards).toBeNull();
    slow.dispose();
    gfx.msaa = true;
    const bare = cat('sphynx');
    bare.setFurCloseUp(true);
    expect(bare.cards).toBeNull();
    bare.dispose();
  });

  it('coupe du salon : mèches plus courtes ; robe changée ou mouillée : repeinte', () => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    const model = cat('persan');
    model.setFurCloseUp(true);
    const width = () => {
      const { geo } = model.cards.shape;
      geo.computeBoundingBox();
      return geo.boundingBox.max.x - geo.boundingBox.min.x;
    };
    const full = width();
    model.setCut('tonte');
    expect(width()).toBeLessThan(full - 0.01);
    model.cards.painted = model.cards.stamp();
    model.uniforms.cWet.value = 1;
    expect(model.cards.painted).not.toBe(model.cards.stamp());
    model.cards.painted = model.cards.stamp();
    model.setCoat({ ...resolveLook('cat', 'persan', 1), breed: 'persan' });
    expect(model.cards.painted).toBeNull();
    model.dispose();
  });
});
