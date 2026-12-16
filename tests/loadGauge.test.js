// La jauge de charge des tests chronométrés (tests/helpers/loadGauge.js) : seuils plus larges sur une machine chargée,
// jamais plus serrés, et la part des retards qui viennent de la machine.
import { describe, it, expect } from 'vitest';
import { LoadGauge, REFERENCE_MS, NOISE_MS, timeReference } from './helpers/loadGauge.js';

const gauge = (samples) => Object.assign(new LoadGauge(), { samples });

describe('jauge de charge', () => {
  it('machine au calme ou plus rapide : facteur 1 (le seuil d\'origine) ; deux fois plus lente : 2', () => {
    expect(gauge([]).factor()).toBe(1);
    expect(gauge([REFERENCE_MS / 2, REFERENCE_MS / 2, REFERENCE_MS]).factor()).toBe(1);
    expect(gauge([REFERENCE_MS * 2, REFERENCE_MS * 2, REFERENCE_MS * 9]).factor()).toBe(2);
  });

  it('les passages retardés de plusieurs millisecondes : leur part', () => {
    const calm = Array.from({ length: 98 }, () => REFERENCE_MS);
    expect(gauge(calm).noise()).toBe(0);
    expect(gauge([...calm, REFERENCE_MS + NOISE_MS + 1, 40]).noise()).toBeCloseTo(0.02);
  });

  it('le travail de référence se mesure (une durée positive, bien sous la milliseconde au calme)', () => {
    expect(timeReference()).toBeGreaterThan(0);
  });
});
