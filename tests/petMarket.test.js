import { describe, expect, it } from 'vitest';

import { createAnimal } from '../src/sim/animal.js';
import { BED_MODELS } from '../src/sim/petBeds.js';
import { bowlOf } from '../src/sim/petBowls.js';
import {
  SHELVES, SHELF_IDS, canTry, fitsPet, isLoved, isShared, itemColors, itemEmoji, marketAction, marketBuy, marketPrice, shownColor,
} from '../src/sim/petMarket.js';
import { favouriteBed, favouriteToy } from '../src/sim/petTastes.js';
import { PET_TOYS, buyToy, hasToy, ownedToys, playedAlone, toyPlayed, toysFor } from '../src/sim/petToys.js';
import { createProfile } from '../src/sim/profile.js';
import { lendLead } from '../src/sim/town.js';

const pet = (species, breed, more = {}) => createAnimal({ species, breed, ageDays: 900, name: 'Perle', sex: 'f', ...more });
const withMoney = (money) => Object.assign(createProfile('Test', 'manage'), { money });

describe('les jouets', () => {
  it('une douzaine, de 5 à 45 pièces, pour chien, chat ou lapin', () => {
    const all = Object.values(PET_TOYS);
    expect(all).toHaveLength(12);
    for (const toy of all) {
      expect(toy.price).toBeGreaterThanOrEqual(5);
      expect(toy.price).toBeLessThanOrEqual(45);
      expect(toy.colors.length).toBeGreaterThan(0);
    }
    for (const s of ['dog', 'cat', 'rabbit']) expect(toysFor(s).length).toBeGreaterThan(1);
  });

  it('un jouet acheté est à toute la maison ; changer sa couleur est gratuit', () => {
    const p = withMoney(20);
    expect(buyToy(p, 'plushDuck', 'honey')).toMatchObject({ ok: true, isNew: true });
    expect(p.money).toBe(0);
    expect(buyToy(p, 'plushDuck', 'cream')).toMatchObject({ ok: true, isNew: false });
    expect(ownedToys(p)).toEqual([{ id: 'plushDuck', color: 'cream' }]);
    expect(buyToy(p, 'frisbee', 'red')).toEqual({ ok: false, reason: 'money' });
    expect(hasToy(p, 'frisbee')).toBe(false);
  });

  it('une ancienne partie, ou un jouet inconnu, s’ouvre sans rien casser', () => {
    const p = withMoney(5);
    expect(ownedToys(p)).toEqual([]);
    p.petToys = { rocket: 'red', mouse: 'plaid' };
    expect(ownedToys(p)).toEqual([{ id: 'mouse', color: PET_TOYS.mouse.colors[0] }]);
  });

  it('jouer avec son préféré compte double, jouer seul compte une fois toutes les deux heures', () => {
    const a = pet('dog', 'golden');
    a.needs.affection = 50;
    a.bond = 10;
    toyPlayed(a, false);
    expect([a.needs.affection, a.bond]).toEqual([54, 11]);
    toyPlayed(a, true);
    expect([a.needs.affection, a.bond]).toEqual([62, 13]);
    expect(playedAlone(a, 1000)).toBe(true);
    expect(playedAlone(a, 1060)).toBe(false);
    expect(playedAlone(a, 1121)).toBe(true);
  });
});

describe('les colliers', () => {
  it('un collier prêté pour la ville n’est pas à lui : elle lui en met un, il le garde', () => {
    const p = withMoney(500);
    const a = pet('dog', 'golden');
    p.animals.push(a);
    lendLead(a);
    const collar = { kind: 'gear', id: 'collar' };
    expect(marketAction(p, collar, { a, color: 'red' }).kind).not.toBe('using');
    expect(marketBuy(p, collar, { a, color: 'red' }).ok).toBe(true);
    expect(marketAction(p, collar, { a, color: 'red' }).kind).toBe('using');
    expect(a.gear.neck.lent).toBeUndefined();
  });
});

describe('les goûts', () => {
  it('stables, et adaptés à la taille', () => {
    for (let i = 0; i < 40; i++) {
      const big = { ...pet('dog', 'terre_neuve'), id: `gros-${i}`, personality: ['shy', 'curious', 'playful'][i % 3] };
      expect(['sofa', 'cushion', 'donut']).toContain(favouriteBed(big));
      const cat = { ...pet('cat', 'europeen'), id: `chat-${i}` };
      expect(favouriteBed(cat)).toBe(favouriteBed(cat));
      expect(favouriteBed(cat)).not.toBe('wicker');
      expect(PET_TOYS[favouriteToy(cat)].species).toContain('cat');
    }
  });

  it('un chiot garde ses goûts en grandissant', () => {
    const puppy = { ...pet('dog', 'terre_neuve', { ageDays: 6 }), id: 'x', personality: 'shy' };
    expect(favouriteBed(puppy)).toBe(favouriteBed({ ...puppy, ageDays: 2000 }));
  });
});

