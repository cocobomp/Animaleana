// Le nom des croisés à l'écran (src/ui/crossName.js), en français et en anglais, au masculin et au féminin.
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { newCrossLook } from '../src/sim/crossLook.js';
import { mulberry32 } from '../src/sim/rng.js';
import { getBreed } from '../src/sim/species.js';

vi.stubGlobal('document', { documentElement: {} });
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const { setLang } = await import('../src/i18n.js');
const { breedInText, breedLabel } = await import('../src/ui/crossName.js');
const { CROSS_FR, CROSS_EN } = await import('../src/ui/crossTexts.js');

const cross = (species, races, sex = 'm') => ({ species, breed: 'mix', sex, look: newCrossLook(species, races, { rng: mulberry32(1) }) });

describe('nom d\'un croisé', () => {
  beforeEach(() => setLang('fr'));
  afterAll(() => vi.unstubAllGlobals());

  it('dit ses deux races, accordé', () => {
    expect(breedLabel(cross('dog', ['border_collie', 'berger_australien']))).toBe('Croisé border collie × berger australien');
    expect(breedLabel(cross('cat', ['persan', 'siamois'], 'f'))).toBe('Croisée persan × siamois');
    setLang('en');
    expect(breedLabel(cross('dog', ['border_collie', 'berger_australien'], 'f'))).toBe('Border collie × Australian shepherd cross');
  });

  it('garde les majuscules des vrais noms', () => {
    expect(breedInText(getBreed('dog', 'jack_russell'))).toBe('Jack Russell');
    expect(breedInText(getBreed('horse', 'shetland'))).toBe('poney Shetland');
    expect(breedInText(getBreed('sheep', 'ouessant'))).toBe('mouton d\'Ouessant');
  });

  it('dit « Croisé » seul quand la place manque ou que les races sont inconnues (vieille partie)', () => {
    expect(breedLabel(cross('dog', ['carlin', 'beagle']), { short: true })).toBe('Croisé');
    expect(breedLabel({ species: 'dog', breed: 'mix', sex: 'f', look: { coat: 1, breed: 'husky' } })).toBe('Croisée');
    expect(breedLabel({ species: 'dog', breed: 'husky', sex: 'f', look: {} })).toBe('Husky');
  });

  it('a tous ses textes dans les deux langues', () => {
    const keys = (o) => Object.keys(o).filter((k) => !k.endsWith('_f')).sort();
    expect(keys(CROSS_EN)).toEqual(keys(CROSS_FR));
  });
});
