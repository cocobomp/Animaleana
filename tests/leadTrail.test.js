// 🐴 Mener un cheval par un portail (src/sim/leadTrail.js, src/game/leadStep.js) : il passe par où l'on est passé, sans rester
// collé à la barrière ni la rejoindre d'un bond.
import { describe, expect, it } from 'vitest';

import { leadStep } from '../src/game/leadStep.js';
import { moveBody } from '../src/sim/bodyMove.js';
import { leadSlot } from '../src/sim/leading.js';
import { growTrail, nextOnTrail } from '../src/sim/leadTrail.js';

/** Rien autour. */
const OPEN = { settle: (point) => point, isBarred: () => false };

describe('le chemin de celui qui mène', () => {
  it('un point de temps en temps, les plus anciens s’oublient', () => {
    const trail = [];
    for (let x = 0; x <= 20; x += 0.05) growTrail(trail, { x, z: 0 }, OPEN);
    expect(trail.length).toBe(32);
    expect(trail.at(-1).x).toBeGreaterThan(19.5);
    expect(trail[0].x).toBeGreaterThan(5);
  });

  it('immobile, il ne note rien ; transporté ailleurs, il recommence', () => {
    const trail = growTrail([], { x: 0, z: 0 }, OPEN);
    growTrail(trail, { x: 0.1, z: 0 }, OPEN);
    expect(trail.length).toBe(1);
    growTrail(trail, { x: 0.5, z: 0 }, OPEN);
    growTrail(trail, { x: 40, z: 0 }, OPEN);
    expect(trail.map((p) => p.x)).toEqual([40]);
  });

  it('au poteau, il note aussi le coin à tourner', () => {
    const isBarred = (a, b) => a.x !== b.x && a.z !== b.z; // (pas en biais)
    const trail = growTrail([], { x: 0, z: 0 }, { ...OPEN, isBarred });
    growTrail(trail, { x: 0.4, z: 0.4 }, { ...OPEN, isBarred });
    expect(trail.map((p) => [p.x, p.z])).toEqual([[0, 0], [0, 0.4], [0.4, 0.4]]);
  });

  it('il vise le point le plus récent qu’il atteint tout droit', () => {
    const trail = [0, 1, 2, 3].map((x) => ({ x, z: 0 }));
    expect(nextOnTrail(trail, trail[0], (from, p) => p.x > 1).x).toBe(1);
    expect(nextOnTrail(trail, trail[0], () => true)).toBeNull();
    // (derrière un angle : le coin à tourner)
    const isBarred = (a, b) => a.x !== b.x && a.z !== b.z;
    expect(nextOnTrail([{ x: 3, z: 3 }], { x: 0, z: 0 }, isBarred)).toEqual({ x: 0, z: 3 });
  });
});

/** Une clôture en x = 0, ouverte de z = -1,5 à 1,5. */
const FENCE = [{ x: 0, z: -11.5, hw: 0.12, hd: 10 }, { x: 0, z: 11.5, hw: 0.12, hd: 10 }];

/** Elle suit ces points à pied, un cheval en main à sa droite. Renvoie le plus grand pas du cheval et son plus grand écart. */
function lead(points, dt) {
  const world = { colliders: FENCE, resolveCollisions: (p, r, o) => moveBody(p, r, { ...o, colliders: FENCE }) };
  const player = { position: { ...points[0] }, heading: 0, speed: 1.9 };
  const e = {
    world, position: { x: points[0].x, z: points[0].z - 1 }, heading: Math.PI / 2, radius: 1.15, scale: 1, data: {}, sp: { runSpeed: 6 },
    target: { set(x, y, z) { Object.assign(this, { x, z }); } }, leadSlot: leadSlot(0), leadSize: { halfWidth: 0.36, halfLength: 0.75 },
  };
  let longest = 0;
  let apart = 0;
  for (const goal of points.slice(1)) {
    for (let t = 0; t < 30 && Math.hypot(goal.x - player.position.x, goal.z - player.position.z) > 0.2; t += dt) {
      player.heading = Math.atan2(goal.x - player.position.x, goal.z - player.position.z);
      player.position.x += Math.sin(player.heading) * player.speed * dt;
      player.position.z += Math.cos(player.heading) * player.speed * dt;
      const from = { ...e.position };
      leadStep(e, { game: { player } }, dt);
      e.heading = Math.atan2(e.target.x - e.position.x, e.target.z - e.position.z);
      const before = { ...e.position };
      const step = Math.min(e.targetSpeed * dt, Math.hypot(e.target.x - before.x, e.target.z - before.z));
      e.position.x += Math.sin(e.heading) * step;
      e.position.z += Math.cos(e.heading) * step;
      world.resolveCollisions(e.position, e.radius * 0.6, { from: before });
      longest = Math.max(longest, Math.hypot(e.position.x - from.x, e.position.z - from.z));
      apart = Math.max(apart, Math.hypot(e.position.x - player.position.x, e.position.z - player.position.z));
    }
  }
  return { longest, apart, x: e.position.x };
}

describe('par le portail', () => {
  // (elle longe la clôture, passe tout contre le poteau, puis s'éloigne : sa place à lui est en face de la barrière)
  const along = [{ x: -0.5, z: 8 }, { x: -0.5, z: 1.1 }, { x: 1, z: 0.9 }, { x: 14, z: 1.2 }];
  it.each([[1 / 60], [0.1]])('il la suit de près, sans bond (une image toutes les %f s)', (dt) => {
    const { longest, apart, x } = lead(along, dt);
    expect(x).toBeGreaterThan(8);
    expect(apart).toBeLessThan(4.5);
    expect(longest).toBeLessThan(0.3 + 9 * dt);
  });
});
