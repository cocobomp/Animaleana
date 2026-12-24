// Les vraies teintes lues sur une photo, posées sur une robe du jeu (src/sim/photoTint.js).
import { describe, expect, it } from 'vitest';

import { resolveLook } from '../src/sim/baseLook.js';
import { colourGap, isWhiteCoat } from '../src/sim/coatColors.js';
import { tintLook } from '../src/sim/photoTint.js';
import { stripesOf } from '../src/sim/plainLook.js';

const CREAM = 0xe3c18d;
const WHITE = 0xf4f4f4;
const BLACK = 0x222222;
const lookOf = (species, breed, i = 0) => resolveLook(species, breed, i);

describe('la vraie couleur sur la robe du jeu', () => {
  it('une robe unie prend la teinte partout, et garde sa forme et son dessin', () => {
    const own = lookOf('dog', 'cocker');
    const tinted = tintLook('dog', own, { fur: [CREAM, CREAM] });
    expect(tinted).toMatchObject({ coat: CREAM, secondary: CREAM, pattern: own.pattern, breed: own.breed, isOwnCoat: true });
  });

  it('une teinte déjà proche ne change rien', () => {
    const own = lookOf('dog', 'cocker');
    expect(tintLook('dog', own, { fur: [own.coat + 4, own.coat] })).toBe(own);
    expect(tintLook('dog', own, { fur: null })).toBe(own);
  });

  it('deux teintes contrastées vont chacune à leur place, même données dans l\'autre ordre', () => {
    const own = lookOf('sheep', 'nez_noir');
    const [cream, black] = [0xd8cba8, 0x3a3430];
    for (const fur of [[cream, black], [black, cream]]) {
      const t = tintLook('sheep', own, { fur });
      expect(colourGap(t.coat, cream), fur.join()).toBeLessThan(35);
      expect(colourGap(t.secondary, black), fur.join()).toBeLessThan(35);
    }
  });

  it('mouton clair à tête claire : la teinte principale est celle de la laine', () => {
    const [honey, ivory] = [0xd9b382, 0xf5f5dc];
    expect(tintLook('sheep', lookOf('sheep', 'merinos_australien'), { fur: [honey, ivory] }).coat).toBe(honey);
  });

  it('cheval : ses crins prennent la leur, à défaut la deuxième teinte ; les balzanes ne changent pas', () => {
    const own = lookOf('horse', 'shetland', 1);
    const [brown, flaxen, bay, black] = [0x3e2723, 0xb99a6b, 0x7a4526, 0x141414];
    expect(tintLook('horse', own, { fur: [brown, flaxen] })).toMatchObject({ coat: brown, mane: flaxen, secondary: own.secondary });
    expect(tintLook('horse', own, { fur: [bay, bay], hair: black })).toMatchObject({ coat: bay, mane: black });
  });

  it('cheval à liste blanche : le blanc ne va pas aux crins', () => {
    const chestnut = 0xa0522d;
    for (const [breed, robe] of [['quarter', 1], ['shetland', 1], ['pur_sang', 0]]) {
      const own = lookOf('horse', breed, robe);
      expect(isWhiteCoat(tintLook('horse', own, { fur: [chestnut, WHITE] }).mane), breed).toBe(isWhiteCoat(own.mane));
      expect(tintLook('horse', own, { fur: [chestnut, WHITE], hair: 0x9a4e2b }).mane, breed).toBe(chestnut);
    }
    // (un vrai palomino garde ses crins blancs)
    expect(tintLook('horse', lookOf('horse', 'quarter', 1), { fur: [0xc79a5b, WHITE], hair: WHITE }).mane).toBe(WHITE);
  });

  it('mouton : la laine d\'un côté, la tête de l\'autre ; le blanc d\'une liste n\'est pas sa tête', () => {
    const own = lookOf('sheep', 'suffolk');
    const [brown, black, cream] = [0x4b3621, 0x1a1a1a, 0xd9c49a];
    expect(tintLook('sheep', own, { fur: [brown, WHITE], hair: brown })).toMatchObject({ coat: brown, secondary: brown });
    const pale = tintLook('sheep', own, { fur: [black, cream], hair: cream });
    expect(colourGap(pale.coat, cream)).toBeLessThan(35);
    expect(colourGap(pale.secondary, black)).toBeLessThan(35);
  });
});

