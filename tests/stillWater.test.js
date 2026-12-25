// L'eau calme (src/game/stillWater.js) : un seul programme pour toutes, une photo des alentours par bassin.
import { existsSync, statSync } from 'node:fs';

import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { fakeDocument } from './fixtures/careCtx.js';

const PHOTOS_MAX_KB = 150;

let water;
let photos;
beforeAll(async () => {
  fakeDocument();
  water = await import('../src/game/stillWater.js');
  photos = await import('../src/game/waterPhotos.js');
});

const compiled = (mat) => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  mat.onBeforeCompile(shader);
  return shader;
};

describe('eau calme', () => {
  it('toutes les eaux partagent le même programme : seuls leurs réglages changent', () => {
    const wash = water.stillWater({ half: [2, 1], photo: 'lavoir' });
    const pool = water.stillWater({ half: [3, 3], round: 3, lines: [1, 3] });
    const [a, b] = [compiled(wash), compiled(pool)];
    expect(a.fragmentShader).toBe(b.fragmentShader);
    expect(a.vertexShader).toBe(b.vertexShader);
    expect(wash.customProgramCacheKey()).toBe(pool.customProgramCacheKey());
  });

  it('chaque morceau s\'est bien posé, et la photo se mêle après la courbe, avant la brume', () => {
    const { fragmentShader: code } = compiled(water.stillWater({}));
    for (const part of ['vec3 underWater', 'wPhoto = around(back)', 'vec4(wUp, 0.0)', 'radiance * wShine', 'shown * wPhoto.rgb', 'if (uPlanar > 0.0)']) expect(code).toContain(part);
    const at = code.indexOf('shown * wPhoto.rgb');
    expect(at).toBeGreaterThan(code.indexOf('#include <tonemapping_fragment>'));
    expect(at).toBeGreaterThan(code.indexOf('#include <colorspace_fragment>'));
    expect(at).toBeLessThan(code.indexOf('#include <fog_fragment>'));
  });

  it('tout son calcul est sauté quand les effets fins sont éteints', () => {
    const { fragmentShader: code } = compiled(water.stillWater({}));
    const body = code.slice(code.indexOf('void main'));
    const reads = [...body.matchAll(/texture2D\((tRipple|tPhoto|tCa)/g)];
    expect(reads.length).toBeGreaterThan(0);
    for (const { index } of reads) expect(body.lastIndexOf('if (uFine > 0.0)', index)).toBeGreaterThan(-1);
  });

  it('se pose dans un lot d\'objets réunis', () => {
    const mat = water.stillWater({});
    water.placeWater(mat, [1, 2, 3], 0.5);
    const { uniforms } = compiled(mat);
    expect(uniforms.uAt.value.toArray()).toEqual([1, 2, 3]);
    expect(uniforms.uTurn.value).toBe(0.5);
  });
});

describe('photos des alentours', () => {
  it('chaque bassin a les siennes (l\'hiver aussi, là où l\'on voit des arbres), légères', () => {
    let total = 0;
    for (const name of Object.keys(photos.WATER_PHOTOS)) {
      for (const file of new Set(['summer', 'winter'].map((s) => photos.photoFile(name, s)))) {
        const path = `public/textures/${file}`;
        expect(existsSync(path), path).toBe(true);
        total += statSync(path).size;
      }
    }
    expect(total / 1024).toBeLessThan(PHOTOS_MAX_KB);
  });

  it('un bassin montre celle de la saison dès que le monde la demande', () => {
    const map = photos.waterPhoto('cour');
    photos.showWaterPhotos({ season: 'summer' });
    const summer = map.value;
    expect(summer?.isTexture).toBe(true);
    photos.showWaterPhotos({ season: 'winter' });
    expect(map.value).not.toBe(summer);
    expect(photos.waterPhoto(null).value).toBe(null);
  });
});
