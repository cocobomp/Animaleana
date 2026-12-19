// Le cross contre soi-même (src/sim/crossCourse.js) : temps à battre, écarts, médailles, record.
import { describe, it, expect } from 'vitest';
import { crossLength, crossTargets, medalFor, splitGap, fmtGap, finishCross } from '../src/sim/crossCourse.js';

const run = (time, extra = {}) => ({ time, splits: [0, time / 2, time], horse: { id: 'a', name: 'Ténor' }, scale: 1, ...extra });

describe('temps à battre', () => {
  it('un vrai parcours, l\'or plus exigeant que l\'argent et le bronze', () => {
    expect(crossLength()).toBeGreaterThan(150);
    const t = crossTargets(1);
    expect(t.gold).toBeLessThan(t.silver);
    expect(t.silver).toBeLessThan(t.bronze);
  });

  it('l\'or demande mieux que le petit galop tout du long, mais reste sous le grand galop', () => {
    expect(crossLength() / crossTargets(1).gold).toBeGreaterThan(5);
    expect(crossLength() / crossTargets(1).gold).toBeLessThan(8);
  });

  it('un petit poney a plus de temps', () => {
    expect(crossTargets(0.58).gold).toBeGreaterThan(crossTargets(1).gold);
  });

  it('donne la meilleure médaille méritée', () => {
    const t = { bronze: 60, silver: 50, gold: 40 };
    expect([39, 40, 45, 60, 61].map((x) => medalFor(x, t))).toEqual(['gold', 'gold', 'silver', 'bronze', null]);
  });
});

describe('écarts', () => {
  it('compare au record à chaque obstacle ; rien sans record', () => {
    expect(splitGap({ splits: [0, 10] }, 1, 8.5)).toBeCloseTo(-1.5);
    expect(splitGap(undefined, 1, 8)).toBeNull();
    expect(splitGap({ splits: [0] }, 3, 8)).toBeNull();
  });

  it('s\'écrit dans les deux langues', () => {
    expect(fmtGap(1.25)).toBe('+1,3 s');
    expect(fmtGap(-0.8, 'en')).toBe('−0.8 s');
  });
});

describe('arrivée', () => {
  it('une ancienne partie sans cross : le premier temps est le record', () => {
    const p = {};
    expect(finishCross(p, run(50))).toMatchObject({ record: true, gap: null });
    expect(p.cross).toMatchObject({ time: 50, horse: 'Ténor' });
  });

  it('un temps moins bon garde le record et sa médaille', () => {
    const p = {};
    const fast = crossTargets(1).gold;
    finishCross(p, run(fast));
    const r = finishCross(p, run(fast + 500));
    expect(r).toMatchObject({ record: false, medal: null, best: 'gold' });
    expect(r.gap).toBeCloseTo(500);
    expect(p.cross.time).toBe(fast);
  });
});
