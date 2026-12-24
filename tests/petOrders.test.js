import { describe, expect, it } from 'vitest';

import { applyOrders, touchOrder } from '../src/sim/petOrders.js';
import { eyeColours } from '../src/sim/eyeColours.js';
import { resolveLook } from '../src/sim/baseLook.js';
import { colourGap, luminance } from '../src/sim/coatColors.js';
import { colourKey } from '../src/sim/markNames.js';
import { MARK_COLOURS, MAX_MARKS } from '../src/sim/ownMarks.js';
import { SPECIES } from '../src/sim/species.js';

const dog = (breed = 'jack_russell') => resolveLook('dog', breed);
const run = (look, orders, more = {}) => applyOrders(look, [orders].flat(), { species: 'dog', ...more });
const BLACK_EAR = { do: 'add', zone: 'ear', side: 'one', color: 'black', size: 'm' };

describe('un doigt posé sur sa peau', () => {
  const at = [0.1, -0.2, 0.05];

  it('sur le flanc : une tache ronde à cet endroit', () => {
    expect(touchOrder({ zone: 'side', side: 'left', at }, { color: 'white', size: 'm' })).toEqual({ do: 'add', zone: 'side', side: 'left', color: 'white', size: 'm', at });
  });

  it('sur l\'oreille : elle se colore en entier ; en petit, juste un point', () => {
    expect(touchOrder({ zone: 'ear', side: 'right', at }, { color: 'black', size: 'm' }).at).toBeUndefined();
    expect(touchOrder({ zone: 'ear', side: 'right', at }, { color: 'black', size: 's' }).at).toEqual(at);
  });
});

describe('« tu as oublié une tache noire sur l\'oreille »', () => {
  it('la tache arrive sur l\'oreille qu\'on voit, et on sait que c\'était un choix', () => {
    const { look, done } = run(dog(), BLACK_EAR, { seenSide: 'right' });
    expect(look.marks).toEqual([{ zone: 'ear', side: 'right', color: MARK_COLOURS.black, size: 'm' }]);
    expect(done).toEqual([{ ...BLACK_EAR, side: 'right', isGuess: true, isBody: false }]);
    expect(look.isOwnCoat).toBe(true);
  });

  it('« une oreille noire et une oreille blanche » : chacune la sienne, comme un œil bleu et un œil marron', () => {
    const { look } = run(dog(), [BLACK_EAR, { ...BLACK_EAR, color: 'white' }], { seenSide: 'right' });
    expect(look.marks.map(({ side, color }) => [side, colourKey(color)])).toEqual([['right', 'black'], ['left', 'white']]);
    const { blue, brown } = eyeColours('dog');
    const eyes = run(dog(), [{ do: 'eyes', side: 'one', color: 'blue' }, { do: 'eyes', side: 'one', color: 'brown' }]).look;
    expect([eyes.eye, eyes.eye2 ?? eyes.eye]).toEqual([blue, brown]);
  });

  it('« son oreille gauche est noire et une oreille est blanche » : l\'autre ; « trois pattes blanches et une noire »', () => {
    const { look } = run(dog(), [{ ...BLACK_EAR, side: 'left' }, { ...BLACK_EAR, color: 'white' }]);
    expect(look.marks.map((m) => m.side)).toEqual(['left', 'right']);
    const leg = { ...BLACK_EAR, zone: 'hindleg' };
    const legs = run(dog(), [{ ...leg, zone: 'foreleg', side: 'both', color: 'white' }, { ...leg, color: 'white' }, leg]).look.marks;
    expect(legs.map(({ zone, side }) => [zone, side])).toEqual([['foreleg', 'both'], ['hindleg', 'left'], ['hindleg', 'right']]);
  });

  it('« sa queue est noire et blanche » : le blanc se pose sur le noir ; une autre phrase, elle, remplace', () => {
    const tail = { do: 'add', zone: 'tail', side: 'both', color: 'black', size: 'l' };
    const { look } = run(dog(), [tail, { ...tail, color: 'white', size: 's' }]);
    expect(look.marks.map((m) => [colourKey(m.color), m.size])).toEqual([['black', 'l'], ['white', 's']]);
    expect(run(look, { ...tail, color: 'white', size: 'm' }).look.marks).toHaveLength(1);
    expect(run(look, { do: 'resize', zone: 'tail', side: 'both', size: 'm' }).look.marks.map((m) => m.size)).toEqual(['l', 'm']);
  });

  it('l\'apparence de départ n\'est pas modifiée (« annuler » la remet)', () => {
    const before = dog();
    const copy = structuredClone(before);
    run(before, [BLACK_EAR, { do: 'shade', by: -1 }, { do: 'eyes', side: 'left', color: 'blue' }]);
    expect(before).toEqual(copy);
  });

  it('un animal à deux couleurs prend son noir à lui, pas un autre', () => {
    const look = { ...dog('border_collie'), pattern: 'bicolor', coat: 0x2a2624, secondary: 0xf3f0ea, third: 0xf3f0ea };
    expect(run(look, BLACK_EAR).look.marks[0].color).toBe(0x2a2624);
  });

  it('sur un poil uni presque de la même couleur, la tache est plus foncée : on la voit', () => {
    const look = { ...dog('labrador'), pattern: 'solid', coat: MARK_COLOURS.brown, secondary: MARK_COLOURS.brown, third: MARK_COLOURS.brown };
    const [mark] = run(look, { ...BLACK_EAR, color: 'brown' }).look.marks;
    expect(luminance(mark.color)).toBeLessThan(luminance(look.coat) * 0.8);
  });

  it('animal tout blanc à l\'oreille noire : « une tache blanche sur l\'oreille » la rend blanche, pas grise', () => {
    const { white } = MARK_COLOURS;
    const look = { ...dog(), pattern: 'solid', coat: white, secondary: white, third: white };
    const ears = run(look, { ...BLACK_EAR, side: 'both' }).look;
    expect(run(ears, { ...BLACK_EAR, side: 'both', color: 'white' }).look.marks).toEqual([expect.objectContaining({ zone: 'ear', color: white })]);
    expect(colourKey(run(look, { ...BLACK_EAR, color: 'white' }).look.marks[0].color)).not.toBe('white');
  });

  it('une couleur prise sur la photo ou touchée du doigt reste telle quelle', () => {
    expect(run(dog(), { ...BLACK_EAR, color: 0x8a6a4c }).look.marks[0].color).toBe(0x8a6a4c);
  });

  it('trop de taches : la suivante est refusée, et on le sait', () => {
    const at = [0, 0, 0];
    const many = Array.from({ length: MAX_MARKS + 1 }, () => ({ do: 'add', zone: 'side', side: 'left', color: 'black', size: 's', at }));
    const { look, done, missed } = run(dog(), many);
    expect([look.marks.length, done.length, missed.length]).toEqual([MAX_MARKS, MAX_MARKS, 1]);
  });
});

