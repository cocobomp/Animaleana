// Le décor d'une balade arrive sans figer l'écran (src/game/trail/QuietArrival.js) : une matière, puis une forme à la fois.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { QuietArrival } from '../src/game/trail/QuietArrival.js';

const FRAME_MS = 16;
const eye = new THREE.Layers();
const isShown = (o) => o.layers.test(eye);

/** Une balade de trois formes ; chaque travail de works crée une matière si son nom commence par « matière ». */
function arrivalOf(works, walls = []) {
  const programs = [];
  const done = [];
  const jobsOf = (names) => names.map((name) => () => {
    done.push(name);
    if (name.startsWith('matière')) programs.push(name);
  });
  const root = new THREE.Group().add(...[0, 1, 2].map(() => new THREE.Mesh()));
  const renderer = { info: { programs }, shadowMap: { needsUpdate: false } };
  const game = { renderer, interiors: { warmup: { plan: () => jobsOf(works) } }, seeThrough: { plan: () => jobsOf(walls) } };
  return { arrival: new QuietArrival(game, root, []), shapes: root.children, renderer, done };
}

describe('le décor d\'une balade', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['performance'] }));
  afterEach(() => vi.useRealTimers());

  it('reste caché tant que ses matières se préparent, une seule par image', () => {
    const { arrival, shapes, done } = arrivalOf(['matière 1', 'image', 'matière 2']);
    expect(shapes.some(isShown)).toBe(false);
    arrival.update();
    expect(done).toEqual(['matière 1']);
    vi.advanceTimersByTime(FRAME_MS);
    arrival.update(); // (la carte graphique apprend)
    expect(done.length).toBe(1);
    expect(shapes.some(isShown)).toBe(false);
  });

  it('se montre une forme par image, dessinée même loin d\'ici, puis comme les autres', () => {
    const { arrival, shapes, renderer } = arrivalOf(['image']);
    for (let shown = 1; shown <= shapes.length; shown++) {
      arrival.update();
      expect(shapes.filter(isShown).length).toBe(shown);
      expect(shapes.filter((o) => !o.frustumCulled)).toEqual([shapes[shapes.length - shown]]);
      vi.advanceTimersByTime(FRAME_MS);
    }
    expect(renderer.shadowMap.needsUpdate).toBe(true);
    arrival.update();
    expect(shapes.every((o) => o.frustumCulled)).toBe(true);
  });

  it('prépare en dernier les murs du chemin', () => {
    const { arrival, shapes, done } = arrivalOf(['image'], ['matière du mur']);
    for (let i = 0; i <= shapes.length; i++) arrival.update();
    expect(shapes.every(isShown)).toBe(true);
    expect(done).toEqual(['image', 'matière du mur']);
  });
});
