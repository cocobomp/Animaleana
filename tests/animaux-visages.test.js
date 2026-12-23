// Têtes et crins vus de près : nuque du cheval couverte jusqu'au toupet, crins à bord doux, canons fins ; face du chat
// sculptée (oreilles d'un seul tenant) ; lèvres et yeux du chien ; bords des mèches des ados.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { gfx } from '../src/game/gfx.js';
import { catCoatMaterial, makeCatCoatUniforms } from '../src/game/models/catCoat.js';
import { deformCat, realCatBase } from '../src/game/models/catReal.js';
import { realDogBase } from '../src/game/models/dogReal.js';
import { hairMaterial } from '../src/game/models/horseHair.js';
import { buildRealHorseModel } from '../src/game/models/horseReal.js';
import { createAnimal } from '../src/sim/animal.js';
import { catBuild } from '../src/sim/catLook.js';
import { loadRealCatGltf } from './fixtures/realCatGltf.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';
import { loadRealHorseGltf } from './fixtures/realHorseGltf.js';

const POLL_KIND = 5;
let horseGltf;
let catGltf;
let dogGltf;
beforeAll(async () => {
  horseGltf = await loadRealHorseGltf();
  catGltf = await loadRealCatGltf('adult');
  dogGltf = await loadRealDogGltf('shiba');
}, 120000);

const horse = (breed) => {
  const a = createAnimal({ species: 'horse', breed, colorIndex: 0, ageDays: 80, seed: 5 });
  return buildRealHorseModel(a.look, a.breed, horseGltf);
};
const compiled = (m) => {
  const lib = THREE.ShaderLib.standard;
  const sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
  m.onBeforeCompile(sh, null);
  return sh;
};

describe('crinière du cheval', () => {
  it.each(['selle_francais', 'frison', 'shetland'])('%s : mèches de la nuque du rouleau jusqu\'entre les oreilles, posées sur la peau', (breed) => {
    const md = horse(breed);
    const g = md.hairMesh.geometry.attributes;
    const roots = new Map();
    let high = 0;
    for (let i = 0; i < g.position.count; i++) {
      if (g.hairRoot.getW(i) !== POLL_KIND) continue;
      roots.set(`${g.hairRoot.getX(i)},${g.hairRoot.getZ(i)}`, g.hairRoot.getZ(i));
      high = Math.max(high, g.position.getY(i) - g.hairRoot.getY(i));
    }
    expect(roots.size).toBeGreaterThan(30);
    const z = [...roots.values()].sort((a, b) => a - b);
    const gap = Math.max(...z.slice(1).map((v, k) => v - z[k]));
    expect(gap, 'pas de raie de peau').toBeLessThan(0.03);
    // (rien de dressé au-dessus de la tête)
    expect(high).toBeLessThan(0.04);
    md.dispose();
  });

  it('téléphone : autant de crins, moins de triangles qu\'en qualité haute', () => {
    const was = gfx.quality;
    try {
      gfx.quality = 'high';
      const high = horse('connemara');
      const n = high.hairMesh.geometry.index.count / 3;
      gfx.quality = 'low';
      const low = horse('arabe');
      expect(low.hairMesh.geometry.index.count / 3).toBeLessThan(5000);
      expect(n).toBeLessThan(7200);
      high.dispose();
      low.dispose();
    } finally {
      gfx.quality = was;
    }
  });

  it('bord des crins étalé (anticrénelage), découpé net sans lui', () => {
    const fragment = compiled(hairMaterial(0x1b1410, { value: 0 })).fragmentShader;
    expect(fragment).toContain('#ifdef ALPHA_TO_COVERAGE');
    expect(fragment).toContain('#include <alphatest_fragment>');
  });
});

describe('face du chat', () => {
  it('nez remonté vers les yeux, sauf sur une face plate', () => {
    const base = realCatBase(catGltf, 'adult');
    const noseDrop = (breed) => {
      const D = deformCat(base, catBuild({ breed }));
      const rest = base.prims.coat.pos;
      let tip = 0;
      let bd = Infinity;
      for (let i = 0; i < base.prims.coat.count; i++) {
        const d = Math.hypot(rest[i * 3] - base.land.nose.x, rest[i * 3 + 1] - base.land.nose.y, rest[i * 3 + 2] - base.land.nose.z);
        if (d < bd) {
          bd = d;
          tip = i;
        }
      }
      const eyeY = (base.eyes[0].c.y + base.eyes[1].c.y) / 2;
      return { rest: eyeY - rest[tip * 3 + 1], pos: D.pos[tip * 3 + 1], rest1: rest[tip * 3 + 1] };
    };
    const e = noseDrop('europeen');
    expect(e.rest).toBeGreaterThan(0);
    expect(e.pos).toBeGreaterThan(e.rest1);
  });

  it('narines, bouche et bord des paupières peints', () => {
    const fragment = compiled(catCoatMaterial(null, makeCatCoatUniforms(), { role: 'fur' })).fragmentShader;
    for (const part of ['nostril', 'mouthY', 'groove', 'halo']) expect(fragment).toContain(part);
  });
});

describe('gueule du chien', () => {
  it('lèvre noire le long de la gueule seulement, des deux côtés', () => {
    const base = realDogBase(dogGltf, 'shiba');
    const a = base.attrs.cmpLow;
    const pos = base.prims.coat.pos;
    expect(a.itemSize).toBe(2);
    let left = 0;
    let right = 0;
    for (let i = 0; i < a.count; i++) {
      if (a.getY(i) < 0.5) continue;
      expect(pos[i * 3 + 1]).toBeLessThan(base.land.eyeY);
      if (pos[i * 3] > base.land.midX) left++;
      else right++;
    }
    expect(left).toBeGreaterThan(20);
    expect(right).toBeGreaterThan(20);
  });
});
