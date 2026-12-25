// L'essai d'un téléphone inconnu, derrière le voile (src/game/phoneTrial.js).
import { describe, expect, it } from 'vitest';

import { richestLevel } from '../src/game/phoneTrial.js';

/** Un téléphone dont chaque image coûte cost(palier) ms ; la première d'un palier, trois fois plus. */
function phone(cost) {
  let clock = 0;
  let shown = null;
  const seen = [];
  return {
    seen,
    now: () => clock,
    draw(level) {
      clock += cost(level) * (level === shown ? 1 : 3);
      shown = level;
      seen.push(level);
    },
    get spent() { return clock; },
  };
}

describe('l\'essai d\'un téléphone inconnu', () => {
  it('un téléphone récent va droit au palier le plus riche', () => {
    expect(richestLevel({ from: 3, to: 8, ...phone((level) => 3 + level * 0.5) })).toBe(8);
  });

  it('s\'arrête au dernier palier tenu avec de la marge, sans essayer les suivants', () => {
    const p = phone((level) => 2 * level);
    expect(richestLevel({ from: 3, to: 8, now: p.now, draw: (level) => p.draw(level) })).toBe(6);
    expect(Math.max(...p.seen)).toBe(7);
  });

  it('un téléphone modeste ne tient pas le premier palier : il est fixé en un quart de seconde', () => {
    const p = phone(() => 25);
    expect(richestLevel({ from: 3, to: 8, now: p.now, draw: (level) => p.draw(level) })).toBeNull();
    expect(p.spent).toBeLessThan(350);
  });

  it('un téléphone très lent est fixé en deux images', () => {
    const p = phone(() => 80);
    expect(richestLevel({ from: 3, to: 8, now: p.now, draw: (level) => p.draw(level) })).toBeNull();
    expect(p.seen).toHaveLength(2);
  });

  it('laisse à la carte graphique le temps de se réveiller', () => {
    let left = 6; // (les premières images, bien plus lentes)
    const cost = () => { left -= 1; return left > 0 ? 20 : 7; };
    expect(richestLevel({ from: 3, to: 8, ...phone(cost) })).toBe(8);
  });
});
