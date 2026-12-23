// Pelage en mèches des gros plans (src/game/models/furSow.js, furLay.js, furTrace.js, furSkin.js, furCardShader.js,
// furCards.js, dogCards.js) : semis sur la peau, géométrie des mèches, matières tirées de celle du pelage, peau à l'ombre du
// poil, et poil de chaque race de chien.
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { dogCardPlan } from '../src/game/models/dogCardPlan.js';
import { dogHairAt } from '../src/game/models/dogCards.js';
import { buildRealDogModel } from '../src/game/models/dogReal.js';
import { bareCoat, cardMaterial, cardPaint, shadeCoat } from '../src/game/models/furCardShader.js';
import { cardGeometry } from '../src/game/models/furLay.js';
import { FurSkin, shadeSkin } from '../src/game/models/furSkin.js';
import { CARD_KIND, CARD_KINDS, TINT_WIDTH, sowCards } from '../src/game/models/furSow.js';
import { resolveLook } from '../src/sim/animal.js';
import { dogBuild, dogModelOf } from '../src/sim/dogLook.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

vi.setConfig({ testTimeout: 180000 });

const half = THREE.DataUtils.fromHalfFloat;

/** Une plaque de peau de 1 m sur 1 m (y = 0, normale vers le haut), partagée entre deux os le long de x. */
function skinPlate(segments = 8) {
  const geo = new THREE.PlaneGeometry(1, 1, segments, segments).rotateX(-Math.PI / 2);
  const { count } = geo.attributes.position;
  const bones = new Uint16Array(count * 4);
  const weights = new Float32Array(count * 4);
  const zone = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const u = geo.attributes.position.getX(i) + 0.5;
    bones.set([0, 1, 0, 0], i * 4);
    weights.set([1 - u, u, 0, 0], i * 4);
    zone.set([u, 0.25, 1, 0], i * 4);
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  geo.setAttribute('cmpPart', new THREE.BufferAttribute(zone, 4));
  return geo;
}

const backward = new THREE.Vector3(0, 0, -1);
const evenHair = () => ({ len: 0.04, width: 0.012, dir: backward, lift: 0.3, kind: CARD_KIND.long });

describe('semis des mèches', () => {
  it('mèches réparties sur la peau, toujours les mêmes pour la même graine', () => {
    const geo = skinPlate();
    const roots = sowCards(geo, { at: evenHair, count: 400, seed: 3 });
    expect(roots).toHaveLength(400);
    const quarters = [0, 0, 0, 0];
    for (const { skin: { position: [x, y, z] } } of roots) {
      expect(Math.abs(y)).toBeLessThan(1e-6);
      quarters[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)]++;
    }
    for (const n of quarters) expect(n).toBeGreaterThan(80);
    expect(sowCards(geo, { at: evenHair, count: 400, seed: 3 })[7].skin).toEqual(roots[7].skin);
    expect(sowCards(geo, { at: evenHair, count: 400, seed: 4 })[7].skin).not.toEqual(roots[7].skin);
  });

  it('pas de mèche sur la peau nue ; plus serrées là où le poil est court', () => {
    const geo = skinPlate(16);
    const at = ({ position: [x] }) => (x < 0 ? null : { ...evenHair(), len: x > 0.25 ? 0.02 : 0.04, width: x > 0.25 ? 0.006 : 0.012 });
    const xs = sowCards(geo, { at, count: 600 }).map((r) => r.skin.position[0]);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(xs.filter((x) => x > 0.25).length).toBeGreaterThan(2 * xs.filter((x) => x < 0.25).length);
    expect(sowCards(geo, { at: () => null, count: 600 })).toBeNull();
  });
});

