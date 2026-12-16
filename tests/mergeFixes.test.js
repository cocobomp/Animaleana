// Corrections après la fusion des six chantiers (vente, poules, chevaux, cours, véto 3D, carnet et portes ouvertes).
import { describe, it, expect } from 'vitest';
import { salePrice, saleBlock, sellAnimal, ownAnimals } from '../src/sim/sale.js';
import { DIFFICULTY_RULES, vitalTick } from '../src/sim/difficulty.js';
import { createAnimal, tickAnimal, canRide } from '../src/sim/animal.js';
import { createProfile, migrate } from '../src/sim/profile.js';
import { planTrip, tickTrip, runToEnd } from '../src/sim/trip.js';
import { adoptFoster } from '../src/sim/openDay.js';
import { familyIndex } from '../src/sim/pedigree.js';
import { mulberry32 } from '../src/sim/rng.js';
import { DAYS_PER_YEAR } from '../src/sim/time.js';

const rng = () => mulberry32(5);
const make = (species, opts = {}) => createAnimal({ species, sex: 'f', ageDays: 3 * DAYS_PER_YEAR, rng: rng(), ...opts });
const HC = DIFFICULTY_RULES.hardcore;
const farm = (n = 2) => {
  const p = createProfile('Léa', 'manage', 'maison');
  for (let i = 0; i < n; i++) p.animals.push(make('dog'));
  return p;
};

describe('🤝 vente : pas d\'argent sans fin avec les animaux du refuge', () => {
  it('un animal recueilli gratuitement (paid 0) part sans argent ; un animal acheté garde son prix', () => {
    const free = make('horse', { ageDays: 8 * DAYS_PER_YEAR });
    free.paid = 0;
    const bought = make('horse', { ageDays: 8 * DAYS_PER_YEAR });
    bought.paid = 900;
    expect(salePrice(free)).toBe(0);
    expect(salePrice(bought)).toBeGreaterThan(0);
  });

  it('vendre un animal du refuge ne rapporte rien', () => {
    const p = farm(2);
    p.animals[0].paid = 0;
    const money = p.money;
    const res = sellAnimal(p, p.animals[0], { day: 3, buyer: 'Maya' });
    expect(res.ok).toBe(true);
    expect(res.price).toBe(0);
    expect(p.money).toBe(money);
  });
});

describe('🏡 chiens du refuge (portes ouvertes)', () => {
  it('ne se vendent pas et ne comptent pas pour « ton dernier animal »', () => {
    const p = farm(1);
    const foster = make('dog');
    foster.foster = { since: 1 };
    p.animals.push(foster);
    expect(ownAnimals(p)).toHaveLength(1);
    expect(saleBlock(p, foster)).toBe('client');
    expect(saleBlock(p, p.animals[0])).toBe('last');
  });

  it('en Hardcore, ils ne passent jamais sous « critique » (protégés)', () => {
    const a = make('dog');
    a.foster = { since: 1 };
    for (const n of Object.keys(a.needs)) a.needs[n] = 0;
    a.health = HC.criticalAt;
    for (let i = 0; i < 100; i++) vitalTick(a, 1, HC, {});
    expect(a.health).toBeGreaterThanOrEqual(HC.criticalAt);
    expect(a.vital?.gone).toBeFalsy();
  });

  it('adopté par une famille : plus d\'aide qui s\'en occupe en priorité', () => {
    const p = farm(1);
    const foster = make('dog');
    foster.foster = { since: 1 };
    p.animals.push(foster);
    p.helpers = [{ id: 'h1', priority: foster.id }];
    adoptFoster(p, foster.id, 4);
    expect(p.helpers[0].priority).toBeUndefined();
  });
});

describe('🌳 un animal vendu reste dans l\'arbre de famille', () => {
  it('son souvenir garde son id et ses parents, avec l\'acheteur', () => {
    const p = farm(3);
    const [mum, dad, pup] = p.animals;
    pup.parents = [mum.id, dad.id];
    sellAnimal(p, pup, { day: 5, buyer: 'Maya' });
    const rec = p.memorial.at(-1);
    expect(rec).toMatchObject({ id: pup.id, parents: [mum.id, dad.id], cause: 'sold', buyer: 'Maya' });
    expect(familyIndex(p).get(pup.id)).toMatchObject({ gone: true, cause: 'sold', buyer: 'Maya' });
  });
});

describe('🔥 l\'état « va très mal » redescend', () => {
  it('critique, puis santé entre « faible » et la guérison : de nouveau « faible » (sommeil permis)', () => {
    const a = make('dog');
    a.vital = { stage: 'critical', warnings: 2, lastChanceHours: 0, remindIn: 0 };
    a.health = (HC.weakAt + HC.recoverAt) / 2;
    vitalTick(a, 1, HC, {});
    expect(a.vital.stage).toBe('weak');
  });
});

describe('🌱 en Facile, personne ne meurt en voyage', () => {
  it('un très vieil animal prend sa retraite pendant le trajet au lieu de mourir', () => {
    const old = make('dog', { ageDays: 40 * DAYS_PER_YEAR });
    const trip = planTrip({ mode: 'van', hours: 30, animals: [old] });
    const events = runToEnd(trip, [old], { rng: rng(), rules: DIFFICULTY_RULES.easy }).flatMap((x) => x.events);
    expect(events).not.toContain('died');
  });

  it('en Hardcore, pas de mort pendant le trajet non plus (comme un saut de temps)', () => {
    const old = make('dog', { ageDays: 40 * DAYS_PER_YEAR });
    const trip = planTrip({ mode: 'van', hours: 3, animals: [old] });
    const out = tickTrip(trip, [old], 1, { rng: rng(), rules: HC });
    expect(out.events.flatMap((x) => x.events)).not.toContain('died');
  });

  it('sans règles (anciens appels), comme avant', () => {
    const old = make('dog', { ageDays: 40 * DAYS_PER_YEAR });
    expect(tickAnimal(old, 1, { rng: rng() })).toContain('died');
  });
});

describe('🐴 ancienne partie dont le seul cheval est un poney miniature', () => {
  const falabella = () => {
    const a = make('horse', { breed: 'falabella', ageDays: 8 * DAYS_PER_YEAR });
    a.gear = { ...(a.gear ?? {}), saddle: 'saddle_basic' };
    return a;
  };

  it('il reste montable (legacyRide) et garde sa selle', () => {
    const old = { ...createProfile('Léa', 'manage', 'maison'), animals: [falabella()] };
    delete old.leadingChecked;
    const p = migrate(JSON.parse(JSON.stringify(old)));
    expect(p.animals[0].legacyRide).toBe(true);
    expect(p.animals[0].gear.saddle).toBe('saddle_basic');
    expect(canRide(p.animals[0]).reason).not.toBe('tooSmall');
  });

  it('une nouvelle partie, ou une ferme avec un autre cheval : le poney miniature ne se monte pas', () => {
    const fresh = { ...createProfile('Léa', 'manage', 'maison'), animals: [falabella()] };
    expect(migrate(JSON.parse(JSON.stringify(fresh))).animals[0].legacyRide).toBeUndefined();
    const mixed = { ...createProfile('Léa', 'manage', 'maison'), animals: [falabella(), make('horse', { ageDays: 8 * DAYS_PER_YEAR })] };
    delete mixed.leadingChecked;
    const p = migrate(JSON.parse(JSON.stringify(mixed)));
    expect(p.animals[0].legacyRide).toBeUndefined();
    expect(canRide(p.animals[0]).reason).toBe('tooSmall');
  });
});
