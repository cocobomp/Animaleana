// Durée du jour selon la saison (src/sim/daylight.js) : nuit tôt en hiver, longues soirées d'été.
import { describe, it, expect } from 'vitest';
import { dayOfYear, seasonSwing, sunTimes, isNightAt, sunAngles, careTimeOf, firstHour, SUN } from '../src/sim/daylight.js';

const NORMANDY = 49.2;
const winter = new Date(2026, 11, 21);
const summer = new Date(2026, 5, 21);
const spring = new Date(2026, 2, 20);

describe('le jour de l\'année et la saison', () => {
  it('compte les jours depuis le 1er janvier', () => {
    expect(dayOfYear(new Date(2026, 0, 1))).toBe(0);
    expect(dayOfYear(new Date(2026, 1, 1))).toBe(31);
  });

  it('va de -1 (hiver) à +1 (été) dans le nord, à l\'envers dans le sud', () => {
    expect(seasonSwing(summer, NORMANDY)).toBeGreaterThan(0.95);
    expect(seasonSwing(winter, NORMANDY)).toBeLessThan(-0.95);
    expect(Math.abs(seasonSwing(spring, NORMANDY))).toBeLessThan(0.1);
    expect(seasonSwing(summer, -33)).toBeLessThan(-0.6);
  });

  it('change à peine près de l\'équateur', () => {
    expect(Math.abs(seasonSwing(summer, 2))).toBeLessThan(0.1);
  });
});

describe('le lever et le coucher du soleil', () => {
  it('en hiver, la nuit tombe vers 17 h et le jour se lève tard', () => {
    const s = sunTimes(winter, NORMANDY);
    expect(s.sunset).toBeGreaterThan(16.5);
    expect(s.sunset).toBeLessThan(17.5);
    expect(s.sunrise).toBeGreaterThan(8);
  });

  it('en été, le jour dure longtemps (nuit vers 22 h)', () => {
    const s = sunTimes(summer, NORMANDY);
    expect(s.sunset).toBeGreaterThan(21.5);
    expect(s.sunrise).toBeLessThan(6);
  });

  it('avance peu à peu d\'un jour à l\'autre (pas de saut)', () => {
    let prev = sunTimes(new Date(2026, 0, 1), NORMANDY);
    for (let d = 1; d < 365; d++) {
      const s = sunTimes(new Date(2026, 0, 1 + d), NORMANDY);
      expect(Math.abs(s.sunset - prev.sunset)).toBeLessThan(0.1);
      expect(Math.abs(s.sunrise - prev.sunrise)).toBeLessThan(0.1);
      prev = s;
    }
  });

  it('reste dans une journée raisonnable, même très au nord', () => {
    const s = sunTimes(summer, 64);
    expect(s.sunrise).toBeGreaterThanOrEqual(SUN.earliestRise);
    expect(s.sunset).toBeLessThanOrEqual(SUN.latestSet);
  });
});

describe('la nuit', () => {
  it('à 18 h, il fait nuit en hiver mais jour en été', () => {
    expect(isNightAt(18, sunTimes(winter, NORMANDY))).toBe(true);
    expect(isNightAt(18, sunTimes(summer, NORMANDY))).toBe(false);
  });

  it('à 7 h, il fait encore nuit en hiver, jour en été', () => {
    expect(isNightAt(7, sunTimes(winter, NORMANDY))).toBe(true);
    expect(isNightAt(7, sunTimes(summer, NORMANDY))).toBe(false);
  });

  it('midi est toujours le jour, minuit toujours la nuit', () => {
    for (const date of [winter, summer, spring]) {
      expect(isNightAt(12, sunTimes(date, NORMANDY))).toBe(false);
      expect(isNightAt(0, sunTimes(date, NORMANDY))).toBe(true);
    }
  });
});

describe('le soleil dans le ciel', () => {
  it('est à l\'horizon au lever et au coucher, en haut au milieu du jour', () => {
    const s = sunTimes(summer, NORMANDY);
    expect(Math.abs(sunAngles(s.sunrise, s).elev)).toBeLessThan(0.5);
    expect(Math.abs(sunAngles(s.sunset, s).elev)).toBeLessThan(0.5);
    expect(sunAngles((s.sunrise + s.sunset) / 2, s).elev).toBeGreaterThan(50);
  });

  it('monte moins haut en hiver qu\'en été', () => {
    const w = sunTimes(winter, NORMANDY);
    const su = sunTimes(summer, NORMANDY);
    const noon = (x) => sunAngles((x.sunrise + x.sunset) / 2, x).elev;
    expect(noon(w)).toBeLessThan(noon(su));
    expect(noon(w)).toBeGreaterThanOrEqual(SUN.minNoonElev);
  });

  it('est sous l\'horizon la nuit', () => {
    const s = sunTimes(winter, NORMANDY);
    expect(sunAngles(20, s).elev).toBeLessThan(-10);
    expect(sunAngles(2, s).elev).toBeLessThan(-10);
  });

  it('va de l\'est (90°) à l\'ouest (270°) pendant le jour', () => {
    const s = sunTimes(spring, NORMANDY);
    expect(sunAngles(s.sunrise, s).azim).toBeCloseTo(90, 0);
    expect(sunAngles(s.sunset, s).azim).toBeCloseTo(270, 0);
  });
});

describe('le moment de la journée des soins', () => {
  it('suit la saison : 18 h, c\'est la nuit en hiver ; 19 h, le soir en été', () => {
    expect(careTimeOf(18, sunTimes(winter, NORMANDY))).toBe('nuit');
    expect(careTimeOf(19, sunTimes(summer, NORMANDY))).toBe('soir');
    expect(careTimeOf(9, sunTimes(summer, NORMANDY))).toBe('matin');
    expect(careTimeOf(13, sunTimes(winter, NORMANDY))).toBe('jour');
  });
});

describe('la première heure d\'une nouvelle partie', () => {
  it('8 h en été ; en hiver, une fois le soleil levé, partout et toute l\'année', () => {
    expect(firstHour(sunTimes(summer, NORMANDY))).toBe(8);
    expect(firstHour(sunTimes(winter, NORMANDY))).toBe(10);
    for (const lat of [NORMANDY, 65, 35, -25]) {
      for (let month = 0; month < 12; month++) {
        const sun = sunTimes(new Date(2026, month, 21), lat);
        const hour = firstHour(sun);
        expect(hour).toBeGreaterThanOrEqual(sun.sunrise + 1.25);
        expect(hour).toBeLessThanOrEqual(11);
      }
    }
  });
});
