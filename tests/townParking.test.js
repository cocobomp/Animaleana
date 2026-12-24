// 🏘️ Le parking de la ville : sa route suit le terrain jusqu'au bout du pré, sa haie est serrée et reste sur son muret.
import { describe, expect, it } from 'vitest';

import { hollySpots } from '../src/game/town/townHedge.js';
import { onPaving, ROAD_IN } from '../src/game/town/townPlaces.js';
import { roadBand } from '../src/game/town/townRoadIn.js';

const EDGE_OF_LAND = 200; // (m) : le terrain s'arrête à 210
const LAST_TREE = 190; // (m) : les arbres du pré ne vont pas plus loin (townWorld.js)
const hills = { heightAt: (x, z) => 2 * Math.sin(x * 0.045) * Math.cos(z * 0.05) + z * 0.06 };
const half = (ROAD_IN.x1 - ROAD_IN.x0) / 2;

/** Les points de la route, du parking au bout du pré : [gauche, …, droite] à chaque pas. */
function rows(across) {
  const { position } = roadBand(hills, [-half, half], { lift: 0.004, far: 0.05, across }).attributes;
  const points = Array.from({ length: position.count }, (_, i) => ({ x: position.getX(i), y: position.getY(i), z: position.getZ(i) }));
  return Array.from({ length: points.length / (across + 1) }, (_, r) => points.slice(r * (across + 1), (r + 1) * (across + 1)));
}

describe('la route du parking', () => {
  it('reste posée sur le terrain, sans jamais passer dessous', () => {
    for (const p of rows(4).flat()) {
      const over = p.y - hills.heightAt(p.x, p.z);
      expect(over).toBeGreaterThan(0.003);
      expect(over).toBeLessThan(0.08);
    }
  });

  it("part du parking et ne s'arrête qu'au bout du terrain, toujours aussi large", () => {
    const all = rows(1);
    for (const p of all[0]) expect(p.z).toBeCloseTo(ROAD_IN.z0);
    for (const p of all.at(-1)) expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeGreaterThan(EDGE_OF_LAND);
    for (const [a, c] of all) expect(Math.hypot(a.x - c.x, a.z - c.z)).toBeCloseTo(half * 2, 2);
  });

  it('aucun arbre ne pousse dessus, même dans le virage', () => {
    const among = rows(1).flat().filter((p) => Math.hypot(p.x, p.z) < LAST_TREE);
    expect(among.length).toBeGreaterThan(150);
    for (const p of among) expect(onPaving(p.x, p.z, 1), `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(true);
  });
});

describe('la haie du parking', () => {
  it('ses houx se touchent, sur toute la longueur du muret', () => {
    const [from, to] = [[2, 5], [2, 15]];
    const spots = hollySpots([[from, to]], 0.3);
    expect(spots[0].z - from[1]).toBeLessThan(0.3);
    expect(to[1] - spots.at(-1).z).toBeLessThan(0.3);
    spots.slice(1).forEach((s, i) => expect(s.z - spots[i].z).toBeLessThan(0.32));
    for (const s of spots) expect(s.x).toBe(2);
  });
});
