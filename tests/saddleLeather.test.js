// Le cuir d'une selle dont la joueuse n'a pas choisi la couleur (src/sim/saddleLeather.js) : on la lit sur toutes les robes.
import { describe, expect, it } from 'vitest';

import { luminance } from '../src/sim/coatColors.js';
import { COLORS } from '../src/sim/gear.js';
import { leatherOn, readableGear } from '../src/sim/saddleLeather.js';
import { SPECIES } from '../src/sim/species.js';

const BAY = 0x7a4528;
const BLACK = 0x151313;
const GREY = 0xdedbd5;
const shown = (coat, saddle, picked) => readableGear({ saddle, pad: { item: 'saddlePad', color: 'navy' } }, coat, picked);

describe('cuir de la selle', () => {
  it('plus foncé sur un bai, plus clair sur un noir, inchangé sur un gris', () => {
    expect(luminance(leatherOn(BAY, COLORS.brown))).toBeLessThan(luminance(COLORS.brown));
    expect(luminance(leatherOn(BLACK, COLORS.brown))).toBeGreaterThan(luminance(COLORS.brown));
    expect(leatherOn(GREY, COLORS.brown)).toBe(COLORS.brown);
  });

  it('se détache de la robe de chaque race, dans toutes ses couleurs', () => {
    for (const [id, breed] of Object.entries(SPECIES.horse.breeds)) {
      for (const { coat } of breed.colors) {
        const before = Math.abs(luminance(coat) - luminance(COLORS.brown));
        const after = Math.abs(luminance(coat) - luminance(leatherOn(coat, COLORS.brown)));
        expect(after, `${id} ${coat.toString(16)}`).toBeGreaterThanOrEqual(before);
        expect(after, `${id} ${coat.toString(16)}`).toBeGreaterThan(0.09);
      }
    }
  });

  it('une couleur choisie ne change jamais, même la première de la liste', () => {
    const black = { item: 'saddle', color: 'black' };
    expect(shown(BLACK, black).saddle).toBe(black);
    const brown = { item: 'saddle', color: 'brown' };
    expect(shown(BAY, brown, { saddle: 'brown' }).saddle).toBe(brown);
    expect(shown(BAY, brown, { saddleJump: 'brown' }).saddle.leather).toBeDefined();
  });

  it('ne touche ni aux selles western, ni au tapis, ni à ce que l’animal porte vraiment', () => {
    const western = { item: 'saddleWestern', color: 'tan' };
    expect(shown(BAY, western).saddle).toBe(western);
    const gear = { saddle: { item: 'saddle', color: 'brown' }, pad: { item: 'saddlePad', color: 'navy' } };
    const seen = readableGear(gear, BAY);
    expect(seen.pad).toBe(gear.pad);
    expect(gear.saddle).toEqual({ item: 'saddle', color: 'brown' });
    expect(readableGear({}, BAY)).toEqual({});
    expect(readableGear(undefined, BAY)).toBeUndefined();
  });
});
