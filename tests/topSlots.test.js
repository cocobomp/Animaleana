// 📱 Le haut de l'écran : une carte et un message court à la fois, dans le tiers haut (src/ui/topSlots.js).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { pickTop, stackLimit, fitsUnder } from '../src/ui/topSlots.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('le haut de l\'écran', () => {
  it('descendue de cheval : le chapitre et un message ; la quête et les visiteurs attendent', () => {
    expect(pickTop({ bubble: true, tracker: true, chip: true, toast: true })).toEqual({ card: 'bubble', short: 'toast' });
  });

  it('puis chacun son tour, le plus important d\'abord', () => {
    expect(pickTop({ bubble: true, tracker: true, chip: true })).toEqual({ card: 'bubble', short: 'chip' });
    expect(pickTop({ ride: true, event: true, chip: true, help: true })).toEqual({ card: 'ride', short: 'chip' });
    expect(pickTop({ event: true, tracker: true, help: true })).toEqual({ card: 'event', short: 'help' });
    expect(pickTop({ tracker: true })).toEqual({ card: 'tracker', short: null });
    expect(pickTop({ jump: true, tracker: true, toast: true })).toEqual({ card: 'jump', short: 'toast' }); // (« Bien sauté ! »)
    expect(pickTop({})).toEqual({ card: null, short: null });
  });

  it.each([[844, 281], [640, 213], [390, 130], [720, 240]])('écran de %i px de haut : la pile s\'arrête à %i px', (height, limit) => {
    expect(stackLimit({ height, top: 60 })).toBe(limit);
  });

  it('jamais sur la cavalière : sa tête plus haut que le tiers arrête la pile, mais une ligne reste possible', () => {
    expect(stackLimit({ height: 844, top: 60, riderTop: 240 })).toBe(234);
    expect(stackLimit({ height: 390, top: 8, riderTop: 101 })).toBe(95);
    expect(stackLimit({ height: 844, top: 60, riderTop: 20 })).toBe(108);
  });

  it('un message qui ne tient pas sous une carte attend ; sous le petit suivi de quête, il passe toujours', () => {
    expect(fitsUnder({ card: 'bubble', bottom: 250, limit: 281 })).toBe(true);
    expect(fitsUnder({ card: 'bubble', bottom: 300, limit: 281 })).toBe(false);
    expect(fitsUnder({ card: 'tracker', bottom: 300, limit: 281 })).toBe(true);
    expect(fitsUnder({ card: null, bottom: 300, limit: 281 })).toBe(true);
  });

  it('CSS : ce qui attend est caché tout à fait, jamais à moitié effacé sur un autre', () => {
    expect(read('../src/ui/topStack.css')).toMatch(/\.waits \{ display: none !important; \}/);
    const css = read('../src/style.css');
    for (const m of css.matchAll(/#(?:status-bar|quest-tracker)\.(?:under|ahead)[^{]*\{([^}]*)\}/g)) {
      expect(m[1]).not.toMatch(/opacity: 0\.\d/);
    }
  });
});
