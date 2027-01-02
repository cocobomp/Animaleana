// 🥚 « Ramasser les œufs » : la conduite commune au jeu dessiné (eggs.js) et à la scène 3D (eggs3d.js) : le doigt, la
// vitesse de l'œuf tenu, les consignes, les petits mots et les caquètements, la jauge, la fin. La partie elle-même
// (nids, poules, paille, œufs) est dans eggRound.js.

import {
  makeRound, pressHen, stepRound, releaseHen, rubStraw, grabEgg, dropEgg, roundTotals, roundDone, roundScore,
  drainEvents, nextStep, eggSession, roundColors,
} from './eggRound.js';
import { BREAK_SPEED } from '../../sim/hens.js';
import { cluck } from '../../game/henVoice.js';

/** La vitesse du doigt se mesure sur les SPEED_WINDOW dernières secondes. */
const SPEED_WINDOW = 0.12;
/** Les couleurs des petits mots : doux (pas le son « raté » du cadre). */
const GOOD = '#2f8a5f';
const SOFT = '#b8742a';

/**
 * La conduite du jeu, pour les deux images. view : { hitEgg(p) → id | null, hitNest(p) → n° | null,
 * overBasket(p) → bool, at(kind, id) → { x, y } (où montrer un effet : 'egg', 'nest', 'basket'), onEvent(ev)
 * (facultatif : l'image réagit, la poule saute du nid…) }.
 * Renvoie { round, held, pointer, speed(), update(dt), down(p), move(p), up(p) }.
 */
export function eggControl(ctx, view) {
  const t = ctx.t;
  const s = eggSession() ?? { eggs: 4, hens: [{ id: 'a', kind: 'rousse' }, { id: 'b', kind: 'blanche' }] };
  const round = makeRound({ eggs: s.eggs, hens: s.hens, colors: s.colors });
  const c = { round, held: null, pointer: null, pressing: null, rubbing: null, samples: [], time: 0, warned: false };

  c.speed = () => {
    const list = c.samples;
    if (list.length < 2) return 0;
    const a = list[0];
    const b = list[list.length - 1];
    return Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1e-3, b.t - a.t);
  };
  const sample = (p) => {
    c.samples.push({ t: c.time, x: p.x, y: p.y });
    while (c.samples.length > 2 && c.time - c.samples[0].t > SPEED_WINDOW) c.samples.shift();
  };

  /** Ce qui vient de se passer : un mot, un son, des étoiles. */
  function show(ev) {
    view.onEvent?.(ev);
    const at = view.at(ev.egg !== undefined ? 'egg' : 'nest', ev.egg ?? ev.nest);
    const pitch = 1 + ((ev.nest ?? 0) - 1) * 0.06;
    switch (ev.type) {
      case 'lifted':
        cluck('calm', { pitch });
        ctx.fx.text(at.x, at.y - 30, t('eggs_lifted'), GOOD);
        ctx.fx.float(at.x + 34, at.y + 6, '💛');
        break;
      case 'fuss':
        cluck('fuss', { pitch });
        ctx.fx.text(at.x, at.y - 30, t('eggs_fuss'), SOFT);
        break;
      case 'found':
        ctx.fx.text(at.x, at.y - 24, t('eggs_found'), GOOD);
        ctx.fx.burst(at.x, at.y, '🌾', 5, { speed: 90 });
        break;
      case 'placed': {
        const b = view.at('basket');
        ctx.fx.text(b.x, b.y - 50, t('eggs_placed'), GOOD);
        ctx.fx.burst(b.x, b.y - 20, '✨', 4, { speed: 70, grav: 40 });
        cluck('proud', { gain: 0.6 });
        break;
      }
      case 'broken': {
        const b = view.at('basket');
        ctx.fx.text(b.x, b.y - 50, t('eggs_broken'), SOFT);
        cluck('fuss', { gain: 0.7 });
        break;
      }
      case 'back':
        ctx.fx.text(at.x, at.y - 24, t('eggs_back'), SOFT);
        break;
      default:
    }
  }

  /** La consigne : ce qu'il reste à faire (ou « ralentis » si l'œuf arrive trop vite au panier). */
  function hint() {
    if (c.held !== null && c.pointer && view.overBasket(c.pointer) && c.speed() > BREAK_SPEED) {
      ctx.hint(t('eggs_hint_slow'));
      return;
    }
    const step = nextStep(round);
    if (step !== 'done') ctx.hint(t(`eggs_hint_${step}`));
  }

  c.update = (dt) => {
    c.time += dt;
    stepRound(round, dt);
    for (const ev of drainEvents(round)) show(ev);
    const tot = roundTotals(round);
    ctx.progress((tot.placed + tot.broken) / Math.max(1, tot.total));
    if (!ctx.done) hint();
    if (!ctx.done && roundDone(round)) {
      if (eggSession()) eggSession().result = { ...tot, ...roundColors(round) };
      ctx.finish(roundScore(round), null);
    }
  };

  c.down = (p) => {
    if (ctx.done) return;
    c.pointer = p;
    c.samples = [];
    sample(p);
    const egg = view.hitEgg(p);
    if (egg !== null && grabEgg(round, egg)) {
      c.held = egg;
      return;
    }
    const nest = view.hitNest(p);
    if (nest === null) return;
    if (pressHen(round, nest)) c.pressing = nest;
    else if (round.nests[nest]?.cover === 'straw') c.rubbing = nest;
  };

  c.move = (p) => {
    const last = c.pointer;
    c.pointer = p;
    sample(p);
    if (c.rubbing !== null && last && view.hitNest(p) === c.rubbing) rubStraw(round, c.rubbing, Math.hypot(p.x - last.x, p.y - last.y));
  };

  c.up = (p) => {
    c.pointer = p;
    if (c.held !== null) {
      dropEgg(round, c.held, { speed: c.speed(), overBasket: view.overBasket(p) });
      c.held = null;
    }
    if (c.pressing !== null) releaseHen(round, c.pressing);
    c.pressing = null;
    c.rubbing = null;
  };
  return c;
}
