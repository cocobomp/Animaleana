// Monter en amazone : sur une selle d'amazone (GEAR.saddleSide), les deux jambes du même côté, à gauche du cheval.
// La jambe gauche descend le long du flanc, le pied dans l'unique étrier ; la droite passe par-dessus le pommeau
// (genou plié devant, le mollet contre l'épaule gauche du cheval). Logique pure : la place des pieds dans le repère
// de l'avatar assis (hanches en (±HIP.x ; HIP.y ; 0), +x à sa gauche, +z devant), lue par
// src/game/models/sideSaddlePose.js.

import { LEG } from '../game/models/avatarMotion.js';

export const SIDE_SADDLE_ITEM = 'saddleSide';

/** Hanche de l'avatar assis (repère de l'avatar, m). */
export const HIP = { x: 0.095, y: 0.82 };
/** (m) le pied droit reste devant l'épaule, là où le cheval est plus étroit que sous la selle. */
const RIGHT_FOOT_MAX_X = 0.3;

/** La monte de ce cheval : 'side' (en amazone) s'il porte une selle d'amazone et qu'on ne monte pas à cru. */
export function seatStyle(a, bareback = false) {
  return !bareback && a?.gear?.saddle?.item === SIDE_SADDLE_ITEM ? 'side' : 'astride';
}

/**
 * Où vont les pieds en amazone, pour un cheval de demi-largeur R (m, échelle comprise) :
 * { right: { x, y, z, pole }, left: { x, y, z, pole } } (cheville ; pole : vers où plie le genou).
 * La jambe droite (hanche à -HIP.x) croise vers la gauche par-dessus le pommeau : genou devant, haut ; le pied
 * contre l'épaule gauche. La gauche (hanche à +HIP.x) descend le long du flanc, plus bas, un peu en arrière.
 */
export function sideSaddleFeet(R) {
  const out = Math.max(0.2, R + 0.05); // contre le flanc gauche
  return {
    right: { x: Math.min(out - 0.02, RIGHT_FOOT_MAX_X), y: HIP.y - 0.4, z: 0.36, pole: { x: 0.35, y: 0.55, z: 1 } },
    left: { x: out + 0.03, y: HIP.y - 0.6, z: 0.1, pole: { x: 0.25, y: -0.05, z: 1 } },
  };
}

/** La cheville est-elle à portée de la hanche (cuisse + tibia) ? */
export function reachable(foot, hipX) {
  const d = Math.hypot(foot.x - hipX, foot.y - HIP.y, foot.z);
  return d < LEG.thigh + LEG.shin - 0.01;
}
