// Poil en couches (src/game/models/furShells.js) des chiens, lapins, moutons et chèvres réalistes, comme celui des
// chats : nombre de couches selon la qualité et le gros plan des soins, longueur selon la race, matière partagée
// (brins, sens du poil, coupe du salon), couches qui suivent le modèle (version réduite, distance, coupe, collier).
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { gfx } from '../src/game/gfx.js';
import {
  furTier, furShellCount, furShellCut, FUR_CLOSE_EXTRA, FUR_MEDIUM_MAX, FUR_SHELL_DIST,
} from '../src/game/models/furShells.js';
import { dogFurPlan } from '../src/game/models/dogFur.js';
import { rabbitFurPlan } from '../src/game/models/rabbitFur.js';
import { sheepFurPlan, goatFurPlan } from '../src/game/models/ruminantFur.js';
import { buildRealDogModel } from '../src/game/models/dogReal.js';
import { buildRealRabbitModel } from '../src/game/models/rabbitReal.js';
import { buildRealSheepModel } from '../src/game/models/sheepReal.js';
import { buildRealGoatModel } from '../src/game/models/goatReal.js';
import { dogBuild, dogModelOf } from '../src/sim/dogLook.js';
import { rabbitBuild, rabbitLookWithBreed } from '../src/sim/rabbitLook.js';
import { resolveLook } from '../src/sim/animal.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';
import { loadRealRabbitGltf } from './fixtures/realRabbitGltf.js';
import { loadRealSheepGltf } from './fixtures/realSheepGltf.js';
import { loadRealGoatGltf } from './fixtures/realGoatGltf.js';

vi.setConfig({ testTimeout: 180000 });

const STUB_V = '#include <common>\n#include <begin_vertex>\n#include <morphtarget_vertex>\n#include <skinning_vertex>';
const STUB_F = '#include <common>\n#include <clipping_planes_fragment>\n#include <color_fragment>\n#include <normal_fragment_maps>\n#include <roughnessmap_fragment>\n#include <emissivemap_fragment>\n#include <alphatest_fragment>';
const compile = (m) => {
  const sh = { uniforms: {}, vertexShader: STUB_V, fragmentShader: STUB_F };
  m.onBeforeCompile(sh, {});
  return sh;
};

let G;
beforeAll(async () => {
  G = {
    shiba: await loadRealDogGltf('shiba'), jack: await loadRealDogGltf('jack'),
    up: await loadRealRabbitGltf('up'),
    sheep: await loadRealSheepGltf(), goat: await loadRealGoatGltf(),
  };
}, 180000);

const quality0 = gfx.quality;
const msaa0 = gfx.msaa;
afterEach(() => {
  gfx.quality = quality0;
  gfx.msaa = msaa0;
});

const dog = (breed) => {
  const look = { ...resolveLook('dog', breed, 0), seed: 4242 };
  return buildRealDogModel(look, breed, G[dogModelOf(look)]);
};
const rabbit = (breed) => {
  const look = rabbitLookWithBreed({ ...resolveLook('rabbit', breed, 0), seed: 4242 }, breed);
  return buildRealRabbitModel(look, 'adult', G[rabbitBuild(look).model]);
};

describe('nombre de couches selon la qualité', () => {
  it('aucune en qualité basse, peu en moyenne (gros plan seulement), toutes en haute, plus en gros plan', () => {
    expect(furTier('low', false)).toBe('low');
    expect(furTier('low', true)).toBe('medium');
    expect(furTier('high', false)).toBe('high');
    expect(furShellCount(4, { tier: 'low', closeUp: true })).toBe(0);
    expect(furShellCount(4, { tier: 'medium' })).toBe(0);
    expect(furShellCount(4, { tier: 'medium', closeUp: true })).toBe(FUR_MEDIUM_MAX);
    expect(furShellCount(1, { tier: 'medium', closeUp: true })).toBe(1);
    expect(furShellCount(4, { tier: 'high' })).toBe(4);
    expect(furShellCount(4, { tier: 'high', closeUp: true })).toBe(4 + FUR_CLOSE_EXTRA);
    expect(furShellCount(0, { tier: 'high', closeUp: true })).toBe(0);
  });

  it('coupe du salon : poil raccourci, jamais nul, un peu plus long pour « long »', () => {
    expect(furShellCut(0, 0.01)).toBe(1);
    expect(furShellCut(-0.006, 0.01)).toBeCloseTo(0.4);
    expect(furShellCut(-0.02, 0.01)).toBe(0.2);
    expect(furShellCut(0.01, 0.01)).toBe(1.3);
  });
});

