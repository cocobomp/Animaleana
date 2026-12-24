// 🎥 Monter ou descendre change sa place de deux mètres d'un coup : la vue y glisse (src/game/placeGlide.js).
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';

import { PlaceGlide } from '../src/game/placeGlide.js';

const FRAME = 1 / 60;
const ground = new THREE.Vector3(2, 0, 0);
const saddle = new THREE.Vector3(0, 0, 0);

/** Ce que la vue regarde (x), image après image, quand elle passe de from à to. */
function path(from, to, seconds = 1) {
  const glide = new PlaceGlide();
  glide.step(FRAME, from, false);
  return Array.from({ length: seconds / FRAME }, () => {
    glide.step(FRAME, to, true);
    return to.x + glide.gap.x;
  });
}

describe('la vue de celle qui monte à cheval', () => {
  it('part de là où elle était et arrive en selle sans à-coup', () => {
    const seen = path(ground, saddle);
    expect(seen[0]).toBeCloseTo(ground.x, 1);
    expect(seen.at(-1)).toBe(saddle.x);
    const steps = seen.slice(1).map((x, i) => Math.abs(x - seen[i]));
    expect(Math.max(...steps)).toBeLessThan(0.1);
    expect(steps[0]).toBeLessThan(0.02);
  });

  it("la suit tout de suite quand elle marche, ou quand elle est posée ailleurs", () => {
    const glide = new PlaceGlide();
    glide.step(FRAME, ground, false);
    glide.step(FRAME, saddle, false);
    expect(glide.gap.length()).toBe(0);
    glide.step(FRAME, new THREE.Vector3(80, 0, 0), true);
    expect(glide.gap.length()).toBe(0);
  });

  it('redescendue en plein mouvement, la vue repart d’où elle est', () => {
    const glide = new PlaceGlide();
    glide.step(FRAME, ground, false);
    for (let i = 0; i < 12; i++) glide.step(FRAME, saddle, true);
    const before = saddle.x + glide.gap.x;
    glide.step(FRAME, ground, false);
    expect(ground.x + glide.gap.x).toBeCloseTo(before, 6);
  });
});
