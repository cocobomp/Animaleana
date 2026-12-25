import { describe, expect, it, vi } from 'vitest';

import { compileReady } from '../src/game/compileReady.js';

function fakeRenderer(programs) {
  const known = new Map(Object.entries(programs));
  return {
    known,
    compile: vi.fn(() => new Set(known.keys())),
    extensions: { has: () => true },
    properties: { get: (material) => ({ currentProgram: known.get(material) }) },
  };
}

describe('compileReady', () => {
  it('attend que chaque programme soit prêt', async () => {
    let isDone = false;
    const renderer = fakeRenderer({ coat: { isReady: () => isDone }, eye: { isReady: () => true } });
    const seen = vi.fn();
    const wait = compileReady(renderer, 'pet', { camera: {} }).then(seen);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(seen).not.toHaveBeenCalled();
    isDone = true;
    await wait;
    expect(seen).toHaveBeenCalledWith('pet');
  });

  it("n'attend plus une matière libérée entre-temps", async () => {
    const renderer = fakeRenderer({ coat: { isReady: () => false } });
    const wait = compileReady(renderer, 'pet', { camera: {} });
    renderer.known.delete('coat');
    await expect(wait).resolves.toBe('pet');
  });
});
