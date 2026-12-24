// 🌲 La grosse flèche des balades (src/game/trail/wayHelp.js) : seulement quand on en a besoin.
import { describe, it, expect } from 'vitest';
import { WayHelp } from '../src/game/trail/wayHelp.js';

const run = (help, seconds, state) => {
  let isShown = false;
  for (let t = 0; t < seconds; t += 0.1) isShown = help.step(0.1, { away: 0, speed: 3, isBusy: false, ...state });
  return isShown;
};

describe('la grosse flèche', () => {
  it('reste cachée tant qu\'on suit le chemin, même en s\'écartant pour regarder', () => {
    const help = new WayHelp();
    expect(run(help, 30, { away: 2 })).toBe(false);
    expect(run(help, 30, { away: 10 })).toBe(false);
  });

  it('revient si l\'on se trompe, et s\'en va sur le chemin retrouvé', () => {
    const help = new WayHelp();
    expect(run(help, 1.5, { away: 20 })).toBe(false); // (pas tout de suite)
    expect(run(help, 3, { away: 20 })).toBe(true);
    expect(run(help, 1, { away: 9 })).toBe(true); // (pas encore revenu)
    expect(run(help, 1, { away: 3 })).toBe(false);
  });

  it('revient si l\'on reste arrêté longtemps, et s\'en va quand on repart', () => {
    const help = new WayHelp();
    expect(run(help, 6, { speed: 0 })).toBe(false);
    expect(run(help, 5, { speed: 0 })).toBe(true);
    expect(run(help, 1, { speed: 3 })).toBe(true);
    expect(run(help, 4, { speed: 3 })).toBe(false);
  });

  it('ne dérange pas pendant une photo ou une pause', () => {
    const help = new WayHelp();
    expect(run(help, 40, { speed: 0, away: 14, isBusy: true })).toBe(false);
  });
});
