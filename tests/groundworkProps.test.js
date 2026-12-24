// Le matériel posé autour de toi au travail à pied (src/sim/groundworkProps.js) : les barres à la bonne distance, posées là
// où il y a la place, les sabots entre les barres, « il est passé » compté une seule fois, et un petit saut qui passe la barre.
import { describe, expect, it } from 'vitest';

import { wrapAngle } from '../src/sim/groundworkCircle.js';
import {
  BARS, HOP, SET, barAngles, barLength, coneAngles, footHeight, footShift, hasPassed, hopHeight, pastSpot, planHop, spotFor,
} from '../src/sim/groundworkProps.js';

const CIRCLE = { x: 3, z: -2, r: 4.7 };

describe('où ça se pose', () => {
  it('de l\'autre côté du cercle, loin devant lui', () => {
    const phi = spotFor(CIRCLE, 0.4, 6, () => true);
    expect(Math.abs(wrapAngle(phi - 0.4))).toBeCloseTo(Math.PI, 5);
  });

  it('une clôture de ce côté-là : un peu plus loin sur le cercle, jamais sous son nez', () => {
    const wall = (x, z) => Math.cos(Math.atan2(x - CIRCLE.x, z - CIRCLE.z) - Math.PI) < 0.8;
    const phi = spotFor(CIRCLE, 0, 6, wall);
    expect(wall(CIRCLE.x + Math.sin(phi) * 6, CIRCLE.z + Math.cos(phi) * 6)).toBe(true);
    expect(Math.abs(wrapAngle(phi))).toBeGreaterThan(1);
  });

  it('quatre barres, à un pas de trot les unes des autres, plus courtes pour un poney', () => {
    const at = barAngles(1, 4.7, 1.03);
    expect(at).toHaveLength(BARS.count);
    expect((at[1] - at[0]) * 4.7).toBeCloseTo(BARS.gap * 1.03, 5);
    expect(barLength(BARS.length, 0.5)).toBeLessThan(barLength(BARS.length, 1));
  });

  it('les plots ne tombent pas sur les barres', () => {
    const half = ((BARS.count - 1) / 2) * (BARS.gap * 1.03) / 4.7;
    for (const a of coneAngles(1)) expect(Math.abs(wrapAngle(a - 1))).toBeGreaterThan(half);
  });
});

describe('il passe', () => {
  const lap = (dir) => {
    const st = {};
    let n = 0;
    for (let phi = 0; phi < Math.PI * 4; phi += 0.01) if (hasPassed(st, pastSpot(dir * phi, dir * 2, dir, 4.7), 1.6, 1)) n++;
    return n;
  };

  it('compté une fois par tour, aux deux mains', () => {
    expect(lap(1)).toBe(2);
    expect(lap(-1)).toBe(2);
  });

  it('parti de l\'arrêt juste après les barres : ça ne compte pas', () => {
    const st = {};
    for (let s = SET.after + 1.7; s < 6; s += 0.05) expect(hasPassed(st, s, 1.6, 1)).toBe(false);
  });
});

describe('ses sabots', () => {
  it('jamais posés sur une barre : un peu avant, ou un peu après', () => {
    for (let u = -0.4; u <= 0.4; u += 0.01) expect(Math.abs(u + footShift(u, 1))).toBeGreaterThanOrEqual(BARS.side - 1e-9);
    expect(footShift(0.3, 1)).toBe(0);
  });

  it('levés au-dessus de la barre, au sol loin d\'elle', () => {
    expect(footHeight(0, 0.1, 1)).toBeGreaterThan(0.1 + BARS.r);
    expect(footHeight(BARS.reach, 0.1, 1)).toBe(0);
    expect(footHeight(-0.1, 0.1, 1)).toBeCloseTo(footHeight(0.1, 0.1, 1), 9);
  });
});

describe('le petit saut', () => {
  it('il monte assez pour la barre, du poney au cheval de trait, et retombe', () => {
    for (const scale of [0.55, 1, 1.15]) {
      const hop = planHop(2.7 * scale, { stride: 1.03 * scale, scale });
      expect(hop.length).toBeGreaterThan(1.2 * scale);
      expect(hopHeight(0.5, hop.up)).toBeGreaterThan(HOP.height * scale);
      expect(hopHeight(0, hop.up)).toBe(0);
      expect(hopHeight(1, hop.up)).toBeCloseTo(0, 9);
    }
  });
});
