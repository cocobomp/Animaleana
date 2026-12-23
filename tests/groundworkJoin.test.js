// Le join-up (src/sim/groundworkJoin.js) : il marche à ton épaule sans rien, s'arrête avec toi même si tu ne t'arrêtes qu'un
// instant, recule s'il est trop loin devant, et tourne avec toi sans te bousculer.
import { describe, expect, it } from 'vitest';

import { wrapAngle } from '../src/sim/groundworkCircle.js';
import { followSpot } from '../src/sim/groundworkFollow.js';
import { PACE, stopLength } from '../src/sim/groundworkGait.js';
import { JOIN } from '../src/sim/groundworkJoin.js';
import { newMove, order, stepMove } from '../src/sim/groundworkMove.js';

const DT = 1 / 60;
const SIZE = { halfWidth: 0.36, halfLength: 0.75 };
const NOSE = 1.5; // (m) de son milieu à ses naseaux
const free = () => true;

/** Toi et lui ; go(t, speed, heading) : tu marches (ou pas) t secondes. */
function pair({ x = -0.9, z = -0.35, heading = 0 } = {}) {
  const you = { x: 0, z: 0, heading: 0, speed: 0 };
  const m = newMove({ x, z, heading });
  order(m, 'join');
  const go = (t, speed, to = you.heading, each = null) => {
    const seen = [];
    for (let i = 0; i < t / DT; i++) {
      Object.assign(you, { speed, heading: to });
      you.x += Math.sin(to) * speed * DT;
      you.z += Math.cos(to) * speed * DT;
      const lag = speed < JOIN.stop ? 0 : stopLength(m.speed);
      const env = { at: you, circle: { x: 0, z: 0, r: 4 }, scale: 1, stride: 1, nose: NOSE, leader: you, spot: followSpot(you, [], { size: SIZE, free, lag }) };
      seen.push(...stepMove(m, env, DT).map((e) => e.type));
      each?.();
    }
    return seen;
  };
  /** Lui, vu de toi : devant (+) ou derrière, à droite (+) ou à gauche. */
  const seen = () => {
    const [dx, dz] = [m.x - you.x, m.z - you.z];
    const [s, c] = [Math.sin(you.heading), Math.cos(you.heading)];
    return { ahead: dx * s + dz * c, right: -dx * c + dz * s, far: Math.hypot(dx, dz) };
  };
  return { you, m, go, seen };
}

describe('le join-up', () => {
  it('en marchant, il reste à ta droite, les naseaux à ton épaule : jamais devant toi', () => {
    const p = pair();
    p.go(4, 1.3);
    p.go(10, 1.3, 0, () => {
      const { ahead, right } = p.seen();
      expect(ahead).toBeLessThan(0);
      expect(ahead).toBeGreaterThan(-2.2);
      expect(right).toBeGreaterThan(0.6);
    });
  });

  it('tu t\'arrêtes : il s\'arrête aussitôt, à ta hauteur, sans dépasser', () => {
    const p = pair();
    p.go(6, 1.3);
    expect(p.go(1, 0)).toContain('stoppedWith');
    p.go(1.5, 0);
    expect(Math.abs(p.m.speed)).toBeLessThan(0.03);
    expect(p.seen().ahead).toBeLessThan(0.15);
    expect(p.seen().ahead).toBeGreaterThan(-1);
    expect(p.m.follow.stops).toBe(1);
  });

  it('des arrêts tout courts comptent aussi', () => {
    const p = pair();
    for (let i = 0; i < 4; i++) {
      p.go(2.6, 1.3, i * 0.7);
      p.go(1.2, 0);
    }
    expect(p.m.follow.stops).toBeGreaterThanOrEqual(3);
  });

  it('trop loin devant toi : il recule d\'un ou deux pas', () => {
    const p = pair({ x: -0.9, z: 0.8 });
    let back = 0;
    p.go(4, 0, 0, () => { back = Math.min(back, p.m.speed); });
    expect(back).toBeLessThan(-0.2);
    expect(back).toBeGreaterThanOrEqual(-JOIN.back - 1e-6);
    expect(p.seen().ahead).toBeLessThan(0.1);
    expect(Math.abs(wrapAngle(p.m.heading))).toBeLessThan(0.1);
  });

  it('tu fais demi-tour, puis tu repars : il passe à côté de toi, pas à travers, et te rattrape', () => {
    const p = pair();
    p.go(5, 1.3);
    p.go(2, 0);
    let near = 99;
    const watch = () => {
      const [s, c] = [Math.sin(p.m.heading), Math.cos(p.m.heading)];
      const t = Math.max(-0.72, Math.min(0.72, (p.you.x - p.m.x) * s + (p.you.z - p.m.z) * c));
      near = Math.min(near, Math.hypot(p.m.x + s * t - p.you.x, p.m.z + c * t - p.you.z));
    };
    p.go(9, 0, Math.PI, watch);
    p.go(7, 1.3, Math.PI, watch);
    expect(near).toBeGreaterThan(0.45);
    expect(p.seen().far).toBeLessThan(2.4);
    expect(p.m.speed).toBeGreaterThan(PACE.walk * 0.7);
  });

  it.each([['à gauche', 1.57], ['à droite', -1.57], ['de l\'autre côté', 2.8]])('tu te tournes d\'un coup %s, encore et encore : sa tête ne te balaie jamais', (_, turn) => {
    const p = pair();
    let near = 99;
    let spun = 0;
    let last = p.m.heading;
    const watch = () => {
      near = Math.min(near, Math.hypot(p.m.x + Math.sin(p.m.heading) * NOSE - p.you.x, p.m.z + Math.cos(p.m.heading) * NOSE - p.you.z));
      spun += Math.abs(wrapAngle(p.m.heading - last));
      last = p.m.heading;
    };
    p.go(4, 1.3);
    for (let k = 1; k <= 6; k++) {
      p.go(3, 0, k * turn, watch);
      p.go(3, 1.3, k * turn, watch);
    }
    p.go(5, 1.3, 6 * turn, watch);
    expect(Math.abs(wrapAngle(p.m.heading - p.you.heading))).toBeLessThan(0.2);
    expect(p.seen().right).toBeGreaterThan(0.6);
    expect(near).toBeGreaterThan(0.4);
    expect(spun).toBeLessThan(6 * 2 * Math.PI);
    expect(p.m.follow.stops).toBeGreaterThanOrEqual(5);
  });

  it('il n\'arrive pas à sa place : il n\'essaie pas sans fin', () => {
    const p = pair({ x: -3 });
    const wall = () => { p.m.x = Math.min(p.m.x, -2.5); };
    p.go(JOIN.pause + JOIN.fixMax + 2, 0, 0, wall);
    expect(p.m.speed).toBe(0);
    p.go(3, 0, 0, wall);
    expect(p.m.speed).toBe(0);
  });
});
