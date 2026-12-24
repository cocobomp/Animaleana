// 🌲 Le ruisseau d'une balade (src/game/trail/) : il coule vers le bas, ne flotte pas au-dessus du terrain, évite les murs.
import { describe, it, expect } from 'vitest';
import { FLOAT, LIFT, RISE } from '../src/game/trail/brookLevel.js';
import { brookCourse } from '../src/game/trail/brookCourse.js';
import { brookPath, fords } from '../src/game/trail/brookPath.js';
import { World } from '../src/game/World.js';
import { PLACES } from '../src/sim/places.js';
import { BIOME_ROUTES, ROUTES, SPECIAL_ROUTES, STABLE_DOOR } from '../src/sim/trailGuide.js';

const open = () => true;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Les vraies étapes à ruisseau de chaque pays : { name, a, b, heightAt }, chez soi (avec sa vallée) puis en visite. */
const REAL = Object.entries(PLACES).filter(([, p]) => !p.near).flatMap(([id, place]) => {
  const routes = [...new Set([...(BIOME_ROUTES[place.biome] ?? []), SPECIAL_ROUTES[id]])].filter((r) => r && ROUTES[r].stream !== null);
  return routes.flatMap((r) => [false, true].map((hasValley) => {
    const { points, stream } = ROUTES[r];
    const heightAt = (x, z) => World.prototype.heightAt.call({ place, hasValley }, x, z);
    return { name: `${id}, ${r}${hasValley ? ', chez soi' : ''}`, a: stream ? points[stream - 1] : STABLE_DOOR, b: points[stream], heightAt };
  }));
});

describe('le ruisseau d\'une balade', () => {
  it('existe dans plusieurs pays', () => {
    expect(REAL.length).toBeGreaterThan(8);
  });

  it.each(REAL)('$name : il descend, et ne flotte pas', ({ a, b, heightAt }) => {
    const { ford, rows } = brookCourse({ heightAt, isFree: open }, a, b);
    expect(rows[rows.length - 1].s).toBeGreaterThan(18);
    rows.slice(1).forEach((row, i) => {
      const climb = (row.level - rows[i].level) / (row.s - rows[i].s);
      expect(climb).toBeLessThanOrEqual(RISE + 1e-6);
    });
    for (const row of rows) {
      const depth = row.level - heightAt(row.x, row.z);
      expect(depth).toBeGreaterThanOrEqual(LIFT - 1e-6); // (le lit est couvert)
      expect(depth).toBeLessThan(FLOAT + LIFT);
    }
    expect(Math.min(...rows.map((r) => gap(r, ford)))).toBeLessThan(0.6); // (il passe bien au gué)
  });

  it('le gué est sur l\'étape, loin de ce qu\'il y a d\'autre à voir', () => {
    const [a, b] = [{ x: 0, z: 0 }, { x: 0, z: 60 }];
    const root = { x: 0, z: 24 };
    const { ford } = brookCourse({ heightAt: () => 0, isFree: open }, a, b, [root]);
    expect(ford.x).toBeCloseTo(0);
    expect(ford.z).toBeGreaterThan(5);
    expect(ford.z).toBeLessThan(55);
    expect(gap(ford, root)).toBeGreaterThan(8);
    expect(fords(a, b).length).toBeGreaterThan(10);
  });

  it('s\'arrête avant un mur', () => {
    const isFree = (x, z, margin) => x + margin < 20;
    const [ford] = fords({ x: 0, z: 0 }, { x: 0, z: 60 });
    const points = brookPath({ heightAt: () => 0, isFree }, ford, 1);
    expect(Math.max(...points.map((p) => p.x))).toBeLessThan(20);
    expect(Math.min(...points.map((p) => p.x))).toBeLessThan(-30); // (de l'autre côté, il continue)
  });
});
