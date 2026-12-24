// Sol de la ferme (groundMask.js, terrainMaterial.js, facade.js) : la carte fine dit où le sol est tassé, en gravier
// ou en terre, et assombrit le pied des murs ; sans les photos (ici, en node), le sol et les murs peints restent.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { groundSample, buildGroundMask, shadeFeet } from '../src/game/groundMask.js';
import { snowPlace } from '../src/game/groundSnow.js';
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

  it('au pied des murs, l\'herbe folle reprend le gravier par plaques, jamais au bout d\'un chemin ni dans le bâtiment', () => {
    // (le long du mur sud, d'un bout à l'autre : à z m de lui)
    const along = (parts, z) => {
      const w = { ...fakeWorld(), groundParts: () => ({ yard: 0, path: 0, apron: 1, ...parts }) };
      return Array.from({ length: 40 }, (_, k) => groundSample(w, -5 + k * 0.25, -16 + 3.8 + z).packed);
    };
    const wild = (list) => list.filter((packed) => packed < 0.3).length / list.length;
    expect(wild(along({}, 0.1))).toBeGreaterThan(0.25);
    expect(wild(along({}, 0.1))).toBeLessThan(1);
    expect(wild(along({}, 1.5))).toBe(0);
    expect(wild(along({}, -1))).toBe(0);
    expect(wild(along({ path: 0.9 }, 0.1))).toBe(0);
  });

  it('un peu d\'ombre au pied d\'une clôture ou d\'un tronc, et nulle part ailleurs', () => {
    const mask = buildGroundMask(fakeWorld(), 'low');
    const { data, width } = mask.texture.image;
    const lightAt = (x, z) => {
      const at = (v, from, size) => Math.round((v - from) * size * (width - 1));
      return data[(at(z, mask.rect.y, mask.rect.w) * width + at(x, mask.rect.x, mask.rect.z)) * 4 + 2] / 255;
    };
    shadeFeet(mask, [{ x: 10, z: 8, hw: 3, hd: 0.05 }, { x: 900, z: 900, hw: 1, hd: 1 }]);
    expect(lightAt(9, 8)).toBeLessThan(0.85);
    expect(lightAt(9, 11)).toBe(1);
    mask.texture.dispose();
  });

  it('les roues creusent deux ornières le long du chemin, plus sombres que son milieu', () => {
    const w = fakeWorld({ path: 0.8 });
    // (loin de la boucle de la cour ; moyenne sur la longueur : elles s'effacent par endroits)
    // (le monde donne aussi la distance au milieu du chemin : les ornières le suivent, même quand il serpente)
    w.groundParts = (x) => ({ yard: 0, apron: 0, path: 0.8, lane: Math.abs(x - 60) });
    const toneAt = (dx) => {
      let sum = 0;
      for (let z = 5; z < 55; z++) sum += groundSample(w, 60 + dx, z).tone;
      return sum;
    };
    const tones = [-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4].map(toneAt);
    expect(Math.min(...tones)).toBeLessThan(Math.max(...tones) * 0.8);
  });

  it('la carte couvre les bâtiments et les chemins, et se lit dans le repère du monde', () => {
    const { texture, rect } = buildGroundMask(fakeWorld({ yard: 0.5 }), 'low');
    expect(texture.image.width).toBe(320);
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

describe('la neige au sol, vue d\'en haut', () => {
  it('ne se répète pas : ni trame de 14 m, ni coins tous pareils', () => {
    const at = (x) => Array.from({ length: 40 }, (_, k) => snowPlace(x + k, 12).more);
    const [a, b] = [at(0), at(14)];
    const gap = a.reduce((sum, v, k) => sum + Math.abs(v - b[k]), 0) / a.length;
    expect(gap).toBeGreaterThan(0.08);
  });

  it('des pistes de bêtes traversent le pré, sans le couvrir', () => {
    let trodden = 0;
    for (let x = -100; x < 100; x += 2) for (let z = -100; z < 100; z += 2) trodden += snowPlace(x, z).trail > 0.5 ? 1 : 0;
    expect(trodden / 10000).toBeGreaterThan(0.01);
    expect(trodden / 10000).toBeLessThan(0.2);
  });
});
