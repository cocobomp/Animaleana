// 🌲 Le tour des obstacles d'une balade (src/game/trail/wayRound.js).
import { describe, it, expect } from 'vitest';
import { wayRound } from '../src/game/trail/wayRound.js';

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const long = (line) => line.slice(1).reduce((sum, p, i) => sum + gap(line[i], p), 0);
/** Libre partout sauf dans boxes [{ x, z, hw, hd }]. */
const around = (...boxes) => (x, z, m) => !boxes.some((c) => Math.abs(x - c.x) < c.hw + m && Math.abs(z - c.z) < c.hd + m);
/** Tous les points de la ligne, tous les vingt centimètres. */
const walked = (line) => line.slice(1).flatMap((b, i) => {
  const a = line[i];
  const n = Math.ceil(gap(a, b) / 0.2);
  return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }));
});

describe('le tour des obstacles', () => {
  const [a, b] = [{ x: 0, z: 0 }, { x: 0, z: 40 }];

  it('va tout droit quand la voie est libre', () => {
    expect(wayRound(a, b, () => true)).toEqual([a, b]);
  });

  it('contourne une maison par le côté le plus court', () => {
    const isFree = around({ x: 3, z: 20, hw: 6, hd: 4 });
    const line = wayRound(a, b, isFree);
    expect(line[0]).toBe(a);
    expect(line[line.length - 1]).toBe(b);
    expect(walked(line).every((p) => isFree(p.x, p.z, 0.7))).toBe(true);
    expect(Math.max(...line.map((p) => p.x))).toBeLessThan(1); // (par la gauche)
    expect(long(line)).toBeLessThan(46);
    expect(line.length).toBeLessThan(8); // (quelques coins, pas un escalier)
  });

  it('passe par le portail d\'une clôture', () => {
    const isFree = around({ x: -11, z: 20, hw: 9, hd: 0.1 }, { x: 11, z: 20, hw: 5, hd: 0.1 });
    const line = wayRound({ x: -8, z: 0 }, { x: -8, z: 40 }, isFree);
    const crossing = walked(line).find((p) => p.z >= 20);
    expect(crossing.x).toBeGreaterThan(-2);
    expect(crossing.x).toBeLessThan(6);
  });

  it('part d\'une porte serrée contre un mur, et arrive même enfermé', () => {
    const isFree = around({ x: 0, z: -1, hw: 8, hd: 0.4 });
    const line = wayRound(a, b, isFree);
    expect(long(line)).toBeLessThan(44);
    expect(wayRound(a, b, () => false).length).toBeGreaterThan(1);
  });

  it('deux étapes au même endroit', () => {
    expect(wayRound(a, { x: 0.4, z: 0 }, () => true)).toHaveLength(2);
  });
});
