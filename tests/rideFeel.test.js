// La sensation à cheval (src/sim/rideFeel.js) : élan, virages, caméra, battues, poussière.
import { describe, it, expect } from 'vitest';
import {
  rideInertia, INERTIA, rideTurn, turnLimit, TURN, cameraBreath, galloping, cameraLean, LENS, landingSpring, SPRING, hoofFalls, dustPuffs,
} from '../src/sim/rideFeel.js';

/** Fait avancer l'élan pendant s secondes ; renvoie la vitesse à chaque image. */
function run(from, target, s, { fps = 60, aids = 1 } = {}) {
  let st = { speed: from, accel: 0 };
  const speeds = [];
  for (let i = 0; i < s * fps; i++) {
    st = rideInertia(st, target, 1 / fps, aids);
    speeds.push(st.speed);
  }
  return speeds;
}

describe('élan', () => {
  it('monte en douceur : lent au départ, puis l\'allure demandée sans la dépasser', () => {
    const v = run(1.6, 5, 4);
    expect(v[5] - 1.6).toBeLessThan(0.2);
    expect(v.at(-1)).toBeCloseTo(5, 1);
    expect(Math.max(...v)).toBeLessThanOrEqual(5);
  });

  it('ne dépasse jamais l\'accélération ni le freinage permis', () => {
    for (const [from, to] of [[0, 8], [8, 0]]) {
      const v = [from, ...run(from, to, 3)];
      const steps = v.slice(1).map((x, i) => (x - v[i]) * 60);
      expect(Math.max(...steps)).toBeLessThanOrEqual(INERTIA.push + 0.01);
      // (la toute dernière image s'arrête net, en dessous de INERTIA.rest)
      expect(Math.min(...steps.slice(0, 60))).toBeGreaterThanOrEqual(-INERTIA.brake - 0.01);
    }
  });

  it('s\'arrête vraiment, en moins de 3,5 s depuis le grand galop', () => {
    expect(run(8, 0, 3.5).at(-1)).toBe(0);
  });

  it('donne la même course à 30 et à 120 images par seconde', () => {
    expect(run(0, 5, 1.2, { fps: 30 }).at(-1)).toBeCloseTo(run(0, 5, 1.2, { fps: 120 }).at(-1), 0);
  });

  it('un cheval à l\'écoute répond plus vite', () => {
    expect(run(1.6, 5, 0.8, { aids: 1.6 }).at(-1)).toBeGreaterThan(run(1.6, 5, 0.8).at(-1));
  });
});

describe('virages', () => {
  it('serrés au pas, larges au grand galop', () => {
    expect(turnLimit(1.6)).toBeCloseTo(TURN.slow);
    expect(turnLimit(8)).toBeCloseTo(TURN.fast);
    expect(turnLimit(4.5, 0.55)).toBeCloseTo(turnLimit(4.5 / 0.55)); // (un petit poney lancé : pareil)
  });

  it('rejoint le cap sans osciller', () => {
    let heading = 0;
    let turn = 0;
    let max = 0;
    for (let i = 0; i < 240; i++) {
      turn = rideTurn(turn, 1 - heading, 5, 1, 1 / 60);
      heading += turn / 60;
      max = Math.max(max, heading);
    }
    expect(heading).toBeCloseTo(1, 2);
    expect(max).toBeLessThan(1.06);
  });
});

describe('caméra', () => {
  it('le champ ne s\'ouvre qu\'au galop', () => {
    expect(galloping(3)).toBe(0);
    expect(galloping(8)).toBe(1);
    expect(galloping(5)).toBeGreaterThan(0);
    expect(galloping(5)).toBeLessThan(0.5);
  });

  it('respire avec la foulée, plus au galop qu\'au pas, pas à l\'arrêt', () => {
    const amp = (g) => Math.max(...Array.from({ length: 50 }, (_, i) => cameraBreath(g, i / 50)));
    expect(cameraBreath('halt', 0.3)).toBe(0);
    expect(amp('gallop')).toBeGreaterThan(amp('canter'));
    expect(amp('canter')).toBeGreaterThan(amp('walk'));
    expect(amp('gallop')).toBeLessThan(0.08);
  });

  it('penche peu, et seulement vite', () => {
    expect(cameraLean(3, 1.6)).toBe(0);
    expect(cameraLean(3, 8)).toBeCloseTo(LENS.lean);
    expect(cameraLean(-3, 8)).toBeCloseTo(-LENS.lean);
  });

  it('à la réception, s\'enfonce puis revient à zéro', () => {
    let s = { x: 0, v: -2 };
    let low = 0;
    for (let i = 0; i < 120; i++) {
      s = landingSpring(s, 1 / 60);
      low = Math.min(low, s.x);
    }
    expect(low).toBeLessThan(-0.05);
    expect(low).toBeGreaterThanOrEqual(-SPRING.max);
    expect(Math.abs(s.x)).toBeLessThan(0.002);
  });
});

describe('battues', () => {
  const beats = (gait) => {
    let n = 0;
    const legs = [];
    for (let i = 0; i < 100; i++) {
      const f = hoofFalls(gait, 4 + i / 100, 4 + (i + 1) / 100);
      if (f.length) n++;
      legs.push(...f);
    }
    return { n, legs: legs.sort() };
  };

  it('quatre temps au pas, deux au trot, trois au galop, chaque sabot une fois par foulée', () => {
    expect(beats('walk')).toEqual({ n: 4, legs: [0, 1, 2, 3] });
    expect(beats('trot')).toEqual({ n: 2, legs: [0, 1, 2, 3] });
    expect(beats('canter')).toEqual({ n: 3, legs: [0, 1, 2, 3] });
  });

  it('rien à l\'arrêt ni sans avancer', () => {
    expect(hoofFalls('halt', 0, 1)).toEqual([]);
    expect(hoofFalls('trot', 2, 2)).toEqual([]);
  });

  it('de la poussière au galop sur le sable, presque pas sur l\'herbe, pas sous la pluie', () => {
    expect(dustPuffs('gallop', 'sand')).toBe(3);
    expect(dustPuffs('gallop', 'grass')).toBe(1);
    expect(dustPuffs('walk', 'sand')).toBe(0);
    expect(dustPuffs('gallop', 'sand', true)).toBe(0);
    expect(dustPuffs('gallop', 'snow', true)).toBe(3);
  });
});
