// Corps souple des personnages (avatarBody.js) : les os du GLB suivent les groupes du squelette du jeu, sans
// décalage au repos, et l'épaule monte quand le bras se lève. Le fichier du corps est crédité (CC0, Quaternius).
import fs from 'node:fs';

import * as THREE from 'three';
import { describe, it, expect } from 'vitest';

import { MODELS } from '../src/game/assets.js';
import { gfx } from '../src/game/gfx.js';
import { attachAvatarBody, updateAvatarBody, bodyKind, bodyModelKey, AVATAR_BODY_KEY, BODY_KEYS } from '../src/game/models/avatarBody.js';
import { CHARACTERS, DRAWN, PLAYER_CHARACTERS, TEEN_CHARACTERS, characterKey, characterOf } from '../src/game/models/avatarCharacters.js';
import { LID_CLOSED } from '../src/game/models/avatarRig.js';
import { MODEL_CREDITS } from '../src/ui/credits.js';

const LOOK = { skin: 0xe8b796, hair: 0x3b2a20, hairStyle: 'short', top: 0x3f7cc4, bottom: 0x2b3550, shoes: 0x3b2a1e };

/** Groupes du squelette du jeu (mêmes pivots que buildAvatar). */
function mockAvatar() {
  const g = (parent, x, y, z) => {
    const o = new THREE.Group();
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const root = new THREE.Group();
  const torso = g(root, 0, 0.82, 0);
  const chest = g(torso, 0, -0.82, 0);
  const head = g(torso, 0, 0.71, 0);
  const a = { root, torso, chest, head, legs: [], knees: [], ankles: [], arms: [], elbows: [], hands: [] };
  for (const s of [1, -1]) {
    const hip = g(root, s * 0.095, 0.82, 0);
    const knee = g(hip, 0, -0.4, 0);
    a.legs.push(hip);
    a.knees.push(knee);
    a.ankles.push(g(knee, 0, -0.36, 0));
    const sh = g(torso, s * 0.19, 0.48, 0);
    const el = g(sh, 0, -0.27, 0);
    a.arms.push(sh);
    a.elbows.push(el);
    a.hands.push(g(el, 0, -0.26, 0.005));
  }
  return a;
}

/** Petit GLB de test : quelques os aux articulations du corps du jeu, et un maillage à deux sommets par os. */
function fakeGltf() {
  const scene = new THREE.Group();
  const bones = {};
  const bone = (name, parent, x, y, z) => {
    const b = new THREE.Bone();
    b.name = name;
    const pw = parent ? parent.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
    b.position.set(x - pw.x, y - pw.y, z - pw.z);
    (parent ?? scene).add(b);
    parent?.updateMatrixWorld(true);
    b.updateMatrixWorld(true);
    bones[name] = b;
    return b;
  };
  const root = bone('root', null, 0, 0, 0);
  const pelvis = bone('pelvis', root, 0, 0.81, 0);
  const sp3 = bone('spine_03', pelvis, 0, 1.15, 0);
  const neck = bone('neck_01', sp3, 0, 1.36, 0);
  bone('Head', neck, 0, 1.46, 0);
  for (const [s, side] of [[1, 'l'], [-1, 'r']]) {
    const cl = bone(`clavicle_${side}`, sp3, s * 0.03, 1.3, 0);
    const ua = bone(`upperarm_${side}`, cl, s * 0.165, 1.3, 0);
    const la = bone(`lowerarm_${side}`, ua, s * 0.165, 1.03, 0);
    bone(`hand_${side}`, la, s * 0.165, 0.805, 0);
    const th = bone(`thigh_${side}`, pelvis, s * 0.095, 0.82, 0);
    const ca = bone(`calf_${side}`, th, s * 0.095, 0.42, 0);
    bone(`foot_${side}`, ca, s * 0.095, 0.06, 0);
  }
  scene.updateMatrixWorld(true);
  const list = Object.values(bones);
  const geo = new THREE.BufferGeometry();
  const pos = [];
  const idx = [];
  const wts = [];
  list.forEach((b, i) => {
    const p = b.getWorldPosition(new THREE.Vector3());
    pos.push(p.x, p.y, p.z, p.x + 0.01, p.y - 0.02, p.z);
    idx.push(i, 0, 0, 0, i, 0, 0, 0);
    wts.push(1, 0, 0, 0, 1, 0, 0, 0);
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
  const mats = ['skin', 'top'].map((n) => Object.assign(new THREE.MeshStandardMaterial(), { name: n }));
  const mesh = new THREE.SkinnedMesh(geo, mats[1]);
  mesh.name = 'Body';
  scene.add(mesh);
  mesh.bind(new THREE.Skeleton(list));
  const low = new THREE.SkinnedMesh(geo, mats[0]);
  low.name = 'BodyLow';
  scene.add(low);
  low.bind(mesh.skeleton);
  return { scene, bones };
}

const bonePos = (a, name) => {
  a.root.updateMatrixWorld(true);
  return a.body.skeleton.getBoneByName(name).getWorldPosition(new THREE.Vector3());
};

describe('corps souple des personnages', () => {
  it('au repos, les os restent où ils étaient : le maillage ne bouge pas en se posant sur le squelette du jeu', () => {
    const a = mockAvatar();
    expect(attachAvatarBody(a, LOOK, null, fakeGltf())).toBe(true);
    expect(bonePos(a, 'calf_l').distanceTo(new THREE.Vector3(0.095, 0.42, 0))).toBeLessThan(1e-6);
    expect(bonePos(a, 'hand_r').distanceTo(new THREE.Vector3(-0.165, 0.805, 0))).toBeLessThan(1e-6);
    expect(a.body.lod.levels.length).toBeGreaterThan(0);
  });

  it('les os suivent les groupes animés (genou plié, bras levé, buste penché)', () => {
    const a = mockAvatar();
    // (posé pendant une animation : les rotations en cours ne faussent pas l'accroche)
    a.knees[0].rotation.x = 0.4;
    attachAvatarBody(a, LOOK, null, fakeGltf());
    a.knees[0].rotation.x = 1.2;
    a.root.updateMatrixWorld(true);
    const foot = bonePos(a, 'foot_l');
    const ankle = a.ankles[0].getWorldPosition(new THREE.Vector3());
    expect(foot.distanceTo(ankle)).toBeLessThan(0.01);
    a.torso.rotation.x = 0.3;
    const elbowGroup = a.elbows[1].getWorldPosition(new THREE.Vector3());
    expect(bonePos(a, 'lowerarm_r').distanceTo(elbowGroup)).toBeLessThan(0.03);
  });

  it('le haut du cou suit la tête (elle tourne ou se penche, le cou se plie), sa base reste sur le buste', () => {
    const a = mockAvatar();
    attachAvatarBody(a, LOOK, null, fakeGltf());
    const neck = bonePos(a, 'neck_01').clone();
    const top = bonePos(a, 'Head').clone();
    a.head.rotation.x = 0.5;
    expect(bonePos(a, 'neck_01').distanceTo(neck)).toBeLessThan(1e-6);
    expect(bonePos(a, 'Head').distanceTo(top)).toBeGreaterThan(0.02);
  });

  it("l'épaule monte avec le bras levé au-dessus de l'horizontale, pas le bras pendant", () => {
    const a = mockAvatar();
    attachAvatarBody(a, LOOK, null, fakeGltf());
    const cl = a.body.skeleton.getBoneByName('clavicle_l');
    const rest = cl.quaternion.clone();
    updateAvatarBody(a);
    expect(cl.quaternion.angleTo(rest)).toBeLessThan(1e-6);
    a.arms[0].rotation.z = 2.6; // bras gauche levé (salut)
    updateAvatarBody(a);
    expect(cl.quaternion.angleTo(rest)).toBeGreaterThan(0.2);
  });

  it('les couleurs du personnage vont sur ses matières (peau unie, compensée seulement avec une texture de détail)', () => {
    const a = mockAvatar();
    attachAvatarBody(a, LOOK, null, fakeGltf());
    expect(a.body.materials.top.color.getHex()).toBe(new THREE.Color(LOOK.top).getHex());
    expect(a.body.materials.skin.color.getHex()).toBe(new THREE.Color(LOOK.skin).getHex());
    const g = fakeGltf();
    g.scene.traverse((o) => {
      if (o.name === 'Body') o.material = Object.assign(new THREE.MeshStandardMaterial({ map: new THREE.Texture() }), { name: 'skin' });
    });
    const b = mockAvatar();
    attachAvatarBody(b, LOOK, null, g);
    expect(b.body.materials.skin.color.r).toBeGreaterThan(new THREE.Color(LOOK.skin).r);
  });

  it("trois corps : l'enfant par défaut (l'avatar du joueur), la femme et l'homme pour les adultes", () => {
    expect(bodyKind(LOOK)).toBe('child');
    expect(bodyKind({ ...LOOK, body: 'woman' })).toBe('woman');
    expect(bodyKind({ ...LOOK, body: 'man' })).toBe('man');
    expect(bodyKind({ ...LOOK, body: 'robot' })).toBe('child');
    expect(Object.keys(BODY_KEYS).sort()).toEqual(['child', 'man', 'woman']);
  });

  it('les GLB des corps sont légers, dans la liste des modèles et crédités (CC0, Quaternius)', () => {
    expect(MODELS[AVATAR_BODY_KEY]).toBe('avatar_body.glb');
    const c = MODEL_CREDITS.find((x) => x.id === 'avatar_body');
    const credits = fs.readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8');
    for (const key of Object.values(BODY_KEYS)) {
      const file = MODELS[key];
      expect(file).toBe(`${key}.glb`);
      const size = fs.statSync(new URL(`../public/models/${file}`, import.meta.url)).size;
      expect(size).toBeLessThan(300 * 1024);
      expect(c.file).toContain(file);
      expect(credits).toContain(file);
    }
    expect(c.author).toBe('Quaternius');
    expect(c.license.name).toBe('CC0 1.0');
    expect(fs.existsSync(new URL('../public/models/LICENSES/quaternius-universal-base-characters.txt', import.meta.url))).toBe(true);
  });
});

/** GLB réaliste de test : celui de fakeGltf, avec les yeux, les paupières et les repères de tools/personnage-reel. */
function fakeRealGltf() {
  const g = fakeGltf();
  const head = g.bones.Head;
  const add = (name, x, y, z) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y - 1.46, z);
    head.add(b);
    return b;
  };
  add('eye_l', 0.03, 1.55, 0.06);
  add('eye_r', -0.03, 1.55, 0.06);
  add('lid_l', 0.03, 1.56, 0.07);
  add('lid_r', -0.03, 1.56, 0.07);
  add('lidlow_l', 0.03, 1.545, 0.07);
  add('lidlow_r', -0.03, 1.545, 0.07);
  g.scene.updateMatrixWorld(true);
  const mesh = g.scene.getObjectByName('Body');
  const bones = [...mesh.skeleton.bones, ...['eye_l', 'eye_r', 'lid_l', 'lid_r', 'lidlow_l', 'lidlow_r'].map((n) => head.getObjectByName(n))];
  const skel = new THREE.Skeleton(bones);
  mesh.bind(skel);
  g.scene.getObjectByName('BodyLow').bind(skel);
  mesh.material.name = 'body';
  g.scene.userData.rbx = JSON.stringify({ shoulder: [0.15, 1.3, -0.05], head: [0, 1.42, -0.05], eyes: [0.03, 1.55, 0.06], top: 1.67, scale: 1.1 });
  return g;
}

describe('personnages réalistes (Microsoft Rocketbox)', () => {
  it("une apparence sans choix prend toujours le même personnage, de son âge ; « Dessiné » garde l'ancien", () => {
    const girl = { ...LOOK, hairStyle: 'ponytail' };
    expect(characterOf(girl)).toBe('fille1');
    expect(characterOf(LOOK)).toBe('garcon1');
    expect(characterOf({ ...LOOK, skin: 0x5a3a28 })).toBe('garcon2');
    expect(characterOf({ ...LOOK, character: 'fille2' })).toBe('fille2');
    expect(characterOf({ ...LOOK, character: DRAWN })).toBe(null);
    const woman = { ...LOOK, body: 'woman' };
    expect(CHARACTERS[characterOf(woman, 'woman')].body).toBe('woman');
    expect(characterOf(woman, 'woman')).toBe(characterOf({ ...woman }, 'woman'));
    expect(CHARACTERS[characterOf({ ...LOOK, body: 'man' }, 'man')].body).toBe('man');
    expect(bodyModelKey(girl)).toBe('human_fille1');
    expect(bodyModelKey({ ...LOOK, character: DRAWN })).toBe(AVATAR_BODY_KEY);
    expect(bodyModelKey('woman')).toBe(BODY_KEYS.woman);
    for (const id of [...TEEN_CHARACTERS, ...PLAYER_CHARACTERS]) expect(CHARACTERS[id].body).toBe('child');
  });

  it('sa tête remplace la tête sculptée : épaules à sa place, yeux qui regardent, paupières qui clignent', () => {
    const a = mockAvatar();
    expect(attachAvatarBody(a, LOOK, null, fakeRealGltf())).toBe(true);
    expect(a.arms[0].position.x).toBeCloseTo(0.15);
    expect(a.arms[1].position.z).toBeCloseTo(-0.05);
    expect(a.head.scale.x).toBeGreaterThan(0.5);
    expect(a.head.scale.x).toBeLessThan(1);
    expect(a.hairTail).toBe(null);
    // Au repos, l'œil reste où il était.
    expect(bonePos(a, 'eye_l').distanceTo(new THREE.Vector3(0.03, 1.55, 0.06))).toBeLessThan(1e-6);
    const before = bonePos(a, 'eye_l').clone();
    a.eyeBalls[0].rotation.set(0.3, 0.3, 0);
    a.root.updateMatrixWorld(true);
    // (l'os tourne sur place : son centre ne bouge pas, son orientation si)
    expect(bonePos(a, 'eye_l').distanceTo(before)).toBeLessThan(1e-6);
    const lid = a.body.skeleton.getBoneByName('lid_l');
    const open = lid.position.y;
    a.lids.forEach((l) => { l.rotation.x = LID_CLOSED; });
    updateAvatarBody(a);
    expect(open - lid.position.y).toBeGreaterThan(0.01);
    expect(a.body.materials.body.name).toBe('body');
  });

  it("les mèches n'écrivent pas leur alpha dans l'image (pas de points clairs au bord, sur téléphone)", () => {
    const { msaa } = gfx;
    const gltf = fakeRealGltf();
    const body = gltf.scene.getObjectByName('Body');
    const hair = new THREE.SkinnedMesh(body.geometry, Object.assign(new THREE.MeshStandardMaterial(), { name: 'hair' }));
    hair.name = 'BodyHair';
    gltf.scene.add(hair);
    hair.bind(body.skeleton);
    try {
      gfx.msaa = true;
      const hairOf = (look) => {
        const a = mockAvatar();
        attachAvatarBody(a, look, null, gltf);
        return a.body.materials.hair;
      };
      const m = hairOf(LOOK);
      expect(m.alphaToCoverage).toBe(true);
      expect([m.blendSrc, m.blendDst, m.blendSrcAlpha, m.blendDstAlpha]).toEqual([THREE.OneFactor, THREE.ZeroFactor, THREE.ZeroFactor, THREE.OneFactor]);
      // Écran du personnage : toile transparente posée sur la page, les mèches y gardent leur alpha.
      const page = hairOf({ ...LOOK, closeUp: true });
      expect(page.alphaToCoverage).toBe(true);
      expect(page.blending).toBe(THREE.NormalBlending);
    } finally {
      gfx.msaa = msaa;
    }
  });

  it('les GLB des personnages réalistes sont dans la liste des modèles, assez légers et crédités (MIT, Microsoft)', () => {
    const c = MODEL_CREDITS.find((x) => x.id === 'humans');
    const credits = fs.readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8');
    const lic = fs.readFileSync(new URL('../public/models/LICENSES/microsoft-rocketbox-humains.txt', import.meta.url), 'utf8');
    for (const id of Object.keys(CHARACTERS)) {
      const file = MODELS[characterKey(id)];
      expect(file).toBe(`human_${id}.glb`);
      const size = fs.statSync(new URL(`../public/models/${file}`, import.meta.url)).size;
      // (les ados : masques, mèches et visage en 2048 ; seul le personnage choisi est chargé)
      expect(size).toBeLessThan((CHARACTERS[id].teen ? 1200 : 450) * 1024);
      expect(c.file).toContain(file);
      expect(credits).toContain(file);
      expect(lic).toContain(file);
    }
    expect(c.license.name).toBe('MIT');
    expect(c.notice).toContain('2020 Microsoft');
    expect(c.licenseText).toContain('Permission is hereby granted, free of charge');
    expect(lic).toContain('Permission is hereby granted, free of charge');
  });
});
