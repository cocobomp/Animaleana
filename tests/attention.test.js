// Le regard vers la joueuse (src/game/models/attention.js) : chacune lève la tête à son tour, puis l'oublie ; de tout
// près, elle la suit des yeux.
import { describe, expect, it } from 'vitest';

import { CLOSE, isAlert, isWatching, SEES } from '../src/game/models/attention.js';
import { mulberry32 } from '../src/sim/rng.js';

const beast = (more = {}) => ({ stage: 'adult', playerAt: {}, distPlayer: 7, ...more });
/** Regards de cette bête pendant une minute : un vrai ou faux par dixième de seconde. */
const minute = (e, random) => Array.from({ length: 600 }, () => isWatching(e, 0.1, { random }));

describe('regard vers la joueuse', () => {
  it('la remarque en moins de deux secondes, puis retourne à ses affaires', () => {
    const seen = minute(beast(), mulberry32(4));
    expect(seen.indexOf(true)).toBeGreaterThan(0);
    expect(seen.indexOf(true)).toBeLessThan(20);
    const share = seen.filter(Boolean).length / seen.length;
    expect(share).toBeGreaterThan(0.1);
    expect(share).toBeLessThan(0.45);
  });

  it('un troupeau ne la fixe pas d\'un seul bloc', () => {
    const random = mulberry32(9);
    const herd = Array.from({ length: 6 }, () => beast());
    const together = Array.from({ length: 900 }, () => herd.filter((e) => isWatching(e, 0.1, { random })).length);
    // (passé la surprise de son arrivée)
    expect(Math.max(...together.slice(80))).toBeLessThan(6);
    expect(together.slice(80).some((n) => n > 0)).toBe(true);
  });

  it('de tout près, elle ne la quitte plus des yeux ; de loin ou menée par une scène, jamais', () => {
    expect(minute(beast({ distPlayer: CLOSE - 0.1 }), mulberry32(1)).every(Boolean)).toBe(true);
    expect(minute(beast({ distPlayer: SEES + 0.1 }), mulberry32(1)).some(Boolean)).toBe(false);
    expect(minute(beast({ scripted: true }), mulberry32(1)).some(Boolean)).toBe(false);
    expect(minute(beast({ playerAt: null }), mulberry32(1)).some(Boolean)).toBe(false);
  });

  it('tête haute le temps d\'un regard seulement, et rien de changé pour un petit', () => {
    const e = beast();
    const random = mulberry32(2);
    for (let i = 0; i < 600; i++) {
      const sees = isWatching(e, 0.1, { random });
      expect(isAlert(e)).toBe(sees);
    }
    const baby = beast({ stage: 'baby', distPlayer: 5.9 });
    expect(minute(baby, random).every(Boolean)).toBe(true);
    expect(isAlert(baby)).toBe(false);
    expect(isWatching(beast({ stage: 'baby', distPlayer: 5.9 }), 0.1, { near: 5 })).toBe(false);
  });
});