describe('longueur du poil selon la race', () => {
  it('chiens : ras < mi-long < long, plus de couches au poil long, frisé groupé en bouclettes', () => {
    const p = (b) => dogFurPlan(dogBuild({ breed: b }));
    const lab = p('labrador');
    const husky = p('husky');
    const golden = p('golden');
    const samo = p('samoyede');
    expect(lab.len[0]).toBeLessThan(husky.len[0]);
    expect(husky.len[0]).toBeLessThan(golden.len[0]);
    expect(golden.len[0]).toBeLessThanOrEqual(samo.len[0]);
    expect(lab.n).toBeLessThan(golden.n);
    expect(samo.n).toBeGreaterThanOrEqual(golden.n);
    // (franges du golden, collerette du samoyède, rien de tout cela chez le labrador)
    expect(golden.len[3]).toBeGreaterThan(0);
    expect(samo.len[1]).toBeGreaterThan(0);
    expect(lab.len[1] + lab.len[3]).toBe(0);
    const poodle = p('caniche');
    expect(poodle.style[2]).toBeGreaterThan(0);
    expect(poodle.bend[3]).toBeLessThan(golden.bend[3]);
    // (chiot : un duvet plus court)
    expect(dogFurPlan(dogBuild({ breed: 'golden' }, true)).len[0]).toBeLessThan(golden.len[0]);
  });

  it('lapins : velours ras et serré du rex, poil long de l\'angora et du tête de lion', () => {
    const p = (b) => rabbitFurPlan(rabbitBuild({ breed: b }));
    expect(p('rex').len[0]).toBeLessThan(p('nain').len[0]);
    expect(p('rex').cell).toBeGreaterThan(p('nain').cell);
    expect(p('angora').len[0]).toBeGreaterThan(p('nain').len[0]);
    expect(p('angora').n).toBeGreaterThan(p('rex').n);
    expect(p('tete_de_lion').len[1]).toBeGreaterThan(0);
  });

  it('moutons et chèvres : laine plus longue chez l\'islandais, poil long des chèvres à poil long', () => {
    expect(sheepFurPlan({ long: 1 }).len[0]).toBeGreaterThan(sheepFurPlan({}).len[0]);
    expect(sheepFurPlan({ lamb: true }).len[0]).toBeLessThan(sheepFurPlan({}).len[0]);
    expect(goatFurPlan({ long: 1 }).len[0]).toBeGreaterThan(goatFurPlan({}).len[0]);
    expect(goatFurPlan({ long: 1 }).n).toBeGreaterThan(goatFurPlan({}).n);
  });
});

