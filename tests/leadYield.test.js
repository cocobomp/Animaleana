// Le cheval mené en main cède la place à celui qui le mène (src/sim/leadYield.js) : jamais traversé, jamais d'à-coup.
import { describe, expect, it } from 'vitest';

import { bodyGap } from '../src/sim/herdSpace.js';
import { yieldTo } from '../src/sim/leadYield.js';

const SIZE = { halfWidth: 0.36, halfLength: 0.75 };
const HANDLER_R = 0.28;
const gapTo = (horse, leader) => bodyGap({ ...horse, half: SIZE.halfLength * 0.9, r: SIZE.halfWidth }, { ...leader, half: 0, r: HANDLER_R }).gap;

/** L'enfant marche tout droit de from vers le cap heading ; renvoie le pire écart et le plus grand saut du cheval. */
function walkThrough(from, heading, { speed = 3.1, seconds = 2 } = {}) {
  const horse = { x: 0, z: 0, heading: 0 };
  const leader = { ...from, heading };
  let worst = Infinity;
  let jump = 0;
  for (let i = 0; i < seconds * 60; i++) {
    leader.x += (Math.sin(heading) * speed) / 60;
    leader.z += (Math.cos(heading) * speed) / 60;
    const before = { ...horse };
    yieldTo(horse, SIZE, leader);
    worst = Math.min(worst, gapTo(horse, leader));
    jump = Math.max(jump, Math.hypot(horse.x - before.x, horse.z - before.z));
  }
  return { horse, worst, jump };
}

describe('🐴 le cheval mené cède la place', () => {
  it('à sa place habituelle, personne ne le pousse', () => {
    const horse = { x: 0, z: 0, heading: 0 };
    expect(yieldTo(horse, SIZE, { x: 0.91, z: 0.34, heading: 0 })).toBe(false);
    expect(horse).toEqual({ x: 0, z: 0, heading: 0 });
  });

  it('poussé à l\'épaule, il s\'écarte et tourne loin de l\'enfant', () => {
    const { horse, worst, jump } = walkThrough({ x: 0.91, z: 0.34 }, -Math.PI / 2, { seconds: 0.5 });
    expect(worst).toBeGreaterThan(-0.03);
    expect(jump).toBeLessThan(0.08); // (le pas de l'enfant pendant une image : 5 cm)
    expect(horse.x).toBeLessThan(-0.1);
    expect(Math.sin(horse.heading)).toBeLessThan(-0.2); // (l'avant-main part du côté opposé)
  });

  it.each([
    ['devant la tête', { x: 0.91, z: 1.2 }, -Math.PI / 2],
    ['par la croupe', { x: 0.91, z: -0.5 }, -Math.PI / 2],
    ['en biais', { x: 0.91, z: 0.34 }, -2.4],
    ['de face', { x: 0.1, z: 2.5 }, Math.PI],
  ])('%s : il n\'est jamais traversé', (_, from, heading) => {
    const { worst, jump } = walkThrough(from, heading);
    expect(worst).toBeGreaterThan(-0.05);
    expect(jump).toBeLessThan(0.12);
  });

  it('à cheval, le cheval mené s\'écarte aussi de celui qu\'on monte', () => {
    const horse = { x: 0.4, z: 0, heading: 0 };
    expect(yieldTo(horse, SIZE, { x: 0, z: 0, heading: 0 }, SIZE)).toBe(true);
    expect(horse.x).toBeGreaterThan(0.6);
  });
});
