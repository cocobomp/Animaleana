// Le troupeau : chacun tourne à son rythme, garde sa place et contourne les autres.
import { describe, expect, it } from 'vitest';
import { avoidAhead, bodyGap, feederSpot } from '../src/sim/herdSpace.js';
import { angleTo, steerStep, TURNING } from '../src/sim/turning.js';

const DT = 1 / 60;
const body = (x, z, heading = 0) => ({ x, z, heading, half: 0.7, r: 0.4 });

describe('tourner', () => {
  for (const species of Object.keys(TURNING)) {
    it(`${species} : demi-tour sans à-coup, et il finit de face`, () => {
      let turn = 0;
      let heading = 0;
      let fastest = 0;
      let jerk = 0;
      for (let i = 0; i < 60 * 6; i++) {
        const s = steerStep({ turn, diff: angleTo(heading, 3), dist: 5, speed: 0.5, want: 1.5, dt: DT, species });
        jerk = Math.max(jerk, Math.abs(s.turn - turn));
        turn = s.turn;
        fastest = Math.max(fastest, Math.abs(turn));
        heading += turn * DT;
      }
      expect(Math.abs(angleTo(heading, 3))).toBeLessThan(0.05);
      expect(fastest).toBeLessThanOrEqual(TURNING[species].moving);
      expect(jerk).toBeLessThan(TURNING[species].moving * 0.2);
    });
  }

  it('il atteint une cible toute proche sur son côté, sans tourner autour', () => {
    for (const species of ['horse', 'dog', 'cat']) {
      const p = { x: 0, z: 0, heading: 0, turn: 0, speed: 1.5 };
      let best = Infinity;
      for (let i = 0; i < 60 * 12; i++) {
        const dx = 1.2 - p.x;
        const dz = 0.1 - p.z;
        const dist = Math.hypot(dx, dz);
        best = Math.min(best, dist);
        if (dist < 0.5) break;
        const s = steerStep({ turn: p.turn, diff: angleTo(p.heading, Math.atan2(dx, dz)), dist, speed: p.speed, want: 1.5, dt: DT, species });
        p.turn = s.turn;
        p.heading += s.turn * DT;
        p.speed += (s.speed - p.speed) * DT * 3;
        p.x += Math.sin(p.heading) * p.speed * DT;
        p.z += Math.cos(p.heading) * p.speed * DT;
      }
      expect(best).toBeLessThan(0.5);
    }
  });
});

describe('garder sa place', () => {
  it('côte à côte ils se supportent, l’un dans l’autre ils s’écartent', () => {
    expect(bodyGap(body(0, 0), body(1, 0)).gap).toBeCloseTo(0.2);
    const g = bodyGap(body(0, 0), body(0.3, 0.2));
    expect(g.gap).toBeLessThan(0);
    expect(g.nx).toBeLessThan(0); // (a, à droite de b, part encore à droite)
    const same = bodyGap(body(0, 0), body(0, 0));
    expect(Math.hypot(same.nx, same.nz)).toBeCloseTo(1);
  });

  it('nez à croupe : l’écart compte la longueur du corps', () => {
    expect(bodyGap(body(0, 0), body(0, 2.4)).gap).toBeCloseTo(2.4 - 1.4 - 0.8);
  });

  it('il contourne celui qui est devant, par le côté libre, et ignore ceux de derrière', () => {
    expect(avoidAhead(0.3, 1.5, 1.4).turn).toBeLessThan(0);
    expect(avoidAhead(-0.3, 1.5, 1.4).turn).toBeGreaterThan(0);
    expect(avoidAhead(0.1, 1, 1.4).slow).toBeLessThan(0.6);
    expect(avoidAhead(0.1, -1, 1.4).turn).toBe(0);
    expect(avoidAhead(3, 1, 1.4).turn).toBe(0);
  });

  it('à la mangeoire, chacun sa place', () => {
    expect([0, 1, 2, 3].map((n) => feederSpot(n))).toEqual([0, 1.35, -1.35, 2.7]);
  });
});
