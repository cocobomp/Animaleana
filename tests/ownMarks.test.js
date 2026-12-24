// Les vraies marques d'un animal (src/sim/ownMarks.js) : ce qu'on garde, ce qu'on remplace, ce qu'on enlève.
import { describe, expect, it } from 'vitest';

import { breed, createAnimal } from '../src/sim/animal.js';
import { MARK_COLOURS, MARK_ZONES, MAX_MARKS, addMark, cleanMark, cleanMarks, removeMark, removeMarks, withoutMarks } from '../src/sim/ownMarks.js';
import { mulberry32 } from '../src/sim/rng.js';

const { black, white, brown } = MARK_COLOURS;
const ear = (side, color = black) => ({ zone: 'ear', side, color, size: 'm' });

describe('cleanMark', () => {
  it('garde une marque connue', () => {
    expect(cleanMark({ zone: 'ear', side: 'left', color: black, size: 'l' })).toEqual({ zone: 'ear', side: 'left', color: black, size: 'l' });
  });

  it('jette ce que le jeu ne connaît pas', () => {
    for (const raw of [null, undefined, {}, { zone: 'aile', color: black }, { zone: '__proto__', color: black }, { zone: 'ear' }, { zone: 'ear', color: 'noir' }, { zone: 'ear', color: -1 }, { zone: 'ear', color: 1.5 }]) {
      expect(cleanMark(raw), JSON.stringify(raw)).toBeNull();
    }
  });

  it('complète le côté et la taille', () => {
    expect(cleanMark({ zone: 'ear', color: black })).toEqual(ear('both'));
    expect(cleanMark({ zone: 'chest', side: 'left', color: white, size: 'énorme' })).toEqual({ zone: 'chest', side: 'both', color: white, size: 'm' });
  });

  it('ne garde un point touché que s\'il est sur l\'animal', () => {
    const at = [0.12345, -0.5, 1];
    expect(cleanMark({ ...ear('left'), at }).at).toEqual([0.123, -0.5, 1]);
    for (const bad of [[1, 2], [1, NaN, 0], [9, 0, 0], 'ici']) expect(cleanMark({ ...ear('left'), at: bad })).not.toHaveProperty('at');
  });
});

describe('cleanMarks', () => {
  it('rend toujours une liste courte', () => {
    expect(cleanMarks(undefined)).toEqual([]);
    expect(cleanMarks({ length: 3 })).toEqual([]);
    expect(cleanMarks(Array.from({ length: 40 }, () => ear('left')))).toHaveLength(MAX_MARKS);
  });
});

describe('addMark', () => {
  it('remplace la marque du même côté, garde celle de l\'autre', () => {
    const marks = addMark(addMark([], ear('left')), ear('right', brown));
    expect(marks).toEqual([ear('left'), ear('right', brown)]);
    expect(addMark(marks, ear('left', white))).toEqual([ear('right', brown), ear('left', white)]);
  });

  it('deux oreilles pareilles ne font qu\'une marque', () => {
    expect(addMark([ear('left')], ear('right'))).toEqual([ear('both')]);
  });

  it('coupe en deux une marque des deux côtés', () => {
    expect(addMark([ear('both')], ear('left', white))).toEqual([ear('right'), ear('left', white)]);
  });

  it('ajoute les points posés du doigt sans rien remplacer', () => {
    const spot = { ...ear('left'), at: [0.1, 0, 0] };
    expect(addMark(addMark([ear('left')], spot), spot)).toEqual([ear('left'), spot, spot]);
  });

  it('isOver : la petite se pose sur la grande d\'une autre couleur ; de même taille ou de même couleur, elle la remplace', () => {
    const big = { ...ear('left'), size: 'l' };
    const small = { ...ear('left', white), size: 's' };
    expect(addMark([big], small, { isOver: true })).toEqual([big, small]);
    expect(addMark([big], small)).toEqual([small]);
    expect(addMark([big], { ...small, size: 'l' }, { isOver: true })).toEqual([{ ...small, size: 'l' }]);
    expect(addMark([big], { ...big, size: 's' }, { isOver: true })).toEqual([{ ...big, size: 's' }]);
  });

  it('ne dépasse jamais la place prévue', () => {
    const full = Object.keys(MARK_ZONES).slice(0, MAX_MARKS).reduce((list, zone) => addMark(list, { zone, color: black }), []);
    expect(full).toHaveLength(MAX_MARKS);
    expect(addMark(full, { zone: 'tailTip', color: white })).toBe(full);
    expect(addMark(full, { ...ear('left'), at: [0, 0, 0] })).toBe(full);
    expect(addMark(full, { ...full[3], color: white })).toHaveLength(MAX_MARKS);
  });

  it('ne change pas la liste reçue', () => {
    const marks = Object.freeze([Object.freeze(ear('both'))]);
    addMark(marks, ear('left', white));
    expect(marks).toEqual([ear('both')]);
  });
});

describe('removeMarks', () => {
  const marks = [ear('both'), { zone: 'back', side: 'both', color: brown, size: 'l' }, { ...ear('left', white), at: [0, 0.1, 0] }];

  it('enlève une zone, d\'un côté ou des deux', () => {
    expect(removeMarks(marks, { zone: 'ear' })).toEqual([marks[1]]);
    expect(removeMarks(marks, { zone: 'ear', side: 'left' })).toEqual([ear('right'), marks[1]]);
  });

  it('enlève une couleur, ou tout', () => {
    expect(removeMarks(marks, { color: brown })).toEqual([marks[0], marks[2]]);
    expect(removeMarks(marks)).toEqual([]);
  });

  it('une zone seule au milieu n\'a pas de côté', () => {
    expect(removeMarks([marks[1]], { zone: 'back', side: 'left' })).toEqual([marks[1]]);
  });
});

describe('removeMark', () => {
  const both = { zone: 'ear', side: 'both', color: MARK_COLOURS.black, size: 'm' };
  const back = { zone: 'back', side: 'both', color: MARK_COLOURS.white, size: 's' };

  it('enlève celle-là, pas les autres', () => {
    expect(removeMark([both, back], 1)).toEqual([both]);
    expect(removeMark([both, back], 0)).toEqual([back]);
    expect(removeMark([both, back], 5)).toEqual([both, back]);
  });

  it('sur les deux oreilles, enlevée d\'un seul côté : l\'autre reste', () => {
    expect(removeMark([both, back], 0, 'left')).toEqual([{ ...both, side: 'right' }, back]);
  });
});

describe('ses petits', () => {
  it("n'héritent pas de ses vraies taches ; lui les garde", () => {
    const rng = mulberry32(4);
    const parent = (sex) => {
      const a = createAnimal({ species: 'dog', breed: 'beagle', sex, ageDays: 900, day: 1, rng });
      return { ...a, look: { ...a.look, marks: [ear('left')] } };
    };
    const [mother, father] = [parent('f'), parent('m')];
    for (const baby of breed(mother, father, 2, rng)) expect(baby.look.marks).toBeUndefined();
    expect(mother.look.marks).toHaveLength(1);
    expect(withoutMarks(mother.look)).toEqual({ ...mother.look, marks: undefined });
  });
});
