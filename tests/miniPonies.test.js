// Poneys miniatures : on les mène, on les panse, on les met au pré, mais on ne les monte pas.
import { describe, it, expect } from 'vitest';
import { SPECIES, getBreed } from '../src/sim/species.js';
import { createAnimal, canRide } from '../src/sim/animal.js';
import { canLeadInHand } from '../src/sim/leading.js';
import { t, setLang } from '../src/i18n.js';

globalThis.document = globalThis.document ?? { documentElement: {} };

const adult = (breed) => createAnimal({ species: 'horse', breed, ageDays: 2000, rng: () => 0.3 });

describe('poneys miniatures', () => {
  it('le Falabella et le Mini-Shetland sont des minis qu\'on ne monte pas', () => {
    for (const id of ['falabella', 'mini_shetland']) {
      expect(getBreed('horse', id)?.type, id).toBe('mini');
      expect(getBreed('horse', id).noRide, id).toBe(true);
      expect(canRide(adult(id))).toEqual({ ok: false, reason: 'tooSmall' });
    }
  });

  it('le poney Shetland, lui, se monte encore (un poney pour les enfants)', () => {
    expect(canRide(adult('shetland')).ok).toBe(true);
  });

  it('le Mini-Shetland est plus petit que le Shetland, et un peu plus grand que le Falabella', () => {
    const sc = (id) => getBreed('horse', id).scale;
    expect(sc('mini_shetland')).toBeLessThan(sc('shetland'));
    expect(sc('mini_shetland')).toBeGreaterThan(sc('falabella'));
    expect(SPECIES.horse.breeds.filter((b) => b.noRide).length).toBe(2);
  });

  it('on le mène au licol comme un grand', () => {
    const a = adult('mini_shetland');
    a.gear = { halter: { item: 'halter', color: 'pink', size: 'pony' } };
    expect(canLeadInHand(a, { led: 0 }).ok).toBe(true);
  });

  it('un message gentil explique pourquoi (au féminin aussi)', () => {
    setLang('fr');
    expect(t('r_tooSmall', { name: 'Noisette', g: 'f' })).toMatch(/Noisette/);
    expect(t('r_tooSmall', { name: 'Noisette', g: 'f' })).not.toBe(t('r_tooSmall', { name: 'Noisette', g: 'm' }));
    setLang('en');
    expect(t('r_tooSmall', { name: 'Pip', g: 'm' })).toMatch(/Pip/);
    setLang('fr');
  });
});
