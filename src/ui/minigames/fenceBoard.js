// 🪵 Mini-geste des portes ouvertes (src/game/OpenDay.js) : changer une planche abîmée de la clôture.
// 1. Toucher la vieille planche fendue : elle tombe. 2. Glisser la planche neuve à sa place (elle s'y colle).
// 3. Taper chaque clou avec le marteau (deux coups par clou : toc, toc !). Pas d'échec possible : un geste à réussir.
// Branché dans les corvées (CHORE_GAMES.fenceBoard) : ui.choreWithGame → runChoreGame('fenceBoard').

import { sky, rrect, emoji, label, dist } from './draw.js';

const GROUND_Y = 292;
const POSTS = [92, 308];
const RAILS = [{ y: 150, h: 26 }, { y: 214, h: 26 }];
const SLOT = { x: 200, y: 214 }; // la place de la planche (milieu de la lisse du bas)
const BOARD = { w: 236, h: 26 };
const PILE = { x: 200, y: 318 };
const SNAP_DIST = 46;
const GRAB_DIST = 60;
const NAIL_DIST = 34;
const HITS_PER_NAIL = 2;
const NAIL_XS = [-84, 0, 84];
const FALL_SPEED = 520;
const STEPS = 2 + NAIL_XS.length * HITS_PER_NAIL; // enlever, poser, puis chaque coup
const HAMMER_TIME = 0.16;
const WOOD = { old: '#7d6a55', crack: '#3e3226', fresh: '#e1b57a', edge: '#b9874d', post: '#8a6a45', nail: '#6c7278' };

/** Une planche : rectangle arrondi, veines, et (vieille) une fente en zigzag. */
function drawBoard(g, x, y, fresh, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = fresh ? WOOD.fresh : WOOD.old;
  g.strokeStyle = fresh ? WOOD.edge : WOOD.crack;
  g.lineWidth = 3;
  rrect(g, -BOARD.w / 2, -BOARD.h / 2, BOARD.w, BOARD.h, 6);
  g.fill();
  g.stroke();
  g.lineWidth = 2;
  g.beginPath();
  if (fresh) {
    g.moveTo(-BOARD.w / 2 + 14, -3);
    g.lineTo(BOARD.w / 2 - 30, -5);
  } else {
    for (const [dx, dy] of [[-30, -12], [-18, 2], [-6, -6], [8, 8], [20, -2], [34, 12]]) g.lineTo(dx, dy);
  }
  g.stroke();
  g.restore();
}

function drawFence(g) {
  g.fillStyle = WOOD.post;
  for (const x of POSTS) {
    rrect(g, x - 14, 110, 28, GROUND_Y - 100, 5);
    g.fill();
  }
  drawBoard(g, SLOT.x, RAILS[0].y, true);
}

/** Le marteau, tenu sous le doigt ; il s'abaisse quand on frappe (hit : 0 → 1 → 0). */
function drawHammer(g, x, y, hit) {
  g.save();
  g.translate(x + 18, y - 26);
  g.rotate(-0.6 + hit * 0.7);
  g.fillStyle = '#8a5a2b';
  rrect(g, -4, -6, 8, 54, 3);
  g.fill();
  g.fillStyle = '#5c6268';
  rrect(g, -18, -16, 36, 16, 4);
  g.fill();
  g.restore();
}