describe('enlever', () => {
  it('la tache qu\'on avait ajoutée s\'en va', () => {
    const { look } = run(dog(), [{ ...BLACK_EAR, side: 'both' }, { do: 'remove', zone: 'ear', side: 'left', color: 'black' }]);
    expect(look.marks).toEqual([{ zone: 'ear', side: 'right', color: MARK_COLOURS.black, size: 'm' }]);
  });

  it('une tache du dessin de sa race est couverte de sa couleur principale', () => {
    const base = { ...dog(), pattern: 'bicolor', coat: 0x5f3d26, secondary: 0xf4f0ea };
    const { look } = run(base, { do: 'remove', zone: 'chest', side: 'both', color: 'white' });
    expect(look.marks).toEqual([{ zone: 'chest', side: 'both', color: 0x5f3d26, size: 'l' }]);
  });

  it('enlever la couleur principale quelque part : son autre couleur à la place', () => {
    const base = { ...dog(), pattern: 'bicolor', coat: 0x1c1a19, secondary: 0xf4f0ea };
    expect(run(base, { do: 'remove', zone: 'eye', side: 'left', color: 'black' }).look.marks[0].color).toBe(0xf4f0ea);
  });

  it('« enlève toutes les taches » : d\'abord les siennes, puis celles de sa race', () => {
    const all = { do: 'remove', zone: null, side: 'both', color: null };
    const spotted = run({ ...dog('dalmatien') }, BLACK_EAR).look;
    const first = run(spotted, all).look;
    expect([first.marks, first.pattern]).toEqual([[], spotted.pattern]);
    const second = run(first, all).look;
    expect([second.pattern, second.secondary]).toEqual(['solid', second.coat]);
    expect(run(second, all).missed).toHaveLength(1);
  });

  it('« enlève le blanc » : la couleur principale prend sa place', () => {
    const base = { ...dog(), pattern: 'tricolor', coat: 0x1c1a19, secondary: 0xf4f0ea, third: 0xa4582b };
    const { look } = run(base, { do: 'remove', zone: null, side: 'both', color: 'white' });
    expect([look.secondary, look.third]).toEqual([0x1c1a19, 0xa4582b]);
  });
});

