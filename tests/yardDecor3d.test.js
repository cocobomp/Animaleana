// 🌸 Les modèles des décorations des niveaux 12 à 23 (src/game/models/yardDecor.js) : ils se construisent, restent
// sur leur emprise au sol, et ceux qui vivent bougent pour de bon (girouette, moulin, balançoire, oiseaux, lanterne).
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

import { buildStructureModel } from '../src/game/models/structures.js';
import { LEVEL_DECOR_MODELS } from '../src/game/models/yardDecor.js';
import { LEVEL_DECOR, STRUCTURES } from '../src/sim/construction.js';

// (tests sans page : pas d'image à peindre, comme tests/farmProps3d.test.js)
vi.mock('../src/game/textures.js', async (load) => {
  const real = await load();
  const { Texture } = await import('three');
  const blank = () => new Texture();
  return { ...real, plasterTexture: blank, planksTexture: blank, roofTexture: blank, stoneTexture: blank, buildingNormal: () => null, signTexture: blank };
});
vi.stubGlobal('document', { createElement: () => ({ getContext: () => new Proxy({}, { get: (t, k) => t[k] ?? (() => ({ addColorStop() {} })), set: () => true }) }) });

const DAY = { dt: 0.05, wind: 1, night: 0, rain: false, season: 'summer', calm: false };
const run = (g, from, to, env = {}) => {
  for (let t = from; t <= to; t += 0.05) g.userData.life({ ...DAY, ...env, t });
};
const find = (root, test) => {
  const out = [];
  root.traverse((o) => { if (test(o)) out.push(o); });
  return out;
};
const birds = (g) => find(g, (o) => o.userData.wings);

describe('🌸 les modèles des décorations des niveaux 12 à 23', () => {
  it('chacune a son modèle, sain, posé au sol ; celles qui vivent ont leurs gestes', () => {
    expect(Object.keys(LEVEL_DECOR_MODELS).sort()).toEqual([...LEVEL_DECOR].sort());
    for (const type of LEVEL_DECOR) {
      const g = buildStructureModel(type, '');
      const meshes = find(g, (o) => o.isMesh);
      expect(meshes.length, type).toBeGreaterThan(0);
      for (const m of meshes) for (const v of m.geometry.attributes.position.array) expect(Number.isFinite(v), type).toBe(true);
      const box = new THREE.Box3().setFromObject(g);
      expect(box.min.y, type).toBeGreaterThan(-0.15);
      expect(box.max.y, type).toBeGreaterThan(0.3);
      expect(typeof g.userData.life === 'function', type).toBe(!!STRUCTURES[type].life);
      if (g.userData.life) run(g, 0, 3);
    }
  });

  it('la girouette tourne au vent, les ailes du moulin aussi', () => {
    const vane = buildStructureModel('weatherVane');
    const head = vane.children.find((c) => c.isGroup);
    run(vane, 0, 0, { wind: 2 });
    const a = head.rotation.y;
    run(vane, 0, 8, { wind: 2 });
    expect(head.rotation.y).not.toBeCloseTo(a, 2);
    const mill = buildStructureModel('windmill');
    const rotor = mill.children.find((c) => c.isGroup);
    run(mill, 0, 2);
    expect(Math.abs(rotor.rotation.z)).toBeGreaterThan(1);
  });

  it('les oiseaux du bain se posent le jour et ne sont pas là la nuit', () => {
    const bath = buildStructureModel('birdBath');
    expect(birds(bath)).toHaveLength(3);
    run(bath, 0, 0.1, { calm: true });
    for (const b of birds(bath)) {
      expect(b.visible).toBe(true);
      expect(b.position.y).toBeCloseTo(0.8, 1); // (sur le rebord)
    }
    // (la nuit tombe : ils s'envolent, ils ne disparaissent pas d'un coup)
    run(bath, 0.15, 0.3, { night: 1 });
    expect(birds(bath).every((b) => b.visible && b.position.y > 0.8)).toBe(true);
    run(bath, 0.35, 2.5, { night: 1 });
    expect(birds(bath).every((b) => !b.visible)).toBe(true);
    // (le jour, sur une minute, chaque oiseau vient au moins une fois)
    const came = new Set();
    for (let t = 0; t < 60; t += 0.25) {
      bath.userData.life({ ...DAY, t });
      birds(bath).forEach((b, k) => { if (b.visible && b.position.y < 0.85) came.add(k); });
    }
    expect(came.size).toBe(3);
  });

  it('la lanterne s\'allume la nuit, et seulement la nuit', () => {
    const g = buildStructureModel('lantern');
    const lit = () => find(g, (o) => o.isMesh && o.material.emissive?.getHex() > 0 && o.material.emissiveIntensity > 0).length;
    g.userData.life({ ...DAY, t: 0 });
    expect(lit()).toBe(0);
    g.userData.life({ ...DAY, t: 0, night: 1 });
    expect(lit()).toBe(1);
  });

  it('les pigeons s\'envolent autour du pigeonnier puis reviennent sur leur planche', () => {
    const g = buildStructureModel('dovecote');
    const doves = birds(g);
    expect(doves).toHaveLength(3);
    let high = 0;
    for (let t = 0; t < 30; t += 0.25) {
      g.userData.life({ ...DAY, t });
      high = Math.max(high, ...doves.map((d) => d.position.y));
    }
    expect(high).toBeGreaterThan(3.5);
    // (le soir, ceux qui volent rentrent se poser en volant, sans sauter d'un coup sur la planche)
    const flying = () => doves.filter((d) => d.position.y > 3);
    let t = 30;
    while (!flying().length) g.userData.life({ ...DAY, t: (t += 0.05) });
    const up = flying()[0];
    const from = up.position.clone();
    g.userData.life({ ...DAY, t: (t += 0.05), night: 1 });
    expect(up.position.distanceTo(from)).toBeLessThan(0.5);
    run(g, t + 0.05, t + 2, { night: 1 });
    for (const d of doves) expect(d.position.y).toBeCloseTo(2.55, 1);
  });

  it('sur téléphone, ce qui bouge ne porte pas d\'ombre (la carte des ombres y reste figée entre deux mises à jour)', async () => {
    const { gfx } = await import('../src/game/gfx.js');
    const was = gfx.quality;
    try {
      for (const quality of ['low', 'high']) {
        gfx.quality = quality;
        for (const type of ['windmill', 'swingTree', 'weatherVane', 'dovecote', 'birdBath']) {
          const root = buildStructureModel(type);
          const parts = root.children.filter((c) => c.isGroup);
          expect(parts.length, type).toBeGreaterThan(0);
          const casters = parts.flatMap((p) => find(p, (o) => o.isMesh && o.castShadow));
          if (quality === 'low') expect(casters, `${type} ${quality}`).toHaveLength(0);
          else expect(casters.length, `${type} ${quality}`).toBeGreaterThan(0);
        }
      }
    } finally {
      gfx.quality = was;
    }
  });
});
