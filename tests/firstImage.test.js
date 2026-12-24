// Le voile « La ferme se prépare… » attend la première image (src/game/firstImage.js).
import { describe, expect, it, vi } from 'vitest';

import { whenImageIsReady } from '../src/game/firstImage.js';

const TIMEOUT_EXPIRED = 1;
const DONE = 2;

/** Une carte graphique qui finit son image au bout de `looks` regards. */
function card(looks) {
  let left = looks;
  return {
    TIMEOUT_EXPIRED,
    fenceSync: () => ({}),
    flush() {},
    deleteSync: vi.fn(),
    isContextLost: () => false,
    clientWaitSync: () => (left-- > 0 ? TIMEOUT_EXPIRED : DONE),
  };
}

/** Un écran dont on fait avancer les images à la main (16 ms chacune). */
function screen() {
  const queue = [];
  let time = 0;
  return {
    options: { nextFrame: (f) => queue.push(f), now: () => time },
    run: (frames) => { for (let i = 0; i < frames; i++) { time += 16; queue.splice(0).forEach((f) => f()); } },
  };
}

describe('la première image de la ferme', () => {
  it('le voile part quand la carte a fini, pas avant, et une seule fois', () => {
    const { options, run } = screen();
    const onReady = vi.fn();
    const gl = card(5);
    whenImageIsReady(gl, onReady, options);
    run(6);
    expect(onReady).not.toHaveBeenCalled();
    run(20);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(gl.deleteSync).toHaveBeenCalledTimes(1);
  });

  it('une carte qui ne répond jamais : le voile part quand même', () => {
    const { options, run } = screen();
    const onReady = vi.fn();
    whenImageIsReady(card(Infinity), onReady, { ...options, maxMs: 160 });
    run(12);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('sans carte graphique : tout de suite', () => {
    const onReady = vi.fn();
    whenImageIsReady(undefined, onReady);
    expect(onReady).toHaveBeenCalledTimes(1);
  });
});
