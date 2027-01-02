import { describe, it, expect } from 'vitest';
import {
  makeRound, pressHen, stepRound, releaseHen, rubStraw, grabEgg, dropEgg, roundTotals, roundDone, roundScore,
  drainEvents, nextStep, shellsFor, roundColors, LIFT_TIME, FUSS_TAP, STRAW_RUB, NEST_COUNT,
} from '../src/ui/minigames/eggRound.js';

const hens = [{ id: 'a', kind: 'rousse' }, { id: 'b', kind: 'blanche' }];

/** Soulève la poule du nid i (le doigt posé assez longtemps). */
function lift(r, i) {
  pressHen(r, i);
  for (let t = 0; t < LIFT_TIME + 0.1; t += 0.05) stepRound(r, 0.05);
}

describe('ramasser les œufs : la partie', () => {
  it('les œufs sont répartis dans les nids, sous une poule ou sous la paille, tous cachés', () => {
    const r = makeRound({ eggs: 5, hens });
    expect(r.nests).toHaveLength(NEST_COUNT);
    expect(r.nests.map((n) => n.cover)).toEqual(['hen', 'straw', 'hen']);
    expect(r.eggs).toHaveLength(5);
    expect(r.eggs.every((e) => e.state === 'hidden')).toBe(true);
    expect(nextStep(r)).toBe('hen');
  });

  it('sans poule, tout est sous la paille ; un seul œuf, un seul nid', () => {
    expect(makeRound({ eggs: 4, hens: [] }).nests.every((n) => n.cover === 'straw')).toBe(true);
    expect(makeRound({ eggs: 1, hens }).nests).toHaveLength(1);
  });

  it('le doigt gardé sur la poule la soulève doucement, et ses œufs apparaissent', () => {
    const r = makeRound({ eggs: 3, hens });
    lift(r, 0);
    expect(r.nests[0].cover).toBe(null);
    expect(r.eggs.filter((e) => e.nest === 0).every((e) => e.state === 'shown')).toBe(true);
    expect(drainEvents(r).map((e) => e.type)).toEqual(['lifted']);
  });

  it('un toucher trop bref la fait râler ; lâchée en route, elle se rassoit', () => {
    const r = makeRound({ eggs: 3, hens });
    pressHen(r, 0);
    stepRound(r, FUSS_TAP / 2);
    releaseHen(r, 0);
    expect(drainEvents(r).map((e) => e.type)).toEqual(['fuss']);
    pressHen(r, 0);
    stepRound(r, LIFT_TIME / 2);
    releaseHen(r, 0);
    expect(drainEvents(r).map((e) => e.type)).toEqual(['settle']);
    stepRound(r, 1);
    expect(r.nests[0].lift).toBe(0);
    expect(r.nests[0].cover).toBe('hen');
  });

  it('frotter la paille fait apparaître les œufs cachés', () => {
    const r = makeRound({ eggs: 3, hens });
    expect(rubStraw(r, 1, STRAW_RUB / 2)).toBe(true);
    expect(r.nests[1].cover).toBe('straw');
    rubStraw(r, 1, STRAW_RUB / 2);
    expect(r.nests[1].cover).toBe(null);
    expect(nextStep(r)).toBe('egg');
    expect(rubStraw(r, 0, STRAW_RUB)).toBe(false); // (sous la poule : pas de paille à frotter)
  });

  it('on ne prend qu\'un œuf qu\'on voit ; posé doucement il est dans le panier, trop fort il casse, à côté il revient', () => {
    const r = makeRound({ eggs: 3, hens });
    const [first] = r.eggs;
    expect(grabEgg(r, first.id)).toBe(false); // (encore sous la poule)
    lift(r, 0);
    drainEvents(r);
    expect(grabEgg(r, first.id)).toBe(true);
    expect(dropEgg(r, first.id, { speed: 900, overBasket: false })).toBe('back');
    expect(first.state).toBe('shown');
    grabEgg(r, first.id);
    expect(dropEgg(r, first.id, { speed: 20, overBasket: true })).toBe('placed');
    const r2 = makeRound({ eggs: 1, hens });
    lift(r2, 0);
    grabEgg(r2, 0);
    expect(dropEgg(r2, 0, { speed: 2000, overBasket: true })).toBe('broken');
    expect(roundDone(r2)).toBe(true);
    expect(roundScore(r2)).toBeLessThan(1);
  });

  it('la partie finit quand tous les œufs sont posés : trois étoiles sans casse', () => {
    const r = makeRound({ eggs: 4, hens });
    lift(r, 0);
    lift(r, 2);
    rubStraw(r, 1, STRAW_RUB);
    for (const e of r.eggs) {
      grabEgg(r, e.id);
      dropEgg(r, e.id, { speed: 10, overBasket: true });
    }
    expect(roundTotals(r)).toEqual({ placed: 4, broken: 0, total: 4, left: 0 });
    expect(roundDone(r)).toBe(true);
    expect(roundScore(r)).toBe(1);
    expect(nextStep(r)).toBe('done');
  });
});

describe('ramasser les œufs : les couleurs', () => {
  it('sans couleurs données, chaque œuf a celle d\'une poule', () => {
    const r = makeRound({ eggs: 4, hens });
    expect(r.eggs.every((e) => ['brun', 'blanc'].includes(e.color))).toBe(true);
    expect(makeRound({ eggs: 2, hens: [] }).eggs.map((e) => e.color)).toEqual(['brun', 'brun']);
  });

  it('les œufs du nid gardent leurs couleurs, et sous une poule on trouve d\'abord les siens', () => {
    const flock = [{ id: 'a', kind: 'bleue' }, { id: 'b', kind: 'noire' }];
    const colors = ['creme', 'creme', 'chocolat', 'bleu', 'creme'];
    const r = makeRound({ eggs: 5, hens: flock, colors });
    expect(r.eggs.map((e) => e.color).sort()).toEqual([...colors].sort());
    // (nid 0 sous la poule bleue, nid 2 sous la noire)
    expect(r.eggs.filter((e) => e.nest === 0).map((e) => e.color)).toContain('bleu');
    expect(r.eggs.filter((e) => e.nest === 2).map((e) => e.color)).toContain('chocolat');
    expect(shellsFor(['bleu', null, 'bleu'], ['creme', 'bleu'])).toEqual(['bleu', 'creme', 'brun']);
  });

  it('le résultat dit la couleur des œufs posés et cassés', () => {
    const r = makeRound({ eggs: 2, hens: [], colors: ['bleu', 'creme'] });
    for (const n of r.nests) rubStraw(r, n.i, STRAW_RUB);
    const blue = r.eggs.find((e) => e.color === 'bleu');
    const cream = r.eggs.find((e) => e.color === 'creme');
    grabEgg(r, blue.id);
    dropEgg(r, blue.id, { speed: 10, overBasket: true });
    grabEgg(r, cream.id);
    dropEgg(r, cream.id, { speed: 9999, overBasket: true });
    const { placedBy, brokenBy } = roundColors(r);
    expect(placedBy.bleu).toBe(1);
    expect(brokenBy.creme).toBe(1);
    expect(Object.values(placedBy).reduce((a, b) => a + b, 0)).toBe(1);
  });
});
