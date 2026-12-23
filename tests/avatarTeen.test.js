// Ados personnalisables : réglages (avatarTeen.js), teinture (avatarTint.js), tenues et bombe (avatarOutfit.js,
// avatarHelmet.js), textes et portraits de l'écran (avatarEditor.js).
import * as THREE from 'three';
import { describe, it, expect } from 'vitest';

import { CHARACTERS, DRAWN, PLAYER_CHARACTERS, TEEN_CHARACTERS, characterOf, isTeen, modernAvatar } from '../src/game/models/avatarCharacters.js';
import { wearRealHelmet } from '../src/game/models/avatarHelmet.js';
import { fitBeanie, fitHelmet, outfitGeometry } from '../src/game/models/avatarOutfit.js';
import { OUTFITS, TEEN_COLORS, teenStyle } from '../src/game/models/avatarTeen.js';
import { applyTint, skinSoftness, tintMaterial } from '../src/game/models/avatarTint.js';
import { createProfile } from '../src/sim/profile.js';
import { PORTRAITS } from '../src/ui/avatarPortraits.js';
import { AVATAR_EN, AVATAR_FR } from '../src/ui/avatarTexts.js';

const TINT = {
  gain: 0.4,
  body: { top: [0.2, 0.2, 0.2], bottom: [0.1, 0.1, 0.3], shoes: [0.1, 0.1, 0.1], skin: [0.6, 0.4, 0.3] },
  head: { hair: [0.04, 0.02, 0.01], skin: [0.5, 0.3, 0.2] },
  opacity: { hair: [0.08, 0.02, 0.01] },
};

/** Maillage de test : des sommets (repère du personnage) portés par un seul os. */
function mesh(name, points, bone = 'Head') {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(points.flatMap(() => [0, 0, 1]), 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(points.flatMap(() => [0, 0, 0, 0]), 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(points.flatMap(() => [1, 0, 0, 0]), 4));
  geo.setIndex(points.map((_, i) => i));
  const b = new THREE.Bone();
  b.name = bone;
  const m = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ name }));
  m.add(b);
  m.updateMatrixWorld(true);
  m.bind(new THREE.Skeleton([b]));
  return m;
}

const at = (geo, i) => new THREE.Vector3().fromBufferAttribute(geo.attributes.position, i);

describe('réglages d\'un ado', () => {
  it('six ados (trois filles, trois garçons) ; une nouvelle partie en a un, les anciennes gardent leur choix', () => {
    expect(TEEN_CHARACTERS).toHaveLength(6);
    expect(TEEN_CHARACTERS.filter((id) => CHARACTERS[id].girl)).toHaveLength(3);
    expect(isTeen(createProfile('Léa').avatar.character)).toBe(true);
    for (const id of PLAYER_CHARACTERS) expect(characterOf({ character: id })).toBe(id);
    expect(characterOf({ character: DRAWN })).toBe(null);
    // Sans choix (parties d'avant, élèves des cours) : toujours un enfant.
    expect(isTeen(characterOf({ skin: 0xeac09f, hairStyle: 'short' }))).toBe(false);
  });

  it('une sauvegarde partielle ou abîmée retombe sur la tenue et les couleurs d\'origine', () => {
    expect(teenStyle({})).toMatchObject({ outfit: 'stable', top: null, hair: null, helmet: false });
    expect(teenStyle({ teen: { outfit: 'bikini', top: 'rouge', hair: -4, skin: 0xe0b08e } })).toMatchObject({ outfit: 'stable', top: null, hair: null, skin: 0xe0b08e });
    for (const outfit of OUTFITS) expect(teenStyle({ teen: { outfit } }).outfit).toBe(outfit);
  });

  it('portraits et textes : tous là, en français et en anglais', () => {
    for (const id of [...TEEN_CHARACTERS, ...PLAYER_CHARACTERS]) expect(PORTRAITS[id]).toMatch(/^data:image\/webp;base64,/);
    expect(Object.keys(AVATAR_EN)).toEqual(Object.keys(AVATAR_FR));
    for (const id of OUTFITS) expect(AVATAR_FR[`av_outfit_${id}`]).toBeTruthy();
  });
});

describe('teinture', () => {
  const source = (name) => Object.assign(new THREE.MeshStandardMaterial({ name }), { aoMap: new THREE.Texture(), map: new THREE.Texture() });
  const make = () => ({ body: tintMaterial(source('body'), 'body', TINT), head: tintMaterial(source('head'), 'head', TINT), hair: tintMaterial(source('hair'), 'hair', TINT) });
  const uniform = (m, k) => m.userData.tint.uniforms[k].value;

  it('le masque ne sert pas d\'occlusion, et sans choix on retrouve les moyennes d\'origine', () => {
    const mats = make();
    expect(mats.body.aoMap).toBe(null);
    expect(uniform(mats.body, 'tintMask')).toBeTruthy();
    applyTint(mats, teenStyle({}), TINT);
    expect(uniform(mats.body, 'tintR').toArray()).toEqual(TINT.body.top);
    uniform(mats.hair, 'tintR').toArray().forEach((v, i) => expect(v).toBeCloseTo(TINT.opacity.hair[i]));
    expect(uniform(mats.body, 'tintSwitch').toArray()).toEqual([0, 0, 0, 0]);
  });

  it('la tenue allume bottes, gants et manches longues ; la couleur choisie change le haut', () => {
    const mats = make();
    applyTint(mats, teenStyle({ teen: { outfit: 'riding' } }), TINT);
    expect(uniform(mats.body, 'tintSwitch').toArray()).toEqual([0, 1, 1, 0]);
    applyTint(mats, teenStyle({ teen: { outfit: 'winter', top: TEEN_COLORS.top[2] } }), TINT);
    expect(uniform(mats.body, 'tintSwitch').toArray()).toEqual([1, 0, 1, 1]);
    expect(uniform(mats.body, 'tintR').r).toBeGreaterThan(uniform(mats.body, 'tintR').g);
  });

  it('western : chemise à carreaux à manches longues et bottes, sans gants ; les autres tenues n\'ont pas de carreaux', () => {
    const mats = make();
    applyTint(mats, teenStyle({ teen: { outfit: 'western' } }), TINT);
    expect(uniform(mats.body, 'tintSwitch').toArray()).toEqual([1, 1, 0, 0]);
    expect(uniform(mats.body, 'tintPlaid')).toBe(1);
    applyTint(mats, teenStyle({ teen: { outfit: 'riding' } }), TINT);
    expect(uniform(mats.body, 'tintPlaid')).toBe(0);
  });
});

