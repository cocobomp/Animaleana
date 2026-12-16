// 🥚 « Ramasser les œufs » : le jeu dessiné (repli sans 3D). La partie est dans eggRound.js, la conduite commune aux
// deux images dans eggControl.js, la scène 3D dans eggs3d.js. Le jeu est une corvée du cadre (runChoreGame(ui,
// 'eggs'), src/ui/coop.js).

import { CHORE_GAMES, CHORE_ICONS } from './chores.js';
import { emoji, fillView, rrect, clamp, lerp } from './draw.js';
import { roundTotals, nextStep, STRAW_RUB } from './eggRound.js';
import { eggControl } from './eggControl.js';
import { BREAK_SPEED } from '../../sim/hens.js';
import './eggs3d.js'; // (la scène 3D s'inscrit)

// ---------------------------------------------------------------- le jeu dessiné

const NEST_X = [80, 200, 320];
const NEST_Y = 150;
const NEST_W = 104;
const NEST_H = 78;
const BASKET = { x: 200, y: 300, hw: 72, hh: 46 };
const EGG_SIZE = 30;
const HEN_SIZE = 70;
const HIT_EGG = 30;
/** Une poule soulevée monte de LIFT_PX, puis va se poser par terre, sur le côté. */
const LIFT_PX = 42;
const HOP_TIME = 0.6;
const FLOOR_Y = 245;

function eggSpot(round, e) {
  const n = round.nests[e.nest];
  const k = n.eggs.indexOf(e.id);
  return { x: NEST_X[e.nest] + (k - (n.eggs.length - 1) / 2) * 24, y: NEST_Y + 18 };
}