describe('géométrie des mèches', () => {
  const roots = () => sowCards(skinPlate(), { at: evenHair, count: 150 });

  it('chaque mèche garde les os et les zones de la peau à sa racine', () => {
    const sown = roots();
    const { geo, count } = cardGeometry(sown, { keep: ['cmpPart'] });
    expect(count).toBe(150);
    const { cmpPart, skinWeight, position } = geo.attributes;
    expect(position.count).toBe(150 * 8); // (quatre rangs de deux sommets : poil long)
    for (const card of [0, 60, 149]) for (let v = card * 8; v < card * 8 + 8; v++) {
      // (somme juste : sinon la mèche glisserait vers l'origine)
      const w = [...skinWeight.array.slice(v * 4, v * 4 + 4)];
      expect(w.reduce((t, x) => t + x, 0)).toBe(255);
      // (vraies demi-précisions : lues à zéro, une mèche de la tête respirait avec le ventre)
      [...cmpPart.array.slice(v * 4, v * 4 + 4)].forEach((x, c) => expect(half(x)).toBeCloseTo(sown[card].skin.cmpPart[c], 2));
    }
  });

  it('racine dans la peau, pointe au-dessus, couchée dans le sens du poil, dans la case de son genre', () => {
    const { geo } = cardGeometry(roots());
    const { position, uv } = geo.attributes;
    for (let first = 0; first < position.count; first += 8) {
      const middle = (row, axis) => (position.getComponent(first + row * 2, axis) + position.getComponent(first + row * 2 + 1, axis)) / 2;
      expect(middle(0, 1)).toBeLessThan(0);
      expect(middle(3, 1)).toBeGreaterThan(0.001);
      expect(middle(3, 2)).toBeLessThan(middle(0, 2) - 0.015);
      for (let v = first; v < first + 8; v++) {
        const line = (1 - uv.getY(v)) * CARD_KINDS;
        expect(Math.floor(line)).toBe(CARD_KIND.long);
      }
    }
  });

  it('moins de sommets pour un poil court ; un point de couleur par mèche', () => {
    const short = sowCards(skinPlate(), { at: () => ({ ...evenHair(), len: 0.012, width: 0.006, kind: CARD_KIND.short }), count: 150 });
    const { geo, points, rows } = cardGeometry(short);
    expect(geo.attributes.position.count).toBe(150 * 4);
    expect(rows).toBe(Math.ceil(150 / TINT_WIDTH));
    const places = new Set(Array.from({ length: 150 }, (_, i) => `${points.attributes.bakeAt.getX(i).toFixed(4)} ${points.attributes.bakeAt.getY(i).toFixed(4)}`));
    expect(places.size).toBe(150);
  });
});

describe('options d\'une mèche', () => {
  const lay = (hair, sow = {}) => cardGeometry(sowCards(skinPlate(), { at: () => ({ ...evenHair(), ...hair }), count: 40, ...sow })).geo.attributes;
  const spread = (attr, axis, first) => Math.abs(attr.getComponent(first + 1, axis) - attr.getComponent(first, axis));
  const ofCards = (attr, fn) => Array.from({ length: attr.count / 8 }, (_, i) => fn(i * 8));
  const range = (xs) => Math.max(...xs) - Math.min(...xs);

  it('valeurs par défaut : la mèche d\'avant, à l\'identique', () => {
    const plain = lay({});
    const same = lay({ cells: 1, tone: 1, roll: 1, base: 1, bulge: 1 });
    for (const name of ['position', 'uv', 'normal', 'cardAt']) expect([...same[name].array], name).toEqual([...plain[name].array]);
  });

  it('cells : une part de la case de l\'atlas ; base : un pied étroit ; tone et deep : écart de clarté et ombre du fond', () => {
    const plain = lay({});
    const { uv, position, cardAt } = lay({ cells: 0.4, base: 0.3, tone: 0.2, deep: 0.1 });
    ofCards(uv, (o) => expect(spread(uv, 0, o)).toBeCloseTo(0.4 * spread(plain.uv, 0, o), 3));
    const widthAt = (attr, o) => Math.hypot(...[0, 1, 2].map((axis) => spread(attr, axis, o)));
    ofCards(position, (o) => {
      expect(widthAt(position, o)).toBeCloseTo(0.3 * widthAt(plain.position, o), 5);
      expect(widthAt(position, o + 4)).toBeCloseTo(widthAt(plain.position, o + 4), 5);
      expect(cardAt.getZ(o)).toBeCloseTo(0.1, 3);
    });
    expect(range(ofCards(cardAt, (o) => cardAt.getW(o)))).toBeLessThan(0.3 * range(ofCards(plain.cardAt, (o) => plain.cardAt.getW(o))));
  });

  it('cells : plusieurs touffes côte à côte, sans sortir de l\'atlas', () => {
    const { uv } = lay({ cells: 3, kind: CARD_KIND.short });
    ofCards(uv, (o) => {
      expect(spread(uv, 0, o)).toBeGreaterThan(2.8 / 8);
      for (const v of [o, o + 1]) expect(Math.abs(uv.getX(v) - 0.5)).toBeLessThanOrEqual(0.5);
    });
  });

  it('pose : la peau étirée dans la pose montrée reçoit plus de mèches', () => {
    const geo = skinPlate();
    const crouched = geo.attributes.position.clone();
    // (la moitié de droite s'étire du triple)
    for (let i = 0; i < crouched.count; i++) crouched.setX(i, crouched.getX(i) * (crouched.getX(i) > 0 ? 3 : 1));
    geo.setAttribute('crouched', crouched);
    const right = (pose) => sowCards(geo, { at: evenHair, count: 400, pose }).filter((r) => r.skin.position[0] > 0).length;
    expect(right('crouched')).toBeGreaterThan(1.3 * right(null));
  });
});

