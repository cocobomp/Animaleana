// Croisés (src/sim/crossBreed.js, crossLook.js, crossCoat.js, crossSheets.js) : le mélange de deux races, pour toutes les
// espèces ; ce qu'en font les petits, les prix, la monte, le carnet de famille et les parties d'avant.
import { describe, expect, it } from 'vitest';
import { canRide, breed, createAnimal } from '../src/sim/animal.js';
import { adoptionCandidates, animalPrice, shopPrice } from '../src/sim/adoption.js';
import { CROSS_IDEAS, ideaLook } from '../src/sim/crossIdeas.js';
import { GENE_MAX, GENE_MIN, crossBreeds, crossSig, isCross, isTooSmall } from '../src/sim/crossBreed.js';
import { newCrossLook } from '../src/sim/crossLook.js';
import { catBuild } from '../src/sim/catLook.js';
import { cowBuild } from '../src/sim/cowLook.js';
import { dogBuild, dogModelOf } from '../src/sim/dogLook.js';
import { sizeOf } from '../src/sim/gear.js';
import { goatBuild } from '../src/sim/goatLook.js';
import { foalBuild, horseBuild } from '../src/sim/horseLook.js';
import { familyRecord } from '../src/sim/pedigree.js';
import { rabbitBuild } from '../src/sim/rabbitLook.js';
import { mulberry32 } from '../src/sim/rng.js';
import { salePrice } from '../src/sim/sale.js';
import { sheepBuild } from '../src/sim/sheepLook.js';
import { SPECIES } from '../src/sim/species.js';
import { coatPlan } from '../src/game/models/dogCoat.js';

const BLENDED = ['head', 'body', 'legs', 'fur'];
const SHEETS = {
  dog: (l) => [dogBuild(l), dogBuild(l, true), coatPlan(l, l.breed)],
  cat: (l) => [catBuild(l), catBuild(l, 'baby'), catBuild(l, 'young')],
  rabbit: (l) => [rabbitBuild(l), rabbitBuild(l, 'baby')],
  horse: (l) => [horseBuild(null, l), foalBuild(horseBuild(null, l))],
  sheep: (l) => [sheepBuild(l), sheepBuild(l, { stage: 'baby' }), sheepBuild(l, { sex: 'm' })],
  goat: (l) => [goatBuild(l), goatBuild(l, { stage: 'baby' }), goatBuild(l, { sex: 'm' })],
  cow: (l) => [cowBuild(l), cowBuild(l, { stage: 'baby' }), cowBuild(l, { sex: 'm' })],
};
const cross = (species, races, seed = 1, colors) => newCrossLook(species, races, { rng: mulberry32(seed), colors });

/** Les champs troués d'une fiche (NaN, indéfini), à toutes les profondeurs. */
function holes(o, path = '') {
  return Object.entries(o).flatMap(([k, v]) => {
    if (v === undefined || (typeof v === 'number' && !Number.isFinite(v))) return [`${path}.${k}`];
    return v && typeof v === 'object' ? holes(v, `${path}.${k}`) : [];
  });
}

