// Effets fins éteints quand l'appareil peine (src/game/fineEffects.js).
import { beforeEach, describe, expect, it } from 'vitest';

import { aimFine, easeFine, settleFine } from '../src/game/fineEffects.js';
import { gfx } from '../src/game/gfx.js';

const FRAME_S = 1 / 60;

describe('effets fins', () => {
  beforeEach(() => {
    aimFine(1);
    settleFine();
  });

  it('sont là quand tout le décor est dessiné, et absents en dessous', () => {
    for (const [share, value] of [[2, 1], [1, 1], [0.6, 0], [0, 0]]) {
      aimFine(share);
      settleFine();
      expect(gfx.fine.value).toBe(value);
    }
  });

  it('s\'en vont et reviennent en douceur, sans dépasser', () => {
    aimFine(0.3);
    easeFine(FRAME_S);
    expect(gfx.fine.value).toBeGreaterThan(0.95);
    expect(gfx.fine.value).toBeLessThan(1);
    for (let t = 0; t < 2; t += FRAME_S) easeFine(FRAME_S);
    expect(gfx.fine.value).toBe(0);
    aimFine(1);
    easeFine(10);
    expect(gfx.fine.value).toBe(1);
  });
});