/** Le jeu dessiné : le pondoir en bois, les poules en emoji, la paille, le panier. */
export function eggsGame(ctx) {
  const placed = [];
  const hops = new Map(); // n° du nid → temps depuis que la poule est descendue
  const view = {
    hitEgg(p) {
      let best = null;
      let bd = HIT_EGG;
      for (const e of c.round.eggs) {
        if (e.state !== 'shown') continue;
        const q = eggSpot(c.round, e);
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bd) {
          bd = d;
          best = e.id;
        }
      }
      return best;
    },
    hitNest(p) {
      const i = NEST_X.findIndex((x) => Math.abs(p.x - x) < NEST_W / 2 && Math.abs(p.y - NEST_Y) < NEST_H / 2 + 20);
      return i >= 0 && i < c.round.nests.length ? i : null;
    },
    overBasket: (p) => Math.abs(p.x - BASKET.x) < BASKET.hw && Math.abs(p.y - BASKET.y) < BASKET.hh,
    at(kind, id) {
      if (kind === 'basket') return { x: BASKET.x, y: BASKET.y };
      if (kind === 'egg') return eggSpot(c.round, c.round.eggs[id]);
      return { x: NEST_X[id] ?? 200, y: NEST_Y };
    },
  };
  const c = eggControl(ctx, view);
  const baseUp = c.up;
  c.up = (p) => {
    const held = c.held;
    baseUp(p);
    if (held !== null && c.round.eggs[held].state !== 'shown') placed.push({ id: held, x: p.x, y: p.y, age: 0 });
  };
  const baseUpdate = c.update;
  c.update = (dt) => {
    baseUpdate(dt);
    for (const n of c.round.nests) if (n.hen && n.cover === null) hops.set(n.i, (hops.get(n.i) ?? 0) + dt);
    for (const q of placed) q.age += dt;
  };

  function drawNest(g, n) {
    const x = NEST_X[n.i];
    g.fillStyle = '#7a5236';
    rrect(g, x - NEST_W / 2, NEST_Y - NEST_H / 2, NEST_W, NEST_H, 8);
    g.fill();
    g.fillStyle = '#3a2618';
    rrect(g, x - NEST_W / 2 + 8, NEST_Y - NEST_H / 2 + 8, NEST_W - 16, NEST_H - 16, 6);
    g.fill();
    g.fillStyle = '#e2c46a';
    rrect(g, x - NEST_W / 2 + 8, NEST_Y + 8, NEST_W - 16, NEST_H / 2 - 16, 6);
    g.fill();
  }

  function drawStraw(g, n) {
    const alpha = 1 - clamp(n.rub / STRAW_RUB);
    g.save();
    g.globalAlpha = alpha;
    g.strokeStyle = '#d9b450';
    g.lineWidth = 3;
    const x = NEST_X[n.i];
    for (let k = 0; k < 26; k++) {
      const a = (k * 2.39) % (Math.PI * 2);
      const r = 8 + ((k * 7) % 30);
      g.beginPath();
      g.moveTo(x + Math.cos(a) * r, NEST_Y + 16 + Math.sin(a) * r * 0.35);
      g.lineTo(x + Math.cos(a + 1.2) * (r + 10), NEST_Y + 12 + Math.sin(a + 1.2) * r * 0.3);
      g.stroke();
    }
    g.restore();
  }

  function drawHen(g, n) {
    const x = NEST_X[n.i];
    const hop = hops.get(n.i);
    if (n.cover === 'hen') {
      emoji(g, '🐔', x, NEST_Y - n.lift * LIFT_PX, HEN_SIZE);
      return;
    }
    if (hop === undefined) return;
    const k = clamp(hop / HOP_TIME);
    const ease = 1 - (1 - k) * (1 - k);
    const side = n.i === 0 ? -1 : 1;
    const tx = clamp(x + side * 60, 30, 370);
    emoji(g, '🐔', lerp(x, tx, ease), lerp(NEST_Y - LIFT_PX, FLOOR_Y, ease) - Math.sin(k * Math.PI) * 30, HEN_SIZE * 0.85);
  }

  return {
    peek: () => ({
      ...roundTotals(c.round), step: nextStep(c.round), held: c.held, round: c.round,
      eggs: c.round.eggs.map((e) => eggSpot(c.round, e)), nests: NEST_X.map((x) => ({ x, y: NEST_Y })), basket: { x: BASKET.x, y: BASKET.y },
    }),
    update: c.update,
    down: c.down,
    move: c.move,
    up: c.up,
    draw(g) {
      fillView(g, ctx.view, '#c9925a', '#8a5a34');
      g.fillStyle = '#d9c084';
      g.fillRect(ctx.view.x0, 230, ctx.view.x1 - ctx.view.x0, ctx.view.y1 - 230);
      for (const n of c.round.nests) drawNest(g, n);
      for (const e of c.round.eggs) {
        if (e.state !== 'shown' && e.state !== 'hidden') continue;
        if (e.state === 'hidden' && c.round.nests[e.nest].cover === 'hen') continue;
        const q = eggSpot(c.round, e);
        emoji(g, '🥚', q.x, q.y, EGG_SIZE, 0, e.state === 'hidden' ? 0.25 : 1);
      }
      for (const n of c.round.nests) if (n.cover === 'straw') drawStraw(g, n);
      for (const n of c.round.nests) drawHen(g, n);
      const slow = c.held !== null && c.pointer && view.overBasket(c.pointer);
      if (slow) {
        g.save();
        g.strokeStyle = c.speed() > BREAK_SPEED ? '#e59a3a' : '#4fbf7a';
        g.lineWidth = 6;
        rrect(g, BASKET.x - BASKET.hw, BASKET.y - BASKET.hh, BASKET.hw * 2, BASKET.hh * 2, 22);
        g.stroke();
        g.restore();
      }
      emoji(g, '🧺', BASKET.x, BASKET.y, 92);
      for (const q of placed) {
        const e = c.round.eggs[q.id];
        const k = clamp(q.age / 0.35);
        const fx = BASKET.x - 30 + (placed.indexOf(q) % 5) * 15;
        emoji(g, e.state === 'broken' ? '🍳' : '🥚', lerp(q.x, fx, k), lerp(q.y, BASKET.y - 12, k), 22, 0, e.state === 'broken' ? 1 - clamp(q.age - 1) : 1);
      }
      if (c.held !== null && c.pointer) emoji(g, '🥚', c.pointer.x, c.pointer.y, EGG_SIZE + 6);
    },
  };
}

// (une corvée du cadre : son jeu dessiné et son icône)
CHORE_GAMES.eggs = eggsGame;
CHORE_ICONS.eggs = '🥚';