describe('croiser deux races', () => {
  it('marche pour toutes les paires de races de toutes les espèces, sans trou dans les fiches', () => {
    for (const [species, sheets] of Object.entries(SHEETS)) {
      const ids = SPECIES[species].breeds.map((b) => b.id);
      ids.forEach((a, i) => ids.forEach((b, j) => {
        if (i === j) return;
        const look = cross(species, [a, b], i * 100 + j);
        expect(sheets(look).flatMap((s) => holes(s)), `${species} ${a} × ${b}`).toEqual([]);
        expect(look.mix).toEqual([a, b]);
        expect(look.colorName?.fr, `${species} ${a} × ${b}`).toBeTruthy();
        expect(look.colorName?.en).toBeTruthy();
      }));
    }
  });

  it('mélange chaque groupe entre 35 et 65 %, avec les oreilles et la queue de l\'un ou de l\'autre', () => {
    for (let seed = 1; seed < 60; seed++) {
      const { genes } = cross('dog', ['husky', 'golden'], seed);
      for (const k of BLENDED) {
        expect(genes[k]).toBeGreaterThanOrEqual(GENE_MIN);
        expect(genes[k]).toBeLessThanOrEqual(GENE_MAX);
      }
      for (const k of ['ears', 'tail', 'coat', 'eyes']) expect([0, 1]).toContain(genes[k]);
    }
  });

  it('donne des tailles et des poils entre ceux des deux races', () => {
    const pure = (species, id) => createAnimal({ species, breed: id }).look;
    for (const [species, a, b] of [['dog', 'chihuahua', 'terre_neuve'], ['cat', 'persan', 'siamois'], ['horse', 'shetland', 'frison'], ['rabbit', 'nain', 'geant_flandres']]) {
      const look = cross(species, [a, b], 7);
      for (const k of ['scale', 'fluff']) {
        const ends = [pure(species, a)[k] ?? 1, pure(species, b)[k] ?? 1];
        expect(look[k], `${a} × ${b} ${k}`).toBeGreaterThanOrEqual(Math.min(...ends) - 0.001);
        expect(look[k], `${a} × ${b} ${k}`).toBeLessThanOrEqual(Math.max(...ends) + 0.001);
      }
    }
  });

  it('garde la même allure au même tirage, et change d\'un tirage à l\'autre', () => {
    const one = cross('dog', ['border_collie', 'berger_australien'], 5);
    expect(cross('dog', ['border_collie', 'berger_australien'], 5)).toEqual(one);
    const looks = new Set(Array.from({ length: 12 }, (_, i) => crossSig(cross('dog', ['border_collie', 'berger_australien'], i + 10))));
    expect(looks.size).toBe(12);
  });

  it('passe par la sauvegarde sans rien perdre : la même fiche de forme après relecture', () => {
    const look = cross('cat', ['persan', 'siamois'], 3);
    const back = JSON.parse(JSON.stringify(look));
    expect(back).toEqual(look);
    expect(catBuild(back)).toEqual(catBuild(look));
  });

  it('choisit le modèle du chien d\'après sa taille à lui', () => {
    expect(dogModelOf(cross('dog', ['chihuahua', 'carlin'], 2))).toBe('jack');
    expect(dogModelOf(cross('dog', ['golden', 'husky'], 2))).toBe('shiba');
  });

  it('a sa propre clé de cache, vide pour une race pure', () => {
    expect(crossSig(createAnimal({ species: 'dog', breed: 'golden' }).look)).toBe('');
    expect(crossSig(cross('cow', ['highland', 'hereford']))).toMatch(/^highland\+hereford:/);
  });
});

describe('les petits de deux races', () => {
  const parent = (id, sex, extra = {}) => ({ ...createAnimal({ species: 'dog', breed: id, sex }), ...extra });

  it('sont des croisés de leurs deux races, différents entre frères et sœurs', () => {
    const rng = mulberry32(4);
    const babies = Array.from({ length: 6 }, () => breed(parent('border_collie', 'f'), parent('berger_australien', 'm'), 3, rng)).flat();
    for (const baby of babies) {
      expect(baby.breed).toBe('mix');
      expect([...baby.look.mix].sort()).toEqual(['berger_australien', 'border_collie']);
    }
    expect(new Set(babies.map((b) => crossSig(b.look))).size).toBe(babies.length);
  });

  it('n\'ont jamais plus de deux races, même avec un ou deux parents croisés', () => {
    const rng = mulberry32(9);
    const first = createAnimal({ species: 'dog', cross: cross('dog', ['border_collie', 'husky'], 2), sex: 'f' });
    const second = createAnimal({ species: 'dog', cross: cross('dog', ['golden', 'caniche'], 3), sex: 'm' });
    for (let i = 0; i < 20; i++) {
      for (const baby of [...breed(first, parent('golden', 'm'), 3, rng), ...breed(first, second, 3, rng)]) {
        const races = baby.breed === 'mix' ? baby.look.mix : [baby.breed];
        expect(races.length).toBeLessThanOrEqual(2);
        expect(baby.breed === 'mix' ? isCross(baby.look) : true).toBe(true);
        for (const r of races) expect(['border_collie', 'husky', 'golden', 'caniche']).toContain(r);
      }
    }
  });

  it('gardent la race de leurs parents quand c\'est la même', () => {
    for (const baby of breed(parent('golden', 'f'), parent('golden', 'm'), 3, mulberry32(2))) {
      expect(baby.breed).toBe('golden');
      expect(isCross(baby.look)).toBe(false);
    }
  });
});

