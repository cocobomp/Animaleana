// 🌲 Le chemin d'une balade (src/game/trail/routeLine.js) : d'une étape à l'autre, sans traverser ni arbre ni clôture.
import { describe, it, expect } from 'vitest';
import { nearestOn, routeLine } from '../src/game/trail/routeLine.js';

const open = () => true;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const STOPS = [{ x: 0, z: 0 }, { x: 0, z: 40 }, { x: 35, z: 55 }];

describe('le chemin d\'une balade', () => {
  it('passe exactement par chaque étape, dans l\'ordre', () => {
    const { points, stops } = routeLine(STOPS, open);
    expect(stops).toHaveLength(3);
    STOPS.forEach((stop, i) => {
      const at = points.find((p) => p.s === stops[i]);
      expect(gap(at, stop)).toBeLessThan(1e-9);
    });
    expect([...stops].sort((a, b) => a - b)).toEqual(stops);
  });

  it('avance d\'environ un mètre à la fois, sans coude brusque', () => {
    const { points } = routeLine(STOPS, open);
    points.slice(1).forEach((p, i) => expect(gap(points[i], p)).toBeLessThan(1.7));
    points.slice(2).forEach((p, i) => expect(Math.cos(p.dir - points[i].dir)).toBeGreaterThan(0.3));
  });

  it('serpente un peu, mais reste près de la ligne', () => {
    const { points } = routeLine(STOPS.slice(0, 2), open);
    const aside = Math.max(...points.map((p) => Math.abs(p.x)));
    expect(aside).toBeGreaterThan(0.2);
    expect(aside).toBeLessThan(1.5);
  });

  it('contourne un arbre', () => {
    const tree = { x: 0.3, z: 20 };
    const { points } = routeLine(STOPS.slice(0, 2), (x, z, margin) => gap({ x, z }, tree) > 0.4 + margin);
    expect(Math.min(...points.map((p) => gap(p, tree)))).toBeGreaterThan(1);
  });

  it('fait le tour d\'un mur, sans le toucher', () => {
    const isFree = (x, z, margin) => !(Math.abs(x - 1) < 6 + margin && Math.abs(z - 20) < 3 + margin);
    const { points } = routeLine(STOPS.slice(0, 2), isFree);
    expect(points.every((p) => isFree(p.x, p.z, 0.8))).toBe(true);
    expect(points[points.length - 1].s).toBeLessThan(55); // (par le côté le plus court)
  });

  it.each([
    ['libre', [], 0.5],
    ['où un rocher dépasse', [{ x: -1, z: -0.4, r: 0.77 }], 0.25],
  ])('prend l\'ouverture d\'un mur, %s, sans rien toucher, d\'où qu\'il vienne', (_, rocks, least) => {
    const [half, thick] = [2.2, 0.35]; // (m)
    const wall = ({ x, z }) => Math.hypot(Math.max(0, half - Math.abs(x)), z) - thick;
    const away = (p) => Math.min(wall(p), ...rocks.map((rock) => gap(p, rock) - rock.r));
    const isFree = (x, z, margin) => away({ x, z }) >= margin;
    for (let turn = -0.8; turn <= 0.81; turn += 0.2) {
      for (let before = 5; before < 28; before += 1.7) { // (plus ou moins loin du départ, il ne serpente pas pareil)
        const [from, to] = [-20, 22].map((far) => ({ x: Math.sin(turn) * far, z: Math.cos(turn) * far }));
        const { points } = routeLine([{ x: from.x - before, z: from.z }, from, to], isFree);
        expect(Math.min(...points.map(away))).toBeGreaterThan(least);
      }
    }
  });

  it('dit où l\'on en est', () => {
    const { points } = routeLine(STOPS, open);
    const { i, away } = nearestOn(points, points[12].x + 3, points[12].z);
    expect(Math.abs(i - 12)).toBeLessThan(3);
    expect(away).toBeGreaterThan(2);
  });
});
