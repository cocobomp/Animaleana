// Les couleurs proposées pour une tache (src/sim/markNames.js).
import { describe, expect, it } from 'vitest';

import { resolveLook } from '../src/sim/baseLook.js';
import { colourGap } from '../src/sim/coatColors.js';
import { PALETTE_SIZE, colourKey, firstBrush, ownShade, paletteFor } from '../src/sim/markNames.js';
import { MARK_COLOURS } from '../src/sim/ownMarks.js';
import { SPECIES } from '../src/sim/species.js';

const looks = Object.entries(SPECIES).flatMap(([species, { breeds }]) => breeds.flatMap((breed) => breed.colors.map((_, i) => [`${species} ${breed.id} ${i}`, resolveLook(species, breed.id, i)])));

describe('les pastilles', () => {
  it('pour toutes les robes : assez de choix, sans doublon, et la première se voit sur son poil', () => {
    for (const [name, look] of looks) {
      const palette = paletteFor(look);
      expect(palette.length, name).toBeGreaterThanOrEqual(5);
      expect(palette.length, name).toBeLessThanOrEqual(PALETTE_SIZE);
      expect(new Set(palette).size, name).toBe(palette.length);
      expect(colourGap(firstBrush(look), look.coat), name).toBeGreaterThan(80);
    }
  });

  it('sa propre couleur passe devant celle du nuancier, et la couleur du moment est toujours là', () => {
    const look = { coat: 0xf2ead8, secondary: 0xb5682e, third: 0x1d1a19 };
    expect(paletteFor(look).slice(0, 3)).toEqual([0xf2ead8, 0xb5682e, 0x1d1a19]);
    expect(ownShade(look, MARK_COLOURS.black)).toBe(0x1d1a19);
    const palette = paletteFor(look, 0x3366ff);
    expect(palette).toContain(0x3366ff);
    expect(palette).toHaveLength(PALETTE_SIZE);
  });

  it('« noire » reste noire, même sur un cheval taché de brun très foncé', () => {
    const look = resolveLook('horse', 'appaloosa', 0);
    expect(colourKey(ownShade(look, MARK_COLOURS.black))).toBe('black');
  });

  it('une couleur porte le nom de la plus proche', () => {
    for (const [key, color] of Object.entries(MARK_COLOURS)) expect(colourKey(color)).toBe(key);
    expect(colourKey(0x080808)).toBe('black');
  });

  it('un presque noir gris est noir, pas chocolat ; un poil roux est roux ; un blanc cassé est blanc', () => {
    for (const color of [0x2a2624, 0x2a2c30, 0x2b2b2e]) expect(colourKey(color), color.toString(16)).toBe('black');
    for (const color of [0x3b2a20, 0x3c2519]) expect(colourKey(color), color.toString(16)).toBe('chocolate');
    for (const color of [0xc77a3a, 0xcf7a34]) expect(colourKey(color), color.toString(16)).toBe('red');
    expect(colourKey(0xd9d5ce)).toBe('white');
  });
});
