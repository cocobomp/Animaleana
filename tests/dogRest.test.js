// Repos des chiens réalistes (animateRealDog) : chacun à son rythme, tiré de tout son identifiant.
import { describe, expect, it } from 'vitest';

import { animateRealDog } from '../src/game/models/dogReal.js';

const TIME_STEP = 0.5;
const MINUTES = 5;

describe('repos des chiens', () => {
  it('des chiens arrivés le même jour ne se couchent pas tous en même temps', () => {
    const dogs = Array.from({ length: 12 }, (_, i) => ({
      model: { anim: { skipDt: 0, skipN: 0, update() {} } }, data: { id: `mxzyon40${i}` }, state: 'idle', speed: 0, scale: 1, time: 0,
    }));
    const lying = [];
    for (let t = 0; t < MINUTES * 60; t += TIME_STEP) {
      for (const dog of dogs) {
        dog.time = t;
        animateRealDog(dog, TIME_STEP, false);
      }
      lying.push(dogs.filter((dog) => dog.dogSt.posture === 'lie').length);
    }
    expect(Math.max(...lying)).toBeGreaterThan(0);
    expect(Math.max(...lying)).toBeLessThan(dogs.length);
    expect(new Set(dogs.map((dog) => dog.restSeed)).size).toBeGreaterThan(8);
  });
});
