// Les bêtes posées sur la pente : vache, mouton, chèvre, chien, chat et lapin penchent avec le terrain, comme le cheval
// (groundTilt, horseReal.js). Avant, seule la hauteur au milieu du corps comptait : sur une pente de 12 %, la vache avait
// les sabots avant 13 cm dans le sol et les sabots arrière 7 cm en l'air, et ses pieds posés glissaient.

import { groundTilt } from './horseReal.js';

/** Demi-écart des pieds d'une bête de taille 1 (m) : sur le côté, puis en long. */
const FOOT_GAP = {
  cow: [0.2, 0.62],
  sheep: [0.12, 0.3],
  goat: [0.1, 0.3],
  dog: [0.09, 0.26],
  cat: [0.05, 0.14],
  rabbit: [0.05, 0.1],
};

/** Places des quatre pieds au repos ([x, z] : avant gauche, avant droit, arrière gauche, arrière droit) ; null sans réglage. */
export function restFeet(species, size = 1) {
  const gap = FOOT_GAP[species];
  if (!gap) return null;
  const [x, z] = gap.map((v) => v * size);
  return [[x, z], [-x, z], [x, -z], [-x, -z]];
}

/** Incline l'entité e comme le terrain sous ses pieds, en douceur (à appeler après son animation, à chaque image). */
export function standOnSlope(e, dt) {
  const md = e.model;
  if (!md || md.real) return; // (le cheval s'incline lui-même, avec son cavalier)
  md.feet ??= restFeet(e.data.species, md.size ?? 1);
  if (md.feet) groundTilt(e, dt);
}