describe('les rayons', () => {
  it('chaque article a un prix, une image et un bouton qui répond', () => {
    const p = withMoney(500);
    const rosie = pet('dog', 'golden');
    const minou = pet('cat', 'europeen');
    p.animals.push(rosie, minou);
    expect(SHELF_IDS[0]).toBe('beds');
    expect(SHELVES.beds.items.map((i) => i.id).sort()).toEqual(Object.keys(BED_MODELS).sort());
    for (const item of SHELF_IDS.flatMap((id) => SHELVES[id].items)) {
      expect(itemEmoji(item)).toBeTruthy();
      expect(marketPrice(item)).toBeGreaterThanOrEqual(0);
      const a = [rosie, minou].find((x) => fitsPet(item, x)) ?? null;
      const color = shownColor(p, item, a);
      if (Object.keys(itemColors(item)).length) expect(itemColors(item)).toHaveProperty(color);
      if (a) expect(['buy', 'use', 'using', 'full']).toContain(marketAction(p, item, { a, color }).kind);
    }
  });

  it('un panier est payé et devient le sien', () => {
    const p = withMoney(30);
    const a = pet('dog', 'beagle');
    p.animals.push(a);
    const item = { kind: 'bed', id: 'donut' };
    expect(marketAction(p, item, { a, color: 'rose' })).toMatchObject({ kind: 'buy', price: 25 });
    expect(marketBuy(p, item, { a, color: 'rose' }).ok).toBe(true);
    expect(p.money).toBe(5);
    expect(a.bed).toEqual({ model: 'donut', color: 'rose' });
    expect(marketAction(p, { kind: 'bed', id: 'sofa' }, { a, color: 'rose' })).toMatchObject({ kind: 'short', missing: 45 });
    expect(marketBuy(p, { kind: 'bed', id: 'sofa' }, { a, color: 'rose' }).ok).toBe(false);
    expect(p.money).toBe(5);
  });

  it('un collier déjà porté par un autre ne sert pas deux fois', () => {
    const p = withMoney(100);
    const [a, b] = [pet('dog', 'golden'), pet('cat', 'europeen')];
    p.animals.push(a, b);
    const item = { kind: 'gear', id: 'collar' };
    expect(marketAction(p, item, { a, color: 'navy' }).kind).toBe('use'); // (celui offert au début)
    expect(marketBuy(p, item, { a, color: 'navy' }).ok).toBe(true);
    expect(p.money).toBe(100);
    expect(marketAction(p, item, { a: b, color: 'pink' })).toMatchObject({ kind: 'buy', price: 15 });
    expect(marketBuy(p, item, { a: b, color: 'pink' }).ok).toBe(true);
    expect([a.gear.neck.color, b.gear.neck.color, p.money]).toEqual(['navy', 'pink', 85]);
  });

  it('une gamelle à son nom, une friandise croquée sur place', () => {
    const p = withMoney(20);
    const a = pet('cat', 'europeen');
    a.needs.hunger = 60;
    p.animals.push(a);
    expect(marketBuy(p, { kind: 'bowl', id: 'ceramic' }, { a, color: 'sky' }).ok).toBe(true);
    expect(bowlOf(a)).toEqual({ model: 'ceramic', color: 'sky' });
    expect(marketBuy(p, { kind: 'treat', id: 'salmon' }, { a }).ok).toBe(true);
    expect(a.needs.hunger).toBeGreaterThan(60);
    a.needs.hunger = 100;
    expect(marketAction(p, { kind: 'treat', id: 'salmon' }, { a }).kind).toBe('full');
    expect(marketBuy(p, { kind: 'treat', id: 'salmon' }, { a }).ok).toBe(false);
  });

  it('on essaie les paniers et les jouets ; les jouets sont pour toute la maison', () => {
    expect(SHELF_IDS.filter((id) => SHELVES[id].items.every(canTry))).toEqual(['beds', 'toys', 'cats']);
    expect(isShared({ kind: 'toy', id: 'mouse' })).toBe(true);
    expect(isShared({ kind: 'bed', id: 'sofa' })).toBe(false);
    const a = pet('dog', 'golden');
    expect(SHELVES.beds.items.filter((i) => isLoved(i, a))).toHaveLength(1);
  });
});
