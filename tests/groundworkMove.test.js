// Le cheval qui tourne autour de toi (src/sim/groundworkMove.js, groundworkCircle.js) : cercle tenu, transitions douces,
// demi-tour vers toi, « viens », recul, hanches, join-up ; jamais dans une barrière, jamais sur toi.
import { describe, expect, it } from 'vitest';

import { CIRCLE, openings, planCircle, wantedRadius, wrapAngle } from '../src/sim/groundworkCircle.js';
import { CHANGE, GAITS, PACE, gaitOf, pace, stopLength } from '../src/sim/groundworkGait.js';
import { MOVE, canOrder, newMove, order, stepMove } from '../src/sim/groundworkMove.js';

const DT = 1 / 60;
const NOSE = 1.4;
const YOU = { x: 0, z: 0 };
const SIZE = { halfWidth: 0.36, halfLength: 0.75 };

const envOf = (over = {}) => ({
  at: YOU, circle: { x: 0, z: 0, r: 4.6, ok: true }, scale: 1, stride: 1, nose: NOSE, clear: 1, size: SIZE,
  leader: { x: 0, z: 0, heading: 0, speed: 0 }, ...over,
});
const beside = () => newMove({ x: -1, z: -0.3, heading: 0 });
/** Joue t secondes ; each(m) à chaque image ; renvoie les événements. */
function play(m, t, env = envOf(), each = null) {
  const seen = [];
  for (let i = 0; i < t / DT; i++) {
    seen.push(...stepMove(m, env, DT).map((e) => e.type));
    each?.(m);
  }
  return seen;
}
const far = (m) => Math.hypot(m.x, m.z);

describe('les allures', () => {
  it('il connaît le chemin qu\'il lui faut pour s\'arrêter', () => {
    for (const from of ['walk', 'trot', 'canter']) {
      for (const stride of [0.6, 1.03]) {
        const m = { speed: PACE[from] * stride };
        const want = stopLength(m.speed, stride);
        let d = 0;
        for (let i = 0; i < 600 && m.speed > 0; i++) {
          pace(m, 0, stride, 1 / 60);
          d += m.speed / 60;
        }
        expect(m.speed).toBe(0);
        expect(Math.abs(d - want)).toBeLessThan(0.06);
      }
    }
  });
});

describe('le cercle', () => {
  it('il part de ta droite, rejoint le cercle au pas et le tient à moins de 15 cm', () => {
    const m = beside();
    order(m, 'faster');
    play(m, 9);
    expect(gaitOf(m.speed)).toBe('walk');
    let worst = 0;
    play(m, 25, envOf(), () => { worst = Math.max(worst, Math.abs(far(m) - 4.6)); });
    expect(worst).toBeLessThan(0.15);
    expect(m.dir).toBe(1);
  });

  it('au trot et au galop aussi, et les transitions sont progressives', () => {
    const m = beside();
    order(m, 'faster');
    play(m, 9);
    for (const g of ['trot', 'canter']) {
      let last = m.speed;
      let jerk = 0;
      order(m, 'faster');
      play(m, 5, envOf(), () => {
        jerk = Math.max(jerk, Math.abs(m.speed - last) / DT);
        last = m.speed;
      });
      expect(gaitOf(m.speed)).toBe(g);
      expect(m.speed).toBeCloseTo(PACE[g], 1);
      expect(jerk).toBeLessThanOrEqual(CHANGE.up + 1e-6);
      expect(Math.abs(far(m) - 4.6)).toBeLessThan(0.2);
    }
  });

  it('il s\'arrête une fois, et ne tourne plus', () => {
    const m = beside();
    order(m, 'faster');
    play(m, 9);
    order(m, 'slower');
    const seen = play(m, 5);
    expect(seen.filter((x) => x === 'halted')).toHaveLength(1);
    const h = m.heading;
    play(m, 2);
    expect(m.speed).toBe(0);
    expect(m.heading).toBeCloseTo(h, 3);
  });

  it('le rayon suit l\'allure, la longe et la taille', () => {
    expect(wantedRadius('canter')).toBeGreaterThan(wantedRadius('walk'));
    expect(wantedRadius('trot', { long: true })).toBeGreaterThan(wantedRadius('trot'));
    expect(wantedRadius('walk', { scale: 0.5 })).toBeLessThan(wantedRadius('walk'));
    for (const g of GAITS) for (const long of [true, false]) for (const scale of [0.5, 1]) {
      const r = wantedRadius(g, { long, scale });
      expect(r).toBeGreaterThanOrEqual(CIRCLE.min);
      expect(r).toBeLessThanOrEqual(7);
    }
  });
});

