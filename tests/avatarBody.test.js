// Corps souple des personnages (avatarBody.js) : les os du GLB suivent les groupes du squelette du jeu, sans
// décalage au repos, et l'épaule monte quand le bras se lève. Le fichier du corps est crédité (CC0, Quaternius).
import fs from 'node:fs';

import * as THREE from 'three';
import { describe, it, expect } from 'vitest';

import { MODELS } from '../src/game/assets.js';
import { attachAvatarBody, updateAvatarBody, bodyKind, AVATAR_BODY_KEY, BODY_KEYS } from '../src/game/models/avatarBody.js';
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
