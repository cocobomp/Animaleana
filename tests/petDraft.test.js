import { describe, expect, it } from 'vitest';

import { MARK_COLOURS } from '../src/sim/ownMarks.js';
import {
  canMirror, canUndo, draftAnimal, draftOf, finalLook, isSameBody, newDraft, ordered, undone, withBreed, withCoat, withMark, withMarkMirrored, withNewDice, withoutMark,
} from '../src/sim/petDraft.js';
import { getBreed } from '../src/sim/species.js';

const rng = () => 0.4;
const BLACK_EAR = { do: 'add', zone: 'ear', side: 'left', color: 'black', size: 'm' };
const photo = (more = {}) => ({ species: 'dog', mix: ['beagle'], colorIndex: 0, fur: null, stage: 'adult', isBreedKnown: true, ...more });
const start = (more) => newDraft(photo(more), rng);

describe('l\'animal en train d\'être fait', () => {
  it('part de la race et de la robe trouvées, avec les taches et les yeux de la photo', () => {
    const draft = start({ marks: [{ zone: 'chest', color: 0xffffff, size: 'l' }], eyes: { left: 'blue', right: 'brown' } });
    expect(draft.look.breed).toBe('beagle');
    expect(draft.look.marks).toHaveLength(1);
    expect(draft.look.marks[0]).toMatchObject({ zone: 'chest', side: 'both', size: 'l' });
    expect(draft.look.eye).not.toBe(draft.look.eye2);
    expect(canUndo(draft)).toBe(false);
  });

  it('sans rien de particulier, garde la robe du catalogue et une liste de taches vide, prête à être peinte', () => {
    const draft = start();
    expect(draft.look.marks).toEqual([]);
    expect(draft.look.isOwnCoat).toBeUndefined();
    expect(finalLook(draft)).not.toHaveProperty('marks');
  });

  it('suit une demande, dit ce qui a été fait, et l\'annule', () => {
    const before = start();
    const { draft, done, missed } = ordered(before, [BLACK_EAR]);
    expect(missed).toEqual([]);
    expect(done).toHaveLength(1);
    expect(draft.look.marks).toEqual([{ zone: 'ear', side: 'left', color: expect.any(Number), size: 'm' }]);
    expect(finalLook(draft).marks).toHaveLength(1);
    expect(before.look.marks).toEqual([]);
    expect(undone(draft).look).toEqual(before.look);
  });

  it('ne garde rien en mémoire d\'une demande sans effet', () => {
    const draft = start();
    const same = ordered(draft, [{ do: 'remove', zone: null, side: 'both', color: 'gold' }]);
    expect(same.draft).toBe(draft);
    expect(same.missed).toHaveLength(1);
    expect(undone(draft)).toBe(draft);
  });

  it('changer de race garde ses taches, ses yeux et la couleur demandée', () => {
    const asked = ordered(start(), [BLACK_EAR, { do: 'eyes', side: 'left', color: 'blue' }, { do: 'coat', color: 'grey' }]).draft;
    const husky = withBreed(asked, ['husky'], rng);
    expect(husky.look.breed).toBe('husky');
    expect(husky.look.marks).toEqual(asked.look.marks);
    expect(husky.look.eye).toBe(asked.look.eye);
    expect(husky.look.coat).toBe(MARK_COLOURS.grey);
  });

  it('choisir une robe du catalogue remplace la couleur demandée, pas les yeux ni les taches', () => {
    const asked = ordered(start(), [BLACK_EAR, { do: 'eyes', side: 'both', color: 'blue' }, { do: 'coat', color: 'grey' }]).draft;
    const robed = withCoat(asked, { colorIndex: 1 }, rng);
    expect(robed.look.coat).toBe(getBreed('dog', 'beagle').colors[1].coat);
    expect(robed.look.eye).toBe(asked.look.eye);
    expect(robed.look.marks).toEqual(asked.look.marks);
  });

  it('revient à la couleur de la photo', () => {
    const fur = [0x7a5a3a, 0xf0ece4];
    const draft = start({ fur, colorIndex: 1 });
    const back = withCoat(withCoat(draft, { colorIndex: 0 }, rng), { isPhotoCoat: true }, rng);
    expect(back.look).toEqual(draft.look);
  });

  it('agrandit, déplace de l\'autre côté, double et enlève une tache choisie', () => {
    const { draft } = ordered(start(), [BLACK_EAR]);
    expect(withMark(draft, 0, { size: 'l' }).marks[0].size).toBe('l');
    expect(withMarkMirrored(draft, 0).marks[0].side).toBe('right');
    expect(withMark(draft, 0, { side: 'both' }).marks[0].side).toBe('both');
    expect(withoutMark(draft, 0).marks).toEqual([]);
    expect(undone(withoutMark(draft, 0)).marks).toEqual(draft.marks);
  });

  it('agrandir la petite tache blanche d\'une queue noire ne perd pas le noir', () => {
    const tail = { do: 'add', zone: 'tail', side: 'both', color: 'black', size: 'l' };
    const { draft } = ordered(start(), [tail, { ...tail, color: 'white', size: 's' }]);
    expect(withMark(draft, 1, { size: 'm' }).marks.map((m) => m.size)).toEqual(['l', 'm']);
  });

  it('une tache posée du doigt sur le dos passe de l\'autre côté de l\'échine ; au milieu, elle y reste', () => {
    const { draft } = ordered(start(), [{ do: 'add', zone: 'back', side: 'both', color: 'black', size: 's', at: [0.12, 0.02, 0.1] }]);
    expect(canMirror(draft.marks[0])).toBe(true);
    expect(withMarkMirrored(draft, 0).marks[0].at).toEqual([-0.12, 0.02, 0.1]);
    expect(canMirror({ zone: 'tail' })).toBe(false);
    expect(canMirror({ zone: 'ear' })).toBe(true);
  });

  it('un croisé garde la même allure à chaque tache ; le dé en donne une autre', () => {
    let k = 0;
    const dice = () => { k = (k + 0.37) % 1; return k; };
    const cross = newDraft(photo({ mix: ['beagle', 'husky'] }), dice);
    const marked = ordered(cross, [BLACK_EAR]).draft;
    expect(isSameBody(cross, marked)).toBe(true);
    expect(withNewDice(marked, dice).marks).toEqual(marked.marks);
    expect(withNewDice(marked, dice).look.seed).not.toBe(marked.look.seed);
  });

  it('sait si l\'animal est à refaire ou seulement à repeindre', () => {
    const draft = start();
    expect(isSameBody(draft, ordered(draft, [BLACK_EAR]).draft)).toBe(true);
    expect(isSameBody(draft, ordered(draft, [{ do: 'shade', by: -1 }]).draft)).toBe(false);
    expect(isSameBody(draft, { ...draft, sex: 'f' })).toBe(false);
    expect(isSameBody(draft, { ...draft, stage: 'baby' })).toBe(false);
  });

  it('montre un animal propre, à l\'âge et au sexe choisis', () => {
    const animal = draftAnimal({ ...start(), sex: 'f', stage: 'baby' });
    expect(animal.sex).toBe('f');
    expect(animal.look.breed).toBe('beagle');
    expect(new Set(Object.values(animal.needs))).toEqual(new Set([100]));
  });

  it('reprend un animal de la ferme pour le corriger', () => {
    const { draft } = ordered(start(), [BLACK_EAR]);
    const again = draftOf({ species: 'dog', sex: 'f', look: finalLook(draft) });
    expect(again.look).toEqual(draft.look);
    const fixed = ordered(again, [{ do: 'add', zone: 'tailTip', side: 'both', color: 'white', size: 'm' }]).draft;
    expect(finalLook(fixed).marks).toHaveLength(2);
    expect(finalLook(withoutMark(again, 0))).not.toHaveProperty('marks');
  });
});
