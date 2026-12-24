// ➰ Attraper les veaux au lasso : les niveaux, le lancer (tenir pour faire tourner la boucle, relâcher pour lancer) et
// l'aide à la visée, très large au début. Le veau n'est jamais renversé ni attaché : une corde souple autour du cou, le
// temps de le ramener au parc, puis on la lui enlève. Logique pure (tests/western.test.js) ; le jeu :
// src/game/western/LassoSession.js, le troupeau : src/sim/calves.js.

import { lerp, wrapAngle } from './western.js';

/**
 * Les niveaux : calves (veaux lâchés), pick (à ramener), nerve (0 à 1 : à quel point ils ont peur du cheval), numbers
 * (un numéro sur le dos : on ne ramène que ceux qu'on appelle), times (s, pour trois et deux étoiles, cheval de taille 1).
 */
export const LASSO_LEVELS = {
  1: { calves: 1, pick: 1, nerve: 0.35, times: [45, 90] },
  2: { calves: 3, pick: 3, nerve: 0.65, times: [120, 200] },
  3: { calves: 5, pick: 2, nerve: 0.85, numbers: true, times: [90, 160] },
};
export const LEVEL_KEYS = Object.keys(LASSO_LEVELS);

/** Un niveau s'ouvre quand le précédent est réussi (au moins une étoile). */
export const levelOpen = (levels, key) => key === '1' || (levels?.[String(Number(key) - 1)] ?? 0) > 0;

/** Le niveau proposé : le premier ouvert sans trois étoiles, sinon le dernier. */
export function suggestedLevel(levels) {
  const open = LEVEL_KEYS.filter((k) => levelOpen(levels, k));
  return open.find((k) => !(levels?.[k] > 0)) ?? open.find((k) => levels[k] < 3) ?? open.at(-1);
}

export const THROW = {
  min: 1.6, // (m entre le cavalier et le cou du veau)
  max: [7, 10], // (portée : cavalier confirmé, débutant)
  cone: [0.5, 0.95], // (rad de chaque côté du regard du cheval)
  windUp: 0.55, // (s de rotation avant de pouvoir lancer)
  full: 1.3, // (s : la boucle tourne à pleine vitesse)
  flight: [0.3, 0.045], // (s : départ, puis par mètre)
  rewind: 0.9, // (s pour ramener la corde après un raté)
  learned: 8, // (veaux attrapés : l'aide à la visée a disparu)
};

/** La boucle ratée : part de la portée, part de la distance, au moins (m), de côté (rad). */
const MISS = { short: 0.86, beside: 0.8, least: 2.2, off: 0.5 };

/** L'aide à la visée, de 1 (jamais attrapé) à 0. */
export const aimHelp = (caught) => Math.max(0, 1 - caught / THROW.learned);
/** La force de la boucle après t secondes à tenir le bouton (0 à 1). */
export const spinPower = (t) => Math.min(1, t / THROW.full);
export const flightTime = (dist) => THROW.flight[0] + THROW.flight[1] * dist;

/**
 * Lancer sur un veau : dist (m), angle (rad, 0 : droit devant), held (s de rotation), help (0 à 1).
 * Renvoie { hit, why (null | 'spin' | 'far' | 'close' | 'side'), score (0 à 1 : à quel point c'est centré) }.
 */
export function judgeThrow({ dist, angle, held, help }) {
  const reach = lerp(...THROW.max, help);
  const cone = lerp(...THROW.cone, help);
  const side = Math.abs(wrapAngle(angle));
  const score = Math.max(0, 1 - (dist / reach) ** 2 * 0.5 - (side / cone) ** 2 * 0.5);
  const fail = (why) => ({ hit: false, why, score });
  if (held < THROW.windUp) return fail('spin');
  if (dist > reach) return fail('far');
  if (dist < THROW.min) return fail('close');
  if (side > cone) return fail('side');
  return { hit: true, why: null, score };
}

/**
 * Où retombe une boucle ratée, vue du cavalier au moment du lancer : { dist (m), angle (rad) }. Trop court s'il est loin,
 * à côté s'il est de travers ; l'élan du cheval (speed pendant time secondes) la porte : jamais sous ses pieds.
 */
export function missPoint({ dist, angle }, why, { help, speed, time }) {
  const thrown = why === 'far' ? lerp(...THROW.max, help) * MISS.short : Math.max(MISS.least, dist * MISS.beside);
  return { dist: thrown + speed * time, angle: why === 'side' ? Math.sign(angle) * MISS.off : angle };
}

/** Le veau visé : le plus facile à attraper parmi ceux qui courent libres. calves : [{ id, dist, angle }]. */
export function aimAt(calves, held, help) {
  const judged = calves.map((c) => ({ ...c, ...judgeThrow({ ...c, held: Math.max(held, THROW.windUp), help }) }));
  const inReach = judged.filter((c) => c.hit).sort((a, b) => b.score - a.score)[0];
  return inReach ?? judged.sort((a, b) => a.dist * (1 + Math.abs(a.angle)) - b.dist * (1 + Math.abs(b.angle)))[0] ?? null;
}

/** Les numéros à ramener (niveau 3), tirés au sort parmi ceux du troupeau. */
export function callNumbers(numbers, count, rng) {
  const pool = [...numbers];
  return Array.from({ length: count }, () => pool.splice(Math.floor(rng() * pool.length), 1)[0]).sort((a, b) => a - b);
}

/** Les étoiles : tout ramener en donne une ; vite (selon la taille du cheval), deux ou trois. */
export function lassoStars(key, time, scale = 1) {
  const slow = 1 / Math.min(1, (Math.max(0.5, scale) + 1) / 2);
  const [three, two] = LASSO_LEVELS[key].times.map((s) => s * slow);
  if (time <= three) return 3;
  return time <= two ? 2 : 1;
}
