// Le cheval mené cède la place (logique pure, tests/leadYield.test.js). En tournant de son côté, l'enfant lui passait à
// travers : il s'écarte maintenant de ce qu'il faut, et pivote quand on le pousse à l'épaule ou à l'encolure, comme un
// vrai cheval qu'on fait tourner loin de soi.

import { bodyGap } from './herdSpace.js';

const HANDLER_R = 0.28; // (m) la place d'un enfant, épaules comprises
const BODY_PART = 0.9; // (part de la demi-longueur : le bout est déjà arrondi par la largeur)
const NECK = { at: 1.6, r: 0.5 }; // l'encolure et la tête : devant (× demi-longueur), plus minces (× demi-largeur)

/** Pousse le cheval horse de push mètres vers (nx, nz) par un point de son axe, lever mètres devant son centre. */
function shove(horse, { nx, nz, push, lever }, half) {
  // (une tige libre : poussée au milieu elle glisse, poussée au bout elle tourne)
  const inertia = (half * half) / 3;
  const slide = push / (1 + (lever * lever) / inertia);
  horse.x += nx * slide;
  horse.z += nz * slide;
  horse.heading += (slide * lever * (nx * Math.cos(horse.heading) - nz * Math.sin(horse.heading))) / inertia;
}

/** Où, sur l'axe du cheval, se trouve celui qui le pousse (m, vers l'avant). */
const alongAxis = (horse, leader, reach) => Math.max(-reach, Math.min(reach,
  (leader.x - horse.x) * Math.sin(horse.heading) + (leader.z - horse.z) * Math.cos(horse.heading)));

/**
 * horse : { x, z, heading } du cheval mené, écarté sur place ; size : { halfWidth, halfLength } ; leader : { x, z, heading },
 * avec sa taille leaderSize s'il est à cheval. Renvoie true s'il a dû céder la place.
 */
export function yieldTo(horse, size, leader, leaderSize = null) {
  const half = size.halfLength * BODY_PART;
  const other = { x: leader.x, z: leader.z, heading: leader.heading, half: leaderSize ? leaderSize.halfLength * BODY_PART : 0, r: leaderSize?.halfWidth ?? HANDLER_R };
  const body = bodyGap({ ...horse, half, r: size.halfWidth }, other);
  if (body.gap < 0) shove(horse, { ...body, push: -body.gap, lever: alongAxis(horse, leader, half) }, half);
  const reach = size.halfLength * NECK.at;
  const head = { x: horse.x + Math.sin(horse.heading) * reach, z: horse.z + Math.cos(horse.heading) * reach, heading: horse.heading, half: 0, r: size.halfWidth * NECK.r };
  const neck = bodyGap(head, other);
  if (neck.gap < 0) shove(horse, { ...neck, push: -neck.gap, lever: reach }, half);
  return body.gap < 0 || neck.gap < 0;
}