describe('les ordres', () => {
  const circling = (gait = 'walk') => {
    const m = beside();
    order(m, 'faster');
    play(m, 9);
    while (m.gait !== gait) order(m, 'faster');
    play(m, 5);
    return m;
  };

  it('« change de main » : il tourne vers toi, puis repart de l\'autre côté à la même allure', () => {
    for (const gait of ['walk', 'trot', 'canter']) {
      const m = circling(gait);
      let turned = 0;
      let last = m.heading;
      let near = 99;
      expect(order(m, 'change')).toBe(true);
      const seen = play(m, 12, envOf(), () => {
        turned += wrapAngle(m.heading - last);
        last = m.heading;
        near = Math.min(near, far(m));
      });
      expect(seen).toEqual(expect.arrayContaining(['facing', 'turned', 'changed']));
      expect(m.dir).toBe(-1);
      expect(near).toBeGreaterThan(1.5);
      expect(near).toBeLessThan(4);
      play(m, 6);
      expect(gaitOf(m.speed)).toBe(gait);
      expect(Math.abs(far(m) - 4.6)).toBeLessThan(0.2);
    }
  });

  it('« viens » : il s\'arrête devant toi, face à toi, sans te toucher', () => {
    const m = circling('trot');
    order(m, 'come');
    let slowest = 9;
    const seen = play(m, 14, envOf(), () => { slowest = Math.min(slowest, m.speed); });
    expect(seen).toContain('came');
    expect(m.speed).toBe(0);
    expect(slowest).toBe(0); // (jamais un pas en arrière pour te laisser la place)
    expect(Math.abs(far(m) - NOSE - MOVE.stopGap)).toBeLessThan(0.08);
    expect(Math.abs(wrapAngle(Math.atan2(-m.x, -m.z) - m.heading))).toBeLessThan(0.3);
  });

  it('de face, il repart sur le cercle sans te marcher dessus', () => {
    const m = circling();
    order(m, 'come');
    play(m, 14);
    order(m, 'faster');
    let near = 99;
    play(m, 12, envOf(), () => {
      const s = Math.sin(m.heading);
      const c = Math.cos(m.heading);
      const t = Math.max(-0.72, Math.min(0.72, -m.x * s - m.z * c));
      near = Math.min(near, Math.hypot(m.x + s * t, m.z + c * t));
    });
    expect(near).toBeGreaterThan(0.6);
    expect(Math.abs(far(m) - 4.6)).toBeLessThan(0.2);
  });

  it('il recule droit de trois pas, puis attend', () => {
    const m = circling();
    order(m, 'come');
    play(m, 14);
    const d0 = far(m);
    const h0 = m.heading;
    expect(order(m, 'back')).toBe(true);
    expect(play(m, 6)).toContain('backed');
    expect(far(m) - d0).toBeGreaterThan(1.2);
    expect(m.heading).toBeCloseTo(h0, 2);
  });

  it('il cède les hanches des deux côtés, les antérieurs presque sur place', () => {
    const m = circling();
    order(m, 'come');
    play(m, 14);
    const fore = () => [m.x + Math.sin(m.heading) * MOVE.fore, m.z + Math.cos(m.heading) * MOVE.fore];
    const [x0, z0] = fore();
    const h0 = m.heading;
    order(m, 'hips');
    expect(play(m, 3.6)).toContain('yielded');
    const [x1, z1] = fore();
    expect(Math.hypot(x1 - x0, z1 - z0)).toBeLessThan(0.12);
    expect(Math.abs(m.heading - h0)).toBeGreaterThan(1.1);
    order(m, 'hips');
    play(m, 3.6);
    expect(Math.abs(m.heading - h0)).toBeLessThan(0.1);
  });

  it('en plein demi-tour, il n\'écoute rien d\'autre', () => {
    const m = circling();
    order(m, 'change');
    for (const cmd of ['faster', 'slower', 'come', 'change', 'hips']) expect(canOrder(m, cmd)).toBe(false);
  });

  it('le join-up : il te suit, s\'arrête avec toi et se remet dans ton sens', () => {
    const m = circling();
    order(m, 'come');
    play(m, 14);
    expect(order(m, 'join')).toBe(true);
    const you = { x: 0, z: 0, heading: 0.7, speed: 1.3 };
    const walk = (t, speed) => {
      const seen = [];
      for (let i = 0; i < t / DT; i++) {
        you.speed = speed;
        you.x += Math.sin(you.heading) * speed * DT;
        you.z += Math.cos(you.heading) * speed * DT;
        seen.push(...stepMove(m, envOf({ at: you, leader: you }), DT).map((e) => e.type));
      }
      return seen;
    };
    walk(12, 1.3);
    expect(Math.hypot(m.x - you.x, m.z - you.z)).toBeLessThan(1.8);
    expect(walk(5, 0)).toContain('stoppedWith');
    expect(Math.abs(wrapAngle(m.heading - you.heading))).toBeLessThan(0.15);
    expect(m.follow.dist).toBeGreaterThan(10);
  });
});

describe('la place pour tourner', () => {
  const field = () => true;
  const fence = (at) => (x) => x < at; // (une longue barrière : x doit rester plus petit)

  it('au milieu du pré, le cercle entier', () => {
    expect(planCircle(YOU, 5, field)).toMatchObject({ x: 0, z: 0, r: 5, ok: true });
  });

  it('près d\'une barrière, plus petit, puis décalé : il ne la touche jamais', () => {
    for (const at of [4.4, 3.5, 2.6, 1.8]) {
      const p = planCircle(YOU, 5, fence(at));
      expect(p.ok).toBe(true);
      expect(p.x + p.r).toBeLessThanOrEqual(at + 0.05);
      expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(CIRCLE.shift + 1e-6);
      expect(p.r).toBeGreaterThanOrEqual(CIRCLE.min - 0.2);
    }
  });

  it('dans un coin trop étroit, il dit non', () => {
    const p = planCircle(YOU, 5, (x, z) => Math.abs(x) < 2 && Math.abs(z) < 2);
    expect(p.ok).toBe(false);
  });

  it('les ouvertures s\'arrêtent devant l\'obstacle', () => {
    const open = openings(0, 0, 5, fence(2));
    expect(Math.min(...open)).toBeGreaterThan(1.6);
    expect(Math.min(...open)).toBeLessThanOrEqual(2);
    expect(Math.max(...open)).toBe(5);
  });
});
