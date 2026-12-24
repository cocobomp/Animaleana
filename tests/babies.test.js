// 🍼 Les petits (src/sim/babies.js) : qui peut se rencontrer, l'attente d'un jour, les places, la portée gardée.
import { describe, it, expect } from 'vitest';
import { createAnimal, growthScale, tickAnimal } from '../src/sim/animal.js';
import {
  FARM_MAX, WAIT_MINUTES, bellyOf, daysToAdult, drawLitter, expectBabies, litterRange, meetBlock, placesFor, realMinutes,
  settleWait, waitView, welcomeLitter,
} from '../src/sim/babies.js';
import { wishOf } from '../src/sim/horseWish.js';
import { createProfile } from '../src/sim/profile.js';
import { SPECIES } from '../src/sim/species.js';
import { seeded } from '../src/sim/rng.js';

const ALL = ['dog', 'cat', 'rabbit', 'horse', 'cow', 'sheep', 'goat'];
const DAY = 1440;

function farm() {
  const p = createProfile({ name: 'Test' });
  p.animals = [];
  p.clock = 10 * DAY;
  return p;
}

function add(p, species, sex, o = {}) {
  const a = createAnimal({ species, breed: SPECIES[species].breeds[0].id, sex, name: `${species}-${sex}-${p.animals.length}`, location: p.place, rng: seeded(`${species}${sex}${p.animals.length}`), ...o });
  p.animals.push(a);
  return a;
}

const pair = (p, species) => [add(p, species, 'm'), add(p, species, 'f')];
const why = (p, a, b) => meetBlock(a, b, { profile: p, clock: p.clock });

describe('🍼 présenter deux animaux', () => {
  it.each(ALL)('%s : deux adultes en bonne santé, ça marche toujours (sans niveau, ni lien, ni vétérinaire)', (species) => {
    const p = farm();
    const [m, f] = pair(p, species);
    Object.assign(m, { bond: 0, weight: 95, lastVet: undefined });
    Object.assign(f, { bond: 0, weight: 5, lastVet: undefined });
    expect(why(p, m, f)).toBeNull();
    expect(why(p, f, m)).toBeNull();
  });

  it('dit une seule chose à la fois, et quand : trop jeune, malade, attend déjà, se repose', () => {
    const p = farm();
    const [m, f] = pair(p, 'dog');
    f.ageDays = SPECIES.dog.adultYears * 12 - 2;
    f.sick = { id: 'cold' };
    expect(why(p, m, f)).toMatchObject({ id: 'young', who: f, n: 2 });
    expect(daysToAdult(f)).toBe(2);
    f.ageDays = 40;
    expect(why(p, m, f)).toMatchObject({ id: 'sick', who: f });
    f.sick = null;
    expectBabies(m, f, p.clock);
    expect(why(p, m, f)).toMatchObject({ id: 'expecting', who: f });
    delete f.pregnant;
    f.restUntil = p.clock + 300;
    expect(why(p, m, f)).toMatchObject({ id: 'rest', who: f, minutes: 300 });
    p.clock += 300;
    expect(why(p, m, f)).toBeNull();
  });

  it('refuse deux mâles ou deux espèces', () => {
    const p = farm();
    const [dog] = pair(p, 'dog');
    const [cat, kitty] = pair(p, 'cat');
    expect(why(p, dog, kitty).id).toBe('pair');
    expect(why(p, cat, dog).id).toBe('pair');
  });

  it('un animal âgé peut encore avoir des petits', () => {
    const p = farm();
    const [m, f] = pair(p, 'cat');
    m.ageDays = SPECIES.cat.lifespanYears * 12 * 0.8;
    expect(why(p, m, f)).toBeNull();
  });
});

describe('🍼 les places', () => {
  it('plus de place : il le dit, avec ce qui en ajoute', () => {
    const p = farm();
    const [m, f] = pair(p, 'dog');
    while (placesFor(p, 'dog').free > 0) add(p, 'dog', 'f');
    const block = why(p, m, f);
    expect(block.id).toBe('room');
    expect(block.room).toMatchObject({ free: 0, build: 'kennel' });
  });

  it('jamais plus de petits que de places, et au moins un', () => {
    const p = farm();
    const [m, f] = pair(p, 'rabbit');
    while (placesFor(p, 'rabbit').free > 1) add(p, 'rabbit', 'f');
    expect(litterRange(p, 'rabbit').max).toBe(1);
    expectBabies(m, f, p.clock);
    expect(drawLitter(p, f, { day: 11, rng: seeded('x') })).toHaveLength(1);
  });

  it('la ferme entière a un plafond, et les animaux des clients ne prennent pas de place', () => {
    const p = farm();
    pair(p, 'cat');
    const before = placesFor(p, 'cat').used;
    add(p, 'cat', 'f').client = { id: 'c' };
    expect(placesFor(p, 'cat').used).toBe(before);
    while (p.animals.length < FARM_MAX) add(p, 'sheep', 'f');
    expect(placesFor(p, 'cat')).toMatchObject({ free: 0, crowded: true });
  });
});