export function fenceBoardGame(ctx) {
  const { t, fx } = ctx;
  const state = { step: 'pull', oldY: SLOT.y, oldRot: 0, falling: false, board: { ...PILE }, held: false, hammer: 0, done: 0 };
  const nails = NAIL_XS.map((dx) => ({ x: SLOT.x + dx, y: SLOT.y, hits: 0 }));
  ctx.hint(t('od_boardHint'));

  const advance = () => {
    state.done += 1;
    ctx.progress(state.done / STEPS);
  };

  function pull(p) {
    if (Math.abs(p.x - SLOT.x) > BOARD.w / 2 || Math.abs(p.y - SLOT.y) > GRAB_DIST) return;
    state.step = 'place'; // (la vieille planche tombe pendant qu'on prend déjà la neuve)
    state.falling = true;
    fx.burst(p.x, p.y, '💨', 4, { speed: 90, size: 18 });
    ctx.hint(t('mg_board_hint_drag'));
    advance();
  }

  function place() {
    state.step = 'nails';
    state.board = { ...SLOT };
    fx.burst(SLOT.x, SLOT.y, '✨', 6, { speed: 110, size: 18 });
    fx.text(SLOT.x, SLOT.y - 40, t('mg_hop'), '#2f8a5f', 22);
    ctx.hint(t('mg_board_hint_nail'), 'good');
    advance();
  }

  function hit(p) {
    const nail = nails.find((n) => n.hits < HITS_PER_NAIL && dist(n.x, n.y, p.x, p.y) < NAIL_DIST);
    state.hammer = 1;
    if (!nail) return;
    nail.hits += 1;
    fx.text(nail.x, nail.y - 30, nail.hits < HITS_PER_NAIL ? 'toc !' : 'TOC !', '#6b4a2f', nail.hits < HITS_PER_NAIL ? 18 : 24);
    fx.burst(nail.x, nail.y, '✨', 3, { speed: 70, size: 14 });
    advance();
    if (nails.every((n) => n.hits >= HITS_PER_NAIL)) {
      state.step = 'end';
      fx.burst(SLOT.x, SLOT.y - 20, '🎉', 8, { speed: 170 });
      ctx.finish(1, t('mg_board_done'));
    }
  }

  return {
    peek: () => ({ step: state.step, nails: nails.map((n) => n.hits), board: { ...state.board }, slot: { ...SLOT }, pile: { ...PILE } }),
    down(p) {
      if (ctx.done) return;
      if (state.step === 'pull') pull(p);
      else if (state.step === 'place' && dist(p.x, p.y, state.board.x, state.board.y) < GRAB_DIST) state.held = true;
      else if (state.step === 'nails') hit(p);
    },
    move(p, down) {
      if (!down || !state.held) return;
      state.board = { x: p.x, y: p.y };
    },
    up() {
      if (!state.held) return;
      state.held = false;
      if (dist(state.board.x, state.board.y, SLOT.x, SLOT.y) < SNAP_DIST) place();
      else state.board = { ...PILE }; // (elle retourne sur le tas, sans reproche)
    },
    update(dt) {
      state.hammer = Math.max(0, state.hammer - dt / HAMMER_TIME);
      if (!state.falling) return;
      state.oldY += FALL_SPEED * dt;
      state.oldRot += dt * 2.4;
      if (state.oldY > GROUND_Y + 60) state.falling = false;
    },
    draw(g) {
      const v = ctx.view;
      sky(g, v, '#bfe3f7', '#eaf6ff', GROUND_Y);
      drawFence(g);
      if (state.step === 'pull' || state.falling) drawBoard(g, SLOT.x, state.oldY, false, state.oldRot);
      if (state.step === 'place') {
        g.save();
        g.globalAlpha = 0.35 + 0.15 * Math.sin(ctx.time * 4);
        g.strokeStyle = '#ffffff';
        g.setLineDash([10, 8]);
        g.lineWidth = 4;
        rrect(g, SLOT.x - BOARD.w / 2, SLOT.y - BOARD.h / 2, BOARD.w, BOARD.h, 6);
        g.stroke();
        g.restore();
      }
      if (state.step !== 'pull') drawBoard(g, state.board.x, state.board.y, true);
      if (state.step === 'nails' || state.step === 'end') {
        for (const n of nails) {
          g.fillStyle = WOOD.nail;
          const r = n.hits >= HITS_PER_NAIL ? 4 : 7 - n.hits;
          g.beginPath();
          g.arc(n.x, n.y, r, 0, Math.PI * 2);
          g.fill();
          if (n.hits < HITS_PER_NAIL && !ctx.reducedMotion) emoji(g, '👇', n.x, n.y - 30 + Math.sin(ctx.time * 5) * 3, 20);
        }
        if (ctx.pointer.over || ctx.pointer.down) drawHammer(g, ctx.pointer.x, ctx.pointer.y, state.hammer);
      }
      if (state.step === 'pull') label(g, '👆', SLOT.x, SLOT.y - 34, 26);
    },
  };
}
