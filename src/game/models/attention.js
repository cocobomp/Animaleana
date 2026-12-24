// Le regard vers la joueuse : une bête qui la voit arriver lève la tête vers elle un instant, puis retourne à ses
// affaires, et y revient de temps en temps ; de tout près, elle la suit des yeux. Chacune à son rythme : un troupeau
// entier ne la fixe jamais d'un seul bloc.

import { mulberry32 } from '../../sim/rng.js';

/** Distance (m) sous laquelle elle remarque la joueuse, et celle, de tout près, où elle ne la quitte plus des yeux. */
export const SEES = 9;
export const CLOSE = 3.2;
/** Temps de réaction à son arrivée, durée d'un regard, puis de l'indifférence : au plus court, et en plus au hasard (s). */
const REACTS = [0.2, 1.6];
const WATCHES = [2, 2.6];
const IGNORES = [8, 10];

/** Tirages à part de ceux des déplacements : un regard ne change pas où va le troupeau. */
const chance = mulberry32(0x5ee5);
const draw = ([least, more], random) => least + random() * more;

/** Avance l'attention de cette bête ; vrai si elle regarde la joueuse. near : distance où un petit la regarde toujours. */
export function isWatching(e, dt, { near = 6, random = chance } = {}) {
  const dist = e.playerAt && !e.scripted ? e.distPlayer : Infinity;
  if (e.stage === 'baby') return dist < near;
  if (!(dist < SEES)) {
    e.watch = null;
    return false;
  }
  const w = (e.watch ??= { on: false, t: draw(REACTS, random) });
  w.t -= dt;
  if (w.t <= 0) {
    w.on = !w.on;
    w.t = draw(w.on ? WATCHES : IGNORES, random);
  }
  return w.on || dist < CLOSE;
}

/** Vrai le temps d'un regard : elle ne broute pas, la tête reste haute. */
export const isAlert = (e) => !!e.watch?.on;
