// Le rythme de l'écran (src/game/frameCadence.js) : bridé n'est pas lent.
import { describe, expect, it } from 'vitest';

import { FrameCadence } from '../src/game/frameCadence.js';

/** Des images demandées aux instants cumulés des écarts (ms). */
function after(gaps) {
  const cadence = new FrameCadence();
  let now = 1000;
  cadence.tick(now);
  for (const gap of gaps) cadence.tick((now += gap));
  return cadence.stretch;
}

describe('rythme de l\'écran', () => {
  it('60 ou 120 images par seconde : les limites habituelles', () => {
    expect(after(Array(20).fill(16.7))).toBeCloseTo(1, 1);
    expect(after(Array(20).fill(8.3))).toBe(1);
  });

  it('30 images par seconde pour économiser la batterie : deux fois plus de temps', () => {
    expect(after(Array(20).fill(33.3))).toBeCloseTo(2, 1);
  });

  it('un téléphone occupé montre quand même son vrai rythme, dès que deux images sont à l\'heure', () => {
    expect(after([50, 120, 33.3, 33.3, 16.7, 33.3, 200, 33.3, 16.7, 33.3, 33.3])).toBeCloseTo(1, 1);
  });

  it('trop peu d\'images, ou un instant inconnu : on ne change rien', () => {
    expect(after([33.3, 33.3])).toBe(1);
    const cadence = new FrameCadence();
    for (let i = 0; i < 20; i++) cadence.tick(undefined);
    expect(cadence.stretch).toBe(1);
  });
});
