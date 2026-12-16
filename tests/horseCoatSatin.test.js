// Poil ras du cheval (horseCoatSatin.js) : reflet satiné dans le sens du poil, grain du poil de près (qualité haute
// seulement), occlusion fine des muscles lue dans le vert de la carte de modelé (tools/cheval/relief.mjs).
import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { coatMaterial } from '../src/game/models/horseCoat.js';
import { SATIN, HAIR_GRAIN, FINE_AO } from '../src/game/models/horseCoatSatin.js';
import { gfx } from '../src/game/gfx.js';
import { createAnimal } from '../src/sim/animal.js';
import { horseBuild } from '../src/sim/horseLook.js';

const quality = gfx.quality;
afterEach(() => {
  gfx.quality = quality;
});
const realOpts = { detail: null, normalMap: null, normalSign: 1, hoofY: 0.05 };
const look = (breed) => createAnimal({ species: 'horse', breed, colorIndex: 0, ageDays: 900, seed: 77 }).look;
const compile = (m) => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  m.onBeforeCompile(sh);
  return sh;
};
const material = (breed, real = realOpts) => {
  const l = look(breed);
  return coatMaterial(l, horseBuild(null, l), null, real);
};

describe('poil ras : reflet satiné, grain, occlusion fine', () => {
  it('le reflet satiné remplace la lumière directe de three.js (soleil et lampes, ombres comprises)', () => {
    const sh = compile(material('selle_francais'));
    expect(sh.fragmentShader).toContain('RE_Direct_Physical( directLight');
    expect(sh.fragmentShader).toContain('#define RE_Direct RE_Direct_Horse');
    // (la redéfinition vient après celle de three.js, avant la boucle des lumières)
    const def = sh.fragmentShader.indexOf('#define RE_Direct RE_Direct_Horse');
    expect(def).toBeGreaterThan(sh.fragmentShader.indexOf('#define RE_Direct\t\t\t\tRE_Direct_Physical'));
    expect(def).toBeLessThan(sh.fragmentShader.indexOf('void main()'));
    // (le sens du poil suit le squelette)
    expect(sh.vertexShader).toContain('skinMatrix * vec4( hFl, 0.0 )');
    expect(sh.uniforms.hSatin.value).toBe(1);
  });

  it('en qualité basse aussi (MeshStandard), sans le grain du poil', () => {
    gfx.quality = 'low';
    const m = material('haflinger');
    expect(m.isMeshPhysicalMaterial).toBeFalsy();
    const sh = compile(m);
    expect(sh.fragmentShader).toContain('RE_Direct_Horse');
    expect(sh.fragmentShader).not.toContain('#define H_HQ');
  });

  it('robe noire : satiné plus discret, teinté de brun (pas un voile gris)', () => {
    const black = material('frison');
    expect(black.userData.horseUniforms.hSatin.value).toBeLessThan(0.6);
    expect(compile(black).fragmentShader).toContain('* hRimTint;');
  });

  it('réglages : deux lobes, le fin plus étroit ; le grain ne se voit que de près ; occlusion forte', () => {
    expect(SATIN.sharp).toBeGreaterThan(SATIN.broad);
    expect(SATIN.sharpK + SATIN.broadK).toBeLessThan(0.25);
    expect(HAIR_GRAIN.across).toBeGreaterThan(HAIR_GRAIN.along * 4);
    expect(HAIR_GRAIN.depth).toBeLessThan(0.001);
    expect(FINE_AO).toBeGreaterThan(0.5);
  });

  it('occlusion fine : le vert de la carte de modelé (cheval réaliste), rien sans carte', () => {
    expect(compile(material('selle_francais')).fragmentShader).toContain('hAOt = hDetTex.g;');
    expect(compile(material('selle_francais', null)).fragmentShader).toContain('hAOt = 1.0;');
  });

  it('pansage : le satiné brille plus sur un cheval pansé, presque éteint sur un cheval crotté', async () => {
    const { AnimalEntity } = await import('../src/game/AnimalEntity.js');
    const m = material('selle_francais');
    const u = m.userData.horseUniforms;
    const fake = (grooming, muddy) => ({ model: { coatMesh: { material: m } }, data: { needs: { grooming }, muddy } });
    AnimalEntity.prototype.coatCare.call(fake(95, false));
    const shiny = u.hSatin.value;
    AnimalEntity.prototype.coatCare.call(fake(10, true));
    expect(u.hSatin.value).toBeLessThan(shiny * 0.4);
  });
});
