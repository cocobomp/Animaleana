// Les objets de la ferme et des lieux de voyage : formes saines, décor de chaque pays posé hors des passages, enseignes
// et étiquettes sans emoji.
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

import { grandstand, showgroundModel } from '../src/game/models/arenaDecor.js';
import { lodge } from '../src/game/models/buildings.js';
import { hutch, kennel, sheepfold, wireFences } from '../src/game/models/equipment.js';
import { hutchToy } from '../src/game/models/hutchToys.js';
import { addPlaceDecor } from '../src/game/models/placeDecor.js';
import { beam, hayPatch, roundBale, squareBale } from '../src/game/models/propKit.js';
import { buildStructureModel } from '../src/game/models/structures.js';
import { HUTCH_TOYS } from '../src/sim/activities.js';
import { STRUCTURES } from '../src/sim/construction.js';
import { PLACE_IDS, PLACES } from '../src/sim/places.js';

// (tests sans page : les enseignes n'ont pas d'image à peindre)
const written = vi.hoisted(() => []);
vi.mock('../src/game/textures.js', async (load) => {
  const real = await load();
  const { Texture } = await import('three');
  const blank = () => new Texture();
  return {
    ...real, plasterTexture: blank, planksTexture: blank, roofTexture: blank, stoneTexture: blank, buildingNormal: () => null,
    signTexture: (...args) => { written.push(args); return new Texture(); },
  };
});
vi.mock('../src/game/models/windowGlass.js', async (importOriginal) => {
  const { MeshStandardMaterial } = await import('three');
  return { ...await importOriginal(), windowGlass: () => new MeshStandardMaterial() };
});
vi.stubGlobal('document', { createElement: () => ({ getContext: () => new Proxy({}, { get: (t, k) => t[k] ?? (() => ({ addColorStop() {} })), set: () => true }) }) });

const sizeOf = (geo) => new THREE.Box3().setFromBufferAttribute(geo.attributes.position).getSize(new THREE.Vector3());
const isSound = (root) => {
  let meshes = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    meshes += 1;
    const { array } = o.geometry.attributes.position;
    for (const v of array) if (!Number.isFinite(v)) throw new Error('position invalide');
  });
  return meshes > 0;
};

describe('les formes des objets', () => {
  it('une poutre garde sa taille et ses faces regardent dehors', () => {
    const geo = beam(1, 0.2, 0.4);
    const s = sizeOf(geo);
    expect([s.x, s.y, s.z].map((v) => +v.toFixed(3))).toEqual([1, 0.2, 0.4]);
    const { position: p, normal: n } = geo.attributes;
    for (let i = 0; i < p.count; i++) expect(p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i) + p.getZ(i) * n.getZ(i)).toBeGreaterThan(0);
  });

  it('bottes et litière restent posées sur le sol, à la taille demandée', () => {
    expect(sizeOf(squareBale(0.95, 0.42, 0.5)).x).toBeCloseTo(0.95, 1);
    const round = new THREE.Box3().setFromBufferAttribute(roundBale(0.6, 1.1).attributes.position);
    expect(round.min.y).toBeGreaterThan(-0.03);
    expect(sizeOf(hayPatch(4, 2, 0.1)).x).toBeLessThan(4.8);
  });
});

describe('les modèles de la ferme', () => {
  it('niche, clapier, bergerie, enclos, jouets et constructions se construisent', () => {
    const sides = [{ x: 0, z: 0, len: 4, alongX: true }, { x: 2, z: 2, len: 4, alongX: false }];
    for (const model of [kennel(), hutch(), sheepfold(), wireFences(sides, () => 0)]) expect(isSound(model)).toBe(true);
    for (const id of Object.keys(HUTCH_TOYS)) expect(isSound(hutchToy(id)), id).toBe(true);
    expect(hutchToy('wheel').userData.part).toBeTruthy();
    for (const type of Object.keys(STRUCTURES)) if (type !== 'salon') expect(isSound(buildStructureModel(type, 'Nom')), type).toBe(true);
  });

  it('le terrain de concours garde ses places de tribune', () => {
    expect(isSound(showgroundModel(20, 13, 'Terrain'))).toBe(true);
    expect(grandstand(26).userData.seats.length).toBeGreaterThan(100);
  });

  it("aucune enseigne n'a d'emoji", () => {
    expect(written.length).toBeGreaterThan(5);
    for (const args of written) expect(args.join(' ')).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe('le décor des lieux de voyage', () => {
  const COURT = 20; // (m : la cour et ses passages restent libres)

  it.each(PLACE_IDS.filter((id) => id !== 'maison'))('%s : un gîte à la mode du pays et son repère, hors de la cour', (id) => {
    expect(isSound(lodge('Gîte', id).group)).toBe(true);
    const world = { place: PLACES[id], heightAt: (x, z) => Math.sin(x * 0.05) + z * 0.01, colliders: [], clearZones: [] };
    const group = new THREE.Group();
    addPlaceDecor(world, group);
    for (const c of world.colliders) {
      const reach = Math.hypot(Math.max(0, Math.abs(c.x) - c.hw), Math.max(0, Math.abs(c.z) - c.hd));
      expect(reach).toBeGreaterThan(COURT);
    }
    expect(isSound(group)).toBe(true);
  });
});
