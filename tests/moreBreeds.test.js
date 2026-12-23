import { describe, expect, it } from 'vitest';
import { RABBIT_PATTERN_ID, rabbitCoatPlan } from '../src/game/models/rabbitCoat.js';
import { horseCardPlan } from '../src/game/models/horseCards.js';
import { shopPrice } from '../src/sim/adoption.js';
import { resolveLook } from '../src/sim/baseLook.js';
import { CAT_BUILDS as CAT_SHAPES, catBuild } from '../src/sim/catLook.js';
import { crossBreeds, isCross } from '../src/sim/crossBreed.js';
import { newCrossLook } from '../src/sim/crossLook.js';
import { DOG_BUILDS, dogBuild } from '../src/sim/dogLook.js';
import { horseBuild, horseCoatTraits, horseSocks } from '../src/sim/horseLook.js';
import { MORE_BREEDS } from '../src/sim/moreBreeds.js';
import { RABBIT_BUILDS, rabbitBuild } from '../src/sim/rabbitLook.js';
import { seeded } from '../src/sim/rng.js';
import { SPECIES } from '../src/sim/species.js';

const TEMPERS = ['playful', 'shy', 'cuddly', 'stubborn', 'curious', 'calm'];
const all = Object.entries(MORE_BREEDS).flatMap(([species, breeds]) => breeds.map((b) => [species, b]));
const each = all.map(([species, b]) => [`${species} ${b.id}`, species, b]);

describe('races ajoutées', () => {
  it('au moins douze, réparties sur les chevaux, chiens, chats et lapins', () => {
    expect(all.length).toBeGreaterThanOrEqual(12);
    for (const sp of ['horse', 'dog', 'cat', 'rabbit']) expect(MORE_BREEDS[sp].length, sp).toBeGreaterThanOrEqual(3);
  });

  it.each(each)('%s : au catalogue, à la suite des anciennes, avec un identifiant à elle', (_, species, b) => {
    const { breeds } = SPECIES[species];
    expect(breeds.filter((x) => x.id === b.id)).toHaveLength(1);
    expect(breeds.slice(-MORE_BREEDS[species].length)).toContain(b);
  });

  it.each(each)('%s : nom, pays, caractère, phrase et robes en français et en anglais', (_, species, b) => {
    for (const text of [b.name, b.from, b.desc, ...b.colors.map((c) => c.name)]) {
      expect(text.fr?.length, b.id).toBeGreaterThan(1);
      expect(text.en?.length, b.id).toBeGreaterThan(1);
    }
    expect(b.from.flag).toBeTruthy();
    for (const text of [b.desc.fr, b.desc.en]) expect(text.length, text).toBeLessThanOrEqual(110); // (lue d'un coup d'œil)
    expect(b.temper.length).toBeGreaterThan(0);
    for (const x of b.temper) expect(TEMPERS).toContain(x);
    expect([1, 2, 3]).toContain(b.rarity);
    expect(shopPrice(species, b.id)).toBeGreaterThan(0);
  });

  it('aucune robe ne se confond avec celle d\'une autre race (les vieilles parties devinent la race à la robe)', () => {
    for (const [species, b] of all) {
      for (const c of b.colors) {
        const same = SPECIES[species].breeds.filter((x) => x.colors.some((y) => y.coat === c.coat && y.secondary === c.secondary && y.name.fr === c.name.fr));
        expect(same.map((x) => x.id), `${b.id} ${c.name.fr}`).toEqual([b.id]);
      }
    }
  });

  it('chacune a sa forme à elle', () => {
    const keys = (species, build) => MORE_BREEDS[species].map((b) => build(resolveLook(species, b.id)).key);
    for (const list of [keys('dog', dogBuild), keys('cat', catBuild), keys('rabbit', rabbitBuild)]) {
      expect(list.every(Boolean)).toBe(true);
      expect(new Set(list).size).toBe(list.length);
    }
    for (const b of MORE_BREEDS.cat) expect(CAT_SHAPES[b.id], b.id).toBeTruthy();
    for (const b of MORE_BREEDS.dog) expect(DOG_BUILDS[b.id], b.id).toBeTruthy();
    for (const b of MORE_BREEDS.rabbit) expect(RABBIT_BUILDS[b.id], b.id).toBeTruthy();
  });
});

describe('signes des races ajoutées', () => {
  it('lapins : un dessin par race, posé sur un fond blanc', () => {
    for (const b of MORE_BREEDS.rabbit) {
      const plan = rabbitCoatPlan(resolveLook('rabbit', b.id));
      expect(plan.pattern, b.id).toBe(b.pattern);
      expect(RABBIT_PATTERN_ID[b.pattern]).toBeGreaterThan(RABBIT_PATTERN_ID.patches);
    }
  });

  it('un dessin inconnu ou d\'une seule couleur reste un lapin uni', () => {
    expect(rabbitCoatPlan({ pattern: 'zèbre', coat: 0xffffff, secondary: 0xffffff }).pattern).toBe('solid');
    expect(rabbitCoatPlan({ pattern: 'dutch', coat: 0x222222, secondary: 0x222222 }).pattern).toBe('solid');
  });

  it('Shire : quatre hautes balzanes quelle que soit la graine, de longs fanons, le plus grand des chevaux', () => {
    const look = resolveLook('horse', 'shire');
    for (let seed = 0; seed < 40; seed++) for (const h of horseSocks({ ...look, seed })) expect(h).toBeGreaterThan(0.6);
    const breed = SPECIES.horse.breeds.find((b) => b.id === 'shire');
    expect(horseBuild(breed).feathers).toBe(1);
    expect(breed.scale).toBe(Math.max(...SPECIES.horse.breeds.map((b) => b.scale)));
  });

  it('Exmoor : nez pangaré, épais poil d\'hiver jusque sur la face, jamais de marque blanche', () => {
    const breed = SPECIES.horse.breeds.find((b) => b.id === 'exmoor');
    for (let i = 0; i < breed.colors.length; i++) expect(horseCoatTraits(resolveLook('horse', 'exmoor', i)).mealy).toBeGreaterThan(0.5);
    expect(horseCardPlan({ breed: 'exmoor', build: horseBuild(breed), scale: breed.scale, winter: 1 }).face).toBe(true);
    expect(breed.face).toBe('none');
  });
});

describe('croiser les races ajoutées', () => {
  it.each(each)('%s : se croise avec la première race de son espèce', (_, species, b) => {
    const first = SPECIES[species].breeds[0].id;
    const look = newCrossLook(species, [b.id, first], { rng: seeded(`neuf-${b.id}`) });
    expect(isCross(look)).toBe(true);
    expect(look.mix.slice().sort()).toEqual([b.id, first].sort());
    expect(crossBreeds(species, look)).toHaveLength(2);
  });

  it('lapins : le dessin passe au petit, dans la couleur de l\'autre parent', () => {
    const inks = new Set();
    for (let i = 0; i < 40; i++) {
      const look = newCrossLook('rabbit', ['hollandais', 'geant_flandres'], { rng: seeded(`dessin-${i}`), colors: [0, 0] });
      if (look.pattern === 'dutch') inks.add(look.secondary);
    }
    expect(inks.size).toBeGreaterThan(0);
  });

  it('un californien croisé avec un lapin coloré n\'a plus les yeux rouges de l\'albinos', () => {
    for (let i = 0; i < 20; i++) {
      const look = newCrossLook('rabbit', ['californien', 'geant_flandres'], { rng: seeded(`oeil-${i}`), colors: [0, 0] });
      expect(look.eye).not.toBe(0xb03a48);
    }
  });
});
