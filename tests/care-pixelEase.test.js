import { describe, it, expect } from 'vitest';

import { pixelEase } from '../src/game/care/pixelEase.js';

/** Joue n images de ms millisecondes ; renvoie les définitions demandées. */
function play(tick, n, ms, from = 0) {
  const asked = [];
  for (let i = 0; i < n; i++) {
    const r = tick(from + i * ms);
    if (r !== null) asked.push(r);
  }
  return asked;
}

describe('la définition des scènes de soin sur un téléphone à la peine', () => {
  it('fluide : rien ne change', () => {
    expect(play(pixelEase(2), 300, 16.7)).toEqual([]);
  });
  it('trop lent : elle baisse par paliers, jamais sous 1', () => {
    const asked = play(pixelEase(2), 600, 40);
    expect(asked[0]).toBeCloseTo(1.6);
    expect(asked.at(-1)).toBe(1);
    expect(asked.length).toBe(4);
  });
  it('bridé à 30 images par seconde pour économiser la batterie : rien ne change', () => {
    expect(play(pixelEase(2, 2), 300, 33.3)).toEqual([]);
  });
  it('un long arrêt (onglet caché) ne compte pas', () => {
    expect(play(pixelEase(2), 100, 5000)).toEqual([]);
  });
});