describe('mèche qui épouse la peau', () => {
  /** Une rigole : plate, puis une pente qui remonte vers -z ; os 0 devant, 1 derrière, partagés selon share(z). */
  function gutter(share) {
    const geo = skinPlate(40);
    const { position, skinWeight } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      const z = position.getZ(i);
      if (z < 0) position.setY(i, -0.7 * z);
      skinWeight.setXYZW(i, 1 - share(z), share(z), 0, 0);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const slope = (z) => (z < 0 ? -0.7 * z : 0);
  const shareOf = (z) => THREE.MathUtils.clamp(0.5 - z * 4, 0, 1);
  const crossing = (roots) => roots.map((r, i) => [r.skin.position[2], i]).filter(([z]) => z > 0.005 && z < 0.02).map(([, i]) => i);

  it('au creux du corps, elle passe au-dessus de la bosse suivante au lieu de s\'y enfoncer', () => {
    const skin = gutter(shareOf);
    const roots = sowCards(skin, { at: () => ({ ...evenHair(), lift: 0.1 }), count: 6000 });
    const sunk = (geo) => crossing(roots).filter((i) => {
      const { position } = geo.attributes;
      return position.getY(i * 8 + 6) < slope(position.getZ(i * 8 + 6));
    }).length;
    const [straight, fitted] = [null, new FurSkin(skin)].map((s) => cardGeometry(roots, { skin: s }).geo);
    expect(crossing(roots).length).toBeGreaterThan(50);
    expect(sunk(straight)).toBeGreaterThan(0.9 * crossing(roots).length);
    expect(sunk(fitted)).toBeLessThan(0.1 * crossing(roots).length);
  });

  it('sa pointe suit la peau qu\'elle recouvre, sauf si celle-ci bouge à part (elle s\'étirerait)', () => {
    const tipBones = (share) => {
      const skin = gutter(share);
      const roots = sowCards(skin, { at: () => ({ ...evenHair(), lift: 0.1 }), count: 6000 });
      const { skinWeight, skinIndex } = cardGeometry(roots, { skin: new FurSkin(skin) }).geo.attributes;
      const of = (v, bone) => [0, 1, 2, 3].reduce((t, c) => t + (skinIndex.getComponent(v, c) === bone ? skinWeight.array[v * 4 + c] : 0), 0) / 255;
      return crossing(roots).map((i) => of(i * 8 + 6, 1) - of(i * 8, 1));
    };
    const mean = (xs) => xs.reduce((t, x) => t + x, 0) / xs.length;
    expect(mean(tipBones(shareOf))).toBeGreaterThan(0.05);
    expect(mean(tipBones((z) => (z < 0 ? 1 : 0)))).toBeCloseTo(0, 5);
  });

  it('peau à l\'ombre : un peu sous un poil ras, tout à fait sous un poil long, au jour là où il n\'y en a pas', () => {
    const geo = skinPlate();
    shadeSkin(geo, ({ position: [x] }) => {
      if (x < -0.01) return null;
      return { ...evenHair(), len: x > 0.3 ? 0.05 : 0.004 };
    });
    const { furShade, position } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      if (x < -0.01) expect(furShade.getX(i)).toBe(0);
      else if (x > 0.3) expect(furShade.getX(i)).toBe(1);
      else expect(furShade.getX(i)).toBeCloseTo(0.2, 1);
    }
  });
});

