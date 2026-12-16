// 🎥 Les vues à cheval (src/sim/rideViews.js).
import { describe, it, expect } from 'vitest';
import {
  RIDE_VIEWS, savedRideView, nextRideView, trailModeOf, viewOfTrailMode, rigOfView, riderListen, LISTEN,
} from '../src/sim/rideViews.js';

describe('les vues à cheval', () => {
  it('le bouton 🎥 fait défiler derrière, entre les oreilles, de côté, puis revient', () => {
    expect(nextRideView('behind')).toBe('ears');
    expect(nextRideView('ears')).toBe('side');
    expect(nextRideView('side')).toBe('behind');
  });

  it('une vieille partie (sans choix) commence derrière le cheval', () => {
    expect(savedRideView({})).toBe('behind');
    expect(savedRideView(undefined)).toBe('behind');
    expect(savedRideView({ rideView: 'nimporte' })).toBe('behind');
    expect(savedRideView({ rideView: 'side' })).toBe('side');
  });

  it('la même vue sert à la ferme et en balade', () => {
    for (const v of RIDE_VIEWS) expect(viewOfTrailMode(trailModeOf(v))).toBe(v);
    expect(trailModeOf('ears')).toBe('rider');
  });

  it('entre les oreilles : vue à la première personne ; derrière et de côté : à la troisième', () => {
    expect(rigOfView('ears')).toEqual({ mode: 'first', side: false });
    expect(rigOfView('behind')).toEqual({ mode: 'third', side: false });
    expect(rigOfView('side')).toEqual({ mode: 'third', side: true });
  });
});

describe('les oreilles qui écoutent le cavalier', () => {
  it('restent entre 0 et 1 et bougent de temps en temps', () => {
    let moved = 0;
    for (let t = 0; t < 60; t += 0.1) {
      for (const ear of [0, 1]) {
        const v = riderListen(t, ear);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
        if (v > 0.5) moved++;
      }
    }
    expect(moved).toBeGreaterThan(20);
  });

  it('chaque oreille tourne à son tour', () => {
    const left = [];
    const right = [];
    for (let c = 0; c < 6; c++) {
      const t = c * LISTEN.period + LISTEN.hold / 2;
      left.push(riderListen(t, 0) > 0.5);
      right.push(riderListen(t, 1) > 0.5);
    }
    expect(left.some(Boolean)).toBe(true);
    expect(right.some(Boolean)).toBe(true);
  });

  it('revient en douceur (pas de saut)', () => {
    for (let t = 0; t < 30; t += 0.02) expect(Math.abs(riderListen(t + 0.02, 0) - riderListen(t, 0))).toBeLessThan(0.1);
  });
});
