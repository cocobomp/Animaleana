// L'éclair de la photo d'un souvenir (src/game/photoFlash.js) : bref, sous le doigt, jamais avec « moins d'animations ».
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { photoFlash } from '../src/game/photoFlash.js';

let shown;
let light;
let calm;
const canvas = { after: (node) => shown.push(node) };

beforeEach(() => {
  shown = [];
  calm = false;
  vi.stubGlobal('matchMedia', () => ({ matches: calm }));
  vi.stubGlobal('document', {
    createElement: () => ({
      style: {},
      remove() { shown.splice(shown.indexOf(this), 1); },
      animate: (frames, timing) => (light = { frames, timing }),
    }),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('éclair de la photo', () => {
  it('monte et s’éteint en moins d’un tiers de seconde, sans jamais cacher le jeu, puis disparaît', () => {
    photoFlash(canvas);
    expect(shown).toHaveLength(1);
    expect(shown[0].style.pointerEvents).toBe('none');
    expect(light.timing.duration).toBeLessThan(340);
    expect(light.frames.at(0).opacity).toBe(0);
    expect(light.frames.at(-1).opacity).toBe(0);
    expect(Math.max(...light.frames.map((f) => f.opacity))).toBeLessThan(0.5);
    light.onfinish();
    expect(shown).toHaveLength(0);
  });

  it('rien quand on a demandé moins d’animations', () => {
    calm = true;
    photoFlash(canvas);
    expect(shown).toHaveLength(0);
  });
});
