// Le coin choisi pour contourner un enclos (src/game/navMemory.js) : gardé jusqu'à l'avoir atteint, jamais pour toujours.
import { describe, it, expect } from 'vitest';
import { REACHED, keepCorner, keptCorner } from '../src/game/navMemory.js';

const GOAL = { x: 0, z: 30 };
const CORNER = { x: 10, z: 10 };

/** Quelqu'un en (0, 0) qui a choisi CORNER pour aller à GOAL. */
function walker() {
  const pos = { x: 0, z: 0 };
  keepCorner(pos, GOAL, CORNER);
  return pos;
}

describe('le coin choisi', () => {
  it('est gardé tant qu\'on s\'en approche, puis oublié une fois atteint', () => {
    const pos = walker();
    for (const k of [0.2, 0.5, 0.9]) {
      Object.assign(pos, { x: 10 * k, z: 10 * k });
      expect(keptCorner(pos, GOAL)).toMatchObject(CORNER);
    }
    Object.assign(pos, { x: 10, z: 10 - REACHED * 0.9 });
    expect(keptCorner(pos, GOAL)).toBeNull();
    Object.assign(pos, { x: 5, z: 5 });
    expect(keptCorner(pos, GOAL)).toBeNull(); // (vraiment oublié)
  });

  it('est oublié si le but change, ou si l\'on est emmené ailleurs', () => {
    expect(keptCorner(walker(), { x: 0, z: 33 })).toBeNull();
    const pos = walker();
    Object.assign(pos, { x: -8, z: -8 });
    expect(keptCorner(pos, GOAL)).toBeNull();
  });

  it('est oublié si l\'on reste bloqué devant quelque chose', () => {
    const pos = walker();
    let calls = 0;
    while (keptCorner(pos, GOAL) && calls < 1000) calls += 1;
    expect(calls).toBeGreaterThan(100); // (plus de 2 s : ralentir n'est pas être bloqué)
    expect(calls).toBeLessThan(400);
  });

  it('ne concerne que celui qui l\'a choisi', () => {
    walker();
    expect(keptCorner({ x: 0, z: 0 }, GOAL)).toBeNull();
  });
});
