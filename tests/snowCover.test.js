// ❄️ La neige qui tient au sol et le givre du matin (src/sim/snowCover.js).
import { describe, it, expect } from 'vitest';
import { snowStep, frostOf, groundWhite, settledSnow, SNOW } from '../src/sim/snowCover.js';

const sun = { sunrise: 8.5, sunset: 17 };

describe('la neige au sol', () => {
  it('s\'accumule quand il neige, jusqu\'à tout couvrir', () => {
    let c = 0;
    for (let i = 0; i < 10; i++) c = snowStep(c, { weather: 'snow', temperature: -2, hours: 0.5 });
    expect(c).toBeGreaterThan(0.9);
    expect(c).toBeLessThanOrEqual(1);
  });

  it('tient quand il gèle, fond doucement au-dessus de zéro et vite sous la pluie', () => {
    expect(snowStep(0.8, { weather: 'clear', temperature: -1, hours: 1 })).toBeCloseTo(0.8, 5);
    const mild = snowStep(0.8, { weather: 'clear', temperature: 6, hours: 1 });
    const rain = snowStep(0.8, { weather: 'rain', temperature: 6, hours: 1 });
    expect(mild).toBeLessThan(0.8);
    expect(rain).toBeLessThan(mild);
    expect(snowStep(0.01, { weather: 'rain', temperature: 10, hours: 5 })).toBe(0);
  });

  it('ne bouge pas quand le temps est en pause', () => {
    expect(snowStep(0.4, { weather: 'snow', temperature: -5, hours: 0 })).toBe(0.4);
  });
});

describe('le givre du matin', () => {
  it('blanchit l\'herbe les matins de gel, en hiver', () => {
    expect(frostOf({ season: 'winter', temperature: -1, hour: 9, sun })).toBeGreaterThan(0);
    expect(frostOf({ season: 'winter', temperature: -1, hour: 9, sun })).toBeLessThanOrEqual(SNOW.frostMax);
  });

  it('pas de givre l\'après-midi, ni en été, ni quand il fait doux', () => {
    expect(frostOf({ season: 'winter', temperature: -1, hour: 15, sun })).toBe(0);
    expect(frostOf({ season: 'summer', temperature: -1, hour: 9, sun })).toBe(0);
    expect(frostOf({ season: 'winter', temperature: 6, hour: 9, sun })).toBe(0);
  });

  it('la nuit, le gel blanchit aussi le sol', () => {
    expect(frostOf({ season: 'winter', temperature: -2, hour: 23, sun })).toBeGreaterThan(0);
  });
});

describe('le sol blanc', () => {
  it('prend le plus fort de la neige et du givre', () => {
    expect(groundWhite(0.7, 0.3)).toBe(0.7);
    expect(groundWhite(0.1, 0.3)).toBe(0.3);
  });
});

describe('la vieille neige du plein hiver', () => {
  it('tient en décembre et janvier, pas en mars ni en été ; la pluie en emporte une partie', () => {
    const at = (swing, extra = {}) => settledSnow({ season: 'winter', sun: { swing }, weather: 'clear', ...extra });
    expect(at(-1)).toBeCloseTo(SNOW.settled);
    expect(at(-0.9)).toBeCloseTo(SNOW.settled);
    expect(at(-0.5)).toBe(0);
    expect(at(1, { season: 'summer' })).toBe(0);
    expect(at(-1, { weather: 'rain' })).toBeLessThan(at(-1));
    expect(groundWhite(0.1, 0.2, at(-1))).toBeCloseTo(SNOW.settled);
  });
});
