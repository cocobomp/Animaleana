// Sol de la ferme (groundMask.js, terrainMaterial.js, facade.js) : la carte fine dit où le sol est tassé, en gravier
// ou en terre, et assombrit le pied des murs ; sans les photos (ici, en node), le sol et les murs peints restent.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { groundSample, buildGroundMask } from '../src/game/groundMask.js';
import { terrainMaterial } from '../src/game/terrainMaterial.js';
import { facadeMaterial } from '../src/game/models/facade.js';
import { hasNatureKit } from '../src/game/models/natureKit.js';

/** Un monde réduit : une maison de 10 × 7 m à (0, -16), un chemin qui va de sa porte vers la cour. */
function fakeWorld({ yard = 0, path = 0 } = {}) {
  return {
    footprints: [{ x: 0, z: -16, hw: 5.3, hd: 3.8 }],
    paths: [{ x0: 0, z0: -11, x1: 0, z1: -5 }],
    groundParts: () => ({ yard, apron: 0, path }),
  };
}

describe('la carte fine du sol', () => {
  it('au pied du mur, le sol est dans l\'ombre ; à quelques mètres, il reprend toute la lumière du ciel', () => {
    const w = fakeWorld();
    const atWall = groundSample(w, 0, -16 + 3.8 + 0.05).ao;
    const away = groundSample(w, 0, -16 + 3.8 + 4).ao;
    expect(atWall).toBeLessThan(0.7);
    expect(away).toBe(1);
  });

  it('un chemin bien tassé est de la terre battue ; le pré, de l\'herbe', () => {
    const lane = groundSample(fakeWorld({ path: 0.8 }), 2, -8);
    expect(lane.packed).toBeGreaterThan(0.5);
    expect(lane.gravel).toBeLessThan(0.85);
    expect(groundSample(fakeWorld(), 30, 30).packed).toBe(0);
  });

  it('la carte couvre les bâtiments et les chemins, et se lit dans le repère du monde', () => {
    const { texture, rect } = buildGroundMask(fakeWorld({ yard: 0.5 }), 'low');
    expect(texture.image.width).toBe(256);
    expect(rect.x).toBeLessThanOrEqual(-5.3);
    expect(rect.y).toBeLessThanOrEqual(-19.8);
    // (1 / largeur, 1 / profondeur : le shader passe du monde à la carte)
    expect(1 / rect.z).toBeGreaterThan(10.6);
    texture.dispose();
  });
});

describe('sans les photos (fichiers absents)', () => {
  it('le terrain garde son sol peint par le code', () => {
    const m = terrainMaterial({ high: true, dirt: new THREE.Color(0x6f5339), look: { mask: null } });
    expect(m.customProgramCacheKey()).toBe('terrain-true');
  });

  it('les façades et le kit de végétation laissent la place aux versions peintes', () => {
    expect(facadeMaterial('plaster', 0xffffff)).toBeNull();
    expect(hasNatureKit()).toBe(false);
  });
});
