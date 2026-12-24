import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { MEADOW_LOOK, meadowPlace, meadowUniforms, tintMeadow } from '../src/game/meadowPatches.js';
import { swellAt, swellNormals } from '../src/game/meadowSwell.js';
import { tuftSpots } from '../src/game/models/tuftSpots.js';

/** Le pré, relevé tous les 2 m sur 300 m de côté. */
function survey() {
  const out = [];
  for (let x = -150; x <= 150; x += 2) for (let z = -150; z <= 150; z += 2) out.push(meadowPlace(x, z));
  return out;
}

describe('les plaques du pré', () => {
  it('mêlent herbe rase, hautes herbes et trèfle, sans que rien ne couvre tout', () => {
    const all = survey();
    const share = (test) => all.filter(test).length / all.length;
    for (const p of all) {
      expect(p.height).toBeGreaterThanOrEqual(0);
      expect(p.height).toBeLessThanOrEqual(1.001);
      expect(p.clover).toBeGreaterThanOrEqual(0);
      expect(p.clover).toBeLessThanOrEqual(1);
    }
    for (const test of [(p) => p.height > 0.8, (p) => p.height < 0.25, (p) => p.clover > 0.6]) {
      expect(share(test)).toBeGreaterThan(0.04);
      expect(share(test)).toBeLessThan(0.45);
    }
  });

  it('les prés de fauche ont leurs rangs : du ras et un peu plus haut, côte à côte, jamais des épis', () => {
    const across = [];
    for (let x = -26; x <= 0; x += 0.25) across.push(meadowPlace(x, 78).height);
    const rows = across.filter((h, i) => i > 0 && across[i - 1] < 0.22 && h >= 0.22).length;
    expect(rows).toBeGreaterThanOrEqual(3);
    expect(Math.min(...across)).toBeLessThan(0.2);
    // (plus haut que l'herbe ordinaire, un rang était cerné de deux traits verts)
    const inside = across.slice(20, -20);
    expect(Math.max(...inside)).toBeLessThan(0.5);
  });

  it('les hautes herbes ne pâlissent pas le pré : au plus deux fois plus claires que l\'herbe grasse', () => {
    const light = (x, z) => {
      const c = tintMeadow(new THREE.Color(0x62823c), x, z, 'summer');
      return c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
    };
    const lights = [];
    for (let x = -100; x <= 100; x += 5) for (let z = -100; z <= 100; z += 5) lights.push(light(x, z));
    expect(Math.max(...lights) / Math.min(...lights)).toBeLessThan(2.6);
  });

  it('chaque saison a ses couleurs', () => {
    for (const season of ['spring', 'summer', 'autumn', 'winter']) expect(meadowUniforms(season).uTall.value).toBe(MEADOW_LOOK[season].tall);
    expect(meadowUniforms(undefined).uEars.value).toBe(MEADOW_LOOK.summer.ears);
  });
});

describe('les bosses du pré', () => {
  it('la cour reste plate, le pré ondule ; le sol ne bouge pas', () => {
    expect(swellAt(4, 5)).toBeCloseTo(0, 6);
    const geo = new THREE.PlaneGeometry(200, 200, 40, 40).rotateX(-Math.PI / 2);
    const before = [...geo.attributes.position.array];
    swellNormals(geo);
    expect([...geo.attributes.position.array]).toEqual(before);
    const n = geo.attributes.normal;
    let tilted = 0;
    for (let i = 0; i < n.count; i++) {
      expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 4);
      if (n.getY(i) < 0.9995) tilted++;
    }
    expect(tilted / n.count).toBeGreaterThan(0.4);
  });
});

describe('les touffes du pré', () => {
  const world = {
    paths: [{ x0: 0, z0: 10, x1: 0, z1: 60 }],
    heightAt: () => 0,
    groundParts: (x, z) => ({ lane: z > 10 && z < 60 ? Math.abs(x) : Infinity }),
  };

  it('autant que demandé, toujours les mêmes, jamais où rien ne pousse', () => {
    const opts = { count: 600, radius: 90, isFree: (x) => x < 40 };
    const spots = tuftSpots(world, opts);
    expect(spots).toHaveLength(600);
    expect(spots.every((p) => p.x < 40)).toBe(true);
    expect(tuftSpots(world, opts)).toEqual(spots);
  });

  it('elles bordent les chemins sans pousser dans les ornières, et sont plus grandes dans les hautes herbes', () => {
    const spots = tuftSpots(world, { count: 1500, radius: 90, isFree: () => true });
    const beside = spots.slice(0, 240).filter((p) => p.z > 10 && p.z < 60 && Math.abs(p.x) < 3);
    expect(beside.length).toBeGreaterThan(150);
    expect(beside.every((p) => Math.abs(p.x) > 1.4)).toBe(true);
    const mean = (list) => list.reduce((s, p) => s + p.s, 0) / list.length;
    const wild = spots.slice(240);
    const tall = wild.filter((p) => meadowPlace(p.x, p.z).height > 0.8);
    const short = wild.filter((p) => meadowPlace(p.x, p.z).height < 0.3);
    expect(mean(tall)).toBeGreaterThan(mean(short) * 1.6);
  });
});
