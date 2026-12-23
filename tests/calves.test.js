import { describe, expect, it } from 'vitest';
import { besideHorse, CALF, calfGoes, calfTopSpeed, freeCalf, LEAD, newCalf, ropedCalf } from '../src/sim/calves.js';
import { seeded } from '../src/sim/rng.js';

const BOX = { hw: 20, hd: 13, keep: [{ x: -16.6, z: -9.6, r: 4.2 }] };
const DT = 1 / 30;
const TOP = 4.5;
const away = { x: 18, z: 10, heading: 0, speed: 0, scale: 1 };

/** Fait vivre le troupeau pendant s secondes ; horseAt(t) : le cheval. Appelle check à chaque pas. */
function live(calves, horseAt, s, check = () => {}) {
  const rng = seeded('veaux');
  for (let t = 0; t < s; t += DT) {
    const horse = horseAt(t);
    for (const c of calves) freeCalf(c, horse, DT, { herd: calves, box: BOX, top: TOP, rng });
    check(horse, t);
  }
}
/** Distance du veau à la ligne du dos du cheval (nez - croupe). */
function toHorse(c, h) {
  const [fx, fz] = [Math.sin(h.heading), Math.cos(h.heading)];
  const along = Math.max(-CALF.body.half * h.scale, Math.min(CALF.body.half * h.scale, (c.x - h.x) * fx + (c.z - h.z) * fz));
  return Math.hypot(c.x - h.x - fx * along, c.z - h.z - fz * along);
}

describe('le petit troupeau', () => {
  it('tranquille quand le cheval est loin : il reste groupé, dans la carrière', () => {
    const calves = [0, 1, 2].map((id) => newCalf({ id, x: -4 + id * 3, z: 2, nerve: 0.5 }));
    live(calves, () => away, 40, () => {
      for (const c of calves) {
        expect(Math.abs(c.x)).toBeLessThan(BOX.hw);
        expect(Math.abs(c.z)).toBeLessThan(BOX.hd);
        expect(c.speed).toBeLessThan(1.6);
      }
    });
    const spread = Math.max(...calves.map((c) => Math.hypot(c.x - calves[0].x, c.z - calves[0].z)));
    expect(spread).toBeLessThan(9);
  });

  it('il s\'écarte du cheval qui arrive, moins vite que lui', () => {
    const calf = newCalf({ id: 0, x: 0, z: 0, nerve: 0.6 });
    const horse = { x: 4, z: 0, heading: -Math.PI / 2, speed: 4, scale: 1 };
    const before = Math.hypot(calf.x - horse.x, calf.z - horse.z);
    live([calf], () => horse, 2);
    expect(Math.hypot(calf.x - horse.x, calf.z - horse.z)).toBeGreaterThan(before + 1.5);
    for (const scale of [0.58, 0.95, 1.2]) expect(calfTopSpeed(8 * scale, 1)).toBeLessThan(8 * scale * 0.76);
  });

  it('le cheval ne passe jamais au travers, même un veau collé à la barrière', () => {
    const calf = newCalf({ id: 0, x: -8, z: 11.8, nerve: 0.3 });
    live([calf], (t) => ({ x: 12 - t * 3, z: 11.4, heading: -Math.PI / 2, speed: 3, scale: 1 }), 9, (h) => {
      expect(toHorse(calf, h)).toBeGreaterThan(CALF.body.r * 0.6);
      expect(Math.abs(calf.z)).toBeLessThan(BOX.hd);
    });
  });

  it('il ne se laisse pas coincer dans un coin', () => {
    const calf = newCalf({ id: 0, x: 18.6, z: 11.8, nerve: 0.8 });
    live([calf], () => ({ x: 14.5, z: 8.5, heading: Math.PI / 4, speed: 1, scale: 1 }), 5);
    expect(Math.min(BOX.hw - Math.abs(calf.x), BOX.hd - Math.abs(calf.z)) > 3 || BOX.hw - calf.x > 4.5 || BOX.hd - calf.z > 4.5).toBe(true);
  });

  it('repoussé de côté, pas téléporté', () => {
    const calf = { x: 0.3, z: 0, heading: 0 };
    besideHorse(calf, { x: 0, z: 0, heading: 0, scale: 1 }, BOX);
    expect(calf.x).toBeCloseTo(CALF.body.r, 5);
    expect(calf.z).toBeCloseTo(0, 5);
  });
});

describe('au bout de la corde', () => {
  it('attrapé : il s\'arrête et se tourne vers le cheval, la corde tendue', () => {
    const calf = { ...newCalf({ id: 0, x: 0, z: 0, heading: 0 }), speed: 4, mode: 'caught' };
    const horse = { x: 0, z: -6, heading: 0, speed: 0, scale: 1 };
    let tension = 0;
    for (let t = 0; t < 2.5; t += DT) tension = ropedCalf(calf, horse, DT, BOX);
    expect(calf.speed).toBe(0);
    expect(Math.cos(calf.heading - Math.PI)).toBeGreaterThan(0.99);
    expect(tension).toBeGreaterThan(0.7);
  });

  it('mené : il suit au trot sans jamais tirer plus long que la corde ni rentrer dans le cheval', () => {
    const calf = { ...newCalf({ id: 0, x: 0, z: 0 }), mode: 'led' };
    let horse = { x: 0, z: 3, heading: 0, speed: 3, scale: 1 };
    for (let t = 0; t < 12; t += DT) {
      const heading = t * 0.5;
      horse = { ...horse, heading, x: horse.x + Math.sin(heading) * 3 * DT, z: horse.z + Math.cos(heading) * 3 * DT };
      ropedCalf(calf, horse, DT, null);
      expect(Math.hypot(calf.x - horse.x, calf.z - horse.z)).toBeLessThan(LEAD.length + 1.2);
      expect(toHorse(calf, horse)).toBeGreaterThan(CALF.body.r * 0.9);
    }
  });

  it('libéré : il rentre au parc par le chemin donné', () => {
    const calf = newCalf({ id: 0, x: 0, z: 0 });
    const path = [{ x: 2, z: 0 }, { x: 4, z: 1 }];
    let isHome = false;
    for (let t = 0; t < 12 && !isHome; t += DT) isHome = calfGoes(calf, path, DT, 2.7);
    expect(isHome).toBe(true);
    expect(Math.hypot(calf.x - 4, calf.z - 1)).toBeLessThan(0.7);
  });
});
