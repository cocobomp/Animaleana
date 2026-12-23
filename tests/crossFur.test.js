// Pelage en mèches des croisés (src/game/models/*Cards.js) : des longueurs entre celles des deux races ; et leurs formes,
// gardées en mémoire tant qu'une bête les porte (src/game/models/shapeCache.js).
import { describe, expect, it, vi } from 'vitest';
import { breedKey, breedRow } from '../src/sim/crossBreed.js';
import { cowBuild } from '../src/sim/cowLook.js';
import { newCrossLook } from '../src/sim/crossLook.js';
import { dogBuild } from '../src/sim/dogLook.js';
import { goatBuild } from '../src/sim/goatLook.js';
import { mulberry32 } from '../src/sim/rng.js';
import { sheepBuild } from '../src/sim/sheepLook.js';
import { cowCardPlan } from '../src/game/models/cowCards.js';
import { goatCardPlan } from '../src/game/models/goatCards.js';
import { horseCardPlan } from '../src/game/models/horseCards.js';
import { holdShape, releaseShape } from '../src/game/models/shapeCache.js';
import { sheepCardPlan } from '../src/game/models/sheepCards.js';

const cross = (species, races, seed = 1) => newCrossLook(species, races, { rng: mulberry32(seed) });
const between = (x, a, b) => {
  expect(x).toBeGreaterThanOrEqual(Math.min(a, b) - 1e-9);
  expect(x).toBeLessThanOrEqual(Math.max(a, b) + 1e-9);
};

describe('le poil en mèches d\'un croisé', () => {
  it('se lit entre les deux lignes de la table, et comme avant pour une race', () => {
    const table = { a: { body: 1, beard: 4 }, b: { body: 3, beard: 0 } };
    expect(breedRow(table, { breed: 'a' }, { rest: table.b })).toBe(table.a);
    expect(breedRow(table, { breed: 'autre' }, { rest: table.b })).toBe(table.b);
    const B = { breed: 'a', cross: { mix: ['a', 'b'], genes: { fur: 0.4, head: 0.6 } } };
    expect(breedRow(table, B, { rest: table.b })).toEqual({ body: 1.8, beard: 2.4 });
    expect(breedRow({ a: 1 }, B, { rest: 0, gene: 'head' })).toBeCloseTo(0.4);
  });

  it('est entre celui des deux races chez la chèvre et la vache, avec sa propre clé', () => {
    const goat = goatBuild(cross('goat', ['col_noir', 'alpine'], 2));
    const [a, b] = ['col_noir', 'alpine'].map((breed) => goatCardPlan(goatBuild({ breed })));
    for (const [k, v] of Object.entries(goatCardPlan(goat))) if (typeof v === 'number' && typeof a[k] === 'number') between(v, a[k], b[k]);
    expect(breedKey(goat)).not.toBe(breedKey(goatBuild({ breed: goat.breed })));
    const cow = cowCardPlan(cowBuild(cross('cow', ['highland', 'angus'], 2)));
    expect(cow.count).toBeGreaterThan(0);
  });

  it('chez le mouton : la laine du visage vient du parent dont il a la tête, les pattes sont laineuses ou rases', () => {
    for (let seed = 1; seed < 20; seed++) {
      const look = cross('sheep', ['nez_noir', 'suffolk'], seed);
      const plan = sheepCardPlan(sheepBuild(look));
      const head = sheepCardPlan(sheepBuild({ breed: look.mix[look.genes.head >= 0.5 ? 1 : 0] }));
      expect(plan.cap).toBeCloseTo(head.cap);
      expect(plan.leg === 0 || plan.leg >= 0.02).toBe(true);
    }
  });

  it('chez le cheval : un poil d\'hiver plus court si un seul parent est un poney velu', () => {
    const build = { feathers: 0 };
    const plan = (races) => horseCardPlan({ breed: races[0], mix: races, build, winter: 1 });
    expect(plan(['shetland', 'fjord']).body).toBeCloseTo(horseCardPlan({ breed: 'shetland', build, winter: 1 }).body);
    expect(plan(['shetland', 'frison']).body).toBeLessThan(plan(['shetland', 'fjord']).body);
    expect(plan(['frison', 'pur_sang'])).toBeNull();
  });

  it('chez le chien : soyeux en rideau (yorkshire) ou pas du tout', () => {
    for (let seed = 1; seed < 20; seed++) {
      const { silky } = dogBuild(cross('dog', ['yorkshire', 'chihuahua'], seed));
      expect(silky === 0 || silky >= 0.5).toBe(true);
    }
  });
});

describe('les formes gardées des moutons, chèvres et vaches', () => {
  it('sont rendues quand plus personne ne les porte, sauf les dernières', () => {
    const shapes = new Map();
    const make = (key) => {
      const S = { key, geo: { dispose: vi.fn() }, hair: new Map([['long', { dispose: vi.fn() }], ['ras', null]]) };
      shapes.set(key, S);
      return holdShape(S);
    };
    const all = Array.from({ length: 12 }, (_, i) => make(`g${i}`));
    holdShape(all[0]);
    for (const S of all) releaseShape(shapes, S);
    expect(shapes.size).toBe(7); // (la première, encore portée, et les six dernières)
    expect(shapes.has('g0')).toBe(true);
    expect(all[1].geo.dispose).toHaveBeenCalledTimes(1);
    expect(all[1].hair.get('long').dispose).toHaveBeenCalledTimes(1);
    expect(all[11].geo.dispose).not.toHaveBeenCalled();
  });
});