describe('plus grande, une autre couleur, plus clair', () => {
  it('« plus grande » : la dernière tache posée, ou celle qu\'on nomme', () => {
    const base = run(dog(), [{ ...BLACK_EAR, side: 'left' }, { ...BLACK_EAR, zone: 'tail', side: 'both' }]).look;
    expect(run(base, { do: 'resize', zone: null, side: 'both', size: 'l' }).look.marks.map((m) => m.size)).toEqual(['m', 'l']);
    expect(run(base, { do: 'resize', zone: 'ear', side: 'left', size: 's' }).look.marks.map((m) => m.size)).toEqual(['s', 'm']);
    expect(run(dog(), { do: 'resize', zone: 'ear', side: 'left', size: 's' }).missed).toHaveLength(1);
  });

  it('« il est gris » : le corps change, le blanc reste blanc, les rayures suivent', () => {
    const two = { ...dog(), pattern: 'bicolor', coat: 0x1c1a19, secondary: 0xf4f0ea, third: 0xf4f0ea };
    expect(run(two, { do: 'coat', color: 'grey' }).look).toMatchObject({ coat: MARK_COLOURS.grey, secondary: 0xf4f0ea, isOwnCoat: true });
    const tabby = { ...two, pattern: 'tabby', coat: 0xb0a48f, secondary: 0x4a4036, third: 0x4a4036 };
    const { look } = applyOrders(tabby, [{ do: 'coat', color: 'red' }], { species: 'cat' });
    expect(luminance(look.secondary)).toBeLessThan(luminance(look.coat));
    expect(look.third).toBe(look.secondary);
  });

  it('un cheval uni garde ses crins de la couleur du corps, un bai garde ses crins noirs', () => {
    const horse = (more) => applyOrders({ ...resolveLook('horse', 'pur_sang'), ...more }, [{ do: 'coat', color: 'cream' }], { species: 'horse' }).look;
    expect(horse({ coat: 0x8a5a34, mane: 0x8a5a34 }).mane).toBe(MARK_COLOURS.cream);
    expect(horse({ coat: 0x8a5a34, mane: 0x14100e }).mane).toBe(0x14100e);
  });

  it('« plus foncé » puis « plus clair » : ça se voit, et le blanc ne bouge pas', () => {
    const base = { ...dog(), coat: 0xa4582b, secondary: 0xf4f0ea };
    const darker = run(base, { do: 'shade', by: -1 }).look;
    const lighter = run(base, { do: 'shade', by: 1 }).look;
    expect(luminance(darker.coat)).toBeLessThan(luminance(base.coat));
    expect(luminance(lighter.coat)).toBeGreaterThan(luminance(base.coat));
    expect(colourGap(darker.coat, base.coat)).toBeGreaterThan(15);
    expect([darker.secondary, lighter.secondary]).toEqual([0xf4f0ea, 0xf4f0ea]);
  });
});

describe('ses yeux', () => {
  it('un seul œil bleu : l\'autre garde sa couleur ; puis les deux', () => {
    const { blue } = eyeColours('dog');
    const base = dog();
    const left = run(base, { do: 'eyes', side: 'left', color: 'blue' }).look;
    expect([left.eye, left.eye2]).toEqual([blue, base.eye]);
    const right = run(base, { do: 'eyes', side: 'right', color: 'blue' }).look;
    expect([right.eye, right.eye2]).toEqual([base.eye, blue]);
    const both = run(left, { do: 'eyes', side: 'both', color: 'blue' }).look;
    expect([both.eye, 'eye2' in both]).toEqual([blue, false]);
  });

  it('une vache, une chèvre, un mouton gardent les leurs', () => {
    for (const species of ['cow', 'goat', 'sheep']) {
      const base = resolveLook(species, SPECIES[species].breeds[0].id);
      const { look, missed } = applyOrders(base, [{ do: 'eyes', side: 'both', color: 'blue' }], { species });
      expect([look, missed.length]).toEqual([base, 1]);
    }
  });
});

it('toutes les races de toutes les espèces acceptent chaque ordre sans couleur invalide', () => {
  const orders = [
    { ...BLACK_EAR }, { do: 'remove', zone: 'chest', side: 'both', color: 'white' }, { do: 'coat', color: 'gold' }, { do: 'shade', by: 1 },
    { do: 'shade', by: -1 }, { do: 'eyes', side: 'one', color: 'green' }, { do: 'resize', zone: null, side: 'both', size: 'l' },
    { do: 'remove', zone: null, side: 'both', color: 'gold' }, { do: 'remove', zone: null, side: 'both', color: null }, { do: 'remove', zone: null, side: 'both', color: null },
  ];
  for (const [species, { breeds }] of Object.entries(SPECIES)) {
    for (const { id, colors } of breeds) {
      colors.forEach((_, i) => {
        const { look } = applyOrders(resolveLook(species, id, i), orders, { species });
        for (const key of ['coat', 'secondary', 'third', 'eye']) expect(Number.isInteger(look[key]), `${species} ${id} ${key}`).toBe(true);
      });
    }
  }
});
