// 🪵 Le mini-geste de la planche (src/ui/minigames/fenceBoard.js) : enlever, poser, clouer.
import { describe, it, expect } from 'vitest';
import { fenceBoardGame } from '../src/ui/minigames/fenceBoard.js';

function fakeCtx() {
  const ctx = {
    t: (k) => k,
    hints: [],
    progressV: 0,
    finished: null,
    done: false,
    time: 0,
    reducedMotion: true,
    pointer: { x: 0, y: 0, down: false, over: false },
    fx: { burst() {}, text() {} },
    hint(text) { this.hints.push(text); },
    progress(v) { this.progressV = v; },
    finish(q, msg) { this.finished = { q, msg }; this.done = true; },
  };
  return ctx;
}

const drag = (game, from, to) => {
  game.down(from);
  game.move(to, true);
  game.up(to);
};

describe('Changer une planche', () => {
  it('enlever, glisser, clouer : fini avec la note pleine et la jauge au bout', () => {
    const ctx = fakeCtx();
    const game = fenceBoardGame(ctx);
    const { slot, pile } = game.peek();
    game.down(slot);
    expect(game.peek().step).toBe('place');
    drag(game, pile, slot);
    expect(game.peek().step).toBe('nails');
    for (const dx of [-84, 0, 84]) for (let k = 0; k < 2; k++) game.down({ x: slot.x + dx, y: slot.y });
    expect(ctx.finished).toEqual({ q: 1, msg: 'mg_board_done' });
    expect(ctx.progressV).toBeCloseTo(1);
  });

  it('lâchée loin de sa place : la planche retourne sur le tas, sans reproche', () => {
    const ctx = fakeCtx();
    const game = fenceBoardGame(ctx);
    const { slot, pile } = game.peek();
    game.down(slot);
    drag(game, pile, { x: 40, y: 60 });
    expect(game.peek().step).toBe('place');
    expect(game.peek().board).toEqual(pile);
  });

  it('on peut prendre la planche neuve pendant que la vieille tombe encore', () => {
    const ctx = fakeCtx();
    const game = fenceBoardGame(ctx);
    const { slot, pile } = game.peek();
    game.down(slot);
    game.update(0.01);
    drag(game, pile, slot);
    expect(game.peek().step).toBe('nails');
  });

  it('un coup à côté des clous ne compte pas', () => {
    const ctx = fakeCtx();
    const game = fenceBoardGame(ctx);
    const { slot, pile } = game.peek();
    game.down(slot);
    drag(game, pile, slot);
    game.down({ x: 20, y: 20 });
    expect(game.peek().nails).toEqual([0, 0, 0]);
  });
});