describe('un animal surtout blanc : ses seules taches sont celles de sa photo', () => {
  it('chien, lapin, vache : les taches de la race s\'en vont, sa forme reste', () => {
    for (const [species, breed, robe] of [['dog', 'jack_russell', 0], ['dog', 'jack_russell', 2], ['rabbit', 'hollandais', 0], ['cow', 'holstein', 0]]) {
      const own = lookOf(species, breed, robe);
      const bare = tintLook(species, own, { fur: [WHITE, BLACK], hasSpots: true });
      expect(bare, breed).toMatchObject({ pattern: 'solid', breed, isOwnCoat: true });
      expect(isWhiteCoat(bare.coat) && bare.secondary === bare.coat && bare.third === bare.coat, breed).toBe(true);
      expect(tintLook(species, own, { fur: [WHITE, own.secondary] }).pattern, `${breed} sans tache vue`).toBe(own.pattern);
    }
  });

  it('un husky garde son masque : son blanc est celui de sa race', () => {
    const own = lookOf('dog', 'husky');
    expect(tintLook('dog', own, { fur: [WHITE, 0x808080], hasSpots: true }).pattern).toBe(own.pattern);
  });

  it('chat : plus de manteau noir sur un chat blanc à taches', () => {
    for (const robe of [0, 3, 4, 7]) {
      const bare = tintLook('cat', lookOf('cat', 'europeen', robe), { fur: [WHITE, BLACK], hasSpots: true });
      expect([bare.pattern, isWhiteCoat(bare.coat), bare.white], `robe ${robe}`).toEqual(['solid', true, undefined]);
    }
  });

  it('chat blanc sans tache vue : la tête et la queue colorées', () => {
    expect(tintLook('cat', lookOf('cat', 'europeen', 4), { fur: [WHITE, BLACK] })).toMatchObject({ white: 'van' });
  });

  it('une robe déjà toute blanche garde son nom', () => {
    const own = lookOf('cat', 'europeen', 7);
    expect(isWhiteCoat(own.coat)).toBe(true);
    for (const hasSpots of [false, true]) expect(tintLook('cat', own, { fur: [WHITE, WHITE], hasSpots }), `taches : ${hasSpots}`).toBe(own);
  });
});

describe('un animal coloré qui a du blanc', () => {
  it('chat tigré et blanc : ses rayures sont celles de son poil, jamais blanches', () => {
    const grey = 0x7a6e5d;
    const own = lookOf('cat', 'europeen', 0);
    const look = tintLook('cat', own, { fur: [grey, WHITE] });
    expect(look).toMatchObject({ pattern: own.pattern, white: 'tuxedo' });
    expect(look.secondary).toBe(look.coat === own.coat ? own.secondary : stripesOf(look.coat));
    expect(tintLook('cat', own, { fur: [grey, WHITE], hasSpots: true }).white, 'ses taches blanches sont peintes').toBe(own.white);
  });

  it('lapin ou chien surtout roux : le fond de la robe est roux, pas blanc à taches rousses', () => {
    const red = 0xd98c45;
    for (const [species, breed, robe] of [['rabbit', 'belier', 0], ['dog', 'jack_russell', 0], ['dog', 'jack_russell', 2]]) {
      const own = lookOf(species, breed, robe);
      expect(isWhiteCoat(own.coat), breed).toBe(true);
      expect(tintLook(species, own, { fur: [red, WHITE], hasSpots: true }), breed).toMatchObject({ coat: red, pattern: 'solid' });
    }
    // (la vache pie et le lapin hollandais : leur dessin est déjà le bon)
    for (const [species, breed] of [['cow', 'holstein'], ['rabbit', 'hollandais']]) {
      const own = lookOf(species, breed);
      expect(tintLook(species, own, { fur: [BLACK, WHITE], hasSpots: true }).pattern, breed).toBe(own.pattern);
    }
  });

  it('chien tricolore sans blanc : ses deux couleurs vont au manteau et aux feux', () => {
    const [black, brown] = [0x2b2321, 0x4a3228];
    const own = lookOf('dog', 'berger_australien', 2);
    for (const fur of [[black, brown], [brown, black]]) {
      const look = tintLook('dog', own, { fur, hasSpots: true });
      expect(colourGap(look.coat, black), fur.join()).toBeLessThan(35);
      expect(look.third, fur.join()).toBe(brown);
      expect(look.secondary, 'son blanc est peint par ses marques').toBe(look.coat);
    }
    expect(tintLook('dog', own, { fur: [black, brown] }).secondary, 'aucune marque : la race garde son blanc').toBe(own.secondary);
  });

  it('chien noir et feu : le blanc de son poitrail ne remplace pas ses feux', () => {
    const own = lookOf('dog', 'kelpie');
    expect(own.pattern).toBe('tan');
    expect(tintLook('dog', own, { fur: [0x2b2321, WHITE], hasSpots: true }).secondary).toBe(own.secondary);
  });
});