describe('un croisé dans le jeu', () => {
  const horse = (races, seed = 1) => createAnimal({ species: 'horse', cross: cross('horse', races, seed), sex: 'f', ageDays: 900 });

  it('coûte moins cher que la moyenne de ses deux races, au même âge', () => {
    const look = cross('dog', ['labrador', 'caniche']);
    const mean = (shopPrice('dog', 'labrador', 'baby') + shopPrice('dog', 'caniche', 'baby')) / 2;
    const price = animalPrice({ species: 'dog', look }, 'baby');
    expect(price).toBeLessThan(mean);
    expect(price).toBeGreaterThan(mean * 0.6);
    expect(price % 5).toBe(0);
    expect(animalPrice({ species: 'dog', breed: 'labrador' }, 'baby')).toBe(shopPrice('dog', 'labrador', 'baby'));
  });

  it('se revend à un vrai prix', () => {
    expect(salePrice(horse(['shetland', 'frison']))).toBeGreaterThan(0);
  });

  it('se monte, sauf s\'il est resté tout petit', () => {
    expect(isTooSmall(horse(['falabella', 'mini_shetland']))).toBe(true);
    expect(canRide(horse(['falabella', 'mini_shetland'])).reason).toBe('tooSmall');
    expect(isTooSmall(horse(['quarter', 'appaloosa']))).toBe(false);
    expect(isTooSmall(horse(['falabella', 'frison']))).toBe(false);
    expect(isTooSmall(createAnimal({ species: 'horse', breed: 'falabella' }))).toBe(true);
  });

  it('porte l\'équipement de son gabarit', () => {
    expect(sizeOf(horse(['shetland', 'welsh']))).toBe('pony');
    expect(sizeOf(horse(['percheron', 'comtois']))).toBe('draft');
    expect(sizeOf(horse(['pur_sang', 'arabe']))).toBe('horse');
  });

  it('garde ses deux races et son portrait dans le carnet de famille', () => {
    const a = createAnimal({ species: 'dog', cross: cross('dog', ['carlin', 'beagle'], 6), sex: 'm' });
    expect(crossBreeds('dog', familyRecord(a).look).map((b) => b.id)).toEqual(['carlin', 'beagle']);
    expect(familyRecord(a).look).toEqual(a.look);
  });

  it('attend aussi au refuge de la maison, le même toute la journée', () => {
    const seen = Array.from({ length: 30 }, (_, i) => adoptionCandidates('maison', i + 1, [], true)).flat();
    const crosses = seen.filter((a) => a.breed === 'mix');
    const small = seen.filter((a) => ['dog', 'cat', 'rabbit'].includes(a.species));
    expect(crosses.length / small.length).toBeGreaterThan(0.15);
    expect(crosses.length / small.length).toBeLessThan(0.5);
    for (const a of crosses) expect(crossBreeds(a.species, a.look)).toHaveLength(2);
    const looks = () => adoptionCandidates('maison', 4, [], true).map((a) => a.look);
    expect(looks()).toEqual(looks());
  });

  it('laisse les vieux croisés des parties d\'avant comme ils étaient', () => {
    const old = createAnimal({ species: 'dog', breed: 'husky' });
    old.breed = 'mix';
    expect(isCross(old.look)).toBe(false);
    expect(crossBreeds('dog', old.look)).toEqual([]);
    expect(crossSig(old.look)).toBe('');
    expect(dogBuild(old.look)).toEqual(dogBuild(createAnimal({ species: 'dog', breed: 'husky' }).look));
  });

  it('propose des mélanges célèbres qui existent, le border collie × berger australien en tête', () => {
    expect(CROSS_IDEAS.dog[0].mix).toEqual(['border_collie', 'berger_australien']);
    for (const [species, ideas] of Object.entries(CROSS_IDEAS)) {
      for (const idea of ideas) {
        const look = ideaLook(species, idea);
        expect(crossBreeds(species, look)).toHaveLength(2);
        expect(ideaLook(species, idea)).toEqual(look);
        idea.colors.forEach((c, i) => expect(crossBreeds(species, look)[i].colors[c]).toBeTruthy());
      }
    }
  });
});
