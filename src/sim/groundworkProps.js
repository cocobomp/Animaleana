// Ce qui se pose autour de toi au travail à pied (logique pure, pas de three.js) : les barres au sol, le petit obstacle et
// les plots. Où ils vont sur le cercle, quand il les a passés, où tombent ses sabots entre les barres, et son petit saut.
// Longueurs pour un cheval de taille 1 ; stride : sa foulée (m/s pour une foulée de 1), comme groundworkMove.js.
import { wrapAngle } from './groundworkCircle.js';

export const BARS = {
  count: 4,
  gap: 1.08, // (m pour une foulée de 1) un pas de trot : un sabot entre chaque barre
  length: 2.6,
  r: 0.05,
  clear: 0.08, // (m) il lève les pieds au-dessus
  reach: 0.36, // (m) avant et après la barre, le sabot monte puis redescend
  side: 0.17, // (m) il ne pose pas un sabot plus près d'une barre
};
export const HOP = {
  height: 0.38, // (m) la barre du petit obstacle
  length: 2.3,
  run: 3.6, // (m) avant : au pas, il prend le trot tout seul pour sauter
  pace: 3.25, // (m/s pour une foulée de 1) son élan
  slowest: 2.5,
  time: 0.66, // (s) en l'air
  up: 0.5, // (m) il monte
};
export const CONES = { count: 4, inside: 1.15 }; // (m) en dedans du cercle : ils dessinent le rond
export const SET = {
  moved: 1, // (m) tu t'es éloignée : on repose tout autour de toi
  grown: 1, // (m) le cercle a grandi ou rétréci d'autant
  still: 0.5, // (s) immobile, le temps de les poser
  after: 0.6, // (m, taille 1) passé la dernière barre
  busy: 2.4, // (m) si près, il finit de passer avant d'obéir à « viens » ou « change de main »
};
/** Autour du côté opposé à lui : les angles essayés, le premier où il y a la place. */
const TURNS = [0, 0.5, -0.5, 1, -1, 1.5, -1.5];
const LONG_FROM = 0.55; // (part de la longueur gardée par un tout petit poney)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Longueur d'une barre pour ce cheval (m). */
export const barLength = (length, scale) => length * (LONG_FROM + (1 - LONG_FROM) * clamp(scale, 0, 1));

/** Où poser (angle vu du milieu) : loin devant lui, là où le bout de la barre (outer, m du milieu) ne gêne rien. */
export function spotFor(circle, phi, outer, free) {
  const at = (a) => free(circle.x + Math.sin(a) * outer, circle.z + Math.cos(a) * outer);
  const turn = TURNS.find((d) => at(phi + Math.PI + d)) ?? 0;
  return wrapAngle(phi + Math.PI + turn);
}

/** Les angles des barres, de part et d'autre de phi. */
export function barAngles(phi, r, stride, count = BARS.count) {
  const step = (BARS.gap * stride) / r;
  return Array.from({ length: count }, (_, i) => phi + (i - (count - 1) / 2) * step);
}

/** Les plots, à l'écart de ce qui est posé en phi. */
export const coneAngles = (phi) => Array.from({ length: CONES.count }, (_, i) => phi + ((i + 0.5) / CONES.count) * Math.PI * 2);

/** Son avance sur l'obstacle, le long du cercle (m) : négative avant, positive après. */
export const pastSpot = (phiHorse, phi, dir, r) => dir * wrapAngle(phiHorse - phi) * r;

/** Passé tout l'ensemble ? st : { wasBefore }, gardé d'une image à l'autre. s : pastSpot ; half : sa demi-longueur (m). */
export function hasPassed(st, s, half, scale) {
  if (s < -half && s > -half - SET.busy) st.wasBefore = true;
  if (!st.wasBefore || s < half + SET.after * scale) return false;
  st.wasBefore = false;
  return s < half + SET.busy;
}

/**
 * Un sabot qui va se poser à u mètres d'une barre (négatif : avant) : de combien l'avancer ou le reculer pour qu'il tombe
 * entre deux barres.
 */
export function footShift(u, scale) {
  const near = BARS.side * scale;
  if (Math.abs(u) >= near) return 0;
  return (u < 0 ? -near : near) - u;
}

/** À quelle hauteur passer (m) quand le sabot est à u mètres de la barre. top : le dessus de la barre. */
export function footHeight(u, top, scale) {
  const w = BARS.reach * scale;
  return Math.abs(u) >= w ? 0 : (top + BARS.clear * scale) * Math.cos((Math.PI * u) / (2 * w)) ** 2;
}

/** Son saut, lancé à cette vitesse : { time (s), speed (m/s), length (m), up (m) }. */
export function planHop(speed, { stride, scale }) {
  const time = HOP.time * Math.sqrt(clamp(scale, 0.4, 1.2));
  const v = Math.max(speed, HOP.slowest * stride);
  return { time, speed: v, length: v * time, up: HOP.up * scale };
}

/** Sa hauteur (m) à k du saut (0 à 1). */
export const hopHeight = (k, up) => 4 * k * (1 - k) * up;