describe('tenues et bombe', () => {
  const EYES = [0.03, 1.5, 0.08];
  // Un crâne sommaire : tempes, front et nuque à hauteur de la bombe, une queue de cheval haute, une joue.
  const head = () => mesh('head', [[0.075, 1.55, 0], [-0.075, 1.55, 0], [0, 1.55, 0.09], [0, 1.55, -0.1], [0, 1.6, -0.2], [0.06, 1.44, 0.05]]);

  it('une peau choisie plus claire que l\'origine estompe les contrastes peints ; d\'origine ou plus foncée : rien', () => {
    const dark = new THREE.Color(0x593827);
    expect(skinSoftness(null, dark)).toBe(0);
    expect(skinSoftness(0x4c2e1f, dark)).toBe(0);
    expect(skinSoftness(0xe0b08e, dark)).toBeGreaterThan(0.4);
    expect(skinSoftness(0xe0b08e, dark)).toBeLessThan(1);
  });

  it('la bombe est posée au-dessus des sourcils, les cheveux qui dépassent sont rentrés, la joue ne bouge pas', () => {
    const m = head();
    const hat = fitHelmet([m], EYES);
    expect(hat.c.y).toBeGreaterThan(EYES[1]);
    expect(hat.c.y).toBeLessThan(EYES[1] + 0.06);
    const geo = outfitGeometry(m, { hat });
    expect(at(geo, 4).distanceTo(hat.c)).toBeLessThanOrEqual(Math.max(hat.r.y, hat.r.z) + 1e-3);
    expect(at(geo, 5).distanceTo(new THREE.Vector3(0.06, 1.44, 0.05))).toBeLessThan(1e-6);
    // Partagée d'une construction à l'autre, et le GLB d'origine n'est pas modifié.
    expect(outfitGeometry(m, { hat })).toBe(geo);
    expect(geo.userData.shared).toBe(true);
    expect(at(m.geometry, 4).z).toBeCloseTo(-0.2);
    expect(fitBeanie(hat).key).not.toBe(hat.key);
  });

  it('les bottes resserrent un bas de pantalon large, sans toucher la cuisse', () => {
    const m = mesh('body', [[0.2, 0.2, -0.05], [0.2, 0.6, -0.05]], 'calf_l');
    const geo = outfitGeometry(m, { outfit: 'riding', zones: true });
    expect(at(geo, 0).x).toBeLessThan(0.18);
    expect(at(geo, 1).x).toBeCloseTo(0.2);
    expect(geo.attributes.aZone.getY(0)).toBe(1);
  });

  it('bombe posée dans le repère de la tête du jeu ; un personnage dessiné garde l\'ancienne pose', () => {
    const helmet = new THREE.Group();
    expect(wearRealHelmet({ head: new THREE.Group(), realHead: null }, helmet)).toBe(null);
    const rest = new THREE.Matrix4().makeScale(0.5, 0.5, 0.5).setPosition(0, 1.4, 0);
    const a = { head: new THREE.Group(), realHead: { helmet: { c: new THREE.Vector3(0, 1.5, 0), tilt: -0.1, scale: 0.8 }, straps: null, rest } };
    expect(wearRealHelmet(a, helmet)).toBeTruthy();
    expect(helmet.position.y).toBeCloseTo(0.2);
    expect(helmet.scale.x).toBeCloseTo(1.6);
    expect(helmet.parent).toBe(a.head);
  });
});

describe('l\'ancien personnage dessiné', () => {
  it('devient l\'ado qui lui ressemble, avec ses couleurs ; les autres ne changent pas', () => {
    const old = { character: DRAWN, skin: 0xf5d3b8, hair: 0x8a5a2b, hairStyle: 'ponytail', top: 0x3f9b5b, bottom: 0x2d3a4f, shoes: 0x2b2b2b };
    expect(modernAvatar(old)).toMatchObject({ character: 'ado_fille1', teen: { top: 0x3f9b5b, bottom: 0x2d3a4f, hair: 0x8a5a2b } });
    expect(modernAvatar({ ...old, hairStyle: 'short' }).character).toBe('ado_garcon1');
    expect(modernAvatar({ ...old, hairStyle: 'short', skin: 0x4e2f1e }).character).toBe('ado_garcon2');
    const teen = { character: 'ado_fille2', teen: { top: 1 } };
    expect(modernAvatar(teen)).toBe(teen);
    expect(modernAvatar({ character: 'garcon1' }).character).toBe('garcon1');
  });
});
