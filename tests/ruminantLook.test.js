// Modelé des ruminants réalistes (ruminantLook.js) : occlusion cuite dans les GLB (tools/ruminants/bake-ao.mjs) et
// rangée dans la géométrie du jeu, shader (occlusion, lumière enveloppante après les ombres portées, liseré, mufle
// humide), poil court en couches de la vache, laine en grappes du mouton. GLB chargés dans node, sans textures.
import { describe, it, expect, beforeAll, vi } from 'vitest';
import fs from 'node:fs';
import * as THREE from 'three';
import { addRuminantLook, ruminantLookUniforms, vertexOcclusion, RUMINANT_LOOK } from '../src/game/models/ruminantLook.js';
import { cowFurPlan } from '../src/game/models/ruminantFur.js';
import { buildRealCowModel } from '../src/game/models/cowReal.js';
import { buildRealSheepModel } from '../src/game/models/sheepReal.js';
import { buildRealGoatModel } from '../src/game/models/goatReal.js';
import { sheepBuild } from '../src/sim/sheepLook.js';
import { resolveLook } from '../src/sim/animal.js';
import { loadRealCowGltf } from './fixtures/realCowGltf.js';
import { loadRealSheepGltf, glbJson } from './fixtures/realSheepGltf.js';
import { loadRealGoatGltf } from './fixtures/realGoatGltf.js';

vi.setConfig({ testTimeout: 180000 });

const FILES = ['cow', 'bull', 'sheep', 'goat'];
const RE_DIRECT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';

let G;
beforeAll(async () => {
  const cows = await loadRealCowGltf();
  G = { ...cows, sheep: await loadRealSheepGltf(), goat: await loadRealGoatGltf() };
}, 180000);

/** Le shader de la matière, tel que three.js le lui passe (onBeforeCompile sur le shader physique de three.js). */
function compiled(mat) {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  mat.onBeforeCompile(sh, {});
  return sh;
}

describe('occlusion cuite dans les GLB', () => {
  for (const f of FILES) {
    it(`${f}.glb : attribut _AO (octets normalisés, 4 composantes) sur la robe et sa version réduite`, () => {
      const json = glbJson(fs.readFileSync(new URL(`../public/models/${f}.glb`, import.meta.url)));
      const prims = json.meshes.flatMap((m) => m.primitives).filter((p) => p.attributes._AO !== undefined);
      expect(prims.length).toBe(2);
      const acc = json.accessors[prims[0].attributes._AO];
      expect(acc).toMatchObject({ componentType: 5121, normalized: true, type: 'VEC4' });
      expect(acc.count).toBe(json.accessors[prims[0].attributes.POSITION].count);
      for (const p of prims) expect(p.attributes.POSITION).toBe(prims[0].attributes.POSITION);
    });
  }

  it('vertexOcclusion : part occultée (1 − valeur du fichier) ; sans attribut, aucune occlusion', () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    expect([...vertexOcclusion(g)]).toEqual([0, 0, 0, 0]);
    g.setAttribute('_ao', new THREE.BufferAttribute(new Uint8Array([255, 128, 255, 255, 0, 255, 255, 255]), 4, true));
    const o = vertexOcclusion(g);
    expect(o[0]).toBeCloseTo(0, 5);
    expect(o[1]).toBeCloseTo(1 - 128 / 255, 5);
    expect(o[2]).toBeCloseTo(1, 5);
    expect(o[3]).toBeCloseTo(0, 5);
  });

  it('la géométrie du jeu porte l\'occlusion (ruOcc) : dessous plus occulté que le dessus, valeurs entre 0 et 1', () => {
    const models = [
      buildRealCowModel({ ...resolveLook('cow', 'holstein', 0), seed: 4242, sex: 'f' }, 'holstein', G),
      buildRealCowModel({ ...resolveLook('cow', 'holstein', 0), seed: 4242, sex: 'm' }, 'holstein', G),
      buildRealSheepModel({ ...resolveLook('sheep', 'merinos', 0), seed: 4242 }, 'merinos', G.sheep),
      buildRealGoatModel({ ...resolveLook('goat', 'alpine', 0), seed: 4242 }, 'alpine', G.goat),
    ];
    for (const md of models) {
      const occ = md.mesh.geometry.attributes.ruOcc;
      expect(occ, md.mesh.name).toBeTruthy();
      const nrm = md.mesh.geometry.attributes.normal;
      // (tête exclue : l'intérieur de la bouche, les naseaux et les cornes y sont très occultés)
      const mask = md.anim.base.prim.mask;
      let top = 0;
      let nTop = 0;
      let low = 0;
      let nLow = 0;
      for (let i = 0; i < occ.count; i++) {
        const o = occ.getY(i);
        expect(o).toBeGreaterThanOrEqual(0);
        expect(o).toBeLessThanOrEqual(1);
        // (faces tournées vers le ciel — dos, croupe — et vers le sol — dessous du ventre, intérieur des membres)
        if (mask[i * 4 + 1] > 0.1) continue;
        if (nrm.getY(i) > 0.8) {
          top += o;
          nTop++;
        } else if (nrm.getY(i) < -0.6) {
          low += o;
          nLow++;
        }
      }
      expect(low / nLow, md.mesh.name).toBeGreaterThan(top / nTop);
      md.dispose();
    }
  });
});