describe('matières des mèches', () => {
  const compile = (m) => {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
    const sh = { uniforms: {}, vertexShader, fragmentShader };
    m.onBeforeCompile(sh, {});
    return sh;
  };
  const coat = () => {
    const m = new THREE.MeshStandardMaterial();
    m.onBeforeCompile = (sh) => {
      sh.uniforms.cRobe = { value: 1 };
      sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n// embonpoint');
      sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n// robe');
    };
    return m;
  };

  it('mèche : mêmes sommets que le pelage, découpe par l\'anticrénelage, profondeur écrite, robe lue dans son image', () => {
    const m = cardMaterial(coat(), { cardTint: { value: null } });
    const sh = compile(m);
    expect(sh.vertexShader).toContain('// embonpoint');
    expect(sh.fragmentShader).not.toContain('// robe');
    for (const part of ['vCardTint.rgb', 'discard', 'cardLook.w', 'cardLook.z', 'material.specularF90 *= 0.25', 'float roughnessFactor = mix(vCardTint.a']) expect(sh.fragmentShader).toContain(part);
    expect(sh.uniforms).toMatchObject({ cRobe: { value: 1 }, cardTint: { value: null } });
    expect(m).toMatchObject({ alphaToCoverage: true, transparent: false, depthWrite: true, side: THREE.DoubleSide });
  });

  it('peinture : la robe du pelage, sans ses mèches peintes, à la place du point', () => {
    const m = cardPaint(coat(), (uniforms) => {
      uniforms.cRobe = { value: 0 };
    });
    const sh = compile(m);
    expect(sh.fragmentShader).toContain('// robe');
    expect(sh.fragmentShader).toContain('vec3 cardCoat = diffuseColor.rgb;');
    expect(sh.fragmentShader).toContain('sqrt(clamp(cardCoat');
    expect(sh.vertexShader).toContain('gl_Position = vec4(bakeAt, 0.0, 1.0);');
    expect(sh.uniforms.cRobe.value).toBe(0);
    expect(m.customProgramCacheKey()).not.toBe(cardMaterial(coat(), {}).customProgramCacheKey());
  });

  it('peau à l\'ombre des mèches, sans que leurs matières le soient ; retirées, elle retrouve son programme', () => {
    const skin = coat();
    const [program, key] = [skin.onBeforeCompile, skin.customProgramCacheKey()];
    shadeCoat(skin);
    shadeCoat(skin);
    const shaded = compile(skin);
    expect(shaded.fragmentShader).toContain('// robe');
    expect(shaded.fragmentShader.split('varying float vFurShade;')).toHaveLength(2);
    expect(skin.customProgramCacheKey()).not.toBe(key);
    expect(compile(cardMaterial(skin, {})).vertexShader).not.toContain('furShade');
    expect(compile(cardPaint(skin)).fragmentShader).not.toContain('vFurShade');
    bareCoat(skin);
    expect(skin.onBeforeCompile).toBe(program);
    expect(skin.customProgramCacheKey()).toBe(key);
  });
});