describe('🍼 l\'attente', () => {
  it.each(ALL)('%s : un jour de jeu, soit 30 vraies minutes au rythme normal', (species) => {
    const p = farm();
    const [m, f] = pair(p, species);
    const mother = expectBabies(m, f, p.clock);
    expect(mother).toBe(f);
    expect(waitView(f, p.clock)).toMatchObject({ k: 0, left: WAIT_MINUTES, ready: false });
    expect(realMinutes(WAIT_MINUTES, 'normal')).toBe(30);
    expect(realMinutes(WAIT_MINUTES, 'fast')).toBe(10);
    expect(waitView(f, p.clock + WAIT_MINUTES)).toMatchObject({ k: 1, left: 0, ready: true });
    expect(waitView(m, p.clock)).toBeNull();
  });

  it('le ventre se voit dès le premier quart, et grossit jusqu\'à la fin', () => {
    const p = farm();
    const [m, f] = pair(p, 'cat');
    expect(bellyOf(f, p.clock)).toBe(0);
    expectBabies(m, f, p.clock);
    const at = [0, 0.25, 0.5, 0.75, 1].map((k) => bellyOf(f, p.clock + k * WAIT_MINUTES));
    expect(at[1]).toBeGreaterThan(0.25);
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1]);
    expect(at[4]).toBeCloseTo(1);
  });

  it('une attente des anciennes règles (six jours) est raccourcie à un jour, une attente finie est prête', () => {
    const mare = { species: 'horse', pregnant: { due: 16, father: 'x' } };
    settleWait(mare, 10 * DAY);
    expect(waitView(mare, 10 * DAY).left).toBe(WAIT_MINUTES);
    const late = { species: 'horse', pregnant: { due: 9, father: 'x' } };
    settleWait(late, 10 * DAY);
    expect(waitView(late, 10 * DAY).ready).toBe(true);
    const at = mare.pregnant.at;
    settleWait(mare, 11 * DAY);
    expect(mare.pregnant.at).toBe(at);
  });
});

describe('🍼 la portée', () => {
  const RANGE = { dog: [2, 4], cat: [2, 4], rabbit: [2, 5], sheep: [1, 2], goat: [1, 2], horse: [1, 1], cow: [1, 1] };

  it.each(ALL)('%s : le bon nombre de petits', (species) => {
    const seen = new Set();
    for (let i = 0; i < 60; i++) {
      const p = farm();
      const [m, f] = pair(p, species);
      expectBabies(m, f, p.clock);
      const n = drawLitter(p, f, { day: 11, rng: seeded(`${species}${i}`) }).length;
      seen.add(n);
      expect(n).toBeGreaterThanOrEqual(RANGE[species][0]);
      expect(n).toBeLessThanOrEqual(RANGE[species][1]);
    }
    expect(Math.max(...seen)).toBe(RANGE[species][1]);
  });

  it('tirée une seule fois : quitter et revenir (même après une sauvegarde) retrouve les mêmes petits', () => {
    const p = farm();
    const [m, f] = pair(p, 'dog');
    expectBabies(m, f, p.clock);
    const first = drawLitter(p, f, { day: 11 }).map((b) => b.id);
    const saved = JSON.parse(JSON.stringify(p));
    const mother = saved.animals.find((a) => a.id === f.id);
    expect(drawLitter(saved, mother, { day: 12 }).map((b) => b.id)).toEqual(first);
    expect(mother.pregnant.born).toBe(0);
  });

  it('ils rejoignent la ferme avec leurs parents ; la maman se repose un jour, le papa est prêt tout de suite', () => {
    const p = farm();
    const [m, f] = pair(p, 'cat');
    expectBabies(m, f, p.clock);
    const babies = drawLitter(p, f, { day: 11 });
    const names = new Set([...babies.map((b) => b.name), m.name, f.name]);
    expect(names.size).toBe(babies.length + 2);
    expect(p.animals).toHaveLength(2);
    welcomeLitter(p, f, p.clock);
    welcomeLitter(p, f, p.clock);
    expect(p.animals).toHaveLength(2 + babies.length);
    for (const b of babies) expect(b).toMatchObject({ parents: [f.id, m.id], location: p.place, ageDays: 0 });
    expect(f.pregnant).toBeUndefined();
    expect(why(p, m, f)).toMatchObject({ id: 'rest', who: f });
    const other = add(p, 'cat', 'f');
    expect(why(p, m, other)).toBeNull();
  });

  it('un nouveau-né tète : ni faim ni soif, un poulain d\'un jour ne demande que des câlins', () => {
    const p = farm();
    const [m, f] = pair(p, 'horse');
    expectBabies(m, f, p.clock);
    drawLitter(p, f, { day: 11 });
    welcomeLitter(p, f, p.clock);
    const foal = p.animals.find((a) => a.parents);
    tickAnimal(foal, 20, { rng: seeded('lait') });
    expect(Math.min(foal.needs.hunger, foal.needs.thirst)).toBeGreaterThanOrEqual(80);
    expect(wishOf(foal, { day: 11, hour: 10 })).toMatchObject({ id: 'pet' });
    foal.ageDays = 3;
    expect(wishOf(foal, { day: 13, hour: 10 })).toMatchObject({ id: 'hay' });
  });

  it('un nouveau-né est vraiment petit, et grandit sans à-coup', () => {
    for (const species of ['dog', 'cat', 'rabbit']) {
      const a = createAnimal({ species, breed: SPECIES[species].breeds[0].id, ageDays: 0, rng: seeded('n') });
      const sizes = [0, 0.5, 1, 1.5, 2, 4].map((d) => growthScale({ ...a, ageDays: d }));
      expect(sizes[0]).toBeLessThan(0.31);
      for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
    }
  });
});
