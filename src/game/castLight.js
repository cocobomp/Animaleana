// La lumière qui couche au sol l'ombre des corps (castBlobs.js) : le soleil, ou la lampe d'une pièce (insideView.js). Sa
// force retombe à zéro avant qu'il se couche : aucune ombre ne saute.

import * as THREE from 'three';

// Part de la lumière du sol qui vient de là (0 à 1) ; low, full : hauteur de l'astre (sinus) où l'ombre naît, puis est entière.
const SUN = { share: 0.62, low: 0.05, full: 0.12 };
const LAMP_SHARE = 0.85; // (pour une ombre portée plus légère : KEY.shadow)

/**
 * { from : vers la lumière, share : sa part dans la lumière du sol }.
 * world : son soleil suit déjà les nuages (shadow.intensity) ; toLamp : vers la lampe de la pièce, null dehors.
 */
export function castLight({ sunDir, sun }, toLamp = null) {
  const clear = sun.shadow.intensity;
  if (toLamp) return { from: toLamp, share: LAMP_SHARE * clear };
  return { from: sunDir, share: SUN.share * clear * THREE.MathUtils.smoothstep(sunDir.y, SUN.low, SUN.full) };
}