describe('couches des modèles', () => {
  it('chien : couches en qualité haute, aucune en basse ni en gros plan (des mèches) ; cachées au loin', () => {
    // (gros plan : des mèches les remplacent, tests/furCards.test.js)
    gfx.quality = 'high';
    const md = dog('beagle');
    const n = dogFurPlan(md.build).n;
    expect(md.shells.count).toBe(n);
    // (de la peau vers le bout des poils, sur le pelage réduit, sans ombre portée, liées au squelette)
    const ms = md.shells.meshes;
    expect(ms.map((m) => m.renderOrder)).toEqual([...ms.map((m) => m.renderOrder)].sort((a, b) => a - b));
    for (const m of ms) {
      expect(m.isSkinnedMesh).toBe(true);
      expect(m.skeleton).toBe(md.skeleton);
      expect(m.castShadow).toBe(false);
      expect(m.material.transparent).toBe(true);
      expect(m.material.depthWrite).toBe(false);
      expect(md.bounds.meshes).toContain(m);
    }
    md.setFurCloseUp(true);
    expect(md.shells.count).toBe(0);
    md.setFurCloseUp(false);
    expect(md.shells.count).toBe(n);
    md.setLod(1);
    expect(md.shells.meshes.every((m) => !m.visible)).toBe(true);
    md.setLod(0);
    expect(md.shells.meshes.every((m) => m.visible)).toBe(true);
    md.setLod(0, false);
    expect(md.shells.meshes.every((m) => !m.visible)).toBe(true);
    md.dispose();
    expect(md.bounds.meshes.some((m) => m.userData.shells)).toBe(false);

    gfx.quality = 'low';
    gfx.msaa = false;
    const lo = dog('beagle');
    expect(lo.shells.count).toBe(0);
    lo.setFurCloseUp(true);
    expect(lo.shells.count).toBe(0);
    gfx.msaa = true;
    const mid = dog('beagle');
    expect(mid.shells.count).toBe(0);
    mid.setFurCloseUp(true);
    expect(mid.cards).not.toBeNull();
    expect(mid.shells.count).toBe(0);
    expect(FUR_SHELL_DIST).toBeGreaterThan(2);
  });

  it('chien : brins et sens du poil dans le shader ; coupe du salon et collier raccourcissent les couches', () => {
    gfx.quality = 'high';
    const md = dog('bouvier_bernois');
    const sh = compile(md.shells.meshes[0].material);
    expect(sh.vertexShader).toContain('vShellLen = len;');
    expect(sh.vertexShader).toContain('cShellBend');
    expect(sh.vertexShader).toContain('cCollarR.w > 0.0');
    // (couche poussée après les os, avant l'embonpoint et le collier du pelage)
    expect(sh.vertexShader.indexOf('vShellLen = len;')).toBeLessThan(sh.vertexShader.indexOf('float push = cFat'));
    expect(sh.fragmentShader).toContain('discard');
    expect(sh.fragmentShader).toContain('cKeepUv[0]');
    expect(sh.uniforms.cShellCut).toBe(md.uniforms.cShellCut);
    md.setCut('tonte');
    expect(md.uniforms.cShellCut.value).toBeLessThan(0.5);
    md.setCut('long');
    expect(md.uniforms.cShellCut.value).toBeGreaterThan(1);
    md.setCut(null);
    expect(md.uniforms.cShellCut.value).toBe(1);
    md.dispose();
  });

  it('lapin, mouton, chèvre : couches en qualité haute, même toison (cible de forme partagée) ; de près, des mèches', () => {
    gfx.quality = 'high';
    const r = rabbit('nain');
    expect(r.shells.count).toBe(rabbitFurPlan(r.build).n);
    const rs = compile(r.shells.meshes[0].material);
    expect(rs.vertexShader).toContain('cmpFur');
    expect(rs.fragmentShader).toContain('vCmpPos * cShellCell');
    r.setCut('court');
    expect(r.uniforms.cShellCut.value).toBeLessThan(1);
    r.dispose();

    const s = buildRealSheepModel({ ...resolveLook('sheep', 'merinos', 0), seed: 4242 }, 'merinos', G.sheep);
    expect(s.shells.count).toBeGreaterThan(0);
    for (const m of s.shells.meshes) expect(m.morphTargetInfluences).toBe(s.mesh.morphTargetInfluences);
    const ss = compile(s.shells.meshes[0].material);
    expect(ss.fragmentShader).toContain('vSRest * cShellCell');
    expect(ss.vertexShader).toContain('sState.x');
    s.setFurCloseUp(true);
    expect(s.cards).not.toBeNull();
    expect(s.shells.count).toBe(0);
    s.dispose();

    const g = buildRealGoatModel({ ...resolveLook('goat', 'poitevine', 0), seed: 4242 }, 'poitevine', G.goat);
    expect(g.shells.count).toBe(goatFurPlan(g.build).n);
    for (const m of g.shells.meshes) expect(m.morphTargetInfluences).toBe(g.mesh.morphTargetInfluences);
    expect(compile(g.shells.meshes[0].material).fragmentShader).toContain('vGRest * cShellCell');
    g.dispose();
  });
});
