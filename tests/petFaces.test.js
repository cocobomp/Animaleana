// Visages des chats et des lapins réalistes : yeux dessinés par le shader (iris, pupille, reflets), oreilles roses que
// le soleil traverse, truffe des lapins, relief du poil des lapins (cartes de normales des GLB).
import fs from 'node:fs';
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { buildRealCatModel } from '../src/game/models/catReal.js';
import { buildRealRabbitModel } from '../src/game/models/rabbitReal.js';
import { rabbitCoatPlan } from '../src/game/models/rabbitCoat.js';
import { catBuild, catLookWithBreed } from '../src/sim/catLook.js';
import { rabbitBuild, rabbitLookWithBreed } from '../src/sim/rabbitLook.js';
import { resolveLook } from '../src/sim/animal.js';
import { loadRealCatGltf } from './fixtures/realCatGltf.js';
import { loadRealRabbitGltf, RABBIT_FILES, glbJson } from './fixtures/realRabbitGltf.js';

// (machine chargée : construire un chat ou un lapin prend parfois plusieurs secondes)
vi.setConfig({ testTimeout: 180000 });

let G;
beforeAll(async () => {
  G = {
    adult: await loadRealCatGltf('adult'), kitten: await loadRealCatGltf('kitten'),
    up: await loadRealRabbitGltf('up'), lop: await loadRealRabbitGltf('lop'),
  };
}, 120000);

const catLook = (breed) => catLookWithBreed({ ...resolveLook('cat', breed, 0), seed: 4242 }, breed);
const cat = (breed, stage = 'adult') => buildRealCatModel(catLook(breed), stage, G[stage === 'baby' ? 'kitten' : 'adult']);
const rabbitLook = (breed, colorIndex = 0) => rabbitLookWithBreed({ ...resolveLook('rabbit', breed, colorIndex), seed: 4242 }, breed);
const rabbit = (breed, stage = 'adult') => {
  const look = rabbitLook(breed);
  return buildRealRabbitModel(look, stage, G[rabbitBuild(look, stage).model]);
};
// (compile à blanc : les bouts de shader que la matière insère, et ses uniformes)
const SH_V = '#include <common>\n#include <begin_vertex>\n#include <skinning_vertex>';
const SH_F = '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_end>';
const compile = (mat) => {
  const sh = { uniforms: {}, vertexShader: SH_V, fragmentShader: SH_F };
  mat.onBeforeCompile(sh, {});
  return sh;
};

describe('yeux des chats', () => {
  // La texture de l'adulte peignait un iris jaune uni et une fente noire : un regard dur. Iris et pupille dessinés.
  it.each([['europeen', 'adult'], ['persan', 'baby']])('%s (%s) : iris dessiné autour du regard, pupille ovale, reflets', (b, stage) => {
    const md = cat(b, stage);
    const sh = compile(md.eyeMesh.material);
    expect(sh.fragmentShader).toContain('vec3 G = normalize(vec3(side * cGaze.x, cGaze.y, cGaze.z));');
    expect(sh.fragmentShader).toContain('reflectedLight.directSpecular +=');
    const gaze = sh.uniforms.cGaze.value;
    const irisB = sh.uniforms.cIrisB.value;
    // (regard vers l'avant ; pupille plus haute que large, ronde chez le chaton, ovale chez l'adulte)
    expect(gaze.z).toBeGreaterThan(0.9);
    expect(gaze.w).toBeGreaterThan(1.2);
    expect(irisB.x).toBeGreaterThanOrEqual(1);
    expect(irisB.y).toBeGreaterThan(0.25);
    // (le chaton reste reconnu par cIris.x : ses vagues de poil frisé et son masque de tête en dépendent)
    expect(sh.uniforms.cIris.value.x).toBe(stage === 'baby' ? 1 : 0);
    md.dispose();
  });

  it('adulte : yeux un peu plus grands que ceux du modèle d\'origine, chaton bien plus', () => {
    expect(catBuild(catLook('europeen'), 'adult').eyeSize, 'adulte : pas des yeux de peluche').toBeLessThan(1.02);
    expect(catBuild(catLook('europeen'), 'baby').eyeSize).toBeGreaterThan(catBuild(catLook('europeen'), 'adult').eyeSize);
  });

  it('oreilles du chat : la lumière les traverse (pelage, pas les autres rôles)', () => {
    const md = cat('europeen');
    const sh = compile(md.coatMesh.material);
    expect(sh.fragmentShader).toContain('directionalLights[0].color * vec3(1.0, 0.5, 0.42)');
    expect(sh.fragmentShader).toContain('reflectedLight.indirectDiffuse += diffuseColor.rgb * fr * shL');
    md.dispose();
  });
});

describe('visage des lapins', () => {
  it('lapin gris : globes dessinés (iris, pupille), reflets tournés vers la caméra', () => {
    const md = rabbit('nain');
    const sh = compile(md.eyeMesh.material);
    expect(sh.vertexShader).toContain('vCmpPos = cmpRest;');
    expect(sh.fragmentShader).toContain('float pup = 1.0 - smoothstep(0.42, 0.5, t);');
    expect(sh.fragmentShader).toContain('reflectedLight.directSpecular +=');
    expect(sh.uniforms.cEyeC).toBe(md.uniforms.cEyeC);
    md.dispose();
  });

  it.each([['nain', 1], ['belier', -1]])('%s : intérieur des oreilles rose, du bon côté', (b, lat) => {
    const md = rabbit(b);
    const sh = compile(md.coatMesh.material);
    const ear = sh.uniforms.cEarIn.value;
    expect(ear.w).toBe(1);
    // (dressées : ouvertes devant et un peu en dehors ; tombantes : tournées vers la tête)
    expect(Math.sign(ear.x)).toBe(lat);
    expect(sh.vertexShader).toContain('vRestN = objectNormal;');
    expect(sh.fragmentShader).toContain('cEarInK = inner;');
    md.dispose();
  });

  it('truffe : rose sur les robes claires, rose-brun sur les moyennes, brun-gris sur les foncées', () => {
    expect(rabbitCoatPlan({ coat: 0xf4f0ea }).nose).toBe(0xe2a4a6);
    expect(rabbitCoatPlan({ coat: 0x8f8a84 }).nose).toBe(0xb48a86);
    expect(rabbitCoatPlan({ coat: 0x0f0d0c }).nose).toBe(0x4a3a38);
  });

  it.each(['up', 'lop'])('%s : le GLB a une carte de normales de poil', (k) => {
    const json = glbJson(fs.readFileSync(RABBIT_FILES[k]));
    const coat = json.materials.find((m) => m.name === 'rabbit_coat');
    expect(coat.normalTexture).toBeDefined();
    expect(json.textures[coat.normalTexture.index]).toBeDefined();
  });
});
