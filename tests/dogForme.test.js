// Têtes de race des chiens (dogForme.js) : écarts de forme rangés dans les GLB, mélangés par gabarit, sans un triangle
// ni un sommet de plus.
import { beforeAll, describe, expect, it } from 'vitest';

import { formeNose, formeShare, parseForme } from '../src/game/models/dogForme.js';
import { deformDog, realDogBase } from '../src/game/models/dogReal.js';
import { DOG_BUILDS, dogBuild } from '../src/sim/dogLook.js';
import { loadRealDogGltf } from './fixtures/realDogGltf.js';

const NATIVE_HEADS = ['shiba', 'akita', 'samoyede', 'berger_islandais', 'jack_russell'];

describe('têtes de race des chiens', () => {
  const bases = {};
  beforeAll(async () => {
    for (const kind of ['shiba', 'jack']) bases[kind] = realDogBase(await loadRealDogGltf(kind), kind);
  }, 120000);

  it('lit les mélanges de formes', () => {
    expect(parseForme('retriever:0.6 courant')).toEqual([['retriever', 0.6], ['courant', 1]]);
    expect(parseForme('')).toEqual([]);
    expect(formeShare({ forme: 'retriever:0.6 courant:0.6' })).toBe(1);
    expect(formeShare({ forme: '' })).toBe(0);
  });

  it('chaque race demande des formes que son modèle contient ; les races natives n\'en demandent pas', () => {
    for (const breed of Object.keys(DOG_BUILDS)) {
      const B = dogBuild({ breed });
      for (const [name, share] of parseForme(B.forme)) {
        expect(bases[B.model].formes[name], `${breed} ${name}`).toBeTruthy();
        expect(share, breed).toBeGreaterThan(0);
      }
      if (NATIVE_HEADS.includes(breed)) {
        expect(B.forme, breed).toBe('');
        expect(B.key, breed).not.toMatch(/forme/);
      }
    }
  });

  it('les écarts restent dans la tête et l\'encolure, à moins de 7 cm, et la truffe suit', () => {
    for (const base of Object.values(bases)) {
      for (const [name, forme] of Object.entries(base.formes)) {
        let far = 0;
        let farthest = 0;
        for (let i = 0; i < base.prims.coat.count; i++) {
          const d = Math.hypot(...forme.offsets.slice(i * 3, i * 3 + 3)) * forme.pas;
          far = Math.max(far, d);
          if (d > 0.002) farthest = Math.max(farthest, base.W.leg[i * 4 + 2] + base.W.leg[i * 4 + 3] + base.W.tail[i]);
        }
        expect(far, `${base.kind} ${name}`).toBeGreaterThan(0.01);
        expect(far, `${base.kind} ${name}`).toBeLessThan(0.07);
        expect(farthest, `${base.kind} ${name}`).toBeLessThan(0.05);
        expect(formeNose(base, { forme: name }).distanceTo(base.land.nose)).toBeGreaterThan(0.005);
      }
    }
  });

  it('même nombre de sommets pour toutes les races, et des têtes vraiment différentes', () => {
    const base = bases.shiba;
    const plain = deformDog(base, { ...dogBuild({ breed: 'labrador' }), forme: '', key: 'labrador|sans forme' });
    const shaped = deformDog(base, dogBuild({ breed: 'labrador' }));
    expect(shaped.pos.length).toBe(plain.pos.length);
    let moved = 0;
    for (let i = 0; i < base.prims.coat.count; i++) {
      if (base.W.head[i] > 0.9 && Math.hypot(...[0, 1, 2].map((k) => shaped.pos[i * 3 + k] - plain.pos[i * 3 + k])) > 0.005) moved++;
    }
    expect(moved).toBeGreaterThan(1000);
    expect([...shaped.pos].every(Number.isFinite)).toBe(true);
  });

  it('museau raccourci : les paupières du boxer ne reculent pas en laissant sortir le globe', () => {
    const base = bases.shiba;
    const B = dogBuild({ breed: 'boxer' });
    const long = deformDog(base, { ...B, snout: 1, key: 'boxer|museau long' });
    const short = deformDog(base, B);
    const eye = short.heads[base.index.get('eyeL')];
    let lids = 0;
    let muzzle = 0;
    for (let i = 0; i < base.prims.coat.count; i++) {
      const at = [0, 1, 2].map((k) => long.pos[i * 3 + k]);
      const moved = Math.hypot(...at.map((v, k) => v - short.pos[i * 3 + k]));
      if (Math.hypot(at[0] - eye.x, at[1] - eye.y, at[2] - eye.z) < 0.018) lids = Math.max(lids, moved);
      muzzle = Math.max(muzzle, moved);
    }
    expect(muzzle).toBeGreaterThan(0.03);
    expect(lids).toBeLessThan(0.003);
  });
});
