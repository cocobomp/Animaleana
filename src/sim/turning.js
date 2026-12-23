// Tourner comme un animal (logique pure, tests/turning.test.js) : la rotation s'installe et s'éteint, elle est limitée
// par la vitesse, et l'animal ralentit pour se retourner au lieu de pivoter d'un coup en pleine course.

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const angleTo = (from, to) => wrap(to - from);

/**
 * Par espèce : still, moving : rotation la plus rapide à l'arrêt et en mouvement (rad/s) ; ease : à quelle vitesse elle
 * s'installe (1/s) ; slow : part de sa vitesse gardée pour faire demi-tour.
 */
export const TURNING = {
  horse: { still: 1.15, moving: 1.5, ease: 4, slow: 0.22 },
  dog: { still: 3, moving: 4.2, ease: 9, slow: 0.6 },
  cat: { still: 2.8, moving: 4, ease: 9, slow: 0.55 },
  rabbit: { still: 2.6, moving: 3.6, ease: 9, slow: 0.55 },
  other: { still: 1.6, moving: 2.4, ease: 5, slow: 0.3 },
};
const GAIN = 3.2;

/**
 * Une image : { turn (rad/s, suivant), speed (vitesse voulue, réduite) } pour rejoindre un cap à diff radians, une cible
 * à dist mètres. pressed : conduit ou suivant quelqu'un, il tourne plus vite.
 */
export function steerStep({ turn, diff, dist, speed, want, dt, species, pressed = false }) {
  const T = TURNING[species] ?? TURNING.other;
  const k = pressed ? 1.6 : 1;
  const max = (T.still + (T.moving - T.still) * clamp(speed / 1.2, 0, 1)) * k;
  const goal = clamp(diff * GAIN, -max, max);
  const next = turn + (goal - turn) * (1 - Math.exp(-T.ease * k * dt));
  // Plus il doit tourner, plus il ralentit ; et une cible dans son cercle de virage se rejoint doucement, sinon il
  // tournerait autour sans jamais l'atteindre.
  const a = Math.abs(diff);
  let v = want * (a < 0.35 ? 1 : Math.max(T.slow, 1 - (1 - T.slow) * clamp((a - 0.35) / 1.2, 0, 1)));
  if (a > 0.3) v = Math.min(v, Math.max(0.25 * want, (max * dist) / (2 * Math.sin(Math.min(a, Math.PI / 2)))));
  return { turn: next, speed: v };
}