describe('poil des chiens', () => {
  const plan = (breed) => dogCardPlan(dogBuild({ breed }));
  const LAND = { hipZ: -0.18, shZ: 0.18, bellyY: 0.26, topY: 0.56, headZ: 0.27, noseZ: 0.48, eyeX: 0.041, eyeY: 0.589, eyeZ: 0.389, elbowY: 0.21, midX: 0, nose: new THREE.Vector4(0, 0.548, 0.469, 0.024) };
  const point = (o) => ({ cmpRest: [0.03, 0.45, 0], cmpPart: [0, 0, 0, 0], cmpLow: [0, 0], normal: [1, 0, 0], uv: [0.5, 0.5], ...o });

  it('long chez le golden, mi-long chez le husky ; ras et couché chez les chiens ras, bouclé chez les frisés', () => {
    expect(plan('golden').kind).toBe(CARD_KIND.long);
    expect(plan('golden').tail).toBeGreaterThan(plan('husky').tail);
    for (const breed of ['carlin', 'dalmatien', 'labrador', 'boxer', 'whippet']) {
      expect(plan(breed).kind, breed).toBe(CARD_KIND.short);
      expect(plan(breed).body, breed).toBeLessThan(0.02);
      expect(plan(breed).lift, breed).toBeLessThan(0.2);
    }
    for (const breed of ['caniche', 'labradoodle', 'lagotto']) expect(plan(breed).isCurly, breed).toBe(true);
  });

  it('spitz : poil dressé ; yorkshire : un rideau jusqu\'au sol ; oreille droite rase, vers la pointe', () => {
    for (const breed of ['samoyede', 'spitz_nain', 'akita', 'shiba']) expect(plan(breed).lift, breed).toBeGreaterThan(plan('golden').lift);
    expect(plan('yorkshire').body).toBeGreaterThan(1.5 * plan('golden').body);
    const ear = { cmpPart: [1, 0, 0, 0], cmpRest: [0.06, 0.62, 0.3] };
    expect(dogHairAt(plan('husky'), LAND)(point(ear)).dir.y).toBeGreaterThan(0);
    expect(dogHairAt(plan('cocker'), LAND)(point(ear)).dir.y).toBeLessThan(0);
  });

  it('gorge : le poil, court sous la mâchoire, s\'allonge vers le poitrail', () => {
    const at = dogHairAt(plan('golden'), LAND);
    const len = (y) => at(point({ cmpRest: [0, y, 0.3], normal: [0, 0, 1] })).len;
    expect(len(0.45)).toBeLessThan(0.6 * len(0.36));
    // (poil ras : la même longueur partout)
    const smooth = dogHairAt(plan('boxer'), LAND);
    expect(smooth(point({ cmpRest: [0, 0.45, 0.3] })).len).toBeCloseTo(smooth(point({ cmpRest: [0, 0.36, 0.3] })).len, 6);
  });

  it('autour de l\'œil, le poil ras s\'écarte du regard', () => {
    const at = dogHairAt(plan('golden'), LAND);
    const around = [[0.02, 0], [-0.02, 0], [0, 0.026], [0, -0.026]];
    for (const [x, y] of around) {
      const hair = at(point({ cmpPart: [0, 0, 1, 0], cmpRest: [LAND.eyeX + x, LAND.eyeY + y, LAND.eyeZ + 0.016] }));
      expect(hair.len).toBeLessThan(0.012);
      expect(hair.dir.x * x + hair.dir.y * y).toBeGreaterThan(0);
    }
  });

  it('coupe du caniche : corps ras, pompons et oreilles entiers ; autre coupe : pas de pompon', () => {
    const cut = { trim: 0.2, pom: 1 };
    const ear = { cmpPart: [1, 0, 0, 0], cmpRest: [0.06, 0.55, 0.3] };
    const whole = dogHairAt(plan('caniche'), LAND)(point(ear)).len;
    expect(dogHairAt(plan('caniche'), LAND, cut)(point(ear)).len).toBeCloseTo(whole, 6);
    expect(dogHairAt(plan('caniche'), LAND, cut)(point({})).len).toBeLessThan(whole);
    expect(dogHairAt(plan('caniche'), LAND, cut)(point({ cmpPom: [0.04] })).len).toBeCloseTo(plan('caniche').pom, 6);
    expect(dogHairAt(plan('caniche'), LAND, { trim: 1, pom: 0 })(point({ cmpPom: [0.04] }))).toBeNull();
  });

  it('pas de poil sur les lèvres, les yeux, la truffe et les coussinets', () => {
    const at = dogHairAt(plan('golden'), LAND, { bare: [[0, 0, 0.2, 0.1]] });
    const head = { cmpPart: [0, 0, 1, 0] };
    expect(at(point({}))).not.toBeNull();
    expect(at(point({ ...head, cmpRest: [0.03, 0.66, 0.33] }))).not.toBeNull();
    expect(at(point({ cmpLow: [0, 1] }))).toBeNull();
    expect(at(point({ uv: [0.1, 0.05] }))).toBeNull();
    expect(at(point({ ...head, cmpRest: [LAND.eyeX, LAND.eyeY, LAND.eyeZ] }))).toBeNull();
    expect(at(point({ ...head, cmpRest: [0, 0.54, 0.47] }))).toBeNull();
    expect(at(point({ cmpPart: [0, 0, 0, 1], cmpRest: [0.05, 0.01, 0.1] }))).toBeNull();
  });

  it('poil vers l\'arrière sur le dos, vers le bas au poitrail ; franges derrière les pattes et sous la queue', () => {
    const at = dogHairAt(plan('golden'), LAND);
    const read = (o) => {
      const { len, dir } = at(point(o));
      return { len, dir: dir.clone().normalize() };
    };
    expect(read({ cmpRest: [0, 0.55, 0], normal: [0, 1, 0] }).dir.z).toBeLessThan(-0.9);
    expect(read({ cmpRest: [0, 0.4, 0.22], normal: [0, 0, 1] }).dir.y).toBeLessThan(-0.9);
    const leg = { cmpPart: [0, 0, 0, 1], cmpRest: [0.06, 0.16, 0.15] };
    expect(read({ ...leg, normal: [0, 0, -1] }).len).toBeGreaterThan(2 * read({ ...leg, normal: [0, 0, 1] }).len);
    const tail = { cmpPart: [0, 1, 0, 0], cmpRest: [0, 0.45, -0.3] };
    expect(read({ ...tail, normal: [0, -1, 0] }).len).toBeGreaterThan(1.5 * read({ ...tail, normal: [0, 1, 0] }).len);
    // (coupe du salon)
    const cut = dogHairAt(plan('golden'), LAND, { trim: 0.5 });
    expect(cut(point({})).len).toBeCloseTo(at(point({})).len / 2, 6);
  });
});