describe('shader des robes', () => {
  it('modelé ajouté aux trois robes : occlusion, lumière enveloppante après chaque lampe (ombres comprises), rugosité par région', () => {
    const cow = buildRealCowModel({ ...resolveLook('cow', 'normande', 0), seed: 4242, sex: 'f' }, 'normande', G);
    const sheep = buildRealSheepModel({ ...resolveLook('sheep', 'suffolk', 0), seed: 4242 }, 'suffolk', G.sheep);
    const goat = buildRealGoatModel({ ...resolveLook('goat', 'saanen', 0), seed: 4242 }, 'saanen', G.goat);
    for (const md of [cow, sheep, goat]) {
      const sh = compiled(md.mesh.material);
      expect(sh.vertexShader).toContain('vRuAO = 1.0 - ruOcc;');
      // (la lampe directe de three.js, une fois par sorte de lampe : la part enveloppante suit chaque appel)
      expect(sh.fragmentShader.split(RE_DIRECT).length - 1).toBe(3);
      expect(sh.fragmentShader.split('ruWrapAcc += directLight.color').length - 1).toBe(3);
      expect(sh.fragmentShader).toContain('reflectedLight.indirectDiffuse *= ruAo');
      // (creux plus marqués et plus chauds de loin seulement : ruFar vaut 0 dans les soins)
      expect(sh.fragmentShader).toContain('ruAo = mix(ruAo, ruAo * ruAo, ruFar);');
      expect(sh.fragmentShader).toContain('roughnessFactor = mix(roughnessFactor, ruRough.x, ruWet);');
      for (const k of ['ruLook', 'ruRough', 'ruSkyRim']) expect(sh.uniforms[k], k).toBeTruthy();
      md.dispose();
    }
  });

  it('réglages par espèce : la laine diffuse plus la lumière que le poil ras', () => {
    expect(RUMINANT_LOOK.sheep.wrap).toBeGreaterThan(RUMINANT_LOOK.cow.wrap);
    const u = ruminantLookUniforms('goat');
    expect(u.ruLook.value.y).toBe(RUMINANT_LOOK.goat.wrap);
    // (espèce inconnue : réglages de la vache)
    expect(ruminantLookUniforms('lama').ruLook.value.x).toBe(RUMINANT_LOOK.cow.rim);
    const sh = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <lights_fragment_begin>\n#include <aomap_fragment>' };
    addRuminantLook(sh, u);
    expect(sh.fragmentShader).not.toContain('#include <lights_fragment_begin>');
    expect(sh.fragmentShader).toContain('ruBackAcc');
  });
});

describe('poil court de la vache en couches', () => {
  it('plan : veau plus doux et plus long, Highland plus fourni', () => {
    const adult = cowFurPlan({});
    expect(cowFurPlan({ calf: true }).len[0]).toBeGreaterThan(adult.len[0]);
    expect(cowFurPlan({ hair: 1 }).n).toBeGreaterThan(adult.n);
    expect(adult.n).toBeGreaterThan(0);
  });

  it('vache et taureau : couches sur la version réduite, gardent le masque de la robe (taches) ; en gros plan, des mèches les remplacent', () => {
    for (const sex of ['f', 'm']) {
      const md = buildRealCowModel({ ...resolveLook('cow', 'holstein', 0), seed: 4242, sex }, 'holstein', G);
      expect(md.shells.count).toBe(cowFurPlan(md.build).n);
      const shell = md.shells.meshes[0];
      expect(shell.material.aoMap).toBe(md.mesh.material.aoMap);
      expect(compiled(shell.material).fragmentShader).toContain('vCRest * cShellCell');
      md.setLod(1);
      expect(md.shells.meshes.every((m) => !m.visible)).toBe(true);
      md.setLod(0);
      // (cowCards.js : le poil couché dans son sens ; les couches ne donnaient qu'un duvet)
      md.setFurCloseUp(true);
      expect(md.cards.shape.count).toBeGreaterThan(6000);
      expect(md.shells.count).toBe(0);
      md.setFurCloseUp(false);
      expect(md.shells.count).toBe(cowFurPlan(md.build).n);
      md.dispose();
      expect(md.shells.count).toBe(0);
    }
  });
});

describe('laine en grappes', () => {
  it('grappes fines et serrées du mérinos, grosses boucles du nez noir, presque rien sous les mèches de l\'islandais, plus petites chez l\'agneau', () => {
    const b = (breed, stage) => sheepBuild({ breed }, { breed, stage });
    expect(b('merinos').clumpFreq).toBeGreaterThan(b('nez_noir').clumpFreq);
    expect(b('islandais_mouton').clump).toBeLessThan(0.5);
    expect(b('suffolk', 'baby').clumpFreq).toBeGreaterThan(b('suffolk').clumpFreq);
  });

  it('le shader du mouton reçoit les grappes de la race (sTuft.z, sTuft.w)', () => {
    const md = buildRealSheepModel({ ...resolveLook('sheep', 'nez_noir', 0), seed: 4242 }, 'nez_noir', G.sheep);
    const u = md.mesh.material.userData.sheepUniforms;
    expect(u.sTuft.value.z).toBe(1);
    expect(u.sTuft.value.w).toBe(md.build.clumpFreq);
    expect(compiled(md.mesh.material).fragmentShader).toContain('sWoolT = sWoolAt(vMapUv);');
    md.dispose();
  });
});
