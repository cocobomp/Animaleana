// La robe de loin d'une bête (src/game/models/farBody.js) : quand elle se met et s'enlève, ce qui la refait, ce qui l'interdit,
// et tout ce qui est rendu quand la bête s'en va. Avec les vrais modèles de chaque espèce.
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { gfx } from '../src/game/gfx.js';
import { farBodies } from '../src/game/models/farBody.js';
import { FAR_KINDS } from '../src/game/models/farBodyKinds.js';
import { bytesOf, farImages } from '../src/game/models/farBodyPack.js';
import { loadBeasts } from './fixtures/beasts.js';

const BREEDS = { horse: 'selle_francais', cow: 'normande', sheep: 'merinos', goat: 'alpine', dog: 'golden', cat: 'europeen', rabbit: 'belier' };
/** Un point de l'écran à un mètre, au téléphone (deux pixels par point). */
const PIXEL = 0.00069;
const MOST_BYTES = 600 * 1024;

describe('la robe de loin', () => {
  const { quality } = gfx;
  let build;
  beforeAll(async () => {
    gfx.quality = 'low';
    build = await loadBeasts();
  }, 120000);
  afterAll(() => { gfx.quality = quality; });

  /** Une bête à d mètres de l'œil. */
  const at = (model, d) => {
    model.root.updateMatrixWorld(true);
    const eye = new THREE.Vector3().setFromMatrixPosition(model.coatMesh.matrixWorld);
    model.far.look({ eye: eye.add(new THREE.Vector3(d, 0, 0)), pixel: PIXEL });
    return model.far.isShown;
  };
  const cook = ({ far }) => {
    far.images ??= farImages(FAR_KINDS[far.species]);
    far.served();
  };
  /** La distance à laquelle elle change de robe, en partant de from par pas de step. */
  const turnsAt = (model, from, step) => {
    const start = at(model, from);
    let d = from;
    while (at(model, d) === start && d > 1 && d < 60) d += step;
    return d;
  };

  it('chaque espèce en a une au téléphone, qui tient en 600 Ko ; aucune sur ordinateur', () => {
    for (const [species, breed] of Object.entries(BREEDS)) {
      const model = build(species, breed);
      expect(model.far, species).toBeDefined();
      expect(bytesOf(FAR_KINDS[species]), species).toBeLessThanOrEqual(MOST_BYTES);
      model.dispose();
      gfx.quality = 'high';
      const fine = build(species, breed);
      expect(fine.far, species).toBeUndefined();
      fine.dispose();
      gfx.quality = 'low';
    }
  });

  it('se met de loin une fois cuite ; un seul des deux maillages se dessine, jamais les deux', () => {
    const model = build('horse', 'selle_francais');
    const [{ mesh, twin }] = model.far.pieces;
    expect(at(model, 3)).toBe(false);
    expect(at(model, 20)).toBe(false); // (pas encore cuite : robe calculée)
    expect([mesh.visible, twin.visible, model.far.isAsking]).toEqual([true, false, true]);
    cook(model);
    expect(at(model, 20)).toBe(true);
    expect([mesh.visible, twin.visible]).toEqual([false, true]);
    expect(at(model, 3)).toBe(false);
    expect([mesh.visible, twin.visible]).toEqual([true, false]);
    model.dispose();
  });

  it('dès 7 m environ au téléphone, et ne clignote pas à la limite', () => {
    const model = build('horse', 'selle_francais');
    cook(model);
    const away = turnsAt(model, 3, 0.05);
    const back = turnsAt(model, 20, -0.05);
    expect(away).toBeGreaterThan(5.5);
    expect(away).toBeLessThan(7.5);
    expect(away - back).toBeGreaterThan(0.3);
    model.dispose();
  });

  it('avant le passage, la robe calculée a déjà partout son air de loin', () => {
    const model = build('horse', 'selle_francais');
    cook(model);
    at(model, 3);
    expect(model.far.farSoon.value).toBe(0);
    for (let d = 3; !at(model, d); d += 0.05);
    expect(model.far.farSoon.value).toBe(1);
    at(model, turnsAt(model, 20, -0.05) + 0.1);
    expect(model.far.farSoon.value).toBeGreaterThan(0.95);
    model.dispose();
  });

  it('se redemande quand la robe change : boue, tache dessinée par l\'enfant', () => {
    const model = build('horse', 'selle_francais');
    const { uniforms } = model.far.state;
    cook(model);
    const looks = (n) => { for (let i = 0; i < n; i++) at(model, 20); };
    looks(40);
    expect(model.far.isAsking).toBe(false);
    const { horseUniforms } = model.coatMesh.material.userData;
    expect(uniforms).toContain(horseUniforms.hDirt);
    horseUniforms.hDirt.value = 0.5;
    looks(40);
    expect(model.far.isAsking).toBe(true);
    expect(model.far.isShown).toBe(true); // (l'ancienne en attendant : pas de saut)
    model.dispose();
  });

  it('jamais pour une bête tenue de près, à la robe changée, ou dont la cuisson a échoué', () => {
    const model = build('dog', 'golden');
    cook(model);
    expect(at(model, 20)).toBe(true);
    model.lodHold = true;
    expect(at(model, 20)).toBe(false);
    model.lodHold = false;
    const { material } = model.coatMesh;
    model.coatMesh.material = new THREE.MeshStandardMaterial();
    expect(at(model, 20)).toBe(false);
    model.coatMesh.material = material;
    expect(at(model, 20)).toBe(true);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    model.far.fail(new Error('essai'));
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
    expect(at(model, 20)).toBe(false);
    model.dispose();
  });

  it('contexte rendu : robe calculée, le temps de recuire', () => {
    const model = build('cat', 'europeen');
    cook(model);
    expect(at(model, 20)).toBe(true);
    model.far.spoil();
    expect(at(model, 20)).toBe(false);
    expect(model.far.isAsking).toBe(true);
    cook(model);
    expect(at(model, 20)).toBe(true);
    model.dispose();
  });

  it('la bête s\'en va : images, matière et second maillage sont rendus', () => {
    const before = farBodies.size;
    const model = build('dog', 'jack_russell');
    expect(farBodies.size).toBe(before + 1);
    cook(model);
    at(model, 20);
    const { far } = model;
    const freed = [];
    for (const image of Object.values(far.images)) image.addEventListener('dispose', () => freed.push(image));
    far.far.addEventListener('dispose', () => freed.push(far.far));
    const twins = far.pieces.map(({ twin }) => twin);
    model.dispose();
    expect(freed).toHaveLength(5);
    expect(farBodies.size).toBe(before);
    for (const twin of twins) expect(twin.parent).toBeNull();
    for (const { mesh } of far.pieces) expect(mesh.visible).toBe(true);
  });

  it('le second maillage a mêmes os, même boîte, même ombre que le premier', () => {
    for (const [species, breed] of Object.entries(BREEDS)) {
      const model = build(species, breed);
      cook(model);
      at(model, 30);
      for (const { mesh, twin } of model.far.pieces) {
        for (const same of ['geometry', 'skeleton', 'castShadow', 'customDepthMaterial', 'renderOrder', 'morphTargetInfluences']) expect(twin[same], `${species} ${same}`).toBe(mesh[same]);
        expect(twin.parent, species).toBe(mesh.parent);
        expect(twin.layers.mask, species).toBe(mesh.layers.mask);
      }
      model.dispose();
    }
  });
});