describe('chien vu de près', () => {
  let gltf;
  beforeAll(async () => {
    gltf = { shiba: await loadRealDogGltf('shiba'), jack: await loadRealDogGltf('jack') };
  }, 180000);
  const before = { quality: gfx.quality, msaa: gfx.msaa };
  afterEach(() => Object.assign(gfx, before));
  const dog = (breed) => {
    const look = { ...resolveLook('dog', breed, 0), seed: 4242 };
    return buildRealDogModel(look, breed, gltf[dogModelOf(look)]);
  };

  it('téléphone : des mèches à la place des couches, dans les gros plans seulement', () => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    const model = dog('golden');
    expect(model.cards ?? null).toBeNull();
    model.setFurCloseUp(true);
    expect(model.cards.shape.count).toBeGreaterThan(9000);
    expect(model.cards.mesh.skeleton).toBe(model.skeleton);
    expect(model.cards.mesh.castShadow).toBe(false);
    expect(model.bounds.meshes).toContain(model.cards.mesh);
    expect(model.shells.count).toBe(0);
    model.setFurCloseUp(false);
    expect(model.cards).toBeNull();
    expect(model.bounds.meshes.some((m) => m.userData.shells)).toBe(false);
    model.dispose();
  });

  it('appareil trop lent : ni mèches ni couches ; chien ras : des mèches aussi, sur une peau presque unie', () => {
    Object.assign(gfx, { quality: 'low', msaa: false });
    const slow = dog('golden');
    slow.setFurCloseUp(true);
    expect(slow.cards).toBeNull();
    expect(slow.shells.count).toBe(0);
    slow.dispose();
    gfx.msaa = true;
    const jack = dog('jack_russell');
    const relief = jack.uniforms.cReliefK.value.x;
    jack.setFurCloseUp(true);
    expect(jack.cards.shape.count).toBeGreaterThan(9000);
    expect(jack.cards.shape.geo.index.count / 3).toBeLessThan(60000);
    expect(jack.shells.count).toBe(0);
    expect(jack.uniforms.cReliefK.value.x).toBeLessThan(relief);
    jack.setFurCloseUp(false);
    expect(jack.uniforms.cReliefK.value.x).toBeCloseTo(relief, 6);
    jack.dispose();
  });

  it('oreilles droites des petits chiens (un maillage à part) : du poil au dos et au bord, aucun dans le creux', () => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    const model = dog('chihuahua');
    model.setFurCloseUp(true);
    const { cmpPart } = model.cards.shape.points.attributes;
    const { cmpLow } = model.cards.shape.points.attributes;
    let ears = 0;
    for (let i = 0; i < cmpPart.count; i++) if (cmpPart.getComponent(i, 0) > 0.9) {
      ears++;
      expect(cmpLow.getComponent(i, 1)).toBeGreaterThan(-0.31);
    }
    expect(ears).toBeGreaterThan(200);
    model.dispose();
  });

  it('coupe du salon : mèches plus courtes ; robe changée ou mouillée : repeinte', () => {
    Object.assign(gfx, { quality: 'low', msaa: true });
    const model = dog('golden');
    model.setFurCloseUp(true);
    const size = () => {
      const { boundingBox: b } = (model.cards.shape.geo.computeBoundingBox(), model.cards.shape.geo);
      return b.max.x - b.min.x;
    };
    const full = size();
    model.setCut('tonte');
    expect(size()).toBeLessThan(full - 0.01);
    model.cards.painted = model.cards.stamp();
    model.uniforms.cWet.value = 1;
    expect(model.cards.painted).not.toBe(model.cards.stamp());
    model.cards.painted = model.cards.stamp();
    model.setCoat({ ...resolveLook('dog', 'golden', 1), breed: 'golden' });
    expect(model.cards.painted).toBeNull();
    model.dispose();
  });
});
