import { describe, it, expect } from 'vitest';
import { salePrice, saleFactors, saleBlock, sellAnimal, ownAnimals, SALE } from '../src/sim/sale.js';
import { createAnimal } from '../src/sim/animal.js';
import { createProfile } from '../src/sim/profile.js';
import { register } from '../src/sim/competitions.js';
import { mulberry32 } from '../src/sim/rng.js';
import { DAYS_PER_YEAR } from '../src/sim/time.js';

const rng = () => mulberry32(3);
const make = (species, opts = {}) => createAnimal({ species, sex: 'f', ageDays: 3 * DAYS_PER_YEAR, rng: rng(), ...opts });
const farm = (n = 2) => {
  const p = createProfile('Léa', 'manage', 'maison');
  for (let i = 0; i < n; i++) p.animals.push(make('dog'));
  return p;
};

describe('prix de vente (fonction pure)', () => {
  it('un cheval vaut plus qu\'un lapin', () => {
    expect(salePrice(make('horse', { ageDays: 8 * DAYS_PER_YEAR }))).toBeGreaterThan(salePrice(make('rabbit')));
  });

  it('une race rare vaut plus qu\'une race courante', () => {
    const common = make('horse', { breed: 'franches_montagnes', ageDays: 8 * DAYS_PER_YEAR });
    const rare = make('horse', { breed: 'akhal_teke', ageDays: 8 * DAYS_PER_YEAR });
    expect(salePrice(rare)).toBeGreaterThan(salePrice(common));
  });

  it('un animal en pleine santé vaut plus qu\'un malade', () => {
    const fit = make('dog');
    const ill = make('dog');
    ill.health = 30;
    ill.sick = 'cold';
    expect(salePrice(fit)).toBeGreaterThan(salePrice(ill));
  });

  it('un animal bien dressé vaut plus', () => {
    const plain = make('dog');
    const trained = make('dog');
    for (const k of Object.keys(trained.skills)) trained.skills[k] = 90;
    trained.tricks = { sit: 100, paw: 100 };
    expect(salePrice(trained)).toBeGreaterThan(salePrice(plain));
  });

  it('un vieil animal vaut moins qu\'un adulte', () => {
    const grown = make('dog');
    const old = make('dog');
    old.ageDays = old.lifespanYears * 0.9 * DAYS_PER_YEAR;
    expect(salePrice(old)).toBeLessThan(salePrice(grown));
  });

  it('le prix est un multiple de 5, jamais sous le minimum', () => {
    const a = make('rabbit');
    a.health = 1;
    a.sick = 'flu';
    a.ageDays = a.lifespanYears * DAYS_PER_YEAR;
    const price = salePrice(a);
    expect(price % 5).toBe(0);
    expect(price).toBeGreaterThanOrEqual(SALE.minPrice);
  });

  it('les facteurs sont lisibles pour l\'écran de confirmation', () => {
    const f = saleFactors(make('dog'));
    expect(f).toEqual(expect.objectContaining({ base: expect.any(Number), health: expect.any(Number), training: expect.any(Number), age: expect.any(Number) }));
  });

  it('même animal, même prix', () => {
    const a = make('horse');
    expect(salePrice(a)).toBe(salePrice(a));
  });
});

describe('quand on ne peut pas vendre', () => {
  it('un animal de client ou de passage', () => {
    const p = farm(3);
    p.animals[0].client = { kind: 'boarding' };
    p.animals[1].guest = true;
    expect(saleBlock(p, p.animals[0])).toBe('client');
    expect(saleBlock(p, p.animals[1])).toBe('client');
  });

  it('un animal en voyage, ou loin de la maison', () => {
    const p = farm(3);
    p.animals[0].location = 'alpes';
    expect(saleBlock(p, p.animals[0])).toBe('away');
    p.place = 'alpes';
    p.animals[1].location = 'alpes';
    expect(saleBlock(p, p.animals[1])).toBe('away');
  });

  it('le dernier animal (les animaux de clients ne comptent pas)', () => {
    const p = farm(1);
    const guest = make('dog');
    guest.client = { kind: 'boarding' };
    p.animals.push(guest);
    expect(ownAnimals(p)).toHaveLength(1);
    expect(saleBlock(p, p.animals[0])).toBe('last');
  });

  it('sinon, c\'est possible', () => {
    const p = farm(2);
    expect(saleBlock(p, p.animals[0])).toBeNull();
  });
});

describe('vendre', () => {
  it('l\'animal part, l\'argent arrive, un souvenir reste', () => {
    const p = farm(2);
    const a = p.animals[0];
    const money = p.money;
    const res = sellAnimal(p, a, { day: 4, buyer: 'Nina' });
    expect(res.ok).toBe(true);
    expect(res.price).toBe(salePrice(a));
    expect(p.money).toBe(money + res.price);
    expect(p.animals).not.toContain(a);
    expect(p.memorial.at(-1)).toEqual(expect.objectContaining({ name: a.name, cause: 'sold', buyer: 'Nina', day: 4, price: res.price }));
    expect(p.stats.animalsSold).toBe(1);
  });

  it('refuse quand ce n\'est pas permis (rien ne change)', () => {
    const p = farm(1);
    const res = sellAnimal(p, p.animals[0], { day: 1 });
    expect(res).toEqual({ ok: false, reason: 'last' });
    expect(p.animals).toHaveLength(1);
  });

  it('en mode bac à sable, pas de pièces (l\'argent est illimité)', () => {
    const p = farm(2);
    p.mode = 'sandbox';
    const money = p.money;
    expect(sellAnimal(p, p.animals[0], { day: 1 }).ok).toBe(true);
    expect(p.money).toBe(money);
  });

  it('garde la ferme cohérente : aides, concours à venir, chien de troupeau', () => {
    const p = farm(3);
    const a = p.animals[0];
    p.helpers.push({ id: 'h1', priority: a.id });
    register(p, { id: 'c1', place: 'maison', day: 9 }, [a.id, p.animals[1].id]);
    sellAnimal(p, a, { day: 2 });
    expect(p.helpers[0].priority).toBeFalsy();
    expect(p.competitions.entries[0].animalIds).toEqual([p.animals[0].id]);
  });

  it('une inscription qui ne garde personne disparaît', () => {
    const p = farm(2);
    const a = p.animals[0];
    register(p, { id: 'c1', place: 'maison', day: 9 }, [a.id]);
    sellAnimal(p, a, { day: 2 });
    expect(p.competitions.entries).toHaveLength(0);
  });
});
