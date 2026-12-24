// Les doigts sur « Mon vrai animal » (src/game/petView/petFingers.js) : tourner, s'approcher, toucher une tache, sans confondre.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { listenFingers } from '../src/game/petView/petFingers.js';

const BOX = { left: 20, top: 100, width: 200, height: 400 };
let canvas;
let on;
let unlisten;

/** Une toile qui note ses écouteurs. */
function fakeCanvas() {
  const listeners = new Map();
  return {
    listeners,
    getBoundingClientRect: () => BOX,
    setPointerCapture: vi.fn(),
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type, fn) => { if (listeners.get(type) === fn) listeners.delete(type); },
  };
}
const send = (type, o) => canvas.listeners.get(type)?.({ type, pointerId: 1, clientX: 120, clientY: 300, timeStamp: 0, preventDefault: vi.fn(), ...o });

beforeEach(() => {
  canvas = fakeCanvas();
  on = { turn: vi.fn(), release: vi.fn(), pinch: vi.fn(), tap: vi.fn() };
  unlisten = listenFingers(canvas, on);
});

describe('un doigt', () => {
  it("posé sans bouger : c'est un toucher, à sa place dans la toile", () => {
    send('pointerdown', { clientX: 70, clientY: 200 });
    send('pointermove', { clientX: 74, clientY: 203, timeStamp: 60 }); // (un doigt tremble toujours un peu)
    send('pointerup', { clientX: 74, clientY: 203, timeStamp: 120 });
    expect(on.tap).toHaveBeenCalledExactlyOnceWith({ x: 0.25, y: 0.25 });
    expect(on.turn).not.toHaveBeenCalled();
    expect(on.release).not.toHaveBeenCalled();
  });

  it('glissé : il tourne, il ne pose pas de tache', () => {
    send('pointerdown');
    send('pointermove', { clientX: 140, timeStamp: 16 });
    send('pointermove', { clientX: 160, timeStamp: 32 });
    send('pointerup', { clientX: 160, timeStamp: 48 });
    expect(on.tap).not.toHaveBeenCalled();
    expect(on.turn.mock.calls.every(([dx]) => dx > 0)).toBe(true);
    expect(on.release.mock.lastCall[0]).toBeGreaterThan(0);
  });

  it("resté longtemps : il ne pose rien ; arrêté avant de lâcher : pas d'élan", () => {
    send('pointerdown');
    send('pointerup', { timeStamp: 900 });
    expect(on.tap).not.toHaveBeenCalled();
    send('pointerdown');
    send('pointermove', { clientX: 160, timeStamp: 16 });
    send('pointermove', { clientX: 190, timeStamp: 32 });
    send('pointerup', { clientX: 190, timeStamp: 600 });
    expect(on.release).toHaveBeenLastCalledWith(0);
  });

  it("un geste très vif : l'élan reste raisonnable", () => {
    send('pointerdown', { clientX: 20 });
    for (let i = 1; i <= 4; i += 1) send('pointermove', { clientX: 20 + i * 300, timeStamp: i * 16 });
    send('pointerup', { clientX: 1220, timeStamp: 70 });
    expect(on.release).toHaveBeenLastCalledWith(7);
  });

  it("interrompu par le téléphone (appel, geste du système) : aucune tache", () => {
    send('pointerdown');
    send('pointercancel', { timeStamp: 40 });
    expect(on.tap).not.toHaveBeenCalled();
  });
});

describe('deux doigts, la molette, le clavier', () => {
  it("deux doigts qui s'écartent s'approchent de ce qu'il y a entre eux, sans rien poser", () => {
    send('pointerdown', { pointerId: 1, clientX: 100, clientY: 300 });
    send('pointerdown', { pointerId: 2, clientX: 140, clientY: 300 });
    send('pointermove', { pointerId: 2, clientX: 180, clientY: 300, timeStamp: 16 });
    expect(on.pinch).toHaveBeenCalledExactlyOnceWith(2, { x: 0.6, y: 0.5 });
    send('pointerup', { pointerId: 2, timeStamp: 40 });
    send('pointerup', { pointerId: 1, timeStamp: 60 });
    expect(on.tap).not.toHaveBeenCalled();
  });

  it('la molette approche, sans faire défiler la page', () => {
    const preventDefault = vi.fn();
    send('wheel', { deltaY: -100, preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(on.pinch.mock.lastCall[0]).toBeGreaterThan(1);
  });

  it('les flèches le tournent ; les autres touches restent à la page', () => {
    const preventDefault = vi.fn();
    send('keydown', { key: 'Tab', preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
    send('keydown', { key: 'ArrowRight', preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(on.turn).toHaveBeenCalledWith(0.35, 0);
  });

  it('débranché, il ne répond plus', () => {
    unlisten();
    expect(canvas.listeners.size).toBe(0);
  });
});
