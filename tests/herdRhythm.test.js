// Le rythme au pré (herdRhythm.js) : brouter en avançant de quelques pas, rester couchée, se promener parfois.
import { describe, expect, it } from 'vitest';

import { GRAZE_PACE, grazeHere, grazeOn, isGrazeStepping, isGrazingOn } from '../src/game/herdRhythm.js';

/** Tirages choisis, puis 0,5. */
const draws = (...values) => () => values.shift() ?? 0.5;

function beast({ species = 'cow', x = 0, z = 0, home = { x: 0, z: 0, r: 10 }, water = () => false, ...more } = {}) {
  const target = { x: 0, y: 0, z: 0, set(a, b, c) { Object.assign(this, { x: a, y: b, z: c }); } };
  return {
    data: { species }, state: 'idle', timer: 0, time: 40, heading: 0, scale: 1, lie: 0, stage: 'adult',
    root: { position: { x, z } }, home, target, world: { isWater: water }, ...more,
  };
}

describe('brouter en avançant', () => {
  it('fait quelques pas dans son enclos, la tête en bas', () => {
    for (const species of ['horse', 'cow', 'sheep', 'goat']) {
      const e = beast({ species });
      expect(grazeOn(e, draws(0.2))).toBe(true);
      expect(e.state).toBe('walk');
      expect(isGrazeStepping(e)).toBe(true);
      const reach = Math.hypot(e.target.x, e.target.z);
      expect(reach).toBeGreaterThan(1);
      expect(reach).toBeLessThan(3);
    }
    expect(GRAZE_PACE).toBeLessThan(0.6); // (lentement : elle broute)
  });

  it('se retourne vers son pré quand elle arrive au bord, et ne marche pas dans l’eau', () => {
    const edge = beast({ z: 9.5 });
    expect(grazeOn(edge, draws(0.2))).toBe(true);
    expect(edge.target.z).toBeLessThan(9.5);
    const pen = beast({ x: 5.8, home: { x: 0, z: 0, hw: 6, hd: 4 }, heading: Math.PI / 2 });
    expect(grazeOn(pen, draws(0.2))).toBe(true);
    expect(pen.target.x).toBeLessThan(6);
    expect(grazeOn(beast({ water: () => true }), draws(0.2))).toBe(false);
  });

  it('laisse leur vie aux petits, aux bêtes rentrées, et à celles qui sont loin de chez elles', () => {
    expect(grazeOn(beast({ stage: 'baby' }), draws(0.2))).toBe(false);
    expect(grazeOn(beast({ species: 'dog' }), draws(0.2))).toBe(false);
    expect(grazeOn(beast({ x: 30 }), draws(0.2))).toBe(false);
    const inside = beast();
    inside.data.stalled = true;
    expect(grazeOn(inside, draws(0.2))).toBe(false);
  });

  it('se promène vraiment de temps en temps', () => {
    expect(grazeOn(beast(), draws(0.95))).toBe(false);
  });

  it('couchée, elle reste couchée', () => {
    const e = beast({ lie: 1 });
    expect(grazeOn(e, draws(0.95))).toBe(true);
    expect(e.state).toBe('idle');
    expect(e.timer).toBeGreaterThan(4);
  });

  it('appelée ailleurs, elle relève la tête tout de suite', () => {
    const e = beast();
    grazeOn(e, draws(0.2));
    e.target.set(4, 0, 4); // (une gamelle, un ordre : la cible change)
    expect(isGrazeStepping(e)).toBe(false);
  });

  it('broute sur place un moment en arrivant', () => {
    const e = beast();
    grazeHere(e, draws(0.5));
    expect(e.state).toBe('idle');
    expect(isGrazingOn(e)).toBe(true);
    e.time += e.timer + 0.1;
    expect(isGrazingOn(e)).toBe(false);
  });
});
