import { describe, it, expect } from 'vitest';
import {
  createAnimal, tickAnimal, applyCare, happiness, mood, lifeStage, breed,
  trainTrick, canRide, cure, NEGLECT_LIMIT, careFull,
} from '../src/sim/animal.js';
import { mulberry32 } from '../src/sim/rng.js';
import { DAYS_PER_YEAR } from '../src/sim/time.js';

const rng = () => mulberry32(42);
const adult = (species, sex) => createAnimal({ species, breed: undefined, sex, ageDays: 5 * DAYS_PER_YEAR, rng: rng() });

describe('besoins', () => {
  it('baissent avec le temps', () => {
    const a = adult('dog', 'f');
    const before = a.needs.hunger;
    tickAnimal(a, 5, { rng: rng() });
    expect(a.needs.hunger).toBeLessThan(before);
  });

  it('nourrir remplit la faim, sauf si l\'animal n\'a pas faim', () => {
    const a = adult('cat', 'f');
    a.needs.hunger = 20;
    expect(applyCare(a, 'feed').ok).toBe(true);
    expect(a.needs.hunger).toBe(65);
    a.needs.hunger = 100;
    expect(applyCare(a, 'feed')).toEqual({ ok: false, reason: 'full' });
  });

  it('un animal fatigué refuse de jouer', () => {
    const a = adult('dog', 'm');
    a.needs.energy = 5;
    expect(applyCare(a, 'play').reason).toBe('tired');
  });

  it('un cheval qui boite se repose : ni longe, ni liberté (le pansage, oui)', () => {
    const a = adult('horse', 'f');
    a.needs.exercise = 10;
    a.lame = { cause: 'stone', foot: 1, hours: 0 };
    expect(applyCare(a, 'lunge')).toEqual({ ok: false, reason: 'lameWork' });
    expect(applyCare(a, 'liberty')).toEqual({ ok: false, reason: 'lameWork' });
    a.needs.hygiene = 10;
    expect(applyCare(a, 'brush').ok).toBe(true);
  });

  it('un cheval déjà tout propre ne se panse pas ; en sueur après le travail, si', () => {
    const a = adult('horse', 'm');
    a.needs.grooming = 98;
    expect(careFull(a, 'brush')).toBe(true);
    a.sweat = 0.5;
    expect(careFull(a, 'brush')).toBe(false);
    expect(applyCare(a, 'brush').ok).toBe(true);
    expect(a.sweat).toBeUndefined();
  });
});

describe('négligence', () => {
  it('un animal négligé devient triste puis malade, mais ne meurt pas', () => {
    const a = adult('rabbit', 'f');
    for (const n of Object.keys(a.needs)) a.needs[n] = 0;
    expect(mood(a)).toBe('sad');
    const events = tickAnimal(a, NEGLECT_LIMIT + 1, { rng: rng() });
    expect(events).toContain('sick');
    expect(mood(a)).toBe('sick');
    for (let i = 0; i < 50; i++) tickAnimal(a, 2, { rng: rng() });
    expect(a.health).toBeGreaterThanOrEqual(15);
    cure(a);
    expect(a.sick).toBeNull();
  });
});

describe('âge', () => {
  it('passe de bébé à adulte et meurt de vieillesse', () => {
    const a = createAnimal({ species: 'rabbit', ageDays: 0, rng: rng() });
    expect(lifeStage(a)).toBe('baby');
    a.ageDays = 2 * DAYS_PER_YEAR;
    expect(lifeStage(a)).toBe('adult');
    a.ageDays = a.lifespanYears * DAYS_PER_YEAR - 0.01;
    expect(tickAnimal(a, 1, { rng: rng() })).toContain('died');
  });

  it('un poulain ne peut pas être monté', () => {
    const foal = createAnimal({ species: 'horse', ageDays: 6, rng: rng() });
    expect(canRide(foal).reason).toBe('tooYoung');
    expect(canRide(adult('horse', 'm')).ok).toBe(true);
  });
});

describe('dressage', () => {
  it('il faut d\'abord créer un lien en jouant avec l\'animal', () => {
    const a = adult('dog', 'f');
    a.bond = 0;
    expect(trainTrick(a, 'sit').reason).toBe('bond');
    for (let i = 0; i < 6; i++) { a.needs.exercise = 10; a.needs.energy = 100; applyCare(a, 'play'); }
    expect(a.bond).toBeGreaterThanOrEqual(20);
    expect(trainTrick(a, 'sit').ok).toBe(true);
  });

  it('finit par apprendre un tour', () => {
    const a = adult('dog', 'f');
    a.bond = 50;
    const r = rng();
    let learned = false;
    for (let i = 0; i < 40 && !learned; i++) {
      a.needs.energy = 100;
      learned = trainTrick(a, 'sit', r).learned;
    }
    expect(learned).toBe(true);
    expect(happiness(a)).toBeGreaterThan(0);
  });
});

describe('poids', () => {
  it('un animal bien nourri revient vers son poids idéal après avoir maigri', () => {
    const a = adult('horse', 'm');
    a.weight = 40;
    a.needs.hunger = 90;
    tickAnimal(a, 6, { rng: rng() });
    expect(a.weight).toBeGreaterThan(40);
    tickAnimal(a, 48, { rng: rng() });
    expect(a.weight).toBeLessThanOrEqual(50);
  });
});

describe('animalerie : graine choisie d’avance', () => {
  it('l’animal acheté garde la graine de son aperçu 3D (mêmes balzanes, même liste)', () => {
    const a = createAnimal({ species: 'horse', breed: 'selle_francais', colorIndex: 0, sex: 'f', ageDays: 900, seed: 123456 });
    expect(a.look.seed).toBe(123456);
    const b = createAnimal({ species: 'horse', breed: 'selle_francais', colorIndex: 0, sex: 'f', ageDays: 900 });
    expect(Number.isFinite(b.look.seed)).toBe(true); // sans graine : tirée au hasard, comme avant
  });
});
